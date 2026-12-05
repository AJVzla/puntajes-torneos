/**
 * Baja de Wikipedia los escudos que faltan en public/crests/.
 * Lee docs/escudos-wikipedia.csv (slug, club, país, "idioma:Título del artículo") y guarda
 * la imagen principal de cada artículo como public/crests/<slug>.png (miniatura PNG de 256 px).
 * Nunca pisa un escudo que ya existe, salvo con --force.
 *
 * Al final escribe crests-revision.html (en la raíz, no se commitea) para revisar a ojo
 * que cada escudo sea el del club correcto.
 *
 * Uso: pnpm crests:download [--force] [slug ...]
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/** `lang`/`title` vacíos: el club no tiene escudo en Wikipedia (columna "-" en el CSV), se saltea. */
type Row = { slug: string; club: string; country: string; lang: string; title: string };
type Result = Row & {
  status: "nuevo" | "búsqueda" | "ya estaba" | "sin imagen" | "omitido" | "error";
  page?: string;
  detail?: string;
};

const root = new URL("../", import.meta.url);
const path = (relative: string) => fileURLToPath(new URL(relative, root));
const HEADERS = { "User-Agent": "puntajes-torneos/1.0 (descarga local de escudos)" };
const THUMB_SIZE = 256;

/** CSV simple: campos separados por coma, con comillas dobles opcionales. */
function parseCsv(text: string): string[][] {
  return text
    .split(/\r?\n/)
    .filter((line) => line.trim())
    .map((line) => {
      const cells: string[] = [];
      let cell = "";
      let quoted = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (quoted) {
          if (ch === '"' && line[i + 1] === '"') {
            cell += '"';
            i++;
          } else if (ch === '"') quoted = false;
          else cell += ch;
        } else if (ch === '"') quoted = true;
        else if (ch === ",") {
          cells.push(cell);
          cell = "";
        } else cell += ch;
      }
      cells.push(cell);
      return cells;
    });
}

function readRows(): Row[] {
  const [, ...lines] = parseCsv(readFileSync(path("docs/escudos-wikipedia.csv"), "utf8"));
  return lines.map(([slug, club, country, wiki]) => {
    if (slug && club && wiki === "-") return { slug, club, country, lang: "", title: "" };
    const match = wiki?.match(/^([a-z]{2}):(.+)$/);
    if (!slug || !club || !match) throw new Error(`Fila inválida en docs/escudos-wikipedia.csv: ${slug}`);
    return { slug, club, country, lang: match[1], title: match[2] };
  });
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Pausa entre clubes. Wikipedia corta con 429 si se le pide muy rápido. */
const DELAY_MS = 1000;
const MAX_RETRIES = 6;

/**
 * fetch con reintentos ante 429/503: respeta Retry-After si viene, si no espera
 * 2, 4, 8, 16... segundos (tope 60).
 */
async function fetchWithRetry(url: URL | string): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, { headers: HEADERS });
    if ((res.status !== 429 && res.status !== 503) || attempt >= MAX_RETRIES) return res;
    const retryAfter = Number(res.headers.get("retry-after"));
    const wait = Math.min(Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : 2 ** (attempt + 1), 60);
    console.log(`           (Wikipedia pide esperar: reintento en ${wait} s)`);
    await sleep(wait * 1000);
  }
}

async function api(lang: string, params: Record<string, string>): Promise<unknown> {
  const url = new URL(`https://${lang}.wikipedia.org/w/api.php`);
  for (const [key, value] of Object.entries({ format: "json", formatversion: "2", ...params })) {
    url.searchParams.set(key, value);
  }
  const res = await fetchWithRetry(url);
  if (!res.ok) throw new Error(`Wikipedia respondió ${res.status}`);
  return res.json();
}

type PageImage = { title: string; thumbnail?: { source: string } };

/** Miniatura de la imagen principal del artículo (incluye imágenes no libres, como los escudos). */
async function pageImage(lang: string, title: string): Promise<PageImage | null> {
  const data = (await api(lang, {
    action: "query",
    redirects: "1",
    prop: "pageimages",
    piprop: "thumbnail",
    pithumbsize: String(THUMB_SIZE),
    pilicense: "any",
    titles: title,
  })) as { query?: { pages?: (PageImage & { missing?: boolean })[] } };
  const page = data.query?.pages?.[0];
  return page && !page.missing ? page : null;
}

async function searchTitle(lang: string, club: string): Promise<string | null> {
  const term = lang === "en" ? "football club" : lang === "es" ? "club de fútbol" : "football";
  const data = (await api(lang, {
    action: "query",
    list: "search",
    srsearch: `${club} ${term}`,
    srlimit: "1",
  })) as { query?: { search?: { title: string }[] } };
  return data.query?.search?.[0]?.title ?? null;
}

async function download(row: Row, force: boolean): Promise<Result> {
  const file = path(`public/crests/${row.slug}.png`);
  if (!row.title) return { ...row, status: "omitido" };
  if (existsSync(file) && !force) return { ...row, status: "ya estaba" };

  let status: Result["status"] = "nuevo";
  let page = await pageImage(row.lang, row.title);
  if (!page?.thumbnail) {
    const found = await searchTitle(row.lang, row.club);
    if (found && found !== page?.title) {
      page = await pageImage(row.lang, found);
      status = "búsqueda";
    }
  }
  if (!page?.thumbnail) return { ...row, status: "sin imagen", page: page?.title };

  const res = await fetchWithRetry(page.thumbnail.source);
  const type = res.headers.get("content-type") ?? "";
  if (!res.ok || !type.includes("png")) {
    return { ...row, status: "error", page: page.title, detail: `${res.status} ${type}` };
  }
  writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  return { ...row, status, page: page.title };
}

const escape = (text: string) =>
  text.replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch] ?? ch);

function reviewHtml(results: Result[]): string {
  const cards = results
    .map((r) => {
      const img = r.status === "nuevo" || r.status === "búsqueda" || r.status === "ya estaba";
      const link = `https://${r.lang}.wikipedia.org/wiki/${encodeURIComponent((r.page ?? r.title).replace(/ /g, "_"))}`;
      return `<figure class="${r.status === "búsqueda" ? "warn" : img ? "" : "miss"}">
  ${img ? `<img src="public/crests/${r.slug}.png" alt="">` : `<div class="none">sin escudo</div>`}
  <figcaption><b>${escape(r.club)}</b> · ${r.country}<br><a href="${link}">${escape(r.page ?? r.title)}</a><br><i>${r.status}${r.detail ? ` (${escape(r.detail)})` : ""}</i></figcaption>
</figure>`;
    })
    .join("\n");
  return `<!doctype html><meta charset="utf-8"><title>Revisión de escudos</title>
<style>
body{background:#0a0a0b;color:#f5f5f7;font:14px system-ui;margin:24px}
h1{font-size:20px}p{color:#8a8a93}
main{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:12px}
figure{margin:0;padding:12px;border:1px solid #26262b;border-radius:12px;background:#141416;text-align:center}
figure.warn{border-color:#e8b547}figure.miss{opacity:.6}
img{height:96px;max-width:100%;object-fit:contain}.none{height:96px;display:grid;place-items:center;color:#8a8a93}
a{color:#e8b547;word-break:break-word}i{color:#8a8a93}
</style>
<h1>Revisión de escudos</h1>
<p>Borde dorado: se encontró buscando, revisalo bien. Si un escudo está mal, corregí el título en docs/escudos-wikipedia.csv, borrá el PNG y volvé a correr <code>pnpm crests:download &lt;slug&gt;</code>.</p>
<main>
${cards}
</main>
`;
}

const args = process.argv.slice(2);
const force = args.includes("--force");
const only = new Set(args.filter((a) => !a.startsWith("--")));
const rows = readRows().filter((r) => only.size === 0 || only.has(r.slug));

const results: Result[] = [];
for (const row of rows) {
  try {
    const result = await download(row, force);
    results.push(result);
    console.log(`${result.status.padEnd(10)} ${row.slug}${result.page ? ` ← ${result.page}` : ""}`);
  } catch (error) {
    results.push({ ...row, status: "error", detail: error instanceof Error ? error.message : String(error) });
    console.log(`error      ${row.slug}: ${results.at(-1)?.detail}`);
  }
  const last = results.at(-1)?.status;
  if (last !== "ya estaba" && last !== "omitido") await sleep(DELAY_MS);
}

writeFileSync(path("crests-revision.html"), reviewHtml(results.filter((r) => r.status !== "omitido")));
const count = (status: Result["status"]) => results.filter((r) => r.status === status).length;
console.log(
  `\n${count("nuevo")} nuevos, ${count("búsqueda")} por búsqueda (revisalos), ${count("ya estaba")} ya estaban, ` +
    `${count("sin imagen")} sin imagen, ${count("omitido")} omitidos (sin escudo conocido), ${count("error")} con error.\nAbrí crests-revision.html para revisarlos.`,
);

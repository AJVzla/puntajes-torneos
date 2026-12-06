/**
 * Baja de Wikipedia (en inglés) los planteles campeones y los guarda en data/jugadores/*.csv.
 *
 * - Selecciones (Mundial desde 2026, Eurocopa, Copa América): la lista oficial del
 *   campeón en la página "... squads" del torneo.
 * - Clubes (Champions, Libertadores, Mundial de Clubes): el plantel de la página de
 *   temporada del campeón ("2023–24 Real Madrid CF season"), sin cedidos ni juveniles.
 *
 * Los campeones salen de docs/campeones/: nunca se baja un título que no esté ahí.
 * La fecha de nacimiento sale de Wikidata (o de la página, si Wikidata no la tiene).
 * Un jugador que ya figura en otro CSV conserva su nombre, fecha y país.
 *
 * Al final escribe squads-revision.html (en la raíz, no se commitea) para revisar
 * qué página se usó en cada título y cuántos jugadores salieron.
 *
 * Uso: pnpm squads:download [eurocopa copa-america mundial champions libertadores mundial-de-clubes]
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseChampionsMarkdown, parseClubsMarkdown, parseCountriesMarkdown } from "../lib/seed/champions.ts";
import { parseCsv, parsePlayersCsv, toCsv, type PlayerCsvRow } from "../lib/seed/players.ts";
import {
  clubSeasonLabel,
  displayNameFromTitle,
  englishTeamNames,
  extractClubSquad,
  extractNationalSquad,
  nationalSquadPages,
  type SquadPlayer,
} from "../lib/seed/squads.ts";

const root = new URL("../", import.meta.url);
const path = (relative: string) => fileURLToPath(new URL(relative, root));
const HEADERS = { "User-Agent": "puntajes-torneos/1.0 (descarga local de planteles)" };
const DELAY_MS = 500;
const MAX_RETRIES = 6;

/** Grupo de salida: un CSV por grupo de torneos. */
const GROUPS: Record<string, { file: string; tournaments: string[]; kind: "national" | "club" }> = {
  mundial: { file: "mundial-wikipedia.csv", tournaments: ["copa-mundial-de-la-fifa"], kind: "national" },
  eurocopa: { file: "eurocopa.csv", tournaments: ["eurocopa"], kind: "national" },
  "copa-america": { file: "copa-america.csv", tournaments: ["copa-america"], kind: "national" },
  champions: { file: "champions.csv", tournaments: ["uefa-champions-league"], kind: "club" },
  libertadores: { file: "libertadores.csv", tournaments: ["copa-libertadores"], kind: "club" },
  "mundial-de-clubes": {
    file: "mundial-de-clubes.csv",
    tournaments: ["copa-mundial-de-clubes-de-la-fifa-formato-de-7-equipos", "copa-mundial-de-clubes-de-la-fifa-32-equipos"],
    kind: "club",
  },
};

// ---------------------------------------------------------------------------
// Wikipedia y Wikidata

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function fetchWithRetry(url: URL): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    await sleep(DELAY_MS);
    const res = await fetch(url, { headers: HEADERS });
    if ((res.status !== 429 && res.status !== 503) || attempt >= MAX_RETRIES) return res;
    const retryAfter = Number(res.headers.get("retry-after"));
    const wait = Math.min(Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : 2 ** (attempt + 1), 60);
    console.log(`      (Wikipedia pide esperar: reintento en ${wait} s)`);
    await sleep(wait * 1000);
  }
}

async function wiki<T>(params: Record<string, string>): Promise<T> {
  const url = new URL("https://en.wikipedia.org/w/api.php");
  for (const [key, value] of Object.entries({ format: "json", formatversion: "2", ...params })) {
    url.searchParams.set(key, value);
  }
  const res = await fetchWithRetry(url);
  if (!res.ok) throw new Error(`Wikipedia respondió ${res.status}`);
  return (await res.json()) as T;
}

type Page = { title: string; text: string };

async function wikitext(title: string): Promise<Page | null> {
  const data = await wiki<{
    query?: { pages?: Array<{ title: string; missing?: boolean; revisions?: Array<{ slots: { main: { content: string } } }> }> };
  }>({ action: "query", prop: "revisions", rvprop: "content", rvslots: "main", redirects: "1", titles: title });
  const page = data.query?.pages?.[0];
  const text = page?.revisions?.[0]?.slots.main.content;
  return page && !page.missing && text ? { title: page.title, text } : null;
}

async function search(query: string): Promise<string[]> {
  const data = await wiki<{ query?: { search?: Array<{ title: string }> } }>({
    action: "query",
    list: "search",
    srsearch: query,
    srlimit: "10",
  });
  return (data.query?.search ?? []).map((r) => r.title);
}

/** Título canónico (siguiendo redirecciones) y el ítem de Wikidata de cada artículo. */
async function resolveTitles(titles: string[]): Promise<Map<string, { title: string; qid: string | null } | null>> {
  const result = new Map<string, { title: string; qid: string | null } | null>();
  const unique = [...new Set(titles)];
  for (let i = 0; i < unique.length; i += 50) {
    const batch = unique.slice(i, i + 50);
    const data = await wiki<{
      query?: {
        normalized?: Array<{ from: string; to: string }>;
        redirects?: Array<{ from: string; to: string }>;
        pages?: Array<{ title: string; missing?: boolean; invalid?: boolean; pageprops?: { wikibase_item?: string } }>;
      };
    }>({ action: "query", redirects: "1", prop: "pageprops", ppprop: "wikibase_item", titles: batch.join("|") });
    const q = data.query ?? {};
    const normalized = new Map((q.normalized ?? []).map((n) => [n.from, n.to]));
    const redirects = new Map((q.redirects ?? []).map((r) => [r.from, r.to]));
    const pages = new Map((q.pages ?? []).map((p) => [p.title, p]));
    for (const title of batch) {
      const norm = normalized.get(title) ?? title;
      const target = redirects.get(norm) ?? norm;
      const page = pages.get(target);
      result.set(
        title,
        page && !page.missing && !page.invalid ? { title: page.title, qid: page.pageprops?.wikibase_item ?? null } : null,
      );
    }
  }
  return result;
}

/** Fechas de nacimiento (precisión de día) desde Wikidata. */
async function birthDates(qids: string[]): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  const unique = [...new Set(qids)];
  for (let i = 0; i < unique.length; i += 200) {
    const values = unique.slice(i, i + 200).map((q) => `wd:${q}`).join(" ");
    const query = `SELECT ?item ?time WHERE { VALUES ?item { ${values} }
      ?item p:P569/psv:P569 [ wikibase:timeValue ?time; wikibase:timePrecision 11 ] }`;
    const url = new URL("https://query.wikidata.org/sparql");
    url.searchParams.set("format", "json");
    url.searchParams.set("query", query);
    const res = await fetchWithRetry(url);
    if (!res.ok) {
      console.log(`      (Wikidata respondió ${res.status}: sigo sin esas fechas)`);
      continue;
    }
    const data = (await res.json()) as { results: { bindings: Array<{ item: { value: string }; time: { value: string } }> } };
    for (const b of data.results.bindings) {
      const qid = b.item.value.split("/").pop() as string;
      if (!result.has(qid)) result.set(qid, b.time.value.slice(0, 10));
    }
  }
  return result;
}

// ---------------------------------------------------------------------------
// Datos del repo

const countries = parseCountriesMarkdown(readFileSync(path("docs/paises.md"), "utf8"));
const countryByName = new Map(countries.map((c) => [c.name, c]));
const countryCodes = new Set(countries.map((c) => c.code));
const clubs = parseClubsMarkdown(readFileSync(path("docs/clubes.md"), "utf8"), countries);
const clubByName = new Map(clubs.map((c) => [c.name, c]));
const champions = new Map(
  readdirSync(path("docs/campeones/"))
    .filter((f) => f.endsWith(".md"))
    .flatMap((f) => parseChampionsMarkdown(readFileSync(path(`docs/campeones/${f}`), "utf8")))
    .map((t) => [t.slug, t.rows]),
);
const clubArticles = new Map(
  parseCsv(readFileSync(path("data/jugadores/fuentes/clubes-wikipedia.csv"), "utf8")).map((r) => [r.club, r.wikipedia]),
);
/** Página elegida a mano para un título, cuando la automática falla: torneo,temporada,pagina. */
const pageOverrides = new Map(
  existsSync(path("data/jugadores/fuentes/paginas.csv"))
    ? parseCsv(readFileSync(path("data/jugadores/fuentes/paginas.csv"), "utf8")).map((r) => [`${r.torneo}|${r.temporada}`, r.pagina])
    : [],
);

const csvFiles = readdirSync(path("data/jugadores/")).filter((f) => f.endsWith(".csv"));
const existingByFile = new Map(
  csvFiles.map((f) => [f, parsePlayersCsv(readFileSync(path(`data/jugadores/${f}`), "utf8"), f)]),
);

// ---------------------------------------------------------------------------
// Buscar la página y el plantel de cada título

type Job = { tournament: string; season: string; champion: string };
type Outcome = Job & { page: string | null; how: string; players: SquadPlayer[]; problem: string | null };

async function firstExisting(candidates: string[]): Promise<Page | null> {
  for (const title of candidates) {
    const page = await wikitext(title);
    if (page) return page;
  }
  return null;
}

async function nationalSquad(job: Job): Promise<Outcome> {
  const names = englishTeamNames(job.champion);
  const override = pageOverrides.get(`${job.tournament}|${job.season}`);
  let how = override ? "elegida a mano" : "directa";
  let page = await firstExisting(override ? [override] : nationalSquadPages(job.tournament, job.season));
  if (!page && !override) {
    const year = job.season.match(/\d{4}/)?.[0] ?? "";
    const hits = (await search(`intitle:squads ${year}`)).filter((t) => t.includes(year) && t.endsWith("squads"));
    for (const title of hits) {
      const candidate = await wikitext(title);
      if (candidate && extractNationalSquad(candidate.text, names)?.length) {
        page = candidate;
        how = "búsqueda";
        break;
      }
    }
  }
  if (!page) return { ...job, page: null, how, players: [], problem: "No encontré la página de planteles" };
  const players = extractNationalSquad(page.text, names);
  if (!players) return { ...job, page: page.title, how, players: [], problem: `La página no tiene la sección ${names.join(" / ")}` };
  return { ...job, page: page.title, how, players, problem: players.length < 11 ? "Menos de 11 jugadores" : null };
}

const clubTitleCache = new Map<string, string>();

async function clubSquad(job: Job): Promise<Outcome> {
  const club = clubByName.get(job.champion);
  const article = clubArticles.get(job.champion);
  if (!club || !article) {
    return { ...job, page: null, how: "", players: [], problem: `Falta ${job.champion} en data/jugadores/fuentes/clubes-wikipedia.csv` };
  }
  const european = countries.find((c) => c.code === club.country_code)?.confederation === "UEFA";
  const label = clubSeasonLabel(job.tournament, job.season, european);
  const override = pageOverrides.get(`${job.tournament}|${job.season}`);

  let canonical = clubTitleCache.get(article);
  if (!canonical) {
    canonical = (await resolveTitles([article])).get(article)?.title ?? article;
    clubTitleCache.set(article, canonical);
  }
  let how = override ? "elegida a mano" : "directa";
  let page = await firstExisting(
    override ? [override] : [...new Set([`${label} ${canonical} season`, `${label} ${article} season`])],
  );
  if (!page && !override) {
    const words = canonical.split(/[\s.]+/).filter((w) => w.length > 3 && !/^(club|f\.?c|clube|sport)$/i.test(w));
    const hits = (await search(`intitle:season "${label}" ${canonical}`)).filter(
      (t) => t.startsWith(`${label} `) && t.endsWith(" season") && words.some((w) => t.includes(w)),
    );
    if (hits[0]) {
      page = await wikitext(hits[0]);
      how = "búsqueda";
    }
  }
  if (!page) return { ...job, page: null, how, players: [], problem: `No encontré "${label} ${canonical} season"` };
  const players = extractClubSquad(page.text);
  const problem = players.length === 0 ? "La página no tiene el plantel en formato {{Fs player}}" : players.length < 15 ? "Menos de 15 jugadores" : null;
  return { ...job, page: page.title, how, players, problem };
}

// ---------------------------------------------------------------------------
// Armar las filas: un mismo jugador sale igual en todos los CSV

const pageUrl = (title: string) => `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, "_"))}`;

async function buildRows(outcomes: Outcome[], kind: "national" | "club"): Promise<PlayerCsvRow[]> {
  // Identidad ya conocida (otros CSV), por título canónico del artículo.
  const known = new Map<string, PlayerCsvRow>();
  for (const rows of existingByFile.values()) for (const r of rows) if (r.wikipedia && !known.has(r.wikipedia)) known.set(r.wikipedia, r);

  const links = outcomes.flatMap((o) => o.players.flatMap((p) => (p.link ? [p.link] : [])));
  console.log(`   Resolviendo ${new Set(links).size} artículos de jugadores...`);
  const resolved = await resolveTitles([...links, ...known.keys()]);
  const knownByCanonical = new Map<string, PlayerCsvRow>();
  for (const [title, row] of known) {
    const canonical = resolved.get(title)?.title ?? title;
    if (!knownByCanonical.has(canonical)) knownByCanonical.set(canonical, row);
  }
  const qids = [...new Set(links.map((l) => resolved.get(l)?.qid).filter((q): q is string => !!q))];
  console.log(`   Buscando ${qids.length} fechas de nacimiento en Wikidata...`);
  const births = await birthDates(qids);

  const identity = new Map<string, Pick<PlayerCsvRow, "jugador" | "wikipedia" | "nacimiento" | "pais">>();
  const rows: PlayerCsvRow[] = [];
  for (const o of outcomes) {
    if (!o.page) continue;
    const teamCode = kind === "national" ? countryByName.get(o.champion)?.code ?? "" : "";
    for (const p of o.players) {
      const article = p.link ? resolved.get(p.link) : null;
      const key = article ? `wiki:${article.title}` : `name:${p.name}|${p.birth ?? ""}`;
      let id = identity.get(key);
      if (!id) {
        const prior = article ? knownByCanonical.get(article.title) : undefined;
        const nat = kind === "national" ? teamCode : p.nat && countryCodes.has(p.nat) ? p.nat : "";
        id = prior
          ? { jugador: prior.jugador, wikipedia: prior.wikipedia, nacimiento: prior.nacimiento, pais: prior.pais || nat }
          : {
              jugador: article ? displayNameFromTitle(article.title) : p.name,
              wikipedia: article?.title ?? "",
              nacimiento: (article?.qid ? births.get(article.qid) : undefined) ?? p.birth ?? "",
              pais: nat,
            };
        identity.set(key, id);
      }
      rows.push({
        torneo: o.tournament,
        temporada: o.season,
        equipo: o.champion,
        ...id,
        fuente: `Wikipedia: ${pageUrl(o.page)}`,
      });
    }
  }
  // Un mismo artículo puede aparecer dos veces en un plantel con distinto link (redirección).
  const seen = new Set<string>();
  return rows.filter((r) => {
    const k = `${r.torneo}|${r.temporada}|${r.wikipedia ? `wiki:${r.wikipedia}` : `name:${r.jugador}|${r.nacimiento}`}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

// ---------------------------------------------------------------------------
// Página de revisión

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] as string);

function revisionHtml(sections: Array<{ group: string; outcomes: Outcome[]; rows: PlayerCsvRow[] }>): string {
  const body = sections
    .map(({ group, outcomes, rows }) => {
      const lines = outcomes
        .map((o) => {
          const squad = rows.filter((r) => r.torneo === o.tournament && r.temporada === o.season);
          const noWiki = squad.filter((r) => !r.wikipedia).length;
          const noBirth = squad.filter((r) => !r.nacimiento).length;
          const names = squad
            .map((r) => (r.wikipedia ? `<a href="${pageUrl(r.wikipedia)}">${esc(r.jugador)}</a>` : `<i>${esc(r.jugador)}</i>`) + (r.nacimiento ? ` <small>${r.nacimiento.slice(0, 4)}</small>` : ""))
            .join(", ");
          return `<tr class="${o.problem ? "bad" : ""}"><td>${esc(o.tournament)}</td><td>${esc(o.season)}</td><td>${esc(o.champion)}</td>
<td>${o.page ? `<a href="${pageUrl(o.page)}">${esc(o.page)}</a> <small>${esc(o.how)}</small>` : "—"}</td>
<td>${squad.length}</td><td>${noWiki || ""}</td><td>${noBirth || ""}</td><td>${esc(o.problem ?? "")}</td></tr>
<tr><td colspan="8"><details><summary>Ver plantel</summary>${names || "—"}</details></td></tr>`;
        })
        .join("\n");
      const ok = outcomes.filter((o) => !o.problem).length;
      return `<h2>${esc(group)} · ${ok} de ${outcomes.length} sin problemas</h2>
<table><tr><th>Torneo</th><th>Temporada</th><th>Campeón</th><th>Página</th><th>Jugadores</th><th>Sin artículo</th><th>Sin fecha</th><th>Problema</th></tr>${lines}</table>`;
    })
    .join("\n");
  return `<!doctype html><meta charset="utf-8"><title>Revisión de planteles</title>
<style>body{font:14px system-ui;background:#0a0a0b;color:#f5f5f7;margin:24px}a{color:#e8b547}table{border-collapse:collapse;width:100%;margin-bottom:32px}
td,th{border-bottom:1px solid #26262b;padding:6px 8px;text-align:left;vertical-align:top}tr.bad td{background:#3a1616}small,i{color:#8a8a93}details{color:#c8c8cf}</style>
<h1>Revisión de planteles</h1><p>En rojo, los títulos con problemas. En cursiva, jugadores sin artículo en Wikipedia.
Si una página está mal o falta, ponela a mano en <code>data/jugadores/fuentes/paginas.csv</code> (torneo,temporada,pagina) y volvé a correr el script.</p>
${body}`;
}

// ---------------------------------------------------------------------------

const requested = process.argv.slice(2);
for (const name of requested) {
  if (!GROUPS[name]) throw new Error(`Grupo desconocido: ${name}. Opciones: ${Object.keys(GROUPS).join(", ")}`);
}
const groups = requested.length ? requested : Object.keys(GROUPS);
const report: Array<{ group: string; outcomes: Outcome[]; rows: PlayerCsvRow[] }> = [];

for (const group of groups) {
  const { file, tournaments, kind } = GROUPS[group];
  // Títulos que ya tienen plantel en otro CSV (p. ej. el Mundial 1930–2022 de mundial.csv) no se bajan.
  const covered = new Set(
    [...existingByFile.entries()].filter(([f]) => f !== file).flatMap(([, rows]) => rows.map((r) => `${r.torneo}|${r.temporada}`)),
  );
  const jobs: Job[] = tournaments.flatMap((tournament) => {
    const rows = champions.get(tournament);
    if (!rows) throw new Error(`No hay campeones de ${tournament} en docs/campeones/`);
    return rows
      .filter((r) => !covered.has(`${tournament}|${r.season}`))
      .map((r) => ({ tournament, season: r.season, champion: r.champion }));
  });
  console.log(`\n== ${group}: ${jobs.length} títulos -> data/jugadores/${file}`);

  const outcomes: Outcome[] = [];
  for (const job of jobs) {
    let outcome: Outcome;
    try {
      outcome = kind === "national" ? await nationalSquad(job) : await clubSquad(job);
    } catch (error) {
      outcome = { ...job, page: null, how: "", players: [], problem: `Error: ${(error as Error).message}` };
    }
    outcomes.push(outcome);
    console.log(
      `   ${outcome.problem && !outcome.players.length ? "✗" : outcome.problem ? "!" : "✓"} ${job.season} ${job.champion}: ` +
        `${outcome.players.length} jugadores${outcome.page ? ` (${outcome.page})` : ""}${outcome.problem ? ` · ${outcome.problem}` : ""}`,
    );
  }

  const fresh = await buildRows(outcomes, kind);
  // Si un título no salió esta vez pero ya estaba en el CSV, se conserva lo anterior.
  const previous = existingByFile.get(file) ?? [];
  const failed = new Set(outcomes.filter((o) => !o.players.length).map((o) => `${o.tournament}|${o.season}`));
  const kept = previous.filter((r) => failed.has(`${r.torneo}|${r.temporada}`));
  const rows = [...fresh, ...kept];
  writeFileSync(path(`data/jugadores/${file}`), toCsv(rows));
  existingByFile.set(file, rows);
  report.push({ group, outcomes, rows });
  console.log(`   ${rows.length} filas escritas en data/jugadores/${file}${kept.length ? ` (${kept.length} conservadas de antes)` : ""}`);
}

writeFileSync(path("squads-revision.html"), revisionHtml(report));
console.log("\nRevisá squads-revision.html y después corré: pnpm db:seed");

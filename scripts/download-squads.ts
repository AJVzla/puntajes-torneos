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
 * Uso: pnpm squads:download [eurocopa copa-america mundial champions libertadores mundial-de-clubes
 *        ligas liga-espana liga-argentina ... copas copas-espana copas-internacionales ...] [--sin-cache]
 * Sin grupos baja los grandes internacionales (ligas y copas tardan mucho: se piden aparte).
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseChampionsMarkdown, parseClubsMarkdown, parseCountriesMarkdown } from "../lib/seed/champions.ts";
import { parseCsv, parsePlayersCsv, toCsv, type PlayerCsvRow } from "../lib/seed/players.ts";
import {
  clubSeasonLabels,
  displayNameFromTitle,
  englishTeamNames,
  extractClubSquad,
  extractFinalLineups,
  libertadoresFinalsPages,
  extractNationalSquad,
  CUP_TOURNAMENTS,
  LEAGUE_TOURNAMENTS,
  isValidDate,
  isSeasonOf,
  nationalSquadPages,
  plausibleSource,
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
  // Ligas: un CSV por país ("liga-espana"...). "ligas" pide todas.
  ...Object.fromEntries(
    Object.entries(LEAGUE_TOURNAMENTS).map(([country, tournaments]) => [
      `liga-${country}`,
      { file: `liga-${country}.csv`, tournaments: [...tournaments], kind: "club" as const },
    ]),
  ),
  // Copas y supercopas: un CSV por país más "copas-internacionales". "copas" pide todas.
  ...Object.fromEntries(
    Object.entries(CUP_TOURNAMENTS).map(([country, tournaments]) => [
      `copas-${country}`,
      { file: `copas-${country}.csv`, tournaments: [...tournaments], kind: "club" as const },
    ]),
  ),
};
/** Atajos: un nombre que pide varios grupos. */
const ALIASES: Record<string, string[]> = {
  ligas: Object.keys(LEAGUE_TOURNAMENTS).map((c) => `liga-${c}`),
  copas: Object.keys(CUP_TOURNAMENTS).map((c) => `copas-${c}`),
};

// ---------------------------------------------------------------------------
// Wikipedia y Wikidata

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * fetch con reintentos: ante 429/503 respeta Retry-After (o espera 2, 4, 8... s);
 * si se corta internet (ENOTFOUND, ECONNRESET...), espera y vuelve a probar
 * hasta 10 minutos antes de rendirse.
 */
async function fetchWithRetry(url: URL): Promise<Response> {
  let offlineSince: number | null = null;
  for (let attempt = 0; ; attempt++) {
    await sleep(DELAY_MS);
    let res: Response;
    try {
      res = await fetch(url, { headers: HEADERS });
      offlineSince = null;
    } catch (error) {
      offlineSince ??= Date.now();
      if (Date.now() - offlineSince > 10 * 60_000) throw error;
      console.log(`      (sin conexión: ${(error as Error).cause ?? (error as Error).message}; reintento en 15 s)`);
      await sleep(15_000);
      continue;
    }
    if ((res.status !== 429 && res.status !== 503) || attempt >= MAX_RETRIES) return res;
    const retryAfter = Number(res.headers.get("retry-after"));
    const wait = Math.min(Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : 2 ** (attempt + 1), 60);
    console.log(`      (Wikipedia pide esperar: reintento en ${wait} s)`);
    await sleep(wait * 1000);
  }
}

/**
 * Respuestas guardadas en .squads-cache/ (no se commitea): si el script se corta,
 * la próxima corrida no vuelve a pedir lo que ya bajó. `--sin-cache` lo ignora.
 */
const CACHE_DIR = path(".squads-cache/");
const useCache = !process.argv.includes("--sin-cache");

async function getJson<T>(url: URL): Promise<T | null> {
  const file = `${CACHE_DIR}${createHash("sha1").update(url.toString()).digest("hex")}.json`;
  if (useCache && existsSync(file)) return JSON.parse(readFileSync(file, "utf8")) as T;
  const res = await fetchWithRetry(url);
  if (!res.ok) return null;
  const text = await res.text();
  mkdirSync(CACHE_DIR, { recursive: true });
  writeFileSync(file, text);
  return JSON.parse(text) as T;
}

async function wiki<T>(params: Record<string, string>, lang = "en"): Promise<T> {
  const url = new URL(`https://${lang}.wikipedia.org/w/api.php`);
  for (const [key, value] of Object.entries({ format: "json", formatversion: "2", ...params })) {
    url.searchParams.set(key, value);
  }
  const data = await getJson<T>(url);
  if (!data) throw new Error(`Wikipedia no respondió bien: ${url}`);
  return data;
}

type Page = { title: string; text: string; lang: string };

async function wikitext(title: string, lang = "en"): Promise<Page | null> {
  const data = await wiki<{
    query?: { pages?: Array<{ title: string; missing?: boolean; revisions?: Array<{ slots: { main: { content: string } } }> }> };
  }>({ action: "query", prop: "revisions", rvprop: "content", rvslots: "main", redirects: "1", titles: title }, lang);
  const page = data.query?.pages?.[0];
  const text = page?.revisions?.[0]?.slots.main.content;
  return page && !page.missing && text ? { title: page.title, text, lang } : null;
}

/** Espacios de nombres donde buscar: artículos y, en es/pt, los "Anexo:" (ahí están muchas temporadas). */
const SEARCH_NAMESPACES: Record<string, string> = { en: "0", es: "0|104", pt: "0|102" };

async function search(query: string, lang = "en"): Promise<string[]> {
  const data = await wiki<{ query?: { search?: Array<{ title: string }> } }>({
    action: "query",
    list: "search",
    srsearch: query,
    srlimit: "10",
    srnamespace: SEARCH_NAMESPACES[lang] ?? "0",
  }, lang);
  return (data.query?.search ?? []).map((r) => r.title);
}

/** Título canónico (siguiendo redirecciones) y el ítem de Wikidata de cada artículo. */
async function resolveTitles(titles: string[], lang = "en"): Promise<Map<string, { title: string; qid: string | null } | null>> {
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
    }>({ action: "query", redirects: "1", prop: "pageprops", ppprop: "wikibase_item", titles: batch.join("|") }, lang);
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

/** Título del mismo artículo en otro idioma (interwiki). */
async function langlink(title: string, lang: string): Promise<string | null> {
  const data = await wiki<{ query?: { pages?: Array<{ langlinks?: Array<{ title: string }> }> } }>({
    action: "query",
    prop: "langlinks",
    lllang: lang,
    redirects: "1",
    titles: title,
  });
  return data.query?.pages?.[0]?.langlinks?.[0]?.title ?? null;
}

/** Título en Wikipedia en inglés de cada ítem de Wikidata (si tiene). */
async function englishTitles(qids: string[]): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  const unique = [...new Set(qids)];
  for (let i = 0; i < unique.length; i += 50) {
    const url = new URL("https://www.wikidata.org/w/api.php");
    for (const [key, value] of Object.entries({
      action: "wbgetentities",
      format: "json",
      props: "sitelinks",
      sitefilter: "enwiki",
      ids: unique.slice(i, i + 50).join("|"),
    })) {
      url.searchParams.set(key, value);
    }
    const data = await getJson<{ entities?: Record<string, { sitelinks?: { enwiki?: { title: string } } }> }>(url);
    if (!data) continue;
    for (const [qid, entity] of Object.entries(data.entities ?? {})) {
      const title = entity.sitelinks?.enwiki?.title;
      if (title) result.set(qid, title);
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
    const data = await getJson<{ results: { bindings: Array<{ item: { value: string }; time: { value: string } }> } }>(url);
    if (!data) {
      console.log("      (Wikidata no respondió: sigo sin esas fechas)");
      continue;
    }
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
// Artículo en inglés de cada club: fuentes/clubes-wikipedia.csv y, si no está ahí, el de
// docs/escudos-wikipedia.csv (solo los "en:"; los demás no tienen temporadas en inglés).
const clubArticles = new Map([
  ...parseCsv(readFileSync(path("docs/escudos-wikipedia.csv"), "utf8")).flatMap((r) =>
    r.wikipedia.startsWith("en:") ? [[r.club, r.wikipedia.slice(3)] as [string, string]] : [],
  ),
  ...parseCsv(readFileSync(path("data/jugadores/fuentes/clubes-wikipedia.csv"), "utf8")).map((r) => [r.club, r.wikipedia] as [string, string]),
]);
/**
 * Página elegida a mano para un título, cuando la automática falla: torneo,temporada,pagina.
 * La página puede llevar el idioma adelante ("es:Temporada 2018 del Club Atlético River Plate").
 */
const pageOverrides = new Map(
  existsSync(path("data/jugadores/fuentes/paginas.csv"))
    ? parseCsv(readFileSync(path("data/jugadores/fuentes/paginas.csv"), "utf8")).map((r) => [`${r.torneo}|${r.temporada}`, r.pagina])
    : [],
);

const csvFiles = readdirSync(path("data/jugadores/")).filter((f) => f.endsWith(".csv"));
const existingByFile = new Map(
  csvFiles.map((f) => [
    f,
    // Fechas inválidas que hayan quedado de corridas anteriores ("1928-00-00") se descartan.
    parsePlayersCsv(readFileSync(path(`data/jugadores/${f}`), "utf8"), f).map((r) =>
      r.nacimiento && !isValidDate(r.nacimiento) ? { ...r, nacimiento: "" } : r,
    ),
  ]),
);

// ---------------------------------------------------------------------------
// Buscar la página y el plantel de cada título

type Job = { tournament: string; season: string; champion: string };
type Outcome = Job & { page: string | null; lang: string; how: string; players: SquadPlayer[]; problem: string | null };

/** "es:Título" -> ["es", "Título"] · "Título" -> ["en", "Título"] */
function splitLang(value: string): [string, string] {
  const m = value.match(/^([a-z]{2}):(.+)$/);
  return m ? [m[1], m[2]] : ["en", value];
}

async function firstExisting(candidates: string[]): Promise<Page | null> {
  for (const candidate of candidates) {
    const [lang, title] = splitLang(candidate);
    const page = await wikitext(title, lang);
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
  if (!page) return { ...job, page: null, lang: "en", how, players: [], problem: "No encontré la página de planteles" };
  const players = extractNationalSquad(page.text, names);
  if (!players) {
    return { ...job, page: page.title, lang: page.lang, how, players: [], problem: `La página no tiene la sección ${names.join(" / ")}` };
  }
  return { ...job, page: page.title, lang: page.lang, how, players, problem: players.length < 11 ? "Menos de 11 jugadores" : null };
}

const clubTitleCache = new Map<string, string>();
const clubLocalTitles = new Map<string, string | null>();

/** Palabras del nombre del club que tienen que aparecer en el título de la temporada. */
const clubWords = (title: string) =>
  title
    .replace(/\([^)]*\)/g, "")
    .split(/[\s.]+/)
    .filter((w) => w.length > 3 && !/^(club|f\.?c|clube|sport|atlético|athletic|futebol|fútbol|football|regatas|esporte|sociedade|esportiva)$/i.test(w));

/** Temporada del club en Wikipedia en español o portugués ("Temporada 2018 del Club Atlético River Plate"). */
async function localSeasonPage(article: string, lang: string, labels: string[]): Promise<Page | null> {
  const key = `${lang}|${article}`;
  if (!clubLocalTitles.has(key)) clubLocalTitles.set(key, await langlink(article, lang));
  const local = clubLocalTitles.get(key);
  if (!local) return null;
  // "1999–2000" en inglés es "1999-2000" o "1999-00" en es/pt: alcanza con que esté el primer año.
  const firstYears = [...new Set(labels.map((l) => l.slice(0, 4)))];
  const words = clubWords(local);
  const hits = (await search(`intitle:temporada ${labels[0].slice(0, 4)} ${local}`, lang)).filter(
    (t) => /temporada/i.test(t) && firstYears.some((y) => t.includes(y)) && words.some((w) => t.includes(w)),
  );
  for (const title of hits.slice(0, 3)) {
    const page = await wikitext(title, lang);
    if (page && extractClubSquad(page.text).players.length) return page;
  }
  return null;
}

const normalize = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();

/** Titulares y suplentes del campeón en las finales ("1978 Copa Libertadores finals"). */
async function finalsLineups(job: Job, canonical: string, article: string): Promise<Outcome | null> {
  const names = [job.champion, displayNameFromTitle(canonical), displayNameFromTitle(article)].map(normalize);
  // team1/team2 con los destinos de los links: "[[Club Atlético Boca Juniors|Boca]]" -> "club atletico boca juniors boca".
  const isChampion = (team: string) => {
    const hay = normalize(team.replace(/\[\[([^\]|]+)\|?([^\]]*)\]\]/g, "$1 $2"));
    return names.some((n) => hay.includes(n));
  };
  for (const title of libertadoresFinalsPages(job.season)) {
    const page = await wikitext(title);
    if (!page) continue;
    const players = extractFinalLineups(page.text, isChampion);
    if (players?.length) {
      return { ...job, page: page.title, lang: "en", how: "jugadores de las finales", players, problem: null };
    }
  }
  return null;
}

async function clubSquad(job: Job): Promise<Outcome> {
  const club = clubByName.get(job.champion);
  const article = clubArticles.get(job.champion);
  if (!club || !article) {
    return {
      ...job,
      page: null,
      lang: "en",
      how: "",
      players: [],
      problem: `Falta ${job.champion} en data/jugadores/fuentes/clubes-wikipedia.csv`,
    };
  }
  const european = countries.find((c) => c.code === club.country_code)?.confederation === "UEFA";
  const labels = clubSeasonLabels(job.tournament, job.season, european);
  const override = pageOverrides.get(`${job.tournament}|${job.season}`);

  let canonical = clubTitleCache.get(article);
  if (!canonical) {
    canonical = (await resolveTitles([article])).get(article)?.title ?? article;
    clubTitleCache.set(article, canonical);
  }
  let how = override ? "elegida a mano" : "directa";
  let page: Page | null = null;
  if (override) page = await firstExisting([override]);
  else {
    // La primera temporada candidata que exista y tenga plantel; si ninguna tiene, la primera que exista.
    for (const label of labels) {
      for (const title of new Set([`${label} ${canonical} season`, `${label} ${article} season`])) {
        const candidate = await wikitext(title);
        // Una temporada vieja puede redirigir al artículo del club ("1944–45 FC Barcelona season" ->
        // "FC Barcelona"), que trae el plantel actual: solo vale si el título sigue siendo esa temporada.
        if (!candidate || !isSeasonOf(candidate.title, job.season)) continue;
        page ??= candidate;
        if (extractClubSquad(candidate.text).players.length) {
          page = candidate;
          break;
        }
      }
      if (page && extractClubSquad(page.text).players.length) break;
    }
  }
  if (!page && !override) {
    const words = clubWords(canonical);
    for (const label of labels) {
      const hits = (await search(`intitle:season "${label}" ${canonical}`)).filter(
        (t) => t.startsWith(`${label} `) && t.endsWith(" season") && words.some((w) => t.includes(w)),
      );
      if (hits[0]) {
        page = await wikitext(hits[0]);
        how = "búsqueda";
        break;
      }
    }
  }
  let squad = page ? extractClubSquad(page.text) : { players: [], from: null };
  // Sin plantel en inglés: la temporada del club en Wikipedia en español o portugués.
  if (!squad.players.length && !override) {
    for (const lang of ["es", "pt"]) {
      const local = await localSeasonPage(canonical, lang, labels);
      if (local) {
        page = local;
        squad = extractClubSquad(local.text);
        how = `búsqueda en ${lang}`;
        break;
      }
    }
  }
  // Libertadores sin plantel en ninguna Wikipedia: los jugadores de las finales (decidido).
  // También si lo que se encontró es claramente incompleto (menos de 11).
  if (squad.players.length < 11 && !override && job.tournament === "copa-libertadores") {
    const finals = await finalsLineups(job, canonical, article);
    if (finals && finals.players.length > squad.players.length) return finals;
  }
  if (!page) {
    return { ...job, page: null, lang: "en", how, players: [], problem: `No encontré "${labels[0]} ${canonical} season" (ni en es/pt)` };
  }
  const { players, from } = squad;
  if (from) how += ` · ${from}`;
  const problem =
    players.length === 0
      ? "La página no tiene un plantel que se pueda leer"
      : players.length < 15
        ? "Menos de 15 jugadores"
        : from === "tabla de estadísticas"
          ? "Plantel tomado de las estadísticas (revisar)"
          : null;
  return { ...job, page: page.title, lang: page.lang, how, players, problem };
}

// ---------------------------------------------------------------------------
// Armar las filas: un mismo jugador sale igual en todos los CSV

const pageUrl = (title: string, lang = "en") =>
  `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, "_"))}`;

type Article = { title: string | null; local: string; qid: string | null };

async function buildRows(outcomes: Outcome[], kind: "national" | "club"): Promise<PlayerCsvRow[]> {
  // Identidad ya conocida (otros CSV), por título canónico del artículo.
  // Primero los CSV que no escribe este script (p. ej. mundial.csv): mandan sobre los bajados.
  const generated = new Set(Object.values(GROUPS).map((g) => g.file));
  const files = [...existingByFile.keys()].sort((a, b) => Number(generated.has(a)) - Number(generated.has(b)));
  const known = new Map<string, PlayerCsvRow>();
  for (const file of files) {
    for (const r of existingByFile.get(file) ?? []) if (r.wikipedia && !known.has(r.wikipedia)) known.set(r.wikipedia, r);
  }

  const linksOf = (lang: string) =>
    outcomes.filter((o) => o.lang === lang).flatMap((o) => o.players.flatMap((p) => (p.link ? [p.link] : [])));
  const enLinks = linksOf("en");
  console.log(`   Resolviendo ${new Set(enLinks).size} artículos de jugadores...`);
  const resolved = await resolveTitles([...enLinks, ...known.keys()]);
  const knownByCanonical = new Map<string, PlayerCsvRow>();
  // Respaldo: mismo nombre y misma fecha de nacimiento (p. ej. "Xavi" pasó a ser una
  // desambiguación y el artículo ahora es "Xavi (footballer, born 1980)").
  const knownByNameBirth = new Map<string, PlayerCsvRow>();
  for (const row of known.values()) {
    const key = `${row.jugador}|${row.nacimiento}`;
    if (row.nacimiento && !knownByNameBirth.has(key)) knownByNameBirth.set(key, row);
  }
  for (const [title, row] of known) {
    const canonical = resolved.get(title)?.title ?? title;
    const primary = (row.nacimiento && knownByNameBirth.get(`${row.jugador}|${row.nacimiento}`)) || row;
    if (!knownByCanonical.has(canonical)) knownByCanonical.set(canonical, primary);
  }
  // Artículo de cada link, por idioma. Los de es/pt se llevan al artículo en inglés vía Wikidata.
  const articles = new Map<string, Article | null>();
  for (const link of enLinks) {
    const r = resolved.get(link);
    articles.set(`en|${link}`, r ? { title: r.title, local: r.title, qid: r.qid } : null);
  }
  for (const lang of ["es", "pt"]) {
    const links = linksOf(lang);
    if (!links.length) continue;
    console.log(`   Resolviendo ${new Set(links).size} artículos de jugadores en ${lang}...`);
    const local = await resolveTitles(links, lang);
    const english = await englishTitles([...local.values()].flatMap((r) => (r?.qid ? [r.qid] : [])));
    for (const link of links) {
      const r = local.get(link);
      articles.set(`${lang}|${link}`, r ? { title: (r.qid && english.get(r.qid)) || null, local: r.title, qid: r.qid } : null);
    }
  }
  const qids = [...new Set([...articles.values()].flatMap((a) => (a?.qid ? [a.qid] : [])))];
  console.log(`   Buscando ${qids.length} fechas de nacimiento en Wikidata...`);
  const births = await birthDates(qids);

  const identity = new Map<string, Pick<PlayerCsvRow, "jugador" | "wikipedia" | "nacimiento" | "pais">>();
  const rows: PlayerCsvRow[] = [];
  for (const o of outcomes) {
    if (!o.page) continue;
    const teamCode = kind === "national" ? countryByName.get(o.champion)?.code ?? "" : "";
    for (const p of o.players) {
      const article = p.link ? articles.get(`${o.lang}|${p.link}`) : null;
      const key = article?.title ? `wiki:${article.title}` : `name:${article ? displayNameFromTitle(article.local) : p.name}|${p.birth ?? ""}`;
      let id = identity.get(key);
      if (!id) {
        const name = article ? displayNameFromTitle(article.title ?? article.local) : p.name;
        const birth = (article?.qid ? births.get(article.qid) : undefined) ?? p.birth ?? "";
        const prior =
          (article?.title ? knownByCanonical.get(article.title) : undefined) ??
          (birth ? knownByNameBirth.get(`${name}|${birth}`) : undefined);
        const nat = kind === "national" ? teamCode : p.nat && countryCodes.has(p.nat) ? p.nat : "";
        id = prior
          ? { jugador: prior.jugador, wikipedia: prior.wikipedia, nacimiento: prior.nacimiento, pais: prior.pais || nat }
          : { jugador: name, wikipedia: article?.title ?? "", nacimiento: birth, pais: nat };
        identity.set(key, id);
      }
      rows.push({
        torneo: o.tournament,
        temporada: o.season,
        equipo: o.champion,
        ...id,
        fuente: `Wikipedia: ${pageUrl(o.page, o.lang)}`,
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
<td>${o.page ? `<a href="${pageUrl(o.page, o.lang)}">${esc(o.page)}</a> <small>${esc(o.how)}</small>` : "—"}</td>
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

const requested = process.argv
  .slice(2)
  .filter((a) => !a.startsWith("--"))
  .flatMap((a) => ALIASES[a] ?? [a]);
for (const name of requested) {
  if (!GROUPS[name]) throw new Error(`Grupo desconocido: ${name}. Opciones: ${[...Object.keys(GROUPS), ...Object.keys(ALIASES)].join(", ")}`);
}
const groups = requested.length ? requested : Object.keys(GROUPS).filter((g) => !/^(liga|copas)-/.test(g));
const report: Array<{ group: string; outcomes: Outcome[]; rows: PlayerCsvRow[] }> = [];

for (const group of groups) {
  const { file, tournaments, kind } = GROUPS[group];
  // Títulos que ya tienen plantel en otro CSV (p. ej. el Mundial 1930–2022 de mundial.csv) no se bajan.
  const covered = new Set(
    [...existingByFile.entries()].filter(([f]) => f !== file).flatMap(([, rows]) => rows.map((r) => `${r.torneo}|${r.temporada}`)),
  );
  const jobs: Job[] = tournaments.flatMap((tournament) => {
    const rows = champions.get(tournament);
    // Torneo sin campeones todavía (p. ej. uno nuevo que no se jugó): nada que bajar.
    if (!rows) return [];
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
      outcome = { ...job, page: null, lang: "en", how: "", players: [], problem: `Error: ${(error as Error).message}` };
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
  const kept = previous.filter((r) => failed.has(`${r.torneo}|${r.temporada}`) && plausibleSource(r.fuente, r.temporada));
  const rows = [...fresh, ...kept];
  writeFileSync(path(`data/jugadores/${file}`), toCsv(rows));
  existingByFile.set(file, rows);
  report.push({ group, outcomes, rows });
  console.log(`   ${rows.length} filas escritas en data/jugadores/${file}${kept.length ? ` (${kept.length} conservadas de antes)` : ""}`);
}

writeFileSync(path("squads-revision.html"), revisionHtml(report));

// Páginas que existen pero de las que no salió un plantel completo: se guarda su wikitext en
// squads-paginas/ (no se commitea) para poder mejorar la lectura sin acceso a Wikipedia.
const unreadable = report.flatMap((r) => r.outcomes).filter((o) => o.page && o.how !== "jugadores de las finales" && (o.players.length < 15 || o.how.includes("estadísticas")));
rmSync(path("squads-paginas/"), { recursive: true, force: true });
if (unreadable.length) {
  mkdirSync(path("squads-paginas/"), { recursive: true });
  for (const o of unreadable) {
    const page = await wikitext(o.page ?? "", o.lang);
    if (!page) continue;
    const name = `${o.tournament}__${o.season}__${o.lang}`.replace(/[^\p{L}\p{N}_.-]+/gu, "-");
    writeFileSync(path(`squads-paginas/${name}.txt`), `${o.lang}:${page.title}\n\n${page.text}`);
  }
  console.log(`\n${unreadable.length} páginas que no se pudieron leer bien quedaron en squads-paginas/ (para mandarle a Claude).`);
}
console.log("\nRevisá squads-revision.html y después corré: pnpm db:seed");

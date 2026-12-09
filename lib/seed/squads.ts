/**
 * Lectura de planteles desde el wikitexto de Wikipedia en inglés. Funciones
 * puras (sin I/O), cubiertas por tests; las usa scripts/download-squads.ts.
 *
 * - Selecciones: páginas "UEFA Euro 2024 squads", "1916 South American
 *   Championship squads"... Se toma la sección del campeón y sus plantillas
 *   {{nat fs g player}}.
 * - Clubes: páginas de temporada ("2023–24 Real Madrid CF season"). Se toman
 *   las plantillas {{Fs player}} fuera de las secciones de cedidos, juveniles,
 *   reservas y transferencias.
 */

export type Template = { name: string; params: Record<string, string>; positional: string[] };

export type SquadPlayer = {
  /** Nombre como figura en la página (texto del link o texto plano). */
  name: string;
  /** Artículo enlazado, si el jugador tiene uno. */
  link: string | null;
  /** AAAA-MM-DD, si la página la trae. */
  birth: string | null;
  /** Código de 3 letras del parámetro nat, si lo trae. */
  nat: string | null;
};

/** Índice justo después del "}}" o "]]" que cierra lo que abre en `start`. */
function closing(text: string, start: number, open: string, close: string): number {
  let depth = 0;
  for (let i = start; i < text.length; ) {
    if (text.startsWith("{{", i) || text.startsWith("[[", i)) {
      depth++;
      i += 2;
    } else if (text.startsWith("}}", i) || text.startsWith("]]", i)) {
      depth--;
      i += 2;
      if (depth === 0) return i;
    } else i++;
  }
  throw new Error(`${open}…${close} sin cerrar`);
}

/** Separa por "|" sin cortar dentro de plantillas o links anidados. */
function splitPipes(inner: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = "";
  for (let i = 0; i < inner.length; i++) {
    const two = inner.slice(i, i + 2);
    if (two === "{{" || two === "[[") {
      depth++;
      current += two;
      i++;
    } else if (two === "}}" || two === "]]") {
      depth--;
      current += two;
      i++;
    } else if (inner[i] === "|" && depth === 0) {
      parts.push(current);
      current = "";
    } else current += inner[i];
  }
  parts.push(current);
  return parts;
}

export function normalizeTemplateName(name: string): string {
  return name.replace(/_/g, " ").replace(/\s+/g, " ").trim().toLowerCase();
}

function parseTemplate(inner: string): Template {
  const [rawName, ...rest] = splitPipes(inner);
  const params: Record<string, string> = {};
  const positional: string[] = [];
  for (const part of rest) {
    const eq = part.indexOf("=");
    const key = eq > 0 ? part.slice(0, eq).trim() : "";
    // "name=[[A|B]]" es nombrado; "[[A=B]]" no (el "=" está adentro de un link).
    if (key && /^[\w\s-]+$/.test(key)) params[key.toLowerCase()] = part.slice(eq + 1).trim();
    else positional.push(part.trim());
  }
  return { name: normalizeTemplateName(rawName), params, positional };
}

/** Plantillas de primer nivel del texto, con su posición. */
export function findTemplates(text: string): Array<Template & { start: number }> {
  const found: Array<Template & { start: number }> = [];
  for (let i = 0; i < text.length; ) {
    if (text.startsWith("{{", i)) {
      let end: number;
      try {
        end = closing(text, i, "{{", "}}");
      } catch {
        break;
      }
      found.push({ ...parseTemplate(text.slice(i + 2, end - 2)), start: i });
      i = end;
    } else i++;
  }
  return found;
}

/** Saca comentarios y referencias, que pueden traer plantillas y "|" sueltos. */
export function stripNoise(wikitext: string): string {
  return wikitext
    .replace(/<!--[\s\S]*?-->/g, "")
    // <ref name="25/26Third"/> también es autocerrada: si no, la siguiente se "come" todo hasta un </ref>.
    .replace(/<ref\b[^>]*?\/>/gi, "")
    .replace(/<ref\b[^>]*>[\s\S]*?<\/ref>/gi, "");
}

/** "[[A|B]] y {{x}} <small>c</small>" -> "B y c" */
export function plainText(value: string): string {
  return value
    .replace(/\[\[([^\]|]*\|)?([^\]]*)\]\]/g, "$2")
    .replace(/\{\{[^{}]*\}\}/g, "")
    .replace(/<[^>]+>/g, "")
    .replace(/'{2,}/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export type Section = { level: number; title: string; path: string[]; start: number; end: number };

/** Secciones del wikitexto: título limpio, títulos de las secciones que la contienen y rango. */
export function sections(wikitext: string): Section[] {
  const heads = [...wikitext.matchAll(/^(={2,6})\s*(.+?)\s*\1\s*$/gm)].map((m) => ({
    level: m[1].length,
    title: plainText(m[2]),
    start: m.index ?? 0,
  }));
  const stack: Array<{ level: number; title: string }> = [];
  return heads.map((h, i) => {
    while (stack.length && stack[stack.length - 1].level >= h.level) stack.pop();
    stack.push(h);
    const next = heads.slice(i + 1).find((o) => o.level <= h.level);
    return { ...h, path: stack.map((s) => s.title), end: next ? next.start : wikitext.length };
  });
}

const PLAYER_TEMPLATE = /^(nat )?(fs|football squad)2? (g )?player$/;
const NAME_KEYS = ["name", "player", "nombre", "jugador", "nome", "jogador"];
const POSITION_KEYS = ["pos", "posición", "posicion", "posição", "posicao"];
const NAT_KEYS = ["nat", "nb", "nac", "nacionalidad", "nacionalidade", "país", "pais"];

/** {{Fs player}} y equivalentes; en es/pt, cualquier plantilla con nombre y posición. */
export function isPlayerTemplate(name: string, params: Record<string, string> = {}): boolean {
  const normalized = normalizeTemplateName(name);
  if (PLAYER_TEMPLATE.test(normalized)) return true;
  // {{fb si player |p=[[Iker Casillas]] |pos=GK ...}} ("Squad information" de Real Madrid y otros).
  if (normalized === "fb si player" && "p" in params) return true;
  return NAME_KEYS.some((k) => k in params) && POSITION_KEYS.some((k) => k in params);
}

/** "(footballer, born 1990)" fuera: "Marcelo (footballer, born 1988)" -> "Marcelo" */
export function displayNameFromTitle(title: string): string {
  return title.replace(/\s*\([^)]*\)\s*$/, "").trim();
}

/** Valor del parámetro name= de una plantilla de jugador. */
export function parseNameField(value: string): { name: string; link: string | null } {
  const link = value.match(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/);
  if (link && !/^(file|image|category):/i.test(link[1].trim())) {
    const target = link[1].split("#")[0].replace(/_/g, " ").trim();
    const display = plainText(link[2] ?? link[1]);
    return { name: display || displayNameFromTitle(target), link: target ? target[0].toUpperCase() + target.slice(1) : null };
  }
  const sortname = findTemplates(value).find((t) => t.name === "sortname" || t.name === "sort name");
  if (sortname) {
    const [first = "", last = "", target = ""] = sortname.positional.map(plainText);
    const name = `${first} ${last}`.trim();
    if (sortname.params.nolink) return { name, link: null };
    const dab = sortname.params.dab ? ` (${sortname.params.dab})` : "";
    return { name, link: target || `${name}${dab}` };
  }
  const name = plainText(value)
    .replace(/\((captain|c|vice-captain|vc)\)$/i, "")
    .trim();
  return { name, link: null };
}

const pad = (n: string) => n.padStart(2, "0");

/** "1997-06-11" es una fecha real (no "1928-00-00" ni "1990-02-30"). */
export function isValidDate(value: string): boolean {
  const m = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return false;
  const date = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return date.getUTCFullYear() === Number(m[1]) && date.getUTCMonth() === Number(m[2]) - 1 && date.getUTCDate() === Number(m[3]);
}

/** {{birth date and age2|2024|6|14|1997|6|11}} o {{birth date and age|1997|6|11}} -> "1997-06-11" */
export function parseBirthDate(value: string): string | null {
  for (const t of findTemplates(value)) {
    let parts: string[] | null = null;
    if (t.name === "birth date and age2") parts = t.positional.slice(3, 6);
    else if (/^(birth date and age|birth date|bda|dob)$/.test(t.name)) parts = t.positional.slice(0, 3);
    if (!parts || parts.length < 3) continue;
    const [y, m, d] = parts.map((p) => p.trim());
    if (/^\d{4}$/.test(y) && /^\d{1,2}$/.test(m) && /^\d{1,2}$/.test(d)) {
      const date = `${y}-${pad(m)}-${pad(d)}`;
      // {{birth date|1928|0|0}}: solo el año. Sin día y mes no sirve como fecha.
      if (isValidDate(date)) return date;
    }
  }
  return null;
}

function toPlayer(t: Template): SquadPlayer | null {
  const field = NAME_KEYS.map((k) => t.params[k]).find(Boolean) ?? t.params.p;
  if (!field) return null;
  const { name, link } = parseNameField(field);
  if (!name) return null;
  const nat = (NAT_KEYS.map((k) => t.params[k]).find(Boolean) ?? "").trim().toUpperCase();
  return { name, link, birth: parseBirthDate(t.params.age ?? ""), nat: /^[A-Z]{3}$/.test(nat) ? nat : null };
}

function dedupe(players: SquadPlayer[]): SquadPlayer[] {
  const seen = new Set<string>();
  return players.filter((p) => {
    const key = p.link ?? `name:${p.name}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * Plantel de una selección en una página de "squads": la primera sección
 * cuyo título es uno de los nombres dados ("Spain", "West Germany"...).
 */
export function extractNationalSquad(wikitext: string, headingNames: string[]): SquadPlayer[] | null {
  const text = stripNoise(wikitext);
  const wanted = new Set(headingNames.map((n) => n.toLowerCase()));
  const section = sections(text).find((s) =>
    wanted.has(s.title.replace(/ national (association )?football team$/i, "").toLowerCase()),
  );
  if (!section) return null;
  const players = findTemplates(text.slice(section.start, section.end))
    .filter((t) => isPlayerTemplate(t.name, t.params))
    .map(toPlayer)
    .filter((p): p is SquadPlayer => p !== null);
  return dedupe(players);
}

/** Secciones que no son el plantel de la temporada (en inglés, español y portugués). */
const NOT_SQUAD = new RegExp(
  "(^|[^\\p{L}])(" +
    [
      "loans?", "loaned", "out", "outgoing", "departures?", "left", "transfers?", "youth", "academy", "reserves?",
      "b team", "under-\\d+", "u-?\\d{2}", "juniors?", "retired", "trial",
      "cedidos", "cesiones", "préstamos?", "prestados", "altas", "bajas", "salidas", "entradas", "fichajes",
      "juveniles", "inferiores", "transferencias", "emprestados", "empréstimos?", "saídas", "chegadas",
      "contratações", "base", "juniores", "transferências", "dispensados",
    ].join("|") +
    ")(?![\\p{L}])",
  "iu",
);

/** Secciones con el plantel en forma de tabla. */
const SQUAD_SECTION = /(^|[^\p{L}])(squad|players|first[- ]team|roster|plantel|plantilla|elenco|jugadores|jogadores)(?![\p{L}])/iu;
/** Subsecciones de "Players" que no son jugadores. */
const NOT_PLAYERS_SECTION =
  /(^|[^\p{L}])(staff|coach\w*|technical|management|board|kits?|captains?|awards?|cuerpo técnico|comisión técnica|uniformes?|dirigentes|comissão técnica|equipamentos?)(?![\p{L}])/iu;
/** Secciones de estadísticas: todos los que jugaron la temporada. */
const STATS_SECTION = /(^|[^\p{L}])(statistics|appearances|stats|player details|estadísticas|estatísticas)(?![\p{L}])/iu;

const FLAG_TEMPLATE = /^(flagicon|flag icon|flagdeco|flagathlete|fb|fbicon|flagcountry|flag|bandera|bandera2|banderas|bandeira|band)$/;
/** Links que no son el jugador: posiciones, países, capitán. */
const NOT_PLAYER_LINK =
  /^(file|image|category|archivo|imagen|categoría|ficheiro|imagem|categoria):|\(association football\)$|\(fútbol\)$|\(futebol\)$|^(goalkeeper|defender|midfielder|forward|striker|winger|captain|guardameta|portero|arquero|defensa|centrocampista|mediocampista|delantero|goleiro|zagueiro|lateral|volante|meio-campista|atacante|capitán|capitão)\b|national (football|under-\d+ football) team|selección|seleção|^[A-Z]{2,3}$/i;

type TablePlayers = { players: SquadPlayer[]; tables: number };

/** Filas de título del cuerpo técnico dentro de una tabla ("Manager:"): lo que sigue no son jugadores. */
const STAFF_ROW = /(^|[^\p{L}])(manager|head coach|coach|entrenador|director técnico|técnico|treinador)(?![\p{L}])/iu;

/** Separa por `sep` ("||" o "!!") sin cortar dentro de links o plantillas. */
function splitTop(text: string, seps: string[]): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = "";
  for (let i = 0; i < text.length; i++) {
    const two = text.slice(i, i + 2);
    if (two === "{{" || two === "[[") depth++;
    else if (two === "}}" || two === "]]") depth--;
    if (depth === 0 && seps.includes(two)) {
      parts.push(current);
      current = "";
      i++;
      continue;
    }
    current += text[i];
  }
  parts.push(current);
  return parts;
}

/** Celdas de una fila de wikitable, sin los atributos (`style="..." | texto` -> `texto`). */
export function tableCells(row: string): { cells: string[]; header: boolean } {
  const lines = row.split("\n").filter((l) => /^[|!]/.test(l) && !/^\|[-}+]/.test(l));
  const header = lines.length > 0 && lines.every((l) => l.startsWith("!"));
  // "||1||{{flagicon|NED}}||[[Kenneth Vermeer]]": una fila en una línea que empieza con "||" no tiene
  // una celda vacía adelante. En cambio "|| GK" (una celda por línea) sí es una celda vacía y después GK.
  const inline = (line: string) => /^(\|\||!!)/.test(line) && splitTop(line.slice(2), ["||", "!!"]).length > 1;
  const cells = lines.flatMap((line) =>
    splitTop(inline(line) ? line.slice(1) : line, ["||", "!!"]).map((cell, i) => {
      if (i === 0) cell = cell.slice(1);
      const parts = splitPipes(cell);
      return (parts.length > 1 && /=/.test(parts[0]) && !/\[\[|\{\{/.test(parts[0]) ? parts.slice(1).join("|") : cell).trim();
    }),
  );
  return { cells, header };
}

const NAME_HEADER = /^(name|player|players|nombre|jugador|jugadores|nome|jogador|jogadores)\b/i;

function playerFromCell(cell: string): { name: string; link: string | null } | null {
  for (const m of cell.matchAll(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]|\{\{\s*sort ?name\s*\|/gi)) {
    if (m[0].startsWith("{{")) {
      const end = cell.indexOf("}}", m.index);
      return parseNameField(cell.slice(m.index, end + 2));
    }
    if (NOT_PLAYER_LINK.test(m[1].trim())) continue;
    return parseNameField(m[0]);
  }
  return null;
}

/**
 * Jugadores de las tablas (wikitable) de un fragmento de wikitexto.
 * Si la tabla tiene una columna "Name"/"Player"/"Nombre"/"Jogador", el jugador sale
 * de esa columna. Si no, una fila es de un jugador si tiene una bandera
 * ({{flagicon|ESP}}) o una posición (GK, DF, MF, FW), y el jugador es el primer
 * link después de eso que no sea una posición ni un país.
 */
export function extractTablePlayers(text: string): TablePlayers {
  const players: SquadPlayer[] = [];
  const tables = text.match(/\{\|[\s\S]*?\n\|\}/g) ?? [];
  for (const table of tables) {
    let nameCol = -1;
    let headerWidth = 0;
    let skipping = false;
    for (const row of table.split(/\n\|-[^\n]*/)) {
      const { cells, header } = tableCells(row);
      // Una fila de título a lo ancho ("Out on loan", "Cedidos") corta hasta el próximo título.
      if (cells.length === 1 && (header || /colspan/i.test(row))) {
        skipping = NOT_SQUAD.test(plainText(cells[0])) || STAFF_ROW.test(plainText(cells[0]));
        continue;
      }
      if (skipping) continue;
      // Encabezado escrito con "|" en vez de "!" ("| No. || Player || Nat. ..."): una fila sin links con una celda "Player".
      const plainHeader =
        !header && nameCol < 0 && !/\[\[/.test(row) && cells.some((c) => /^(name|player|nombre|jugador|nome|jogador)$/i.test(plainText(c)));
      if (header || plainHeader) {
        const col = cells.findIndex((c) => NAME_HEADER.test(plainText(c)));
        if (col >= 0 && nameCol < 0) {
          nameCol = col;
          headerWidth = cells.length;
        }
        continue;
      }
      const flag = findTemplates(row).find(
        (t) => FLAG_TEMPLATE.test(t.name) && /^[A-Za-z]{3}$/.test(t.positional[0]?.trim() ?? ""),
      );
      const nat = flag?.positional[0].trim().toUpperCase() ?? null;

      if (nameCol >= 0) {
        // Filas de título que ocupan toda la tabla ("Out on loan") tienen una sola celda.
        if (cells.length < Math.min(3, headerWidth) || cells.length <= nameCol) continue;
        const found = playerFromCell(cells[nameCol]);
        if (found?.name) players.push({ ...found, birth: null, nat });
        continue;
      }

      let anchor = flag ? flag.start + 2 : -1;
      if (!flag) {
        const position = row.match(
          /(^|\|)\s*(GK|DF|MF|FW|POR|DEF|MED|DEL|GOL|ZAG|LAT|VOL|MEI|ATA)\s*(?=\||\n|$)|\[\[(goalkeeper|defender|midfielder|forward)[^\]]*\]\]/im,
        );
        if (!position) continue;
        anchor = (position.index ?? 0) + position[0].length;
      }
      const found = playerFromCell(row.slice(anchor));
      if (found?.name) players.push({ ...found, birth: null, nat });
    }
  }
  return { players, tables: tables.length };
}

function inSections(text: string, secs: Section[], test: (s: Section) => boolean): string {
  // Solo las secciones hoja que cumplen: así una sección padre no arrastra a sus hijas excluidas.
  return secs
    .filter(test)
    .map((s) => {
      const child = secs.find((o) => o.start > s.start && o.start < s.end);
      return text.slice(s.start, child ? child.start : s.end);
    })
    .join("\n");
}

export type ClubSquad = {
  players: SquadPlayer[];
  from: "plantilla" | "tabla del plantel" | "lista del plantel" | "tabla de estadísticas" | null;
};

const LIST_LABEL = /'''\s*([^'\n]+?)\s*:?\s*'''\s*:?/g;
const POSITION_LABEL =
  /^(goalkeepers?|defenders?|midfielders?|forwards?|attackers?|strikers?|on the roster|porteros?|arqueros?|defensas?|defensores|mediocampistas|centrocampistas|delanteros|goleiros?|zagueiros|laterais|meio-campistas|atacantes)\b/i;

/**
 * Plantel escrito como lista, no como tabla:
 * - viñetas: "* {{flagicon|GER}} [[Oliver Kahn]]";
 * - texto con rótulos: "'''Defenders:''' [[Ditmar Jakobs]] (33 / 4); [[Manfred Kaltz]] (32 / 9)...".
 * Los rótulos que no son posiciones ("Manager:") cortan la lista.
 */
export function extractListPlayers(text: string): SquadPlayer[] {
  const players: SquadPlayer[] = [];
  let staff = false;
  for (const line of text.split("\n")) {
    // Rótulo suelto ("'''Entrenador'''", ";Coach"): las viñetas que siguen son de cuerpo técnico o no.
    const label = line.match(/^\s*(?:'{3}([^']+?)'{3}|;\s*(.+?))\s*:?\s*$/);
    if (label) staff = STAFF_ROW.test(label[1] ?? label[2]);
    if (staff || !/^\s*[*#]/.test(line) || STAFF_ROW.test(line)) continue;
    const found = playerFromCell(line);
    const flag = findTemplates(line).find((t) => FLAG_TEMPLATE.test(t.name) && /^[A-Za-z]{3}$/.test(t.positional[0]?.trim() ?? ""));
    if (found?.name) players.push({ ...found, birth: null, nat: flag?.positional[0].trim().toUpperCase() ?? null });
  }
  if (players.length) return players;
  const labels = [...text.matchAll(LIST_LABEL)];
  labels.forEach((label, i) => {
    if (!POSITION_LABEL.test(plainText(label[1]))) return;
    const segment = text.slice((label.index ?? 0) + label[0].length, labels[i + 1]?.index ?? text.length);
    for (const m of segment.matchAll(/\[\[([^\]|]+)(?:\|[^\]]+)?\]\]/g)) {
      if (NOT_PLAYER_LINK.test(m[1].trim())) continue;
      const found = parseNameField(m[0]);
      if (found.name) players.push({ ...found, birth: null, nat: null });
    }
  });
  return players;
}

/**
 * Plantel de un club en una página de temporada, en este orden:
 * 1. plantillas {{Fs player}} fuera de cedidos, juveniles y transferencias;
 * 2. la tabla de la sección del plantel ("Squad", "First-team squad"...);
 * 3. la tabla de estadísticas ("Appearances", "Squad statistics"): todos los que jugaron.
 */
export function extractClubSquad(wikitext: string): ClubSquad {
  const text = stripNoise(wikitext);
  const secs = sections(text);
  const fromTemplates = dedupe(
    findTemplates(text)
      .filter((t) => isPlayerTemplate(t.name, t.params))
      .filter((t) => {
        const section = secs.filter((s) => s.start <= t.start && t.start < s.end).at(-1);
        return !section || !section.path.some((title) => NOT_SQUAD.test(title));
      })
      .map(toPlayer)
      .filter((p): p is SquadPlayer => p !== null),
  );
  if (fromTemplates.length) return { players: fromTemplates, from: "plantilla" };

  // La sección del plantel o una subsección suya ("Squad > Goalkeepers", "First-team squad > 2007-2008 Season"),
  // menos las de cuerpo técnico, camisetas y demás ("Players > Coaching staff").
  const squadText = inSections(
    text,
    secs,
    (s) =>
      s.path.some((t) => SQUAD_SECTION.test(t)) &&
      !s.path.some((t) => STATS_SECTION.test(t) || NOT_SQUAD.test(t)) &&
      (SQUAD_SECTION.test(s.title) || !NOT_PLAYERS_SECTION.test(s.title)),
  );
  // Tabla o lista: la que traiga más jugadores (hay listas con viñetas dentro de una tabla de diseño).
  const fromSquad = dedupe(extractTablePlayers(squadText).players);
  const fromList = dedupe(extractListPlayers(squadText));
  const squad: ClubSquad =
    fromList.length > fromSquad.length
      ? { players: fromList, from: "lista del plantel" }
      : { players: fromSquad, from: fromSquad.length ? "tabla del plantel" : null };
  if (squad.players.length >= 11) return squad;

  // Plantel ausente o a medias (una tabla de cedidos sin título, por ejemplo): las estadísticas, si traen más.
  const statsText = inSections(text, secs, (s) => s.path.some((t) => STATS_SECTION.test(t)) && !NOT_SQUAD.test(s.title));
  const fromStats = dedupe(extractTablePlayers(statsText).players);
  return fromStats.length > squad.players.length ? { players: fromStats, from: "tabla de estadísticas" } : squad;
}

// ---------------------------------------------------------------------------
// Qué página buscar para cada título

/** Nombre del país en los títulos de sección de Wikipedia en inglés. */
const ENGLISH_TEAM_NAMES: Record<string, string[]> = {
  Alemania: ["Germany", "West Germany"],
  Argentina: ["Argentina"],
  Bolivia: ["Bolivia"],
  Brasil: ["Brazil"],
  Checoslovaquia: ["Czechoslovakia"],
  Chile: ["Chile"],
  Colombia: ["Colombia"],
  Dinamarca: ["Denmark"],
  España: ["Spain"],
  Francia: ["France"],
  Grecia: ["Greece"],
  Inglaterra: ["England"],
  Italia: ["Italy"],
  Paraguay: ["Paraguay"],
  "Países Bajos": ["Netherlands"],
  Perú: ["Peru"],
  Portugal: ["Portugal"],
  URSS: ["Soviet Union", "USSR"],
  Uruguay: ["Uruguay"],
};

export function englishTeamNames(country: string): string[] {
  const names = ENGLISH_TEAM_NAMES[country];
  if (!names) throw new Error(`Falta el nombre en inglés de ${country} en lib/seed/squads.ts`);
  return names;
}

const yearOf = (season: string) => {
  const year = season.match(/\d{4}/)?.[0];
  if (!year) throw new Error(`Temporada sin año: ${season}`);
  return Number(year);
};

/** Páginas candidatas (en orden) con el plantel de un título de selecciones. */
export function nationalSquadPages(tournamentSlug: string, season: string): string[] {
  const year = yearOf(season);
  switch (tournamentSlug) {
    case "copa-mundial-de-la-fifa":
      return [`${year} FIFA World Cup squads`];
    case "eurocopa":
      return [`UEFA Euro ${year} squads`, `${year} European Nations' Cup squads`, `${year} UEFA European Championship squads`];
    case "copa-america": {
      if (year === 2016) return ["Copa América Centenario squads"];
      const host = season.match(/\(([^)]+)\)/)?.[1];
      if (host) {
        const english = host === "Ecuador" ? "Ecuador" : "Argentina";
        return [`${year} South American Championship (${english}) squads`, `${year} South American Championship squads`];
      }
      return [`${year} Copa América squads`, `${year} South American Championship squads`];
    }
    default:
      throw new Error(`No sé dónde están los planteles de ${tournamentSlug}`);
  }
}

/** "1955-56" -> "1955–56" · "1999-00" -> "1999–2000" · "1960" -> "1960" */
export function wikipediaSeasonLabel(season: string): string {
  const m = season.match(/^(\d{4})-(\d{2}|\d{4})$/);
  if (!m) return season;
  const start = Number(m[1]);
  const end = m[2].length === 4 ? Number(m[2]) : Math.floor(start / 100) * 100 + Number(m[2]) + (Number(m[2]) < start % 100 ? 100 : 0);
  return Math.floor(start / 100) === Math.floor(end / 100) ? `${start}–${String(end).slice(2)}` : `${start}–${end}`;
}

const europeanSeason = (startYear: number) => wikipediaSeasonLabel(`${startYear}-${String((startYear + 1) % 100).padStart(2, "0")}`);

/** Ligas de los 9 países: el plantel campeón es el de la temporada del club. */
export const LEAGUE_TOURNAMENTS = {
  argentina: ["primera-division-campeonatos-historicos-arg", "torneo-apertura-arg", "torneo-clausura-arg", "campeon-de-liga-arg"],
  brasil: ["campeonato-brasileno-serie-a-bra"],
  espana: ["laliga-esp"],
  italia: ["serie-a-ita"],
  inglaterra: ["premier-league-eng"],
  francia: ["ligue-1-fra"],
  alemania: ["bundesliga-ger"],
  "paises-bajos": ["eredivisie-ned"],
  portugal: ["primeira-liga-por"],
} as const;

/** Copas y supercopas de clubes: también la temporada del club. Un CSV por país, más las internacionales. */
export const CUP_TOURNAMENTS = {
  argentina: [
    "copa-argentina-arg",
    "trofeo-de-campeones-arg",
    "supercopa-argentina-arg",
    "supercopa-internacional-arg",
    "recopa-de-campeones-arg",
    "copa-de-la-liga-profesional-arg",
  ],
  brasil: ["copa-de-brasil-bra", "supercopa-de-brasil-bra"],
  espana: ["copa-del-rey-esp", "supercopa-de-espana-esp", "copa-de-la-liga-esp"],
  italia: ["copa-italia-ita", "supercopa-de-italia-ita"],
  inglaterra: ["fa-cup-eng", "copa-de-la-liga-eng", "community-shield-eng"],
  francia: ["copa-de-francia-fra", "trofeo-de-campeones-fra", "copa-de-la-liga-de-francia-fra"],
  alemania: ["copa-de-alemania-ger", "supercopa-de-alemania-ger", "copa-de-la-liga-de-alemania-ger"],
  "paises-bajos": ["copa-de-los-paises-bajos-ned", "supercopa-de-los-paises-bajos-ned"],
  portugal: ["copa-de-portugal-por", "copa-de-la-liga-por", "supercopa-de-portugal-por"],
  internacionales: [
    "uefa-europa-league",
    "uefa-conference-league",
    "supercopa-de-la-uefa",
    "recopa-de-europa",
    "copa-de-ferias",
    "copa-intertoto",
    "copa-intercontinental",
    "copa-intercontinental-de-la-fifa",
    "copa-sudamericana",
    "recopa-sudamericana",
    "supercopa-sudamericana",
    "copa-conmebol",
    "copa-mercosur",
    "copa-merconorte",
    "copa-interamericana",
    "copa-master-de-supercopa",
    "copa-de-oro",
    "copa-master-de-conmebol",
  ],
} as const;

const SEASON_TOURNAMENTS: ReadonlySet<string> = new Set([
  ...Object.values(LEAGUE_TOURNAMENTS).flat(),
  ...Object.values(CUP_TOURNAMENTS).flat(),
]);

/**
 * Títulos europeos de un solo año que se juegan al arrancar la temporada (agosto) o en
 * diciembre: cuentan para la temporada que empieza ese año ("Supercopa de Europa 2014" -> 2014–15).
 */
const SEASON_OPENERS: ReadonlySet<string> = new Set([
  "supercopa-de-la-uefa",
  "community-shield-eng",
  "supercopa-de-alemania-ger",
  "copa-de-la-liga-de-alemania-ger",
  "supercopa-de-portugal-por",
  "supercopa-de-los-paises-bajos-ned",
  "trofeo-de-campeones-fra",
  "supercopa-de-espana-esp",
  "supercopa-de-italia-ita",
  "copa-intercontinental",
  "copa-intercontinental-de-la-fifa",
  "copa-intertoto",
]);

/** Temporada de la liga o copa como la nombra Wikipedia, en orden de preferencia. */
function leagueSeasonLabels(season: string, european: boolean, opener = false): string[] {
  const range = season.match(/^(\d{4})-(\d{2}|\d{4})$/);
  if (range) {
    // Copa de Ferias "1955-58": el plantel de la temporada en que se ganó la final.
    const end = range[2].length === 4 ? Number(range[2]) : Math.floor(Number(range[1]) / 100) * 100 + Number(range[2]);
    return end - Number(range[1]) > 1 ? [europeanSeason(end - 1)] : [wikipediaSeasonLabel(season)];
  }
  const superfinal = season.match(/(\d{4}-\d{2})$/);
  if (superfinal) return [wikipediaSeasonLabel(superfinal[1])];
  const year = yearOf(season);
  if (european && opener) return [europeanSeason(year), String(year)];
  // Ligas y copas europeas de un solo año (Italia 1898, Copa del Rey 1903...): terminaban ese año.
  if (european) return [europeanSeason(year - 1), String(year)];
  // Argentina 1991-2014: el Apertura/Inicial abría la temporada y el Clausura/Final la cerraba.
  if (/^(Apertura|Inicial)\b/.test(season)) return [europeanSeason(year), String(year)];
  if (/^(Clausura|Final)\b/.test(season)) return [europeanSeason(year - 1), String(year)];
  return [String(year), europeanSeason(year - 1), europeanSeason(year)];
}

/**
 * Temporadas del club (como las nombra Wikipedia), en orden de preferencia, en las que ganó el título.
 * - Europeos: una sola. Champions: la misma temporada. Mundial de Clubes de 7 equipos
 *   (diciembre, o febrero del año siguiente): la que arranca ese año. De 32 equipos
 *   (junio-julio): la que termina ese año.
 * - Sudamericanos: el año, pero hubo épocas de temporadas de dos años (Argentina
 *   1999–2000...), así que también la que termina y la que empieza ese año.
 * - Ligas, copas y supercopas: ver leagueSeasonLabels.
 */
export function clubSeasonLabels(tournamentSlug: string, season: string, european: boolean): string[] {
  if (tournamentSlug === "uefa-champions-league") return [wikipediaSeasonLabel(season)];
  if (SEASON_TOURNAMENTS.has(tournamentSlug)) return leagueSeasonLabels(season, european, SEASON_OPENERS.has(tournamentSlug));
  const year = yearOf(season);
  if (!european) return [String(year), europeanSeason(year - 1), europeanSeason(year)];
  if (tournamentSlug === "copa-mundial-de-clubes-de-la-fifa-formato-de-7-equipos") return [europeanSeason(year)];
  if (tournamentSlug === "copa-mundial-de-clubes-de-la-fifa-32-equipos") return [europeanSeason(year - 1)];
  throw new Error(`No sé qué temporada de club corresponde a ${tournamentSlug}`);
}

export const NATIONAL_SQUAD_TOURNAMENTS = ["copa-mundial-de-la-fifa", "eurocopa", "copa-america"] as const;
export const CLUB_SQUAD_TOURNAMENTS = [
  "uefa-champions-league",
  "copa-libertadores",
  "copa-mundial-de-clubes-de-la-fifa-formato-de-7-equipos",
  "copa-mundial-de-clubes-de-la-fifa-32-equipos",
] as const;

// ---------------------------------------------------------------------------
// Jugadores de las finales (cuando no hay plantel de la temporada)

/** Tablas que no tienen otras tablas adentro (las de las formaciones están anidadas). */
export function innerTables(text: string): Array<{ start: number; text: string }> {
  const result: Array<{ start: number; text: string }> = [];
  const stack: Array<{ start: number; nested: boolean }> = [];
  const re = /^[ \t]*(\{\||\|\})/gm;
  for (const m of text.matchAll(re)) {
    if (m[1] === "{|") {
      if (stack.length) stack[stack.length - 1].nested = true;
      stack.push({ start: m.index ?? 0, nested: false });
    } else {
      const open = stack.pop();
      if (open && !open.nested) result.push({ start: open.start, text: text.slice(open.start, (m.index ?? 0) + m[0].length) });
    }
  }
  return result;
}

const MATCH_BOX = /^football ?box( collapsible)?$/;
const LINEUP_ROW = /(^|\n)\|\s*(GK|DF|MF|FW)\s*\|/;

/**
 * Jugadores del campeón en las formaciones de las finales: en cada partido
 * ({{football box}}), la primera tabla de formación es la del local (team1) y la
 * segunda la del visitante (team2). Se juntan todos los partidos. `isChampion`
 * dice si el texto de team1/team2 es el campeón. Devuelve null si la página no
 * tiene formaciones que se puedan leer.
 */
export function extractFinalLineups(wikitext: string, isChampion: (team: string) => boolean): SquadPlayer[] | null {
  const text = stripNoise(wikitext);
  const boxes = findTemplates(text).filter((t) => MATCH_BOX.test(t.name) && t.params.team1 && t.params.team2);
  if (!boxes.length) return null;
  const players: SquadPlayer[] = [];
  let found = false;
  boxes.forEach((box, i) => {
    const side = isChampion(box.params.team1) ? 0 : isChampion(box.params.team2) ? 1 : -1;
    if (side < 0) return;
    const end = boxes[i + 1]?.start ?? text.length;
    const lineups = innerTables(text.slice(box.start, end)).filter((t) => LINEUP_ROW.test(t.text));
    const table = lineups[side];
    if (!table) return;
    found = true;
    players.push(...extractTablePlayers(table.text).players);
  });
  return found ? dedupe(players) : null;
}

/** Páginas candidatas con las finales de la Libertadores de un año. */
export function libertadoresFinalsPages(season: string): string[] {
  const year = yearOf(season);
  return [
    `${year} Copa Libertadores finals`,
    `${year} Copa Libertadores Finals`,
    `${year} Copa Libertadores final`,
    `${year} Copa Libertadores Final`,
    `${year} Copa Libertadores`,
  ];
}

/** El título de una página es de esa temporada: tiene un año a lo sumo a uno de distancia. */
export function isSeasonOf(title: string, season: string): boolean {
  const years = [...title.matchAll(/(?<!\d)(1[89]\d\d|20\d\d)(?!\d)/g)].map((m) => Number(m[1]));
  const seasonYears = [...season.matchAll(/\d{4}/g)].map((m) => Number(m[0]));
  return years.some((y) => seasonYears.some((s) => Math.abs(y - s) <= 1));
}

/**
 * Una fila de plantel ya guardada se puede conservar: su fuente es una página de esa temporada
 * (o no es Wikipedia). Descarta las que salieron del artículo de un club ("FC Barcelona") porque
 * la temporada vieja redirigía ahí y traía el plantel actual.
 */
export function plausibleSource(fuente: string, season: string): boolean {
  const page = fuente.match(/wikipedia\.org\/wiki\/(\S+)/)?.[1];
  if (!page) return true;
  const title = decodeURIComponent(page).replace(/_/g, " ");
  // "Copa América Centenario squads" no tiene año pero es la lista del torneo.
  return / squads$/.test(title) || isSeasonOf(title, season);
}

/**
 * Genera los seeds a partir de los .md de docs/:
 * - supabase/seed/02_torneos.sql desde docs/torneos.md (+ docs/descripciones.md y docs/orden.md)
 * - supabase/seed/03_campeones.sql desde docs/paises.md, docs/clubes.md, docs/campeones/*.md y public/crests/
 * - supabase/seed/04*_jugadores_*.sql desde data/jugadores/*.csv (en partes: la API no acepta archivos grandes)
 * Uso: pnpm db:seed:generate
 */
import { readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  buildChampionsData,
  buildChampionsSeedSql,
  parseChampionsMarkdown,
  parseClubsMarkdown,
  parseCountriesMarkdown,
  resolveChampionTeam,
} from "../lib/seed/champions.ts";
import { applyDescriptions, parseDescriptionsMarkdown } from "../lib/seed/descriptions.ts";
import { applyOrder, parseOrderMarkdown } from "../lib/seed/order.ts";
import { buildPlayersData, buildPlayersSeedFiles, parsePlayersCsv } from "../lib/seed/players.ts";
import { buildTournamentSeedSql, parseTournamentsMarkdown } from "../lib/seed/tournaments.ts";

const root = new URL("../", import.meta.url);
const path = (relative: string) => fileURLToPath(new URL(relative, root));

const tournaments = applyOrder(
  applyDescriptions(
    parseTournamentsMarkdown(readFileSync(path("docs/torneos.md"), "utf8")),
    parseDescriptionsMarkdown(readFileSync(path("docs/descripciones.md"), "utf8")),
  ),
  parseOrderMarkdown(readFileSync(path("docs/orden.md"), "utf8")),
);
writeFileSync(path("supabase/seed/02_torneos.sql"), buildTournamentSeedSql(tournaments));
console.log(`${tournaments.length} torneos escritos en supabase/seed/02_torneos.sql`);

const countries = parseCountriesMarkdown(readFileSync(path("docs/paises.md"), "utf8"));
const clubs = parseClubsMarkdown(readFileSync(path("docs/clubes.md"), "utf8"), countries);
const champions = readdirSync(path("docs/campeones/"))
  .filter((file) => file.endsWith(".md"))
  .sort()
  .flatMap((file) => parseChampionsMarkdown(readFileSync(path(`docs/campeones/${file}`), "utf8")));
const data = buildChampionsData(countries, clubs, tournaments, champions);
const crestSlugs = readdirSync(path("public/crests/"))
  .filter((file) => file.endsWith(".png"))
  .map((file) => file.slice(0, -".png".length))
  .sort();
writeFileSync(path("supabase/seed/03_campeones.sql"), buildChampionsSeedSql(countries, data, crestSlugs));
console.log(
  `${countries.length} países, ${data.teams.length} equipos y ${data.editions.length} ediciones ` +
    `(${data.tournamentSlugs.length} torneos) y ${crestSlugs.length} escudos escritos en supabase/seed/03_campeones.sql`,
);

const countryByName = new Map(countries.map((c) => [c.name, c]));
const clubByName = new Map(clubs.map((c) => [c.name, c]));
const tournamentBySlug = new Map(tournaments.map((t) => [t.slug, t]));
const playerRows = readdirSync(path("data/jugadores/"))
  .filter((file) => file.endsWith(".csv"))
  .sort()
  .flatMap((file) => parsePlayersCsv(readFileSync(path(`data/jugadores/${file}`), "utf8"), file));
const players = buildPlayersData(playerRows, {
  countries,
  editions: data.editions,
  teamSlug: (slug, name) => {
    const tournament = tournamentBySlug.get(slug);
    if (!tournament) throw new Error(`Torneo desconocido en data/jugadores: ${slug}`);
    return resolveChampionTeam(name, tournament, countryByName, clubByName).slug;
  },
});
// Los archivos de jugadores cambian de cantidad entre corridas: se borran los viejos.
for (const file of readdirSync(path("supabase/seed/"))) {
  if (/^04.*\.sql$/.test(file)) rmSync(path(`supabase/seed/${file}`));
}
const playerFiles = buildPlayersSeedFiles(players);
for (const { name, sql } of playerFiles) writeFileSync(path(`supabase/seed/${name}`), sql);
console.log(
  `${players.players.length} jugadores y ${players.entries.length} títulos de jugador ` +
    `(${players.tournamentSlugs.length} torneos) escritos en ${playerFiles.length} archivos supabase/seed/04*_jugadores_*.sql`,
);

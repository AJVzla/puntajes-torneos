/**
 * Genera los seeds a partir de los .md de docs/:
 * - supabase/seed/02_torneos.sql desde docs/torneos.md (+ docs/descripciones.md)
 * - supabase/seed/03_campeones.sql desde docs/paises.md, docs/clubes.md y docs/campeones/*.md
 * Uso: pnpm db:seed:generate
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  buildChampionsData,
  buildChampionsSeedSql,
  parseChampionsMarkdown,
  parseClubsMarkdown,
  parseCountriesMarkdown,
} from "../lib/seed/champions.ts";
import { applyDescriptions, parseDescriptionsMarkdown } from "../lib/seed/descriptions.ts";
import { buildTournamentSeedSql, parseTournamentsMarkdown } from "../lib/seed/tournaments.ts";

const root = new URL("../", import.meta.url);
const path = (relative: string) => fileURLToPath(new URL(relative, root));

const tournaments = applyDescriptions(
  parseTournamentsMarkdown(readFileSync(path("docs/torneos.md"), "utf8")),
  parseDescriptionsMarkdown(readFileSync(path("docs/descripciones.md"), "utf8")),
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
writeFileSync(path("supabase/seed/03_campeones.sql"), buildChampionsSeedSql(countries, data));
console.log(
  `${countries.length} países, ${data.teams.length} equipos y ${data.editions.length} ediciones ` +
    `(${data.tournamentSlugs.length} torneos) escritos en supabase/seed/03_campeones.sql`,
);

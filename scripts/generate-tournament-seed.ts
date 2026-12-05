/**
 * Genera supabase/seed/02_torneos.sql a partir de docs/torneos.md.
 * Uso: pnpm db:seed:generate
 */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { buildTournamentSeedSql, parseTournamentsMarkdown } from "../lib/seed/tournaments.ts";

const root = new URL("../", import.meta.url);
const source = fileURLToPath(new URL("docs/torneos.md", root));
const target = fileURLToPath(new URL("supabase/seed/02_torneos.sql", root));

const tournaments = parseTournamentsMarkdown(readFileSync(source, "utf8"));
writeFileSync(target, buildTournamentSeedSql(tournaments));

console.log(`${tournaments.length} torneos escritos en supabase/seed/02_torneos.sql`);

/**
 * Arma data/jugadores/mundial.csv con los planteles campeones de la Copa
 * Mundial (masculina) desde The Fjelstul World Cup Database.
 *
 * Fuente: https://github.com/jfjelstul/worldcup (CC-BY-SA 4.0,
 * © 2023 Joshua C. Fjelstul, Ph.D.). Ver data/jugadores/README.md.
 *
 * Uso:
 *   git clone --depth 1 https://github.com/jfjelstul/worldcup /tmp/worldcup
 *   node --experimental-strip-types --no-warnings scripts/import-worldcup-squads.ts /tmp/worldcup
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseCsv, toCsv, wikipediaTitle, type PlayerCsvRow } from "../lib/seed/players.ts";

const repo = process.argv[2];
if (!repo) {
  console.error("Uso: import-worldcup-squads.ts <carpeta del repo jfjelstul/worldcup>");
  process.exit(1);
}

/** Campeón en la base de Fjelstul -> nombre en docs/paises.md y código FIFA. */
const WINNERS: Record<string, { name: string; code: string }> = {
  Argentina: { name: "Argentina", code: "ARG" },
  Brazil: { name: "Brasil", code: "BRA" },
  England: { name: "Inglaterra", code: "ENG" },
  France: { name: "Francia", code: "FRA" },
  Germany: { name: "Alemania", code: "GER" },
  "West Germany": { name: "Alemania", code: "GER" },
  Italy: { name: "Italia", code: "ITA" },
  Spain: { name: "España", code: "ESP" },
  Uruguay: { name: "Uruguay", code: "URU" },
};

const SOURCE = "Fjelstul World Cup Database (CC-BY-SA 4.0)";
const read = (file: string) => parseCsv(readFileSync(join(repo, "data-csv", file), "utf8"));

const winners = new Map(
  read("tournaments.csv")
    .filter((t) => t.tournament_name.includes("Men's"))
    .map((t) => [t.tournament_id, { year: t.year, winner: t.winner }]),
);
const players = new Map(read("players.csv").map((p) => [p.player_id, p]));

const rows: PlayerCsvRow[] = [];
for (const s of read("squads.csv")) {
  const tournament = winners.get(s.tournament_id);
  if (!tournament || s.team_name !== tournament.winner) continue;
  const team = WINNERS[tournament.winner];
  if (!team) throw new Error(`Campeón sin mapear: ${tournament.winner}`);
  const player = players.get(s.player_id);
  if (!player) throw new Error(`Jugador sin ficha: ${s.player_id}`);
  const given = player.given_name === "not applicable" ? "" : player.given_name;
  rows.push({
    torneo: "copa-mundial-de-la-fifa",
    temporada: tournament.year,
    equipo: team.name,
    jugador: given ? `${given} ${player.family_name}` : player.family_name,
    wikipedia: player.player_wikipedia_link ? wikipediaTitle(player.player_wikipedia_link) : "",
    nacimiento: player.birth_date === "not available" ? "" : player.birth_date,
    pais: team.code,
    fuente: SOURCE,
  });
}

rows.sort((a, b) => a.temporada.localeCompare(b.temporada) || a.jugador.localeCompare(b.jugador, "es"));
const out = fileURLToPath(new URL("../data/jugadores/mundial.csv", import.meta.url));
writeFileSync(out, toCsv(rows));
console.log(`${rows.length} jugadores campeones del Mundial escritos en data/jugadores/mundial.csv`);

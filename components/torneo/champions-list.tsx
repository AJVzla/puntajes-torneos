import { TeamLink } from "@/components/shared/team-link";
import type { ChampionSeason } from "@/lib/stream/facts";

/** Todos los campeones del torneo, del más nuevo al más viejo. Cada uno lleva a su ficha. */
export function ChampionsList({ seasons }: { seasons: ChampionSeason[] }) {
  return (
    <section aria-label="Campeones" className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-4 border-b border-border pb-2">
        <h2 className="font-display text-3xl uppercase">Campeones</h2>
        <p className="text-sm text-muted tabular-nums">
          {seasons.length} {seasons.length === 1 ? "edición" : "ediciones"}
        </p>
      </div>
      {seasons.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border p-10 text-center text-muted">
          Este torneo todavía no tiene campeones cargados.
        </p>
      ) : (
        <ol className="grid gap-2 md:grid-cols-2">
          {seasons.map((season) => (
            <li
              key={season.season}
              className="flex min-h-14 items-center gap-4 rounded-xl border border-border bg-surface px-4 py-2.5"
            >
              <span className="w-28 shrink-0 text-sm text-muted tabular-nums">{season.season}</span>
              <span className="flex min-w-0 flex-1 flex-wrap gap-x-4 gap-y-1">
                {season.teams.map((team) => (
                  <TeamLink key={team.slug} team={team} />
                ))}
              </span>
              {season.teams.length > 1 && (
                <span className="shrink-0 text-xs text-muted" title="Título compartido">
                  Compartido
                </span>
              )}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

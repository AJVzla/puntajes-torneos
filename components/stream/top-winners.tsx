import { TeamBadge } from "@/components/shared/team-badge";
import { TeamLink } from "@/components/shared/team-link";
import type { PodiumStep } from "@/lib/stream/facts";
import { cn } from "@/lib/utils";

/** Con muchos empatados (p. ej. diez equipos con un título) se muestran unos pocos y el resto como "+N". */
const MAX_TEAMS_PER_STEP = 4;

const RANK_COLOR: Record<number, string> = {
  1: "text-gold",
  2: "text-silver",
  3: "text-bronze",
};

/**
 * Podio de máximos ganadores: posición, equipos (empatados juntos) y cantidad de títulos.
 * Con `linked`, cada equipo lleva a su ficha (páginas públicas; en el panel no).
 */
export function TopWinners({ steps, linked = false }: { steps: PodiumStep[]; linked?: boolean }) {
  return (
    <section
      aria-label="Máximos ganadores"
      className="rounded-lg border border-border bg-background/60 p-3"
    >
      <h3 className="mb-2 text-[11px] font-semibold tracking-[0.18em] text-muted uppercase">
        Máximos ganadores
      </h3>
      {steps.length === 0 ? (
        <p className="text-sm text-muted">Sin campeones cargados</p>
      ) : (
        <ol className="flex flex-col divide-y divide-border">
          {steps.map((step) => {
            const shown = step.teams.slice(0, MAX_TEAMS_PER_STEP);
            const hidden = step.teams.length - shown.length;
            return (
              <li key={step.rank} className="flex items-center gap-3 py-1.5">
                <span
                  className={cn(
                    "w-6 shrink-0 text-center font-display text-2xl leading-none tabular-nums",
                    RANK_COLOR[step.rank],
                  )}
                  aria-label={`Puesto ${step.rank}`}
                >
                  {step.rank}
                </span>
                <span className="flex min-w-0 flex-1 flex-wrap gap-x-4 gap-y-1">
                  {shown.map((team) =>
                    linked ? (
                      <TeamLink key={team.slug} team={team} />
                    ) : (
                      <span
                        key={team.slug}
                        className="flex min-w-0 items-center gap-2"
                      >
                        <TeamBadge team={team} className="w-7" />
                        <span className="truncate font-semibold">
                          {team.name}
                        </span>
                      </span>
                    ),
                  )}
                  {hidden > 0 && (
                    <span className="self-center text-sm text-muted">
                      +{hidden} más
                    </span>
                  )}
                </span>
                <span className="shrink-0 text-right">
                  <span
                    className={cn(
                      "font-display text-3xl leading-none tabular-nums",
                      RANK_COLOR[step.rank],
                    )}
                  >
                    {step.titles}
                  </span>
                  <span className="ml-1 text-xs text-muted">
                    {step.titles === 1 ? "título" : "títulos"}
                  </span>
                </span>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

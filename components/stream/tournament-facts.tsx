import { TeamBadge } from "@/components/shared/team-badge";
import { TopWinners } from "@/components/stream/top-winners";
import type { TournamentFacts } from "@/lib/stream/facts";
import { cn } from "@/lib/utils";

function Stat({
  label,
  children,
  className,
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex min-w-0 flex-col gap-1 rounded-lg border border-border bg-background/60 p-3",
        className,
      )}
    >
      <dt className="text-[11px] font-semibold tracking-[0.18em] text-muted uppercase">
        {label}
      </dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  );
}

function Year({ value }: { value: number | null }) {
  return (
    <span className="font-display text-2xl leading-none tabular-nums">
      {value ?? "—"}
    </span>
  );
}

/** Ficha del torneo: descripción, frecuencia, desde cuándo, podio de máximos ganadores y últimos 5 campeones. */
export function TournamentFactsView({ facts }: { facts: TournamentFacts }) {
  return (
    <div className="flex flex-col gap-3">
      {facts.description && (
        <p className="max-w-3xl text-sm leading-relaxed text-muted text-pretty">
          {facts.description}
        </p>
      )}
      <dl
        className={cn(
          "grid grid-cols-2 gap-2",
          !facts.active && "md:grid-cols-3",
        )}
      >
        <Stat label="Frecuencia">
          <span className="text-sm font-medium">{facts.frequency ?? "—"}</span>
        </Stat>
        <Stat label={facts.active ? "Se juega desde" : "Se jugó desde"}>
          <Year value={facts.since} />
        </Stat>
        {!facts.active && (
          <Stat
            label="No se juega desde"
            className="col-span-2 border-live/40 md:col-span-1"
          >
            <Year value={facts.until} />
          </Stat>
        )}
      </dl>

      <TopWinners steps={facts.topWinners} />

      {facts.recent.length > 0 && (
        <section
          aria-label="Últimos campeones"
          className="rounded-lg border border-border bg-background/60 p-3"
        >
          <h3 className="mb-2 text-[11px] font-semibold tracking-[0.18em] text-muted uppercase">
            Últimos {facts.recent.length} campeones
            <span className="ml-2 font-normal tracking-normal normal-case">
              · {facts.editionsCount}{" "}
              {facts.editionsCount === 1 ? "edición" : "ediciones"}
            </span>
          </h3>
          <ol className="flex flex-col divide-y divide-border">
            {facts.recent.map((season) => (
              <li
                key={season.season}
                className="flex items-center gap-3 py-1.5"
              >
                <span className="w-24 shrink-0 text-sm text-muted tabular-nums">
                  {season.season}
                </span>
                <span className="flex min-w-0 flex-wrap gap-x-4 gap-y-1">
                  {season.teams.map((team) => (
                    <span
                      key={team.slug}
                      className="flex min-w-0 items-center gap-2"
                    >
                      <TeamBadge team={team} className="w-7" />
                      <span className="truncate font-semibold">
                        {team.name}
                      </span>
                    </span>
                  ))}
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}

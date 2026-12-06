import { ScoreNumber } from "@/components/shared/score-number";
import type { TeamSection } from "@/lib/teams/data";

/** Una tabla por categoría: cada torneo ganado con sus temporadas, puntos por título y subtotal. */
export function PalmaresSection({ section, showLabel }: { section: TeamSection; showLabel: boolean }) {
  const { palmares } = section;
  return (
    <section aria-label={`Títulos · ${section.label}`} className="flex flex-col gap-3">
      {showLabel && (
        <div className="flex items-baseline justify-between gap-4 border-b border-border pb-2">
          <h2 className="font-display text-3xl uppercase">{section.label}</h2>
          <p className="text-sm text-muted tabular-nums">
            {palmares.titles} {palmares.titles === 1 ? "título" : "títulos"} ·{" "}
            <span className="font-semibold text-foreground">{palmares.total} pts</span>
          </p>
        </div>
      )}
      <ol className="flex flex-col gap-2">
        {palmares.lines.map((line) => (
          <li
            key={line.tournamentId}
            className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 gap-y-2 rounded-xl border border-border bg-surface p-4 md:grid-cols-[minmax(0,1fr)_112px_112px] md:items-center"
          >
            <div className="flex min-w-0 flex-col gap-1.5">
              <p className="font-semibold leading-tight">
                {line.name}{" "}
                <span className="text-gold tabular-nums">×{line.titles}</span>
              </p>
              <p className="text-sm leading-relaxed text-muted tabular-nums text-pretty">
                {line.seasons.map((s, i) => (
                  <span key={`${s.season}-${i}`}>
                    {i > 0 && " · "}
                    {s.season}
                    {s.shared && <span title="Título compartido">*</span>}
                  </span>
                ))}
              </p>
            </div>
            <div className="flex flex-col items-end text-right md:items-center md:text-center">
              <span className="text-[11px] font-semibold tracking-[0.16em] text-muted uppercase">Por título</span>
              {line.points === null ? (
                <span className="text-sm font-semibold text-muted">Sin puntuar</span>
              ) : (
                <ScoreNumber points={line.points} className="text-3xl" />
              )}
            </div>
            <div className="col-span-2 flex items-baseline justify-between border-t border-border pt-2 md:col-span-1 md:flex-col md:items-end md:border-t-0 md:pt-0">
              <span className="text-[11px] font-semibold tracking-[0.16em] text-muted uppercase">Subtotal</span>
              <span className="font-display text-3xl tabular-nums">{line.points === null ? "—" : line.subtotal}</span>
            </div>
          </li>
        ))}
      </ol>
      {palmares.lines.some((l) => l.seasons.some((s) => s.shared)) && (
        <p className="text-xs text-muted">* Título compartido: suma el puntaje completo.</p>
      )}
    </section>
  );
}

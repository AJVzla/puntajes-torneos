import Link from "next/link";
import { ScoreNumber } from "@/components/shared/score-number";
import type { Palmares, TitleSeason } from "@/lib/scoring/palmares";

type Props = { label: string; palmares: Palmares; showLabel: boolean };

/**
 * Cada torneo ganado con sus temporadas, puntos por título y subtotal.
 * En la ficha de un jugador las temporadas llevan el equipo: si fue siempre
 * el mismo se muestra una vez ("Brasil · 1970 · 1962"), si no, en cada una.
 */
export function PalmaresSection({ label, palmares, showLabel }: Props) {
  return (
    <section aria-label={`Títulos · ${label}`} className="flex flex-col gap-3">
      {showLabel && (
        <div className="flex items-baseline justify-between gap-4 border-b border-border pb-2">
          <h2 className="font-display text-3xl uppercase">{label}</h2>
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
                <Link
                  href={`/torneo/${line.slug}`}
                  className="rounded-sm underline-offset-4 outline-none transition-colors duration-150 hover:text-accent hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50"
                >
                  {line.name}
                </Link>{" "}
                <span className="text-gold tabular-nums">×{line.titles}</span>
              </p>
              <Seasons seasons={line.seasons} />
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

function Seasons({ seasons }: { seasons: TitleSeason[] }) {
  const teams = [...new Set(seasons.flatMap((s) => (s.team ? [s.team] : [])))];
  const single = teams.length === 1 ? teams[0] : null;
  return (
    <p className="text-sm leading-relaxed text-muted tabular-nums text-pretty">
      {single && <span className="font-semibold text-foreground">{single} · </span>}
      {seasons.map((s, i) => (
        <span key={`${s.season}-${i}`}>
          {i > 0 && " · "}
          {s.season}
          {!single && s.team && <span className="text-foreground"> ({s.team})</span>}
          {s.shared && <span title="Título compartido">*</span>}
        </span>
      ))}
    </p>
  );
}

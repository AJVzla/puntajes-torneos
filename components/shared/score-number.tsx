import { getScoreTier, isValidPoints, type ScoreTier } from "@/lib/scoring/score-tier";
import { cn } from "@/lib/utils";

const TIER_TEXT: Record<ScoreTier, string> = {
  elite: "text-score-elite",
  high: "text-score-high",
  mid: "text-score-mid",
  low: "text-score-low",
};

/** Puntaje grande con el color de su rango. Muestra "—" si no hay puntaje. */
export function ScoreNumber({ points, className }: { points: number | null; className?: string }) {
  const valid = points !== null && isValidPoints(points);
  return (
    <span
      className={cn(
        "font-display leading-none tabular-nums",
        valid ? TIER_TEXT[getScoreTier(points).tier] : "text-muted",
        className,
      )}
    >
      {valid ? points : "—"}
    </span>
  );
}

export function ScoreTierLabel({ points, className }: { points: number | null; className?: string }) {
  if (points === null || !isValidPoints(points)) return null;
  const { tier, label } = getScoreTier(points);
  return (
    <span className={cn("text-xs font-bold tracking-[0.2em] uppercase", TIER_TEXT[tier], className)}>{label}</span>
  );
}

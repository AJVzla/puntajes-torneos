/**
 * Rangos de puntaje del reveal. Cada rango tiene su color en el design system
 * (--score-elite, --score-high, --score-mid, --score-low).
 */
export type ScoreTier = "elite" | "high" | "mid" | "low";

export const SCORE_TIERS: ReadonlyArray<{ tier: ScoreTier; min: number; label: string }> = [
  { tier: "elite", min: 90, label: "Élite" },
  { tier: "high", min: 75, label: "Alto" },
  { tier: "mid", min: 50, label: "Medio" },
  { tier: "low", min: 0, label: "Bajo" },
];

export const MIN_POINTS = 0;
export const MAX_POINTS = 100;

/** true si el valor es un puntaje válido: entero entre 0 y 100. */
export function isValidPoints(value: number): boolean {
  return Number.isInteger(value) && value >= MIN_POINTS && value <= MAX_POINTS;
}

/** Devuelve el rango de un puntaje. Lanza si el puntaje no es válido. */
export function getScoreTier(points: number) {
  if (!isValidPoints(points)) {
    throw new RangeError(`Puntaje inválido: ${points}. Tiene que ser un entero de 0 a 100.`);
  }
  const match = SCORE_TIERS.find(({ min }) => points >= min);
  // SCORE_TIERS termina en min 0, así que siempre hay coincidencia.
  return match ?? SCORE_TIERS[SCORE_TIERS.length - 1];
}

/**
 * Orden de importancia de los torneos (docs/orden.md): es el orden de la cola del panel.
 * Manda la posición de cada línea en la lista; el número de adelante es solo para leerla.
 */
import type { TournamentSeed } from "./tournaments.ts";

/** Lee la lista `1. \`slug\` · Nombre` y devuelve los slugs en orden. */
export function parseOrderMarkdown(markdown: string): string[] {
  const slugs: string[] = [];
  for (const line of markdown.split("\n")) {
    const match = line.match(/^\s*\d+\.\s+`([a-z0-9-]+)`/);
    if (!match) continue;
    if (slugs.includes(match[1])) throw new Error(`Torneo repetido en docs/orden.md: ${match[1]}`);
    slugs.push(match[1]);
  }
  return slugs;
}

/** Asigna queue_order (1 = más importante). Exige que la lista tenga todos los torneos, sin sobrantes. */
export function applyOrder(tournaments: TournamentSeed[], order: string[]): TournamentSeed[] {
  const position = new Map(order.map((slug, index) => [slug, index + 1]));
  const slugs = new Set(tournaments.map((t) => t.slug));
  const unknown = order.filter((slug) => !slugs.has(slug));
  if (unknown.length) throw new Error(`docs/orden.md tiene torneos que no existen: ${unknown.join(", ")}`);
  const missing = tournaments.filter((t) => !position.has(t.slug)).map((t) => t.slug);
  if (missing.length) throw new Error(`Faltan en docs/orden.md: ${missing.join(", ")}`);
  return tournaments.map((t) => ({ ...t, queue_order: position.get(t.slug) ?? null }));
}

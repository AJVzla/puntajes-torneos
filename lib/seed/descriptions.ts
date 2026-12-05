/**
 * Descripciones breves de los torneos (docs/descripciones.md), para dar contexto
 * debajo del nombre en la presentación.
 */
import type { TournamentSeed } from "./tournaments.ts";

/** Lee la tabla `| \`slug\` | Descripción |` y devuelve slug -> texto. */
export function parseDescriptionsMarkdown(
  markdown: string,
): Map<string, string> {
  const descriptions = new Map<string, string>();
  for (const line of markdown.split("\n")) {
    const match = line.match(/^\|\s*`([a-z0-9-]+)`\s*\|\s*(.+?)\s*\|\s*$/);
    if (!match) continue;
    const [, slug, text] = match;
    if (descriptions.has(slug))
      throw new Error(`Descripción repetida: ${slug}`);
    descriptions.set(slug, text);
  }
  return descriptions;
}

/**
 * La descripción sale solo de docs/descripciones.md: las aclaraciones entre paréntesis del
 * catálogo ("DFB-Pokal", "y First Division antes de 1992") no sirven como texto de contexto.
 */
export function applyDescriptions(
  tournaments: TournamentSeed[],
  descriptions: Map<string, string>,
): TournamentSeed[] {
  const slugs = new Set(tournaments.map((t) => t.slug));
  for (const slug of descriptions.keys()) {
    if (!slugs.has(slug))
      throw new Error(`Descripción de un torneo que no existe: ${slug}`);
  }
  return tournaments.map((t) => ({
    ...t,
    description: descriptions.get(t.slug) ?? null,
  }));
}

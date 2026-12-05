import type { Enums } from "@/types/database";
import type { ControlTournament } from "./types";

export type QueueFilters = {
  teamType: Enums<"team_type"> | "all";
  countryCode: string | "all" | "international";
  category: Enums<"team_category"> | "all";
};

export const DEFAULT_FILTERS: QueueFilters = {
  teamType: "all",
  countryCode: "all",
  category: "all",
};

/** Torneos que todavía no se revelaron y pasan los filtros, en orden de importancia (docs/orden.md). */
export function filterQueue(
  tournaments: ControlTournament[],
  filters: QueueFilters,
) {
  return tournaments.filter(
    (t) =>
      t.status !== "revealed" &&
      (filters.teamType === "all" || t.teamType === filters.teamType) &&
      (filters.category === "all" || t.category === filters.category) &&
      (filters.countryCode === "all" ||
        (filters.countryCode === "international"
          ? t.countryCode === null
          : t.countryCode === filters.countryCode)),
  );
}

/** Torneos revelados, del más reciente al más viejo. */
export function revealedList(tournaments: ControlTournament[]) {
  return tournaments
    .filter((t) => t.status === "revealed")
    .sort((a, b) => (b.revealedAt ?? "").localeCompare(a.revealedAt ?? ""));
}

/** El siguiente de la cola después del actual (o el primero si no hay actual). */
export function nextInQueue(
  queue: ControlTournament[],
  currentId: number | null,
) {
  if (queue.length === 0) return null;
  const index = queue.findIndex((t) => t.id === currentId);
  return queue[(index + 1) % queue.length] ?? null;
}

/** Uno al azar de la cola, distinto del actual si se puede. */
export function randomInQueue(
  queue: ControlTournament[],
  currentId: number | null,
  random = Math.random,
) {
  const pool =
    queue.length > 1 ? queue.filter((t) => t.id !== currentId) : queue;
  if (pool.length === 0) return null;
  return pool[Math.floor(random() * pool.length)] ?? null;
}

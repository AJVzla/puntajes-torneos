import type { Enums } from "@/types/database";

/** Lo que el panel de control necesita de cada torneo (solo admin: incluye puntaje). */
export type ControlTournament = {
  id: number;
  name: string;
  teamType: Enums<"team_type">;
  scope: Enums<"tournament_scope">;
  category: Enums<"team_category">;
  countryCode: string | null;
  organizer: string;
  active: boolean;
  status: Enums<"tournament_status">;
  points: number | null;
  revealedAt: string | null;
};

export type ControlState = {
  phase: Enums<"stream_phase">;
  currentTournamentId: number | null;
  revealedPoints: number | null;
  session: { id: number; title: string; startedAt: string } | null;
};

export type ActionResult = { ok: true } | { ok: false; error: string };

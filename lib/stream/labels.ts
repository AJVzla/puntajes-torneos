import type { Enums } from "@/types/database";

export const CATEGORY_LABELS: Record<Enums<"team_category">, string> = {
  senior: "Mayores",
  u23: "Sub-23",
  u21: "Sub-21",
  u20: "Sub-20",
  u19: "Sub-19",
  u17: "Sub-17",
};

export const SCOPE_LABELS: Record<Enums<"tournament_scope">, string> = {
  domestic: "Nacional",
  continental: "Continental",
  intercontinental: "Intercontinental",
  global: "Mundial",
};

export const TEAM_TYPE_LABELS: Record<Enums<"team_type">, string> = {
  club: "Clubes",
  national: "Selecciones",
};

export const PHASE_LABELS: Record<Enums<"stream_phase">, string> = {
  idle: "En reposo",
  presenting: "Presentación",
  revealing: "Suspenso",
  revealed: "Revelado",
};

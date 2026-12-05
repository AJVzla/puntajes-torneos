import { z } from "zod";
import { MAX_POINTS, MIN_POINTS } from "@/lib/scoring/score-tier";

export const tournamentIdSchema = z.number().int().positive();

export const pointsSchema = z
  .number({ error: "El puntaje tiene que ser un número." })
  .int("El puntaje tiene que ser un entero.")
  .min(MIN_POINTS, "Mínimo 0.")
  .max(MAX_POINTS, "Máximo 100.");

export const scoreSchema = z.object({
  tournamentId: tournamentIdSchema,
  points: pointsSchema,
});

export const sessionTitleSchema = z
  .string()
  .trim()
  .min(1, "Ponele un título a la sesión.")
  .max(120, "Máximo 120 caracteres.");

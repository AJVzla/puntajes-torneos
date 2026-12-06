"use server";

import { refresh } from "next/cache";
import { getAdmin } from "@/lib/auth/admin";
import { scoreSchema, sessionTitleSchema, tournamentIdSchema } from "./schemas";
import type { ActionResult } from "./types";

const NOT_ADMIN: ActionResult = {
  ok: false,
  error: "Tu sesión expiró o no tenés rol de admin.",
};

function fail(message: string): ActionResult {
  return { ok: false, error: message };
}

/** Inicia una sesión de stream (cierra la anterior si quedó abierta). */
export async function startSession(title: unknown): Promise<ActionResult> {
  const parsed = sessionTitleSchema.safeParse(title);
  if (!parsed.success)
    return fail(parsed.error.issues[0]?.message ?? "Título inválido.");
  const admin = await getAdmin();
  if (!admin) return NOT_ADMIN;
  const { supabase } = admin;

  const { data: state } = await supabase
    .from("stream_state")
    .select("session_id")
    .eq("id", 1)
    .single();
  if (state?.session_id) {
    await supabase
      .from("stream_session")
      .update({ ended_at: new Date().toISOString() })
      .eq("id", state.session_id)
      .is("ended_at", null);
  }

  const { data: session, error } = await supabase
    .from("stream_session")
    .insert({ title: parsed.data })
    .select("id")
    .single();
  if (error) return fail("No se pudo crear la sesión.");

  const { error: stateError } = await supabase
    .from("stream_state")
    .update({
      session_id: session.id,
      phase: "idle",
      current_tournament_id: null,
      revealed_points: null,
    })
    .eq("id", 1);
  if (stateError) return fail("No se pudo actualizar el estado del stream.");

  refresh();
  return { ok: true };
}

/** Cierra la sesión actual y deja la vista en vivo en reposo. */
export async function endSession(): Promise<ActionResult> {
  const admin = await getAdmin();
  if (!admin) return NOT_ADMIN;
  const { supabase } = admin;

  const { data: state } = await supabase
    .from("stream_state")
    .select("session_id")
    .eq("id", 1)
    .single();
  if (state?.session_id) {
    await supabase
      .from("stream_session")
      .update({ ended_at: new Date().toISOString() })
      .eq("id", state.session_id);
  }
  const { error } = await supabase
    .from("stream_state")
    .update({
      session_id: null,
      phase: "idle",
      current_tournament_id: null,
      revealed_points: null,
    })
    .eq("id", 1);
  if (error) return fail("No se pudo cerrar la sesión.");

  refresh();
  return { ok: true };
}

/** Pone un torneo en pantalla (fase de presentación, sin puntaje). */
export async function presentTournament(
  tournamentId: unknown,
): Promise<ActionResult> {
  const parsed = tournamentIdSchema.safeParse(tournamentId);
  if (!parsed.success) return fail("Torneo inválido.");
  const admin = await getAdmin();
  if (!admin) return NOT_ADMIN;

  const { error } = await admin.supabase
    .from("stream_state")
    .update({
      current_tournament_id: parsed.data,
      phase: "presenting",
      revealed_points: null,
    })
    .eq("id", 1);
  if (error) return fail("No se pudo mostrar el torneo.");

  refresh();
  return { ok: true };
}

/** Guarda o corrige el puntaje (si el torneo está revelado, el ranking se recalcula solo). */
export async function saveScore(input: unknown): Promise<ActionResult> {
  const parsed = scoreSchema.safeParse(input);
  if (!parsed.success)
    return fail(parsed.error.issues[0]?.message ?? "Puntaje inválido.");
  const admin = await getAdmin();
  if (!admin) return NOT_ADMIN;

  const { error } = await admin.supabase
    .from("tournament_score")
    .upsert({
      tournament_id: parsed.data.tournamentId,
      points: parsed.data.points,
    });
  if (error) return fail("No se pudo guardar el puntaje.");

  refresh();
  return { ok: true };
}

/**
 * Primer paso del reveal: guarda el puntaje y pasa la vista en vivo a la fase
 * de suspenso (todavía sin el número). El panel llama a `revealTournament`
 * cuando termina el suspenso.
 */
export async function beginReveal(input: unknown): Promise<ActionResult> {
  const parsed = scoreSchema.safeParse(input);
  if (!parsed.success)
    return fail(parsed.error.issues[0]?.message ?? "Puntaje inválido.");
  const admin = await getAdmin();
  if (!admin) return NOT_ADMIN;
  const { supabase } = admin;

  const { error: scoreError } = await supabase
    .from("tournament_score")
    .upsert({
      tournament_id: parsed.data.tournamentId,
      points: parsed.data.points,
    });
  if (scoreError) return fail("No se pudo guardar el puntaje.");

  const { error } = await supabase
    .from("stream_state")
    .update({
      current_tournament_id: parsed.data.tournamentId,
      phase: "revealing",
      revealed_points: null,
    })
    .eq("id", 1);
  if (error) return fail("No se pudo iniciar el reveal.");

  return { ok: true };
}

/** Revela el puntaje: torneo `revealed` + número en la vista en vivo, en una transacción. */
export async function revealTournament(
  tournamentId: unknown,
): Promise<ActionResult> {
  const parsed = tournamentIdSchema.safeParse(tournamentId);
  if (!parsed.success) return fail("Torneo inválido.");
  const admin = await getAdmin();
  if (!admin) return NOT_ADMIN;

  const { error } = await admin.supabase.rpc("reveal_tournament", {
    p_tournament_id: parsed.data,
  });
  if (error) return fail("No se pudo revelar el puntaje.");

  refresh();
  return { ok: true };
}

/** Deshace un reveal: el torneo vuelve a `scored` y la vista en vivo a la presentación. */
export async function undoReveal(tournamentId: unknown): Promise<ActionResult> {
  const parsed = tournamentIdSchema.safeParse(tournamentId);
  if (!parsed.success) return fail("Torneo inválido.");
  const admin = await getAdmin();
  if (!admin) return NOT_ADMIN;

  const { error } = await admin.supabase.rpc("undo_reveal", {
    p_tournament_id: parsed.data,
  });
  if (error) return fail("No se pudo deshacer el reveal.");

  refresh();
  return { ok: true };
}

/**
 * Guarda el puntaje y lo publica en un solo paso (sin stream): el torneo pasa a
 * `revealed` y empieza a sumar en las fichas y el ranking.
 */
export async function publishScore(input: unknown): Promise<ActionResult> {
  const parsed = scoreSchema.safeParse(input);
  if (!parsed.success)
    return fail(parsed.error.issues[0]?.message ?? "Puntaje inválido.");
  const admin = await getAdmin();
  if (!admin) return NOT_ADMIN;
  const { supabase } = admin;

  const { error: scoreError } = await supabase
    .from("tournament_score")
    .upsert({
      tournament_id: parsed.data.tournamentId,
      points: parsed.data.points,
    });
  if (scoreError) return fail("No se pudo guardar el puntaje.");

  const { error } = await supabase.rpc("reveal_tournament", {
    p_tournament_id: parsed.data.tournamentId,
  });
  if (error) return fail("Se guardó el puntaje pero no se pudo publicar.");

  refresh();
  return { ok: true };
}

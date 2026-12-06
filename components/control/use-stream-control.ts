"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import {
  beginReveal,
  presentTournament,
  publishScore,
  revealTournament,
  saveScore,
  undoReveal,
} from "@/lib/stream/actions";
import type { ActionResult } from "@/lib/stream/types";

/** Duración del suspenso en la vista en vivo antes de mostrar el número. */
export const SUSPENSE_MS = 2500;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Envuelve las Server Actions del stream con estado de carga y toasts. */
export function useStreamControl() {
  const [busy, startTransition] = useTransition();

  const run = (task: () => Promise<ActionResult>, success?: string) =>
    startTransition(async () => {
      const result = await task();
      if (!result.ok) toast.error(result.error);
      else if (success) toast.success(success);
    });

  return {
    busy,
    present: (id: number) => run(() => presentTournament(id)),
    correct: (id: number, points: number) => run(() => saveScore({ tournamentId: id, points }), "Puntaje corregido"),
    undo: (id: number) => run(() => undoReveal(id), "Puntaje despublicado"),
    /** Guarda y publica en un paso; después pasa al siguiente de la cola (si hay). */
    publish: (id: number, points: number, nextId: number | null) =>
      run(async () => {
        const published = await publishScore({ tournamentId: id, points });
        if (!published.ok || nextId === null) return published;
        return presentTournament(nextId);
      }, "Puntaje publicado"),
    reveal: (id: number, points: number) =>
      run(async () => {
        const started = await beginReveal({ tournamentId: id, points });
        if (!started.ok) return started;
        await wait(SUSPENSE_MS);
        return revealTournament(id);
      }, "¡Puntaje revelado!"),
  };
}

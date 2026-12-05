"use client";

import { ChevronRight, Eye, LoaderCircle, Undo2 } from "lucide-react";
import { TournamentFactsView } from "@/components/stream/tournament-facts";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { TournamentFacts } from "@/lib/stream/facts";
import { CATEGORY_LABELS, SCOPE_LABELS } from "@/lib/stream/labels";
import type { ControlState, ControlTournament } from "@/lib/stream/types";
import { ScoreControls } from "./score-controls";

type Props = {
  tournament: ControlTournament | null;
  facts: TournamentFacts | null;
  phase: ControlState["phase"];
  draft: number | null;
  busy: boolean;
  onDraftChange: (points: number | null) => void;
  onRequestReveal: () => void;
  onUndo: () => void;
  onNext: () => void;
};

export function StagePanel({ tournament, facts, phase, draft, busy, onDraftChange, onRequestReveal, onUndo, onNext }: Props) {
  if (!tournament) {
    return (
      <section className="flex min-h-72 flex-col items-center justify-center gap-4 rounded-xl border border-dashed border-border bg-surface p-6 text-center">
        <p className="font-display text-3xl uppercase">Elegí un torneo</p>
        <p className="max-w-sm text-sm text-muted">
          Tocá uno de la cola, usá <kbd>→</kbd> para el siguiente o <kbd>R</kbd> para uno al azar.
        </p>
        <Button onClick={onNext} disabled={busy}>
          Primer torneo de la cola
          <ChevronRight />
        </Button>
      </section>
    );
  }

  const revealed = tournament.status === "revealed" && phase === "revealed";
  return (
    <section className="flex flex-col gap-6 rounded-xl border border-border bg-surface p-5 md:p-6">
      <header className="flex flex-col gap-1">
        <p className="text-xs font-semibold tracking-[0.2em] text-accent uppercase">
          {tournament.organizer} · {tournament.countryCode ?? SCOPE_LABELS[tournament.scope]} ·{" "}
          {CATEGORY_LABELS[tournament.category]}
        </p>
        <h2 className="font-display text-4xl leading-none uppercase md:text-5xl">{tournament.name}</h2>
      </header>

      {facts?.tournamentId === tournament.id ? (
        <TournamentFactsView facts={facts} />
      ) : (
        <Skeleton className="h-40 w-full" aria-label="Cargando ficha" />
      )}

      <ScoreControls value={draft} disabled={busy || revealed} onChange={onDraftChange} />

      <div className="grid gap-2 sm:grid-cols-[1fr_auto_auto]">
        {revealed ? (
          <Button size="xl" variant="secondary" disabled={busy} onClick={onUndo}>
            {busy ? <LoaderCircle className="animate-spin" /> : <Undo2 />}
            Deshacer reveal <kbd className="text-muted">Z</kbd>
          </Button>
        ) : (
          <Button size="xl" disabled={busy || draft === null} onClick={onRequestReveal}>
            {busy ? <LoaderCircle className="animate-spin" /> : <Eye />}
            Revelar <kbd className="opacity-60">Enter</kbd>
          </Button>
        )}
        <Button size="xl" variant="outline" disabled={busy} onClick={onNext}>
          Siguiente
          <ChevronRight />
        </Button>
      </div>
    </section>
  );
}

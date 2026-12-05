"use client";

import { useMemo, useState } from "react";
import { DEFAULT_FILTERS, filterQueue, nextInQueue, randomInQueue, revealedList, type QueueFilters } from "@/lib/stream/queue";
import type { TournamentFacts } from "@/lib/stream/facts";
import type { ControlState, ControlTournament } from "@/lib/stream/types";
import { useControlShortcuts } from "@/lib/stream/use-control-shortcuts";
import { RevealConfirm } from "./reveal-confirm";
import { RevealedList } from "./revealed-list";
import { SessionBar } from "./session-bar";
import { StagePanel } from "./stage-panel";
import { StagePreview } from "./stage-preview";
import { TournamentQueue } from "./tournament-queue";
import { useStreamControl } from "./use-stream-control";

type Props = {
  tournaments: ControlTournament[];
  countries: Array<{ code: string; name: string }>;
  state: ControlState;
  facts: TournamentFacts | null;
};

export function ControlBoard({ tournaments, countries, state, facts }: Props) {
  const [filters, setFilters] = useState<QueueFilters>(DEFAULT_FILTERS);
  const [draftFor, setDraftFor] = useState<{ id: number; points: number | null } | null>(null);
  const [confirming, setConfirming] = useState(false);
  const stream = useStreamControl();

  const queue = useMemo(() => filterQueue(tournaments, filters), [tournaments, filters]);
  const revealed = useMemo(() => revealedList(tournaments), [tournaments]);
  const current = tournaments.find((t) => t.id === state.currentTournamentId) ?? null;
  // El borrador del puntaje es por torneo: al cambiar de torneo arranca con el puntaje guardado.
  const draft = current && draftFor?.id === current.id ? draftFor.points : (current?.points ?? null);
  const canReveal = !!current && current.status !== "revealed" && draft !== null && !stream.busy;

  const setDraft = (points: number | null) => current && setDraftFor({ id: current.id, points });
  const goTo = (t: ControlTournament | null) => t && !stream.busy && stream.present(t.id);
  const requestReveal = () => canReveal && setConfirming(true);
  const confirmReveal = () => {
    setConfirming(false);
    if (current && draft !== null) stream.reveal(current.id, draft);
  };
  const undoLast = () => {
    const last = revealed[0];
    if (last && !stream.busy) stream.undo(last.id);
  };

  useControlShortcuts({
    onNext: () => goTo(nextInQueue(queue, state.currentTournamentId)),
    onRandom: () => goTo(randomInQueue(queue, state.currentTournamentId)),
    onEnter: () => (confirming ? confirmReveal() : requestReveal()),
    onEscape: () => setConfirming(false),
    onUndo: undoLast,
    onPoints: (points) => current && current.status !== "revealed" && setDraft(points),
  });

  return (
    <main className="grid flex-1 grid-cols-[minmax(0,1fr)] items-start gap-4 p-4 md:p-6 lg:grid-cols-[minmax(0,1fr)_420px]">
      <div className="flex min-w-0 flex-col gap-4">
        <SessionBar session={state.session} />
        <StagePanel
          tournament={current}
          facts={facts}
          phase={state.phase}
          draft={draft}
          busy={stream.busy}
          onDraftChange={setDraft}
          onRequestReveal={requestReveal}
          onUndo={() => current && stream.undo(current.id)}
          onNext={() => goTo(nextInQueue(queue, state.currentTournamentId))}
        />
        <div className="grid gap-4 xl:grid-cols-2">
          <StagePreview state={state} tournament={current} />
          <RevealedList revealed={revealed} busy={stream.busy} onUndo={stream.undo} onCorrect={stream.correct} />
        </div>
        <p className="hidden text-xs text-muted md:block">
          Atajos: <kbd>→</kbd> siguiente · <kbd>R</kbd> aleatorio · <kbd>0–9</kbd> puntaje · <kbd>Enter</kbd> revelar ·{" "}
          <kbd>Z</kbd> deshacer último reveal
        </p>
      </div>
      <TournamentQueue
        queue={queue}
        currentId={state.currentTournamentId}
        filters={filters}
        countries={countries}
        disabled={stream.busy}
        onFiltersChange={setFilters}
        onPick={(id) => stream.present(id)}
        onRandom={() => goTo(randomInQueue(queue, state.currentTournamentId))}
      />
      {current && (
        <RevealConfirm
          open={confirming}
          tournamentName={current.name}
          points={draft}
          onConfirm={confirmReveal}
          onCancel={() => setConfirming(false)}
        />
      )}
    </main>
  );
}

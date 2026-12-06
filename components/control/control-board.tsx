"use client";

import { useMemo, useState } from "react";
import { DEFAULT_FILTERS, filterQueue, nextInQueue, randomInQueue, revealedList, type QueueFilters } from "@/lib/stream/queue";
import type { TournamentFacts } from "@/lib/stream/facts";
import type { ControlState, ControlTournament } from "@/lib/stream/types";
import { useControlShortcuts } from "@/lib/stream/use-control-shortcuts";
import { RevealedList } from "./revealed-list";
import { StagePanel } from "./stage-panel";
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
  const stream = useStreamControl();

  const queue = useMemo(() => filterQueue(tournaments, filters), [tournaments, filters]);
  const revealed = useMemo(() => revealedList(tournaments), [tournaments]);
  const current = tournaments.find((t) => t.id === state.currentTournamentId) ?? null;
  // El borrador del puntaje es por torneo: al cambiar de torneo arranca con el puntaje guardado.
  const draft = current && draftFor?.id === current.id ? draftFor.points : (current?.points ?? null);
  const canPublish = !!current && current.status !== "revealed" && draft !== null && !stream.busy;

  const setDraft = (points: number | null) => current && setDraftFor({ id: current.id, points });
  const goTo = (t: ControlTournament | null) => t && !stream.busy && stream.present(t.id);
  // Sin stream: guardar y publicar es un solo paso, y después pasa al siguiente de la cola.
  const publish = () => {
    if (!canPublish || !current || draft === null) return;
    const next = nextInQueue(queue, current.id);
    stream.publish(current.id, draft, next && next.id !== current.id ? next.id : null);
  };
  const undoLast = () => {
    const last = revealed[0];
    if (last && !stream.busy) stream.undo(last.id);
  };

  useControlShortcuts({
    onNext: () => goTo(nextInQueue(queue, state.currentTournamentId)),
    onRandom: () => goTo(randomInQueue(queue, state.currentTournamentId)),
    onEnter: publish,
    onEscape: () => {},
    onUndo: undoLast,
    onPoints: (points) => current && current.status !== "revealed" && setDraft(points),
  });

  return (
    <main className="grid flex-1 grid-cols-[minmax(0,1fr)] items-start gap-4 p-4 md:p-6 lg:grid-cols-[minmax(0,1fr)_420px]">
      <div className="flex min-w-0 flex-col gap-4">
        <StagePanel
          tournament={current}
          facts={facts}
          draft={draft}
          busy={stream.busy}
          onDraftChange={setDraft}
          onPublish={publish}
          onUndo={() => current && stream.undo(current.id)}
          onNext={() => goTo(nextInQueue(queue, state.currentTournamentId))}
        />
        <RevealedList revealed={revealed} busy={stream.busy} onUndo={stream.undo} onCorrect={stream.correct} />
        <p className="hidden text-xs text-muted md:block">
          Atajos: <kbd>→</kbd> siguiente · <kbd>R</kbd> aleatorio · <kbd>0–9</kbd> puntaje · <kbd>Enter</kbd> guardar y publicar ·{" "}
          <kbd>Z</kbd> despublicar el último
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
    </main>
  );
}

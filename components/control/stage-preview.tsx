import { ScoreNumber, ScoreTierLabel } from "@/components/shared/score-number";
import { PHASE_LABELS } from "@/lib/stream/labels";
import type { ControlState, ControlTournament } from "@/lib/stream/types";
import { cn } from "@/lib/utils";

/** Vista previa de lo que ve el público en /live (misma regla: sin número hasta el reveal). */
export function StagePreview({ state, tournament }: { state: ControlState; tournament: ControlTournament | null }) {
  const showScore = state.phase === "revealed";
  return (
    <section aria-label="Vista previa del público" className="flex flex-col gap-2">
      <div className="flex items-center justify-between text-xs font-semibold tracking-[0.2em] text-muted uppercase">
        <span>Lo que ve el público</span>
        <span className={cn(state.phase !== "idle" && "text-accent")}>{PHASE_LABELS[state.phase]}</span>
      </div>
      <div className="relative flex aspect-video flex-col justify-between overflow-hidden rounded-xl border border-border bg-background p-4">
        <div className="absolute inset-x-0 top-0 h-1 bg-accent" aria-hidden />
        {state.phase === "idle" || !tournament ? (
          <p className="m-auto font-display text-2xl text-muted uppercase">En reposo</p>
        ) : (
          <>
            <p className="font-display text-2xl leading-tight uppercase md:text-3xl">{tournament.name}</p>
            <div className="flex items-end justify-between">
              <span className="text-xs text-muted">{tournament.organizer}</span>
              {showScore ? (
                <div className="flex flex-col items-end">
                  <ScoreNumber points={state.revealedPoints} className="text-6xl" />
                  <ScoreTierLabel points={state.revealedPoints} />
                </div>
              ) : (
                <span className="font-display text-6xl leading-none text-border">
                  {state.phase === "revealing" ? "…" : "?"}
                </span>
              )}
            </div>
          </>
        )}
      </div>
    </section>
  );
}

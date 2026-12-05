"use client";

import { useRef } from "react";
import { AlertDialog } from "radix-ui";
import { ScoreNumber, ScoreTierLabel } from "@/components/shared/score-number";
import { Button } from "@/components/ui/button";

type Props = {
  open: boolean;
  tournamentName: string;
  points: number | null;
  onConfirm: () => void;
  onCancel: () => void;
};

/** Confirmación explícita antes de revelar: el número en grande. Enter confirma, Esc cancela. */
export function RevealConfirm({ open, tournamentName, points, onConfirm, onCancel }: Props) {
  const confirmRef = useRef<HTMLButtonElement>(null);
  return (
    <AlertDialog.Root open={open} onOpenChange={(next) => !next && onCancel()}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-40 bg-background/85 backdrop-blur-sm data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <AlertDialog.Content
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            confirmRef.current?.focus();
          }}
          className="fixed top-1/2 left-1/2 z-50 flex w-[min(92vw,520px)] -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-4 rounded-2xl border border-border bg-surface p-8 text-center shadow-2xl data-[state=open]:animate-in data-[state=open]:zoom-in-95 data-[state=open]:fade-in-0">
          <AlertDialog.Title className="text-xs font-semibold tracking-[0.24em] text-muted uppercase">
            ¿Revelar este puntaje?
          </AlertDialog.Title>
          <AlertDialog.Description className="font-display text-3xl leading-tight uppercase">
            {tournamentName}
          </AlertDialog.Description>
          <ScoreNumber points={points} className="text-[180px]" />
          <ScoreTierLabel points={points} />
          <div className="mt-2 grid w-full grid-cols-2 gap-2">
            <AlertDialog.Cancel asChild>
              <Button variant="outline" size="lg">
                Cancelar <kbd className="text-muted">Esc</kbd>
              </Button>
            </AlertDialog.Cancel>
            <AlertDialog.Action asChild>
              <Button ref={confirmRef} size="lg" onClick={onConfirm}>
                Revelar <kbd className="opacity-60">Enter</kbd>
              </Button>
            </AlertDialog.Action>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}

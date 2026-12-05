"use client";

import { useState } from "react";
import { Check, Pencil, Undo2, X } from "lucide-react";
import { ScoreNumber } from "@/components/shared/score-number";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ControlTournament } from "@/lib/stream/types";

type Props = {
  revealed: ControlTournament[];
  busy: boolean;
  onUndo: (id: number) => void;
  onCorrect: (id: number, points: number) => void;
};

export function RevealedList({ revealed, busy, onUndo, onCorrect }: Props) {
  const [editing, setEditing] = useState<{ id: number; value: string } | null>(null);

  return (
    <section aria-label="Torneos revelados" className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4">
      <h2 className="font-display text-2xl uppercase">
        Revelados <span className="text-muted tabular-nums">· {revealed.length}</span>
      </h2>
      {revealed.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted">Todavía no revelaste ningún puntaje.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-border">
          {revealed.map((t) => (
            <li key={t.id} className="flex items-center justify-between gap-3 py-2">
              <span className="min-w-0 truncate font-semibold">{t.name}</span>
              {editing?.id === t.id ? (
                <form
                  className="flex shrink-0 items-center gap-1"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const n = Number(editing.value);
                    if (Number.isInteger(n) && n >= 0 && n <= 100) {
                      onCorrect(t.id, n);
                      setEditing(null);
                    }
                  }}
                >
                  <Input
                    aria-label={`Nuevo puntaje de ${t.name}`}
                    type="number"
                    min={0}
                    max={100}
                    autoFocus
                    value={editing.value}
                    onChange={(e) => setEditing({ id: t.id, value: e.target.value })}
                    className="h-9 w-20 text-center tabular-nums"
                  />
                  <Button type="submit" size="icon" aria-label="Guardar corrección" disabled={busy}>
                    <Check />
                  </Button>
                  <Button type="button" size="icon" variant="ghost" aria-label="Cancelar" onClick={() => setEditing(null)}>
                    <X />
                  </Button>
                </form>
              ) : (
                <span className="flex shrink-0 items-center gap-1">
                  <ScoreNumber points={t.points} className="w-14 text-right text-3xl" />
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={`Corregir puntaje de ${t.name}`}
                    disabled={busy}
                    onClick={() => setEditing({ id: t.id, value: String(t.points ?? "") })}
                  >
                    <Pencil />
                  </Button>
                  <Button size="icon" variant="ghost" aria-label={`Deshacer reveal de ${t.name}`} disabled={busy} onClick={() => onUndo(t.id)}>
                    <Undo2 />
                  </Button>
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

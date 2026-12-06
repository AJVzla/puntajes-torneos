"use client";

import { Shuffle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CATEGORY_LABELS, SCOPE_LABELS } from "@/lib/stream/labels";
import type { QueueFilters } from "@/lib/stream/queue";
import type { ControlTournament } from "@/lib/stream/types";
import { cn } from "@/lib/utils";
import { QueueFiltersBar } from "./queue-filters";

type Props = {
  queue: ControlTournament[];
  currentId: number | null;
  filters: QueueFilters;
  countries: Array<{ code: string; name: string }>;
  disabled: boolean;
  onFiltersChange: (filters: QueueFilters) => void;
  onPick: (id: number) => void;
  onRandom: () => void;
};

export function TournamentQueue({ queue, currentId, filters, countries, disabled, onFiltersChange, onPick, onRandom }: Props) {
  return (
    <section aria-label="Cola de torneos" className="flex min-h-0 flex-col gap-3 rounded-xl border border-border bg-surface p-4">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-2xl uppercase">
          Cola <span className="text-muted tabular-nums">· {queue.length}</span>
        </h2>
        <Button variant="secondary" size="sm" onClick={onRandom} disabled={disabled || queue.length === 0}>
          <Shuffle />
          Aleatorio <kbd className="text-muted">R</kbd>
        </Button>
      </div>
      <QueueFiltersBar filters={filters} countries={countries} onChange={onFiltersChange} />
      {queue.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted">No quedan torneos sin publicar con estos filtros.</p>
      ) : (
        <ol className="-mx-1 flex max-h-[60vh] flex-col gap-1 overflow-y-auto px-1 lg:max-h-[calc(100vh-320px)]">
          {queue.map((t) => (
            <li key={t.id}>
              <button
                type="button"
                disabled={disabled}
                onClick={() => onPick(t.id)}
                aria-current={t.id === currentId}
                className={cn(
                  "flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left transition-colors duration-150 outline-none hover:bg-surface-raised focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-50",
                  t.id === currentId && "bg-surface-raised ring-1 ring-accent",
                )}
              >
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{t.name}</span>
                  <span className="block truncate text-xs text-muted">
                    {t.countryCode ?? SCOPE_LABELS[t.scope]} · {CATEGORY_LABELS[t.category]}
                    {!t.active && " · Histórico"}
                  </span>
                </span>
                {t.status === "scored" && (
                  <span className="shrink-0 rounded-full border border-border px-2 py-0.5 text-xs text-muted">Con puntaje</span>
                )}
              </button>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

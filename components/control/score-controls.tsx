"use client";

import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { ScoreNumber, ScoreTierLabel } from "@/components/shared/score-number";

type Props = {
  value: number | null;
  disabled: boolean;
  onChange: (points: number | null) => void;
};

/** Input + slider de 0 a 100, con el número grande en el color de su rango. */
export function ScoreControls({ value, disabled, onChange }: Props) {
  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-end justify-between gap-4">
        <div className="flex flex-col">
          <ScoreNumber points={value} className="text-[120px] md:text-[160px]" />
          <ScoreTierLabel points={value} />
        </div>
        <label className="flex w-28 flex-col gap-1.5 text-xs font-semibold tracking-[0.2em] text-muted uppercase">
          Puntaje
          <Input
            type="number"
            inputMode="numeric"
            min={0}
            max={100}
            step={1}
            disabled={disabled}
            value={value ?? ""}
            onChange={(e) => {
              const raw = e.target.value;
              if (raw === "") return onChange(null);
              const n = Math.round(Number(raw));
              onChange(Number.isFinite(n) ? Math.min(100, Math.max(0, n)) : null);
            }}
            className="h-14 text-center font-display text-3xl tabular-nums md:text-3xl"
          />
        </label>
      </div>
      <Slider
        aria-label="Puntaje"
        min={0}
        max={100}
        step={1}
        disabled={disabled}
        value={[value ?? 0]}
        onValueChange={([v]) => onChange(v ?? 0)}
      />
    </div>
  );
}

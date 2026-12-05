"use client";

import { NativeSelect } from "@/components/ui/native-select";
import { CATEGORY_LABELS } from "@/lib/stream/labels";
import type { QueueFilters } from "@/lib/stream/queue";
import { cn } from "@/lib/utils";

type Props = {
  filters: QueueFilters;
  countries: Array<{ code: string; name: string }>;
  onChange: (filters: QueueFilters) => void;
};

const TEAM_TYPES: Array<{ value: QueueFilters["teamType"]; label: string }> = [
  { value: "all", label: "Todos" },
  { value: "club", label: "Clubes" },
  { value: "national", label: "Selecciones" },
];

export function QueueFiltersBar({ filters, countries, onChange }: Props) {
  return (
    <div className="flex flex-col gap-3">
      <div role="group" aria-label="Tipo de equipo" className="grid grid-cols-3 gap-1 rounded-lg bg-surface-raised p-1">
        {TEAM_TYPES.map(({ value, label }) => (
          <button
            key={value}
            type="button"
            aria-pressed={filters.teamType === value}
            onClick={() => onChange({ ...filters, teamType: value })}
            className={cn(
              "h-9 rounded-md text-sm font-semibold text-muted transition-colors duration-150 outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50",
              filters.teamType === value && "bg-background text-foreground",
            )}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <NativeSelect
          aria-label="País"
          value={filters.countryCode}
          onChange={(e) => onChange({ ...filters, countryCode: e.target.value })}
        >
          <option value="all">Todos los países</option>
          <option value="international">Internacionales</option>
          {countries.map((c) => (
            <option key={c.code} value={c.code}>
              {c.name}
            </option>
          ))}
        </NativeSelect>
        <NativeSelect
          aria-label="Categoría"
          value={filters.category}
          onChange={(e) => onChange({ ...filters, category: e.target.value as QueueFilters["category"] })}
        >
          <option value="all">Todas las categorías</option>
          {Object.entries(CATEGORY_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </NativeSelect>
      </div>
    </div>
  );
}

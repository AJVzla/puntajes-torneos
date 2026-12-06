"use client";

import { Search } from "lucide-react";
import Link from "next/link";
import { useDeferredValue, useMemo, useState } from "react";
import { TeamBadge } from "@/components/shared/team-badge";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { normalizeSearch } from "@/lib/scoring/palmares";
import type { DirectoryEntry } from "@/lib/teams/data";
import { cn } from "@/lib/utils";

type TeamType = "all" | "club" | "national";
const TEAM_TYPES: Array<{ value: TeamType; label: string }> = [
  { value: "all", label: "Todos" },
  { value: "club", label: "Clubes" },
  { value: "national", label: "Selecciones" },
];
const PAGE = 60;

type Props = { entries: DirectoryEntry[]; countries: Array<{ code: string; name: string }> };

/** Buscador de equipos: filtra mientras se escribe, sin importar acentos. */
export function TeamSearch({ entries, countries }: Props) {
  const [query, setQuery] = useState("");
  const [teamType, setTeamType] = useState<TeamType>("all");
  const [country, setCountry] = useState("all");
  const [limit, setLimit] = useState(PAGE);
  const deferredQuery = useDeferredValue(query);

  const results = useMemo(() => {
    const words = normalizeSearch(deferredQuery).split(" ").filter(Boolean);
    return entries.filter(
      (e) =>
        (teamType === "all" || e.team.type === teamType) &&
        (country === "all" || e.team.countryCode === country) &&
        words.every((w) => e.search.includes(w)),
    );
  }, [entries, deferredQuery, teamType, country]);

  return (
    <div className="flex flex-col gap-4">
      <label className="relative block">
        <span className="sr-only">Buscar equipo</span>
        <Search aria-hidden className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted" />
        <Input
          type="search"
          autoFocus
          autoComplete="off"
          placeholder="Buscá un club o una selección…"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setLimit(PAGE);
          }}
          className="h-14 pl-12 text-lg md:text-lg"
        />
      </label>
      <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_240px]">
        <div role="group" aria-label="Tipo de equipo" className="grid grid-cols-3 gap-1 rounded-lg bg-surface-raised p-1">
          {TEAM_TYPES.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              aria-pressed={teamType === value}
              onClick={() => setTeamType(value)}
              className={cn(
                "h-9 rounded-md text-sm font-semibold text-muted transition-colors duration-150 outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50",
                teamType === value && "bg-background text-foreground",
              )}
            >
              {label}
            </button>
          ))}
        </div>
        <NativeSelect aria-label="País" value={country} onChange={(e) => setCountry(e.target.value)}>
          <option value="all">Todos los países</option>
          {countries.map((c) => (
            <option key={c.code} value={c.code}>
              {c.name}
            </option>
          ))}
        </NativeSelect>
      </div>

      <p className="text-sm text-muted tabular-nums" aria-live="polite">
        {results.length === 1 ? "1 equipo" : `${results.length} equipos`}
      </p>

      {results.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border p-10 text-center">
          <p className="font-semibold">No encontramos ningún equipo campeón con ese nombre.</p>
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setTeamType("all");
              setCountry("all");
            }}
            className="rounded-md text-sm text-accent underline-offset-4 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            Limpiar búsqueda y filtros
          </button>
        </div>
      ) : (
        <ol className="flex flex-col gap-2">
          {results.slice(0, limit).map((e) => (
            <li key={e.team.slug}>
              <Link
                href={`/equipo/${e.team.slug}`}
                className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-4 rounded-xl border border-border bg-surface px-4 py-3 transition-colors duration-150 outline-none hover:bg-surface-raised focus-visible:ring-[3px] focus-visible:ring-ring/50"
              >
                <span className="flex w-12 justify-center">
                  <TeamBadge team={e.team} className={e.team.type === "national" ? "w-11" : "h-11 w-10"} />
                </span>
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{e.fullName}</span>
                  <span className="block truncate text-sm text-muted">
                    {e.team.type === "national" ? "Selección" : e.countryName} ·{" "}
                    {e.titles === 1 ? "1 título" : `${e.titles} títulos`}
                  </span>
                </span>
                <span className="flex flex-col items-end">
                  <span className="font-display text-3xl leading-none text-gold tabular-nums">{e.points}</span>
                  <span className="text-[11px] font-semibold tracking-[0.16em] text-muted uppercase">pts</span>
                </span>
              </Link>
            </li>
          ))}
        </ol>
      )}
      {results.length > limit && (
        <button
          type="button"
          onClick={() => setLimit((l) => l + PAGE)}
          className="h-12 rounded-lg border border-border text-sm font-semibold transition-colors duration-150 outline-none hover:bg-surface-raised focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          Ver más ({results.length - limit} restantes)
        </button>
      )}
    </div>
  );
}

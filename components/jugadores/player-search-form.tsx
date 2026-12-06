"use client";

import { LoaderCircle, Search } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";

type Props = { countries: Array<{ code: string; name: string }> };

/** Buscador de jugadores: escribe en la URL (?q=&pais=) y el servidor busca en la base. */
export function PlayerSearchForm({ countries }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [query, setQuery] = useState(params.get("q") ?? "");
  const [pending, startTransition] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  function navigate(next: { q?: string; pais?: string }) {
    const search = new URLSearchParams(params.toString());
    for (const [key, value] of Object.entries(next)) {
      if (value) search.set(key, value);
      else search.delete(key);
    }
    const qs = search.toString();
    startTransition(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
  }

  return (
    <div className="flex flex-col gap-2">
      <label className="relative block">
        <span className="sr-only">Buscar jugador</span>
        <Search aria-hidden className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted" />
        <Input
          type="search"
          autoFocus
          autoComplete="off"
          placeholder="Buscá un jugador…"
          value={query}
          onChange={(e) => {
            const value = e.target.value;
            setQuery(value);
            if (timer.current) clearTimeout(timer.current);
            timer.current = setTimeout(() => navigate({ q: value.trim() }), 250);
          }}
          className="h-14 pr-12 pl-12 text-lg md:text-lg"
        />
        {pending && (
          <LoaderCircle
            aria-label="Buscando"
            className="absolute top-1/2 right-4 size-5 -translate-y-1/2 animate-spin text-muted"
          />
        )}
      </label>
      <div className="sm:w-72">
        <NativeSelect
          aria-label="Selección del jugador"
          value={params.get("pais") ?? "all"}
          onChange={(e) => navigate({ pais: e.target.value === "all" ? "" : e.target.value })}
        >
          <option value="all">Todas las selecciones</option>
          {countries.map((c) => (
            <option key={c.code} value={c.code}>
              {c.name}
            </option>
          ))}
        </NativeSelect>
      </div>
    </div>
  );
}

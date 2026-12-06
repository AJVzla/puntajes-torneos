import type { Metadata } from "next";
import { Suspense } from "react";
import { PlayerResults } from "@/components/jugadores/player-results";
import { PlayerSearchForm } from "@/components/jugadores/player-search-form";
import { SourcesNote } from "@/components/jugadores/sources-note";
import { SearchTabs } from "@/components/shared/search-tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { loadPlayerCountries, searchPlayers } from "@/lib/players/data";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Jugadores · Puntajes de torneos" };

type SearchParams = PageProps<"/jugadores">["searchParams"];

export default function PlayersPage({ searchParams }: PageProps<"/jugadores">) {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-8 md:px-6 md:py-12">
      <header className="flex flex-col gap-3">
        <p className="text-xs font-semibold tracking-[0.2em] text-accent uppercase">Palmarés</p>
        <h1 className="font-display text-5xl leading-none uppercase md:text-7xl">Jugadores</h1>
        <p className="text-muted">
          Cada jugador suma los puntos de todos los títulos que ganó integrando el plantel campeón.
        </p>
        <SearchTabs active="/jugadores" />
      </header>
      <Suspense fallback={<Skeleton className="h-[104px] w-full" />}>
        <SearchForm />
      </Suspense>
      <Suspense fallback={<ResultsSkeleton />}>
        <Results searchParams={searchParams} />
      </Suspense>
      <SourcesNote />
    </main>
  );
}

async function SearchForm() {
  const supabase = await createClient();
  const countries = await loadPlayerCountries(supabase);
  return <PlayerSearchForm countries={countries} />;
}

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
}

async function Results({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const query = first(params.q).slice(0, 80);
  const country = first(params.pais);
  const supabase = await createClient();
  const { entries, total } = await searchPlayers(supabase, {
    query,
    country: /^[A-Z]{3}$/.test(country) ? country : null,
  });
  return <PlayerResults entries={entries} total={total} query={query} hasFilters={Boolean(query || country)} />;
}

function ResultsSkeleton() {
  return (
    <div className="flex flex-col gap-2" aria-label="Cargando jugadores">
      <Skeleton className="h-5 w-32" />
      {Array.from({ length: 8 }, (_, i) => (
        <Skeleton key={i} className="h-16 w-full rounded-xl" />
      ))}
    </div>
  );
}

import type { Metadata } from "next";
import { TeamDirectory } from "@/components/equipos/team-directory";
import { SearchTabs } from "@/components/shared/search-tabs";

export const metadata: Metadata = { title: "Equipos · Puntajes de torneos" };

export default function TeamsPage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-8 md:px-6 md:py-12">
      <header className="flex flex-col gap-2">
        <p className="text-xs font-semibold tracking-[0.2em] text-accent uppercase">Palmarés</p>
        <h1 className="font-display text-5xl leading-none uppercase md:text-7xl">Equipos</h1>
        <p className="text-muted">Todos los clubes y selecciones que ganaron alguno de los torneos, con sus puntos.</p>
        <SearchTabs active="/equipos" />
      </header>
      <TeamDirectory />
    </main>
  );
}

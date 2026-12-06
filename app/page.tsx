import { Settings2 } from "lucide-react";
import Link from "next/link";
import { TeamDirectory } from "@/components/equipos/team-directory";
import { SearchTabs } from "@/components/shared/search-tabs";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-8 md:px-6 md:py-12">
      <header className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-4">
          <p className="text-xs font-semibold tracking-[0.2em] text-accent uppercase">Ranking de palmarés</p>
          <Link
            href="/admin/control"
            className="inline-flex items-center gap-1.5 rounded-md text-sm text-muted transition-colors duration-150 outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            <Settings2 className="size-4" aria-hidden />
            Panel
          </Link>
        </div>
        <h1 className="font-display text-5xl leading-none uppercase md:text-7xl">¿Cuánto vale tu equipo?</h1>
        <p className="text-muted">
          Buscá un club, una selección o un jugador y mirá todo lo que ganó y cuántos puntos suma.
        </p>
        <SearchTabs active="/equipos" />
      </header>
      <TeamDirectory />
    </main>
  );
}

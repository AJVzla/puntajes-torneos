import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PalmaresSection } from "@/components/equipo/palmares-section";
import { PlayerHeader } from "@/components/jugador/player-header";
import { SourcesNote } from "@/components/jugadores/sources-note";
import { Skeleton } from "@/components/ui/skeleton";
import { loadPlayerProfile } from "@/lib/players/data";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Ficha de jugador · Puntajes de torneos" };

export default function PlayerPage({ params }: PageProps<"/jugador/[slug]">) {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-6 md:px-6 md:py-10">
      <Link
        href="/jugadores"
        className="inline-flex w-fit items-center gap-2 rounded-md text-sm text-muted transition-colors duration-150 outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        <ArrowLeft className="size-4" aria-hidden />
        Buscar otro jugador
      </Link>
      <Suspense fallback={<PlayerSkeleton />}>
        <PlayerProfileView params={params} />
      </Suspense>
      <SourcesNote />
    </main>
  );
}

async function PlayerProfileView({ params }: { params: PageProps<"/jugador/[slug]">["params"] }) {
  const { slug } = await params;
  const supabase = await createClient();
  const profile = await loadPlayerProfile(supabase, slug);
  if (!profile) notFound();

  const { palmares } = profile;
  const pending = palmares.titles - palmares.scoredTitles;
  return (
    <>
      <PlayerHeader profile={profile} />
      {pending > 0 && (
        <p className="text-sm text-muted">
          {pending === palmares.titles
            ? "Todavía no se puntuó ninguno de sus torneos: los títulos aparecen, pero no suman."
            : `${pending} de ${palmares.titles} títulos todavía no suman: su torneo no tiene puntaje.`}
        </p>
      )}
      <PalmaresSection label="Títulos" palmares={palmares} showLabel={false} />
    </>
  );
}

function PlayerSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-label="Cargando ficha">
      <Skeleton className="h-40 w-full rounded-2xl" />
      {Array.from({ length: 3 }, (_, i) => (
        <Skeleton key={i} className="h-20 w-full rounded-xl" />
      ))}
    </div>
  );
}

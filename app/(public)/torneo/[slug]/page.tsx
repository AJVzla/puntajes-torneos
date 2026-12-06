import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { TopWinners } from "@/components/stream/top-winners";
import { ChampionsList } from "@/components/torneo/champions-list";
import { TournamentHeader } from "@/components/torneo/tournament-header";
import { Skeleton } from "@/components/ui/skeleton";
import { createClient } from "@/lib/supabase/server";
import { loadTournamentProfile } from "@/lib/tournaments/data";

export const metadata: Metadata = { title: "Ficha del torneo · Puntajes de torneos" };

export default function TournamentPage({ params }: PageProps<"/torneo/[slug]">) {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-6 md:px-6 md:py-10">
      <Link
        href="/equipos"
        className="inline-flex w-fit items-center gap-2 rounded-md text-sm text-muted transition-colors duration-150 outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        <ArrowLeft className="size-4" aria-hidden />
        Buscar un equipo
      </Link>
      <Suspense fallback={<TournamentSkeleton />}>
        <TournamentProfileView params={params} />
      </Suspense>
    </main>
  );
}

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-xl border border-border bg-surface p-4">
      <dt className="text-[11px] font-semibold tracking-[0.16em] text-muted uppercase">{label}</dt>
      <dd className="min-w-0 font-display text-3xl leading-none tabular-nums">{children}</dd>
    </div>
  );
}

async function TournamentProfileView({ params }: { params: PageProps<"/torneo/[slug]">["params"] }) {
  const { slug } = await params;
  const supabase = await createClient();
  const profile = await loadTournamentProfile(supabase, slug);
  if (!profile) notFound();
  const { facts } = profile;

  return (
    <>
      <TournamentHeader profile={profile} />
      {facts.description && <p className="max-w-3xl leading-relaxed text-muted text-pretty">{facts.description}</p>}
      <dl className="grid grid-cols-2 gap-2 md:grid-cols-3">
        <Stat label="Frecuencia">
          <span className="font-sans text-base font-semibold">{facts.frequency ?? "—"}</span>
        </Stat>
        <Stat label={facts.active ? "Se juega desde" : "Se jugó desde"}>{facts.since ?? "—"}</Stat>
        {!facts.active && <Stat label="Última edición">{facts.until ?? "—"}</Stat>}
      </dl>
      <TopWinners steps={facts.topWinners} linked />
      <ChampionsList seasons={facts.champions} />
    </>
  );
}

function TournamentSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-label="Cargando ficha">
      <Skeleton className="h-40 w-full rounded-2xl" />
      <Skeleton className="h-24 w-full rounded-xl" />
      <div className="grid gap-2 md:grid-cols-2">
        {Array.from({ length: 8 }, (_, i) => (
          <Skeleton key={i} className="h-14 w-full rounded-xl" />
        ))}
      </div>
    </div>
  );
}

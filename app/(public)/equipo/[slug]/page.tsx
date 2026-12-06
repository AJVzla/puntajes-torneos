import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PalmaresSection } from "@/components/equipo/palmares-section";
import { TeamHeader } from "@/components/equipo/team-header";
import { Skeleton } from "@/components/ui/skeleton";
import { createClient } from "@/lib/supabase/server";
import { loadTeamProfile } from "@/lib/teams/data";

export const metadata: Metadata = { title: "Ficha de equipo · Puntajes de torneos" };

export default function TeamPage({ params }: PageProps<"/equipo/[slug]">) {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-6 md:px-6 md:py-10">
      <Link
        href="/equipos"
        className="inline-flex w-fit items-center gap-2 rounded-md text-sm text-muted transition-colors duration-150 outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        <ArrowLeft className="size-4" aria-hidden />
        Buscar otro equipo
      </Link>
      <Suspense fallback={<TeamSkeleton />}>
        <TeamProfileView params={params} />
      </Suspense>
    </main>
  );
}

async function TeamProfileView({ params }: { params: PageProps<"/equipo/[slug]">["params"] }) {
  const { slug } = await params;
  const supabase = await createClient();
  const profile = await loadTeamProfile(supabase, slug);
  if (!profile) notFound();

  const pending = profile.titles - profile.scoredTitles;
  return (
    <>
      <TeamHeader profile={profile} />
      {pending > 0 && (
        <p className="text-sm text-muted">
          {pending === profile.titles
            ? "Todavía no se puntuó ninguno de sus torneos: los títulos aparecen, pero no suman."
            : `${pending} de ${profile.titles} títulos todavía no suman: su torneo no tiene puntaje.`}
        </p>
      )}
      {profile.sections.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border p-10 text-center text-muted">
          Este equipo no tiene títulos cargados.
        </p>
      ) : (
        profile.sections.map((section) => (
          <PalmaresSection
            key={section.category}
            label={section.label}
            palmares={section.palmares}
            showLabel={profile.sections.length > 1}
          />
        ))
      )}
    </>
  );
}

function TeamSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-label="Cargando ficha">
      <Skeleton className="h-40 w-full rounded-2xl" />
      {Array.from({ length: 5 }, (_, i) => (
        <Skeleton key={i} className="h-20 w-full rounded-xl" />
      ))}
    </div>
  );
}

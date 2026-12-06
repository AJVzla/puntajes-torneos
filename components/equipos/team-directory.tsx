import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { createClient } from "@/lib/supabase/server";
import { loadTeamDirectory } from "@/lib/teams/data";
import { TeamSearch } from "./team-search";

/** Buscador con los datos del servidor (equipos campeones con sus títulos y puntos). */
export function TeamDirectory() {
  return (
    <Suspense fallback={<DirectorySkeleton />}>
      <DirectoryData />
    </Suspense>
  );
}

async function DirectoryData() {
  const supabase = await createClient();
  const data = await loadTeamDirectory(supabase);
  return <TeamSearch {...data} />;
}

function DirectorySkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-label="Cargando equipos">
      <Skeleton className="h-14 w-full" />
      <Skeleton className="h-11 w-full" />
      {Array.from({ length: 8 }, (_, i) => (
        <Skeleton key={i} className="h-16 w-full rounded-xl" />
      ))}
    </div>
  );
}

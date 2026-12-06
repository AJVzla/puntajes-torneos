import Link from "next/link";
import { TeamBadge } from "@/components/shared/team-badge";
import type { TeamRef } from "@/lib/stream/facts";
import { cn } from "@/lib/utils";

/** Escudo o bandera + nombre, con link a la ficha del equipo. */
export function TeamLink({ team, className }: { team: TeamRef; className?: string }) {
  return (
    <Link
      href={`/equipo/${team.slug}`}
      className={cn(
        "group flex min-w-0 items-center gap-2 rounded-md outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
        className,
      )}
    >
      <TeamBadge team={team} className="w-7" />
      <span className="truncate font-semibold underline-offset-4 transition-colors duration-150 group-hover:text-accent group-hover:underline">
        {team.name}
      </span>
    </Link>
  );
}

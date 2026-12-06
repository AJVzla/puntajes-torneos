import { TeamBadge } from "@/components/shared/team-badge";
import type { TeamProfile } from "@/lib/teams/data";

/** Cabecera de la ficha: escudo o bandera, nombre y el total de puntos en grande. */
export function TeamHeader({ profile }: { profile: TeamProfile }) {
  return (
    <header className="flex flex-col gap-6 rounded-2xl border border-border bg-surface p-5 md:flex-row md:items-center md:justify-between md:p-8">
      <div className="flex min-w-0 items-center gap-4 md:gap-6">
        <TeamBadge
          team={profile.team}
          className={profile.team.type === "national" ? "w-20 md:w-28" : "h-[72px] w-16 md:h-28 md:w-24"}
        />
        <div className="flex min-w-0 flex-col gap-1">
          <p className="text-xs font-semibold tracking-[0.2em] text-accent uppercase">
            {profile.team.type === "national" ? "Selección" : "Club"} · {profile.countryName}
          </p>
          <h1 className="font-display text-4xl leading-none uppercase md:text-6xl">{profile.fullName}</h1>
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-3 md:flex md:gap-8">
        <div className="flex flex-col md:items-end">
          <dt className="text-[11px] font-semibold tracking-[0.16em] text-muted uppercase">Títulos</dt>
          <dd className="font-display text-5xl tabular-nums md:text-6xl">{profile.titles}</dd>
        </div>
        <div className="flex flex-col md:items-end">
          <dt className="text-[11px] font-semibold tracking-[0.16em] text-muted uppercase">Puntos totales</dt>
          <dd className="font-display text-5xl text-gold tabular-nums md:text-7xl">{profile.total}</dd>
        </div>
      </dl>
    </header>
  );
}

import { Trophy } from "lucide-react";
import { Flag } from "@/components/shared/team-badge";
import { ScoreNumber, ScoreTierLabel } from "@/components/shared/score-number";
import { CATEGORY_LABELS, SCOPE_LABELS, TEAM_TYPE_LABELS } from "@/lib/stream/labels";
import type { TournamentProfile } from "@/lib/tournaments/data";

/** Cabecera de la ficha del torneo: tipo, nombre, ediciones y el puntaje publicado. */
export function TournamentHeader({ profile }: { profile: TournamentProfile }) {
  const eyebrow = [
    TEAM_TYPE_LABELS[profile.teamType],
    profile.country?.name ?? SCOPE_LABELS[profile.scope],
    profile.category === "senior" ? null : CATEGORY_LABELS[profile.category],
  ].filter(Boolean);
  const editions = profile.facts.editionsCount;

  return (
    <header className="flex flex-col gap-6 rounded-2xl border border-border bg-surface p-5 md:flex-row md:items-center md:justify-between md:p-8">
      <div className="flex min-w-0 items-center gap-4 md:gap-6">
        {profile.country ? (
          <Flag code={profile.country.code} className="w-20 md:w-28" />
        ) : (
          <span className="flex size-16 shrink-0 items-center justify-center rounded-xl border border-border bg-background md:size-24">
            <Trophy className="size-8 text-gold md:size-12" aria-hidden />
          </span>
        )}
        <div className="flex min-w-0 flex-col gap-1">
          <p className="text-xs font-semibold tracking-[0.2em] text-accent uppercase">{eyebrow.join(" · ")}</p>
          <h1 className="font-display text-4xl leading-none text-balance uppercase md:text-6xl">{profile.name}</h1>
          <p className="text-sm text-muted">{profile.organizer}</p>
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-3 md:flex md:shrink-0 md:gap-8">
        <div className="flex flex-col md:items-end">
          <dt className="text-[11px] font-semibold tracking-[0.16em] text-muted uppercase">
            {editions === 1 ? "Edición" : "Ediciones"}
          </dt>
          <dd className="font-display text-5xl tabular-nums md:text-6xl">{editions}</dd>
        </div>
        <div className="flex flex-col md:items-end">
          <dt className="text-[11px] font-semibold tracking-[0.16em] text-muted uppercase">Puntaje</dt>
          {profile.points === null ? (
            <dd className="flex h-12 items-center text-sm font-semibold text-muted md:h-[4.5rem]">Sin puntuar</dd>
          ) : (
            <dd className="flex flex-col md:items-end">
              <ScoreNumber points={profile.points} className="text-5xl md:text-7xl" />
              <ScoreTierLabel points={profile.points} />
            </dd>
          )}
        </div>
      </dl>
    </header>
  );
}

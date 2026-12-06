import { ExternalLink } from "lucide-react";
import type { PlayerProfile } from "@/lib/players/data";
import { PlayerAvatar } from "./player-avatar";

const birthFormat = new Intl.DateTimeFormat("es-AR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/** Cabecera de la ficha del jugador: nombre, selección y el total de puntos en grande. */
export function PlayerHeader({ profile }: { profile: PlayerProfile }) {
  const details = [
    profile.countryName,
    profile.birthDate ? `Nació el ${birthFormat.format(new Date(`${profile.birthDate}T00:00:00Z`))}` : null,
  ].filter(Boolean);
  return (
    <header className="flex flex-col gap-6 rounded-2xl border border-border bg-surface p-5 md:flex-row md:items-center md:justify-between md:p-8">
      <div className="flex min-w-0 items-center gap-4 md:gap-6">
        <PlayerAvatar name={profile.name} countryCode={profile.countryCode} className="size-20 text-3xl md:size-28 md:text-4xl" />
        <div className="flex min-w-0 flex-col gap-1">
          <p className="text-xs font-semibold tracking-[0.2em] text-accent uppercase">Jugador</p>
          <h1 className="font-display text-4xl leading-none uppercase md:text-6xl">{profile.name}</h1>
          {details.length > 0 && <p className="text-sm text-muted">{details.join(" · ")}</p>}
          {profile.wikipedia && (
            <a
              href={`https://en.wikipedia.org/wiki/${encodeURIComponent(profile.wikipedia.replace(/ /g, "_"))}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex w-fit items-center gap-1 rounded-sm text-sm text-muted underline-offset-4 outline-none hover:text-foreground hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50"
            >
              Wikipedia
              <ExternalLink className="size-3.5" aria-hidden />
            </a>
          )}
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-3 md:flex md:gap-8">
        <div className="flex flex-col md:items-end">
          <dt className="text-[11px] font-semibold tracking-[0.16em] text-muted uppercase">Títulos</dt>
          <dd className="font-display text-5xl tabular-nums md:text-6xl">{profile.palmares.titles}</dd>
        </div>
        <div className="flex flex-col md:items-end">
          <dt className="text-[11px] font-semibold tracking-[0.16em] text-muted uppercase">Puntos totales</dt>
          <dd className="font-display text-5xl text-gold tabular-nums md:text-7xl">{profile.palmares.total}</dd>
        </div>
      </dl>
    </header>
  );
}

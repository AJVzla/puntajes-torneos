import Image from "next/image";
import type { TeamRef } from "@/lib/stream/facts";
import { cn } from "@/lib/utils";

const SKIP_WORDS = new Set(["de", "del", "la", "el", "fc", "cf", "ac", "sc", "club"]);

/** "Boca Juniors" -> "BJ" · "Paris Saint-Germain" -> "PSG" · "Schalke 04" -> "SC" · "Ajax" -> "AJ" */
export function teamInitials(name: string): string {
  const tokens = name.split(/[\s-]+/).filter((w) => /^\p{L}/u.test(w));
  const words = tokens.filter((w) => !SKIP_WORDS.has(w.toLowerCase()));
  const base = words.length > 0 ? words : tokens;
  if (base.length === 0) return name.slice(0, 2).toUpperCase();
  if (base.length === 1) return base[0].slice(0, 2).toUpperCase();
  return base
    .slice(0, 3)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
}

export function Flag({ code, className }: { code: string; className?: string }) {
  return (
    <Image
      src={`/flags/${code.toLowerCase()}.svg`}
      alt=""
      width={40}
      height={30}
      unoptimized
      className={cn("aspect-[4/3] shrink-0 rounded-[3px] object-cover ring-1 ring-white/15", className)}
    />
  );
}

/** Escudo genérico (iniciales) para clubes sin escudo cargado, con la bandera del país. */
function GenericCrest({ team, className }: { team: TeamRef; className?: string }) {
  return (
    <span className={cn("relative inline-flex shrink-0", className)}>
      <svg viewBox="0 0 40 46" className="size-full" aria-hidden>
        <path d="M20 1 38 7v15c0 12-8 19-18 23C10 41 2 34 2 22V7z" className="fill-surface-raised stroke-border" strokeWidth="2" />
        <text x="20" y="27" textAnchor="middle" className="fill-foreground font-display text-[15px]">
          {teamInitials(team.name)}
        </text>
      </svg>
      {team.countryCode && <Flag code={team.countryCode} className="absolute -right-1 -bottom-0.5 w-1/2" />}
    </span>
  );
}

/** Bandera para selecciones; escudo (o escudo genérico) para clubes. */
export function TeamBadge({ team, className }: { team: TeamRef; className?: string }) {
  if (team.type === "national") return <Flag code={team.countryCode} className={cn("w-8", className)} />;
  if (team.crestUrl) {
    return (
      <Image
        src={team.crestUrl}
        alt=""
        width={40}
        height={40}
        unoptimized
        className={cn("size-8 shrink-0 object-contain", className)}
      />
    );
  }
  return <GenericCrest team={team} className={cn("h-9 w-8", className)} />;
}

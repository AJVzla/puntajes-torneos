import { Flag } from "@/components/shared/team-badge";
import { cn } from "@/lib/utils";

/** "Lionel Messi" -> "LM" · "Pelé" -> "PE" · "Alfredo Di Stéfano" -> "AS" */
export function playerInitials(name: string): string {
  const words = name.split(/\s+/).filter((w) => /^\p{L}/u.test(w));
  if (words.length === 0) return name.slice(0, 2).toUpperCase();
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[words.length - 1][0]}`.toUpperCase();
}

/** No tenemos fotos: iniciales en un círculo con la bandera de su selección. */
export function PlayerAvatar({
  name,
  countryCode,
  className,
}: {
  name: string;
  countryCode: string | null;
  className?: string;
}) {
  return (
    <span className={cn("relative inline-flex size-11 shrink-0", className)} aria-hidden>
      <span className="flex size-full items-center justify-center rounded-full border border-border bg-surface-raised font-display text-foreground">
        {playerInitials(name)}
      </span>
      {countryCode && <Flag code={countryCode} className="absolute -right-1 -bottom-0.5 w-1/2" />}
    </span>
  );
}

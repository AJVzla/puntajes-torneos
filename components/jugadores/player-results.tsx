import Link from "next/link";
import { PlayerAvatar } from "@/components/jugador/player-avatar";
import { PLAYER_PAGE_SIZE, type PlayerEntry } from "@/lib/players/data";

type Props = { entries: PlayerEntry[]; total: number; query: string; hasFilters: boolean };

/** Lista de jugadores ordenada por puntos. Muestra los primeros PLAYER_PAGE_SIZE. */
export function PlayerResults({ entries, total, query, hasFilters }: Props) {
  if (entries.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border p-10 text-center">
        <p className="font-semibold">
          {hasFilters
            ? `No encontramos ningún jugador campeón${query ? ` que se llame “${query}”` : ""}.`
            : "Todavía no hay jugadores cargados."}
        </p>
        {hasFilters && (
          <Link
            href="/jugadores"
            className="rounded-md text-sm text-accent underline-offset-4 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            Limpiar búsqueda y filtros
          </Link>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted tabular-nums" aria-live="polite">
        {total === 1 ? "1 jugador" : `${total.toLocaleString("es-AR")} jugadores`}
        {total > entries.length && ` · mostrando los ${entries.length} con más puntos`}
      </p>
      <ol className="flex flex-col gap-2">
        {entries.map((p) => (
          <li key={p.slug}>
            <Link
              href={`/jugador/${p.slug}`}
              className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-4 rounded-xl border border-border bg-surface px-4 py-3 transition-colors duration-150 outline-none hover:bg-surface-raised focus-visible:ring-[3px] focus-visible:ring-ring/50"
            >
              <PlayerAvatar name={p.name} countryCode={p.countryCode} />
              <span className="min-w-0">
                <span className="block truncate font-semibold">{p.name}</span>
                <span className="block truncate text-sm text-muted">
                  {p.titles === 1 ? "1 título" : `${p.titles} títulos`}
                  {p.scoredTitles < p.titles && ` · ${p.titles - p.scoredTitles} sin puntuar`}
                </span>
              </span>
              <span className="flex flex-col items-end">
                <span className="font-display text-3xl leading-none text-gold tabular-nums">{p.points}</span>
                <span className="text-[11px] font-semibold tracking-[0.16em] text-muted uppercase">pts</span>
              </span>
            </Link>
          </li>
        ))}
      </ol>
      {total > PLAYER_PAGE_SIZE && (
        <p className="text-center text-sm text-muted">Escribí un nombre para encontrar al resto.</p>
      )}
    </div>
  );
}

import Link from "next/link";
import { cn } from "@/lib/utils";

const TABS = [
  { href: "/equipos", label: "Equipos" },
  { href: "/jugadores", label: "Jugadores" },
] as const;

/** Pestañas para pasar del buscador de equipos al de jugadores. */
export function SearchTabs({ active }: { active: "/equipos" | "/jugadores" }) {
  return (
    <nav aria-label="Qué buscar" className="grid w-full grid-cols-2 gap-1 rounded-lg bg-surface-raised p-1 sm:w-72">
      {TABS.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          aria-current={tab.href === active ? "page" : undefined}
          className={cn(
            "flex h-10 items-center justify-center rounded-md text-sm font-semibold text-muted transition-colors duration-150 outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50",
            tab.href === active && "bg-background text-foreground",
          )}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}

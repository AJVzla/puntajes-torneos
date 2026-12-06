"use client";

import { RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function PlayersError({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
      <p className="font-display text-3xl uppercase">No se pudo cargar la lista de jugadores</p>
      <p className="text-muted">Revisá la conexión y probá de nuevo.</p>
      <Button onClick={reset}>
        <RotateCw />
        Reintentar
      </Button>
    </main>
  );
}

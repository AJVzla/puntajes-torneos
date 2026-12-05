"use client";

import { RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function ControlError({ error, reset }: { error: Error; reset: () => void }) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
      <h1 className="font-display text-4xl uppercase">No se pudo cargar el panel</h1>
      <p className="max-w-md text-muted">{error.message}</p>
      <Button onClick={reset}>
        <RotateCw />
        Reintentar
      </Button>
    </main>
  );
}

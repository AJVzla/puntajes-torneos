import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function PlayerNotFound() {
  return (
    <div className="flex flex-col items-center gap-4 py-16 text-center">
      <p className="font-display text-4xl uppercase">Jugador no encontrado</p>
      <p className="text-muted">No hay ningún jugador con esa dirección.</p>
      <Button asChild>
        <Link href="/jugadores">Buscar un jugador</Link>
      </Button>
    </div>
  );
}

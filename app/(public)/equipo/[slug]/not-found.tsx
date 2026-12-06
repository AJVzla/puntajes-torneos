import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function TeamNotFound() {
  return (
    <div className="flex flex-col items-center gap-4 py-16 text-center">
      <p className="font-display text-4xl uppercase">Equipo no encontrado</p>
      <p className="text-muted">No hay ningún equipo con esa dirección.</p>
      <Button asChild>
        <Link href="/equipos">Buscar un equipo</Link>
      </Button>
    </div>
  );
}

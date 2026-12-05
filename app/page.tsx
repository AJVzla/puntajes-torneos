export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 px-6 text-center">
      <p className="text-sm font-semibold uppercase tracking-[0.2em] text-accent">
        En construcción
      </p>
      <h1 className="font-display text-6xl uppercase leading-none md:text-8xl">
        Ranking de palmarés
      </h1>
      <p className="max-w-md text-lg text-muted">
        Los torneos se puntúan en vivo. El ranking de clubes y selecciones
        aparece acá a medida que se revelan los puntajes.
      </p>
    </main>
  );
}

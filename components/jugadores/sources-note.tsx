const linkClass =
  "rounded-sm underline underline-offset-2 outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50";

/** Atribución obligatoria de los datos de planteles (CC-BY-SA 4.0). */
export function SourcesNote() {
  return (
    <p className="text-xs leading-relaxed text-muted">
      Planteles del Mundial 1930–2022:{" "}
      <a href="https://github.com/jfjelstul/worldcup" className={linkClass}>
        The Fjelstul World Cup Database
      </a>{" "}
      © 2023 Joshua C. Fjelstul, Ph.D., bajo licencia{" "}
      <a href="https://creativecommons.org/licenses/by-sa/4.0/" className={linkClass}>
        CC-BY-SA 4.0
      </a>
      . Adaptado: solo los planteles campeones, con nombres de países en español.
    </p>
  );
}

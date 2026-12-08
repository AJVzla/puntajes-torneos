# Jugadores campeones

Cada `.csv` de esta carpeta lista jugadores que integraron un plantel campeón.
`pnpm db:seed:generate` los convierte en `supabase/seed/04*_jugadores_*.sql` (en partes de hasta 200 KB, porque la API de Supabase rechaza consultas grandes con un error 413).

## Formato

| Columna | Qué va |
|---|---|
| `torneo` | slug del torneo (como en `docs/campeones/`) |
| `temporada` | temporada tal como figura en `docs/campeones/` |
| `equipo` | campeón tal como figura en `docs/campeones/` (país o club) |
| `jugador` | nombre para mostrar |
| `wikipedia` | título del artículo en Wikipedia en inglés (la clave del jugador) |
| `nacimiento` | `AAAA-MM-DD` (opcional) |
| `pais` | código FIFA de su selección (opcional) |
| `fuente` | de dónde sale el dato |

Criterio: en selecciones cuenta la lista oficial del torneo; en clubes, el plantel
completo de la temporada. El seed falla si una fila nombra un título que no está en
`docs/campeones/`: nunca se inventa un título.

## Bajar planteles de Wikipedia

`pnpm squads:download` (en tu PC: desde la nube Wikipedia está bloqueada) baja de
Wikipedia en inglés los planteles campeones y escribe:

| Grupo | Archivo | De dónde sale el plantel |
|---|---|---|
| `mundial` | `mundial-wikipedia.csv` | "2026 FIFA World Cup squads" (solo los Mundiales que no están en `mundial.csv`) |
| `eurocopa` | `eurocopa.csv` | "UEFA Euro 2024 squads", "1964 European Nations' Cup squads"... |
| `copa-america` | `copa-america.csv` | "2024 Copa América squads", "1916 South American Championship squads"... |
| `champions` | `champions.csv` | página de temporada del campeón ("2023–24 Real Madrid CF season") |
| `libertadores` | `libertadores.csv` | página de temporada del campeón ("2018 Club Atlético River Plate season") |
| `mundial-de-clubes` | `mundial-de-clubes.csv` | ídem; para los europeos, la temporada en curso cuando se jugó |
| `liga-<país>` | `liga-<país>.csv` | temporada del campeón de liga ("1999–2000 Deportivo de La Coruña season"). Países: `argentina`, `brasil`, `espana`, `italia`, `inglaterra`, `francia`, `alemania`, `paises-bajos`, `portugal` |
| `copas-<país>`, `copas-internacionales` | `copas-<país>.csv` | temporada del campeón de la copa o supercopa: la del título ("2013–14"); las supercopas de agosto y la Intercontinental, la que arranca ese año. Atajo: `copas` |

- Se puede pedir solo algunos grupos: `pnpm squads:download eurocopa champions`.
- Sin grupos baja solo los grandes internacionales. Ligas y copas son más de mil temporadas
  cada una y se piden aparte: `pnpm squads:download ligas`, `pnpm squads:download copas` o
  un país (`liga-espana`, `copas-espana`).
- En Argentina, el Apertura/Inicial busca la temporada que arranca ese año ("1998–99") y el
  Clausura/Final la que termina; si no está, la del año. Antes de los años 90 casi no hay
  páginas de temporada: esos títulos quedan sin plantel.
- Los campeones salen de `docs/campeones/`. El artículo de Wikipedia de cada club está en
  `fuentes/clubes-wikipedia.csv` o, si no está ahí, en `docs/escudos-wikipedia.csv`.
- En clubes cuenta el plantel de la temporada, sin las secciones de cedidos, juveniles,
  reservas ni transferencias. Se lee de las plantillas `{{Fs player}}` / `{{fb si player}}` o,
  si la página no las usa, de la tabla o la lista del plantel (viñetas o "Defenders: ..."),
  sin el cuerpo técnico; si eso trae menos de 11, de la tabla de estadísticas (todos los
  que jugaron: la revisión lo marca para mirarlo).
- Al final, el script guarda en `squads-paginas/` (no se commitea) el texto de las páginas
  que existen pero de las que no salió un plantel completo, para mejorar la lectura.
- Si la temporada no está en Wikipedia en inglés, se busca en español y en portugués. Los
  jugadores se llevan a su artículo en inglés vía Wikidata.
- Libertadores sin plantel en ninguna Wikipedia (sobre todo de los 60 a los 80): se
  cargan los jugadores de las finales (titulares y suplentes de la página "… Copa
  Libertadores finals"). Es la excepción al criterio de plantel completo, decidida para
  no dejar esos títulos vacíos; la revisión lo marca como "jugadores de las finales".
- La fecha de nacimiento sale de Wikidata (o de la página). Un jugador que ya figura en
  otro CSV conserva su nombre, fecha y país, así sale igual en todos lados.
- Si un título no sale (o sale con la página equivocada), anotá la página correcta en
  `fuentes/paginas.csv` (`torneo,temporada,pagina`; la página puede llevar el idioma: `es:Título`) y volvé a correr. Si un título falla,
  se conserva lo que ya había en el CSV.
- Guarda lo que baja en `.squads-cache/` (no se commitea): si se corta internet, reintenta solo, y si el script se cae, la próxima corrida retoma rápido. `--sin-cache` baja todo de nuevo.
- Al final escribe `squads-revision.html` (no se commitea): qué página se usó en cada
  título, cuántos jugadores salieron y los problemas en rojo.

## Fuentes

- `mundial.csv`: planteles campeones de la Copa Mundial 1930–2022, de
  [The Fjelstul World Cup Database](https://github.com/jfjelstul/worldcup),
  © 2023 Joshua C. Fjelstul, Ph.D., bajo licencia
  [CC-BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
  Cambios: solo los planteles campeones, países en español y códigos FIFA de este
  proyecto (Alemania Federal = Alemania). Este archivo se comparte bajo la misma licencia.
  Se regenera con `scripts/import-worldcup-squads.ts`.
- Los demás `.csv`: planteles de artículos de [Wikipedia en inglés](https://en.wikipedia.org/)
  (el link de cada página está en la columna `fuente`), bajo licencia
  [CC-BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/); fechas de nacimiento
  de [Wikidata](https://www.wikidata.org/) (CC0).

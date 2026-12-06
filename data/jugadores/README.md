# Jugadores campeones

Cada `.csv` de esta carpeta lista jugadores que integraron un plantel campeón.
`pnpm db:seed:generate` los convierte en `supabase/seed/04_jugadores.sql`.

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

## Fuentes

- `mundial.csv`: planteles campeones de la Copa Mundial 1930–2022, de
  [The Fjelstul World Cup Database](https://github.com/jfjelstul/worldcup),
  © 2023 Joshua C. Fjelstul, Ph.D., bajo licencia
  [CC-BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
  Cambios: solo los planteles campeones, países en español y códigos FIFA de este
  proyecto (Alemania Federal = Alemania). Este archivo se comparte bajo la misma licencia.
  Se regenera con `scripts/import-worldcup-squads.ts`.

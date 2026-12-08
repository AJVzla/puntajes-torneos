# CLAUDE.md

> Contexto permanente del proyecto. Leelo completo antes de cada tarea.
> Lo que está entre [corchetes] todavía está por definir.

---

## 1. Proyecto

- **Nombre:** [nombre de la app]
- **Qué es:** una app para **puntuar en vivo, durante un stream**, los torneos oficiales de fútbol masculino. El streamer le pone a cada torneo un puntaje de **0 a 100**, que es el valor de ganar ese título. Con esos puntajes, la app arma un **ranking ponderado de palmarés** de clubes y selecciones.
- **Alcance geográfico:** Argentina, Brasil, España, Italia, Inglaterra, Francia, Alemania, Países Bajos y Portugal, más todos los torneos internacionales (FIFA, UEFA, CONMEBOL) donde participan sus clubes o selecciones.
- **Quién puntúa:** solo el streamer (admin). El chat mira y opina, pero **no vota** dentro de la app.
- **Plataformas de stream:** varias a la vez (Twitch, YouTube, Kick). La app **no se integra con ninguna plataforma**: la vista en vivo se captura en OBS como *Browser Source* y el multistream lo resuelve OBS o Restream.
- **Objetivo del MVP:** poder hacer un stream fluido y lindo puntuando torneos uno por uno, y que al final exista un ranking público de clubes y selecciones calculado con esos puntajes.

### Funciones del MVP (en orden de prioridad)
1. **Catálogo de torneos:** todos los torneos de `docs/torneos.md` cargados, **sin puntaje** al principio (estado "pendiente").
2. **Modo stream: panel de control (privado).** Lo usa el streamer en otra pantalla o en el celular para:
   - elegir el próximo torneo de la cola, o uno al azar;
   - mostrar en pantalla la presentación del torneo;
   - escribir o ajustar el puntaje (input + slider de 0 a 100);
   - **revelar** el puntaje con animación;
   - deshacer o corregir un puntaje ya revelado.
3. **Modo stream: vista en vivo (lo que ve el público).** Una ruta pensada para OBS (1920×1080) que muestra:
   - la presentación del torneo: nombre, logo, organizador, categoría, frecuencia, últimos campeones y máximos ganadores;
   - el reveal del puntaje con animación;
   - una tabla de "torneos puntuados" que se va armando durante el stream.
   Se sincroniza en tiempo real con el panel de control.
4. **Rankings públicos:** ranking de clubes y ranking de selecciones, calculados con los puntajes revelados. Filtros por país, período, ámbito y categoría.
5. **Ficha de equipo:** palmarés del club o la selección con cada título, año, torneo y puntos, más el total.
6. **Admin de datos:** CRUD de torneos, equipos, ediciones y campeones (carga manual).

### Fuera de alcance v1 (NO construir todavía)
- Votación del chat o cualquier integración con las APIs de Twitch, YouTube o Kick.
- Fútbol femenino.
- Segundas divisiones y ascensos.
- Torneos estaduales de Brasil (Paulistão, Carioca, etc.) y regionales (Copa do Nordeste, etc.).
- Amistosos y torneos de invitación (Trofeo Joan Gamper, Torneo Maurice Revello / Toulon, etc.).
- Torneos juveniles de clubes (UEFA Youth League, Libertadores Sub-20, etc.).
- Eliminatorias y clasificatorios (no otorgan título).
- Consumo de APIs externas de datos.
- Puntos por subcampeonato o por ronda alcanzada (por ahora solo cuenta el campeón).

---

## 2. Dominio: reglas de puntuación

- Los torneos arrancan **sin puntaje** (`points = null`, estado `pending`). Solo los puntúa el streamer, en vivo.
- **Puntaje:** entero de **0 a 100**. Representa cuánto vale ganar ese título.
- **Puntos por título = puntaje del torneo.** Los puntos se guardan **por torneo**, no se copian en cada edición: si el streamer corrige un puntaje, el ranking se recalcula solo.
- Un torneo tiene 3 estados: `pending` (sin puntuar), `scored` (puntaje cargado pero no revelado) y `revealed` (visible para el público).
- **Solo los torneos `revealed` cuentan en el ranking público y aparecen con puntaje en las páginas públicas.** Hasta que se revela, el puntaje no sale del servidor (evita spoilers si alguien inspecciona la página).
- Cada cambio de puntaje queda registrado en un historial (quién, cuándo, valor anterior y nuevo, y en qué stream).
- Los formatos que cambiaron mucho se tratan como **torneos separados** (p. ej. "Mundial de Clubes de 7 equipos (2000–2023)" y "Mundial de Clubes de 32 equipos (2025–)").
- Los torneos que ya no existen (históricos) se guardan con `active = false` y también se puntúan y suman.
- Rankings: siempre separados en **clubes** y **selecciones**. Las selecciones juveniles suman al ranking de selecciones de su país, con un filtro para ver solo mayores o solo juveniles.

---

## 3. Modelo de datos (inicial)

```
confederation     id, code (UEFA | CONMEBOL | FIFA), name
country           id, code (ISO-3), name, confederation_id
team              id, slug, name, short_name, type (club | national), country_id,
                  category (senior | u23 | u21 | u20 | u19 | u17), crest_url
tournament        id, slug, name, short_name, team_type (club | national),
                  scope (domestic | continental | global), organizer,
                  country_id (nullable, solo domestic), category, kind (liga | copa | supercopa | ...),
                  frequency, first_year, last_year, active, logo_url, description,
                  points (int 0–100, nullable), status (pending | scored | revealed),
                  revealed_at, revealed_in_session_id
edition           id, tournament_id, season_label (ej. "2025-26", "Apertura 2026"),
                  year_end, champion_team_id, runner_up_team_id (nullable), shared (bool), notes
stream_session    id, title, platform_note, started_at, ended_at
stream_state      id = 1 (fila única), session_id, current_tournament_id,
                  phase (idle | presenting | revealing | revealed), updated_at
score_event       id, tournament_id, session_id, old_points, new_points, created_at
```

- `stream_state` es la fila que escucha la vista en vivo con **Supabase Realtime**. El panel de control la actualiza; la vista en vivo reacciona.
- El ranking se calcula con una **vista SQL** que une `edition` + `tournament` (solo `status = 'revealed'`).
- Nunca guardar totales calculados a mano en la base.

---

## 4. Stack

- **Framework:** Next.js (App Router) + React + TypeScript (modo `strict`)
- **Estilos:** Tailwind CSS
- **Componentes:** shadcn/ui (los componentes viven en `components/ui/` y son nuestros: se modifican ahí, no se envuelven)
- **Tiempo real:** Supabase Realtime (sincroniza el panel de control con la vista en vivo)
- **Tablas del ranking y del admin:** TanStack Table
- **Animaciones:** Motion (`motion/react`). Es clave para la presentación y el reveal en stream.
- **Íconos:** Lucide React
- **Toasts:** Sonner
- **Formularios:** React Hook Form + Zod
- **Base de datos y auth:** Supabase (Postgres + Auth para el admin + Storage para logos y escudos)
- **Deploy:** Vercel
- **Gestor de paquetes:** pnpm

**Regla:** no instalar librerías nuevas sin preguntarme antes y justificar por qué.

---

## 5. Comandos

```bash
pnpm dev        # servidor local
pnpm build      # build de producción
pnpm lint       # ESLint
pnpm typecheck  # tsc --noEmit
pnpm test       # tests
pnpm db:seed:generate  # regenera los seeds 02_torneos.sql (docs/torneos.md + docs/descripciones.md + docs/orden.md) 03_campeones.sql (docs/paises.md + docs/campeones/) y 04*_jugadores_*.sql (data/jugadores/*.csv, en partes de 200 KB)
pnpm squads:download  # baja de Wikipedia los planteles campeones a data/jugadores/ (correr en la PC, no en la nube; `ligas` y `copas` para ligas y copas de clubes)
pnpm db:seed    # regenera los seeds, aplica migraciones y corre cada archivo de supabase/seed/ en orden con `db query` (sin puntajes)
```

Antes de dar una tarea por terminada: correr `lint`, `typecheck` y `build` sin errores.

---

## 6. Estructura de carpetas

```
app/
  (public)/
    page.tsx                  # home con rankings destacados
    ranking/clubes/
    ranking/selecciones/
    torneos/                  # catálogo (solo muestra puntajes revelados)
    equipo/[slug]/            # ficha y palmarés
  (stream)/
    live/                     # VISTA EN VIVO para OBS (1920×1080, sin navegación)
    live/tabla/               # overlay opcional: solo la tabla de torneos puntuados
  (admin)/admin/
    control/                  # PANEL DE CONTROL del stream
    torneos/  equipos/  ediciones/  sesiones/
components/
  ui/                         # shadcn/ui
  stream/                     # presentación, reveal, tabla en vivo
  control/                    # panel de control
  ranking/  torneos/  equipo/  admin/
  shared/
lib/
  supabase/                   # clientes server, browser y realtime
  scoring/                    # cálculo del ranking (puro y testeado)
  utils.ts
supabase/
  migrations/
  seed/
docs/
  torneos.md                  # catálogo de torneos (fuente de verdad del seed)
public/
  sounds/                     # efectos del reveal [opcional]
types/
```

---

## 7. Convenciones de código

- Componentes en `PascalCase`, archivos en `kebab-case.tsx`.
- Server Components por defecto; `"use client"` solo cuando haga falta (estado, eventos, realtime, animaciones).
- Nada de `any`. Tipos generados de Supabase (`supabase gen types`).
- Validar todo input del admin con Zod, tanto en el cliente como en el servidor.
- La lógica del ranking vive en `lib/scoring/` como **funciones puras con tests unitarios**.
- Componentes chicos y con una sola responsabilidad (si pasa de ~150 líneas, dividir).
- Usar `cn()` de `lib/utils` para combinar clases.
- Sin estilos inline ni CSS suelto: todo con Tailwind y los tokens del design system.
- Textos de la UI en español. Nombres de torneos en su forma oficial en español cuando exista (p. ej. "Copa del Rey", "Copa de Francia").

---

## 8. Modo stream: reglas específicas

### Vista en vivo (`/live`)
- Lienzo fijo de **1920×1080**, escalado para entrar en cualquier ventana. Sin scroll, sin navegación, sin cursor.
- Parámetros por URL: `?bg=transparent` (fondo transparente para OBS), `?bg=chroma` (verde para chroma key), `?safe=right` (deja libre una zona para la cámara del streamer).
- Todo tiene que leerse bien **en un celular viendo el stream comprimido**: tipografía grande (títulos de 64px o más, puntaje de 160px o más), alto contraste, nada de texto chico ni detalles finos.
- Nunca depender del hover: el público no interactúa con esta vista.
- Si se cae la conexión de realtime, reconecta solo y muestra el último estado conocido (nunca una pantalla en blanco).
- No muestra puntajes `scored` que todavía no se revelaron.

### Panel de control (`/admin/control`)
- Protegido con login y rol `admin`.
- Responsive: tiene que funcionar bien en el celular, con botones grandes.
- **Atajos de teclado:** `→` siguiente torneo · `R` aleatorio · `Enter` revelar · `Z` deshacer último reveal · números para tipear el puntaje.
- Muestra una **vista previa** de lo que ve el público.
- Antes de revelar, muestra el puntaje en grande para confirmar. Revelar es una acción explícita.
- Cola de torneos pendientes con filtros (clubes / selecciones, país, categoría) para armar el orden del stream.

### Secuencia del reveal (vista en vivo)
1. **Presentación** (`presenting`): entra el logo y el nombre del torneo; después aparecen los datos (organizador, desde cuándo se juega, últimos campeones, máximo ganador).
2. **Suspenso** (`revealing`): contador o barra que sube [definir efecto, 2–3 s].
3. **Puntaje** (`revealed`): el número aparece en grande con un color según el rango (ver `lib/scoring/score-tier.ts` y los tokens `--score-*`).
4. El torneo se agrega a la tabla de puntuados con animación de layout.
- Efectos de sonido opcionales y desactivables. [Definir]
- Respetar `prefers-reduced-motion` solo en las páginas públicas; en `/live` las animaciones son parte del show.

---

## 9. Design system

### Dirección visual
[Ej.: Premium deportivo tipo transmisión de TV. Fondo oscuro, datos protagonistas, números enormes, logos nítidos, reveals con momento "show".]

**Referencias:** [gráficas de TV deportiva, overlays de streams que te gusten, apps tipo FotMob / Sofascore]

### Tokens (variables CSS en `globals.css`, usadas vía Tailwind)

| Token | Valor | Uso |
|---|---|---|
| `--background` | [#0A0A0B] | fondo general |
| `--surface` | [#141416] | cards, filas, paneles |
| `--border` | [#26262B] | bordes sutiles |
| `--foreground` | [#F5F5F7] | texto principal |
| `--muted` | [#8A8A93] | texto secundario |
| `--accent` | [#definir] | acento / acciones principales |
| `--score-elite` / `--score-high` / `--score-mid` / `--score-low` | [definir] | colores por rango de puntaje |
| `--gold` / `--silver` / `--bronze` | [definir] | podio del ranking (top 3) |
| `--destructive` | [#EF4444] | errores / acciones peligrosas |

- **Tipografía:** [Inter] para la UI; [definir, algo condensado y con carácter] para títulos y números del stream; **números tabulares** (`tabular-nums`) en todas las tablas y puntajes.
- **Espaciado:** múltiplos de 4px.
- **Radios:** [8px] controles, [12–16px] cards.
- **Modo oscuro:** principal.

### Reglas de UI/UX (páginas públicas y admin)
- Cada vista con datos tiene sus **4 estados**: carga (skeleton), vacío (con mensaje y acción), error (con reintento) y éxito.
- Los filtros del ranking se reflejan en la **URL** (query params) para poder compartir un ranking filtrado.
- Al cambiar filtros, las filas del ranking se reordenan con una animación de layout (Motion), no con un salto.
- En mobile, la tabla del ranking pasa a una lista de cards.
- Todos los elementos interactivos tienen `hover`, `focus-visible` (anillo visible) y `disabled`.
- Feedback inmediato en el admin: botón con loading y toast de confirmación o error.
- Accesible: navegación completa con teclado, `aria-label` en botones de solo ícono, contraste AA mínimo.
- Responsive mobile-first. Probar en 375px, 768px y 1440px.
- Animaciones de 150 a 250 ms en páginas públicas y admin, solo con `transform` y `opacity`.
- Nada genérico: evitar el look "template por defecto de shadcn".

---

## 10. Forma de trabajo

1. **Antes de programar algo no trivial:** proponé un plan breve (archivos que vas a tocar, enfoque, dudas) y esperá mi OK.
2. **Construí en partes verticales:** una funcionalidad completa por vez (UI + lógica + datos), no capas enteras.
3. **Cambios chicos y enfocados.** No refactorices ni toques código fuera del alcance de la tarea sin avisar.
4. **Si algo es ambiguo, preguntá** en vez de asumir. **Nunca inventes puntajes ni datos de palmarés**: los puntajes los pone el streamer y los campeones salen de `docs/campeones/` (con fuente por torneo, revisados por mí) o del admin.
5. Al terminar cada tarea, resumí qué cambió, qué archivos tocaste y qué queda pendiente.
6. Commits chicos con mensajes claros: `feat:`, `fix:`, `refactor:`, `style:`, `chore:`.

### Orden sugerido de construcción
1. Setup del proyecto + Supabase + migraciones del modelo de datos.
2. Seed de países, confederaciones y torneos desde `docs/torneos.md` (sin puntajes).
3. Login de admin + panel de control básico (elegir torneo, cargar puntaje, revelar).
4. Vista en vivo `/live` sincronizada por Realtime (primero funcional, después linda).
5. Animaciones de presentación y reveal + parámetros para OBS.
6. **Ensayo:** probar en OBS con un stream privado o una grabación local.
7. Admin de equipos y ediciones (campeones).
8. Lógica del ranking (`lib/scoring`) con tests + páginas de ranking.
9. Ficha de equipo.
10. Pulido visual, estados y responsive.

> Importante: los pasos 1 a 6 alcanzan para hacer el primer stream. La carga de campeones (paso 7) se puede hacer entre streams.

---

## 11. Seguridad y datos

- Nunca commitear `.env` ni claves. Usar `.env.local` y documentar las variables en `.env.example`.
- **RLS activado en todas las tablas:** lectura pública (sin exponer `points` de torneos no revelados) y escritura solo para el rol `admin`.
- Las mutaciones del panel de control y del admin se hacen con Server Actions que verifican el rol en el servidor.
- La `service_role key` de Supabase nunca llega al cliente.
- La vista `/live` es pública pero de solo lectura: no puede cambiar nada.

---

## 12. Decisiones pendientes

- [ ] Nombre de la app.
- [ ] Desde qué año se cargan campeones (¿todo el historial o desde una fecha?).
- [ ] ¿Los Juegos Panamericanos (Sub-22) entran? Propuesta: no en v1.
- [ ] Efecto de suspenso y sonidos del reveal.
- [ ] ¿Se puntúa en un solo stream o en una serie de streams? (El modelo ya soporta varias sesiones.)

---

## 13. Notas y decisiones tomadas

- El puntaje de cada torneo lo pone **el streamer, en vivo**, con un **número libre de 0 a 100**.
- El chat **no vota** dentro de la app.
- Se transmite en **varias plataformas a la vez**; la app solo genera la vista para OBS.
- El objetivo final es el **ranking de clubes y selecciones** calculado con esos puntajes.
- Solo fútbol **masculino** en v1.
- Clubes: solo **primera división** + copas y supercopas nacionales oficiales.
- Selecciones: desde **Sub-17** hasta mayores.
- Campeones: Claude investiga el historial completo **con fuentes** en `docs/campeones/` (una tanda por PR), yo lo reviso y el seed lo carga. La ficha (últimos 5, máximo ganador, desde cuándo) se calcula de las ediciones.
- Alemania Federal cuenta como Alemania; URSS, Yugoslavia, Checoslovaquia y Alemania Democrática son selecciones históricas propias. Banderas en `public/flags/`.
- Los torneos históricos se puntúan y **suman** al ranking.
- El Derby de las Américas y la Copa Challenger son **etapas** de la Copa Intercontinental de la FIFA, no torneos aparte.
- La Copa de Ferias se carga como torneo **histórico**.
- Los campeonatos de liga históricos de Argentina (Metropolitano, Nacional, Superliga, etc.) se agrupan en **un solo torneo**: "Primera División: campeonatos históricos".
- Rangos de puntaje: **Élite 90–100, Alto 75–89, Medio 50–74, Bajo 0–49** (`lib/scoring/score-tier.ts`).
- Dirección visual: **A · Prime Time** (negro y oro, Anton + Inter). Tokens en `app/globals.css`.
- Supabase en la nube. Códigos de país: **FIFA** de 3 letras (Inglaterra = ENG).
- **El stream quedó en pausa** (2026-12-06): `/live` no se construye por ahora. En el panel, el puntaje se **guarda y publica en un paso** (`publishScore`) y pasa al siguiente de la cola; el código del reveal sigue en `lib/stream/` por si se retoma.
- Ficha de equipo (`/equipo/[slug]`) y buscador (`/equipos` y la home). Una selección muestra y suma también sus juveniles. Un título compartido suma el puntaje completo. El resumen del buscador sale de la vista `team_summary`; el desglose de la ficha, de `lib/scoring/palmares.ts`.
- **Jugadores** (2026-12-06): tablas `player` y `edition_player`, vista `player_summary`. Un jugador suma el puntaje de cada título en el que integró el plantel campeón: en selecciones, la lista oficial; en clubes, **el plantel completo** de la temporada. Los planteles salen de `data/jugadores/*.csv` (con fuente; ver su README). Excepción: las Libertadores sin plantel en ninguna Wikipedia cargan los jugadores de las finales. Mundial 1930–2022 desde la Fjelstul World Cup Database (CC-BY-SA 4.0, atribución en la app). Buscador `/jugadores` (busca en la base) y ficha `/jugador/[slug]`.

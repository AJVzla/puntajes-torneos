# Puntajes de torneos

App para puntuar en vivo (durante un stream) los torneos oficiales de fútbol masculino y armar un ranking de palmarés de clubes y selecciones. El contexto completo del proyecto está en [`CLAUDE.md`](./CLAUDE.md).

## Puesta en marcha

Requisitos: Node 22+ y pnpm 10.

```bash
pnpm install
cp .env.example .env.local   # completar URL y publishable key de Supabase
```

### Base de datos (Supabase en la nube)

```bash
pnpm exec supabase login                # una sola vez: autoriza la CLI en el navegador
pnpm db:link --project-ref TU_PROJECT_ID  # el ID de 20 letras de tu URL (xxxx.supabase.co)
pnpm db:push     # aplica supabase/migrations
pnpm db:seed     # regenera los seeds, aplica las migraciones y corre los seeds en Supabase
pnpm db:types    # regenera types/database.ts desde tu proyecto
```

### Darle rol de admin a tu usuario

El rol vive en `app_metadata`, que solo se puede escribir con permisos de servicio. Creá tu usuario en Supabase > Authentication y después corré esto en el SQL Editor:

```sql
update auth.users
set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"admin"}'
where email = 'tu@email.com';
```

Cerrá sesión y volvé a entrar para que el rol llegue al token.

## Comandos

```bash
pnpm dev         # servidor local
pnpm build       # build de producción
pnpm lint        # ESLint
pnpm typecheck   # tipos de rutas + tsc --noEmit
pnpm test        # tests (Vitest)
```

## Catálogo de torneos

`docs/torneos.md` es la fuente de verdad. `pnpm db:seed:generate` lo lee y escribe `supabase/seed/02_torneos.sql` (no se edita a mano). El seed inserta o actualiza los torneos por slug y nunca toca su estado ni su puntaje, así que se puede volver a correr después de un stream. `pnpm db:seed` corre los archivos de seed con `supabase db query` y no con `db push --include-seed`, porque esta última, si un seed ya se aplicó y cambió, solo actualiza el hash y no lo vuelve a correr.

Los campeones salen de `docs/campeones/*.md` (un archivo por tanda, con la fuente de cada torneo) y los países de `docs/paises.md`. El mismo comando escribe `supabase/seed/03_campeones.sql`: crea los equipos y las ediciones, y para cada torneo que tiene campeones en esos archivos borra las ediciones que ya no figuran. Si un campeón está mal, se corrige en el `.md` y se vuelve a correr `pnpm db:seed`.

## Cómo se protegen los puntajes

- El puntaje de cada torneo vive en `tournament_score`, que solo puede leer el admin.
- El público lee `tournament_public`, una vista que muestra `points` solo si el torneo está `revealed`.
- `reveal_tournament()` revela el torneo y publica el número en `stream_state` en una sola transacción. `/live` lo recibe por Realtime en ese mismo evento.
- Cada cambio de puntaje queda en `score_event` (lo registra un trigger).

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
pnpm db:link     # pide el project ref y la contraseña de la base
pnpm db:push     # aplica supabase/migrations y el seed de supabase/seed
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

## Cómo se protegen los puntajes

- El puntaje de cada torneo vive en `tournament_score`, que solo puede leer el admin.
- El público lee `tournament_public`, una vista que muestra `points` solo si el torneo está `revealed`.
- `reveal_tournament()` revela el torneo y publica el número en `stream_state` en una sola transacción. `/live` lo recibe por Realtime en ese mismo evento.
- Cada cambio de puntaje queda en `score_event` (lo registra un trigger).

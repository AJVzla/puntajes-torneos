-- =============================================================================
-- Permisos explícitos para la Data API.
--
-- Los proyectos nuevos de Supabase ya no dan permisos automáticos a `anon` y
-- `authenticated` sobre las tablas de `public`. Sin estos GRANT, PostgREST
-- responde "permission denied for table ...". Qué filas se ven o se escriben lo
-- sigue decidiendo RLS (ver la migración inicial): esto solo abre la puerta.
-- =============================================================================

grant usage on schema public to anon, authenticated;

-- Lectura pública del catálogo y del estado del stream.
grant select on
  public.confederation,
  public.country,
  public.team,
  public.tournament,
  public.edition,
  public.stream_session,
  public.stream_state
to anon, authenticated;

-- Vistas públicas (ya tenían el grant; se repite para dejarlo todo en un lugar).
grant select on public.tournament_public, public.ranking_entries to anon, authenticated;

-- Escritura: solo usuarios logueados, y RLS la limita al rol admin.
grant insert, update, delete on
  public.confederation,
  public.country,
  public.team,
  public.tournament,
  public.edition,
  public.stream_session
to authenticated;
grant update on public.stream_state to authenticated;

-- Tablas privadas: nunca anon. Para authenticated, RLS solo deja pasar al admin.
grant select, insert, update, delete on public.tournament_score to authenticated;
grant select on public.score_event to authenticated;

-- Secuencias de las columnas identity (inserts desde el admin).
grant usage, select on all sequences in schema public to authenticated;

-- Funciones que usan las policies y el panel.
grant execute on function public.is_admin() to anon, authenticated;
grant execute on function public.reveal_tournament(bigint) to authenticated;
grant execute on function public.undo_reveal(bigint) to authenticated;

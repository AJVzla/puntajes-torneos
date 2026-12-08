-- GENERADO por `pnpm db:seed:generate` a partir de data/jugadores/*.csv. No editar a mano.
-- 9446 jugadores, 19433 títulos de jugador (19 torneos), en 20 partes.
-- Paso 1: tablas de paso. Va en un bloque DO porque `db query` corre un solo comando.
do $seed$
begin
  drop schema if exists seed_tmp cascade;
  create schema seed_tmp;
  revoke all on schema seed_tmp from public;
  create table seed_tmp.player (slug text, name text, search text, wikipedia text, country_code text, birth_date date);
  create table seed_tmp.edition_player (tournament_slug text, season_label text, team_slug text, player_slug text, source text);
end
$seed$;

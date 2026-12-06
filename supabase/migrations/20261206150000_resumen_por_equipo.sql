-- Resumen por equipo para el buscador: títulos ganados y puntos totales.
-- Se calcula siempre (nunca se guarda). Solo suman los torneos publicados
-- (status = 'revealed'), así el puntaje de los demás no sale del servidor.
create view public.team_summary
with (security_invoker = false) as
select
  tm.id                                                        as team_id,
  count(e.id)::int                                             as titles,
  (count(e.id) filter (where t.status = 'revealed'))::int      as scored_titles,
  coalesce(sum(s.points) filter (where t.status = 'revealed'), 0)::int as points
from public.team tm
join public.edition e     on e.champion_team_id = tm.id
join public.tournament t  on t.id = e.tournament_id
left join public.tournament_score s on s.tournament_id = t.id
group by tm.id;

revoke all on public.team_summary from anon, authenticated;
grant select on public.team_summary to anon, authenticated;

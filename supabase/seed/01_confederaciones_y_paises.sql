-- Seed base: confederaciones y los 9 países del alcance.
-- Es idempotente: se puede correr más de una vez sin duplicar filas.
-- Los torneos se cargan en el paso 2 desde docs/torneos.md (sin puntajes).
-- Va en un bloque DO para poder correrlo con `supabase db query -f`, que no acepta varios comandos.

do $seed$
begin

insert into public.confederation (code, name) values
  ('FIFA', 'Federación Internacional de Fútbol Asociación'),
  ('UEFA', 'Unión de Asociaciones Europeas de Fútbol'),
  ('CONMEBOL', 'Confederación Sudamericana de Fútbol')
on conflict (code) do update set name = excluded.name;

-- Códigos FIFA de 3 letras (Inglaterra no tiene código ISO propio).
insert into public.country (code, name, confederation_id)
select v.code, v.name, c.id
from (values
  ('ARG', 'Argentina',     'CONMEBOL'),
  ('BRA', 'Brasil',        'CONMEBOL'),
  ('ESP', 'España',        'UEFA'),
  ('ITA', 'Italia',        'UEFA'),
  ('ENG', 'Inglaterra',    'UEFA'),
  ('FRA', 'Francia',       'UEFA'),
  ('GER', 'Alemania',      'UEFA'),
  ('NED', 'Países Bajos',  'UEFA'),
  ('POR', 'Portugal',      'UEFA')
) as v(code, name, confederation)
join public.confederation c on c.code = v.confederation
on conflict (code) do update
  set name = excluded.name, confederation_id = excluded.confederation_id;

end
$seed$;

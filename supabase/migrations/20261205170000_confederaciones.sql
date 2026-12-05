-- Los campeones de torneos FIFA incluyen selecciones de todas las confederaciones
-- (Nigeria, México, Arabia Saudita…). Se amplía el check de confederation.code.
-- No agrega tablas: los GRANT existentes alcanzan.

alter table public.confederation drop constraint confederation_code_check;
alter table public.confederation add constraint confederation_code_check
  check (code in ('FIFA', 'UEFA', 'CONMEBOL', 'CONCACAF', 'CAF', 'AFC', 'OFC'));

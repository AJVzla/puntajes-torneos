-- Orden de importancia de cada torneo en la cola del panel (1 = más importante).
-- Lo carga el seed desde docs/orden.md. No es un puntaje y no afecta el ranking.
-- La columna queda cubierta por los GRANT de tabla que ya tiene public.tournament.
alter table public.tournament add column queue_order smallint;

comment on column public.tournament.queue_order is
  'Posición en la cola del panel (docs/orden.md). 1 = más importante. No es puntaje.';

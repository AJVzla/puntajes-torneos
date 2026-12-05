# Escudos de clubes

Un PNG por club, con el slug del club en la app: `real-madrid.png`, `boca-juniors.png`. El slug es el nombre de `docs/clubes.md` en minúsculas, sin tildes y con guiones.

`pnpm db:seed:generate` le asigna `/crests/<slug>.png` a cada club que tenga archivo acá. No pisa un escudo cargado por otro lado (por ejemplo, desde Storage). Para sumar uno: copiá el PNG, hacé commit y corré el seed.

Origen de los primeros 133: repositorio público [luukhopman/football-logos](https://github.com/luukhopman/football-logos), con logos de las principales ligas europeas entre 2021-22 y 2026-27. Los escudos son marcas de cada club y se usan solo para identificar a los equipos.

## Completar los que faltan

`docs/escudos-wikipedia.csv` tiene el artículo de Wikipedia de cada club sin escudo. En tu PC:

1. `pnpm crests:download`: baja la imagen principal de cada artículo (PNG de 256 px) y no pisa los que ya están.
2. Abrí `crests-revision.html` (en la raíz) y revisá que cada escudo sea el correcto. Los de borde dorado salieron de una búsqueda.
3. Si uno está mal: corregí el título en el CSV, borrá el PNG y corré `pnpm crests:download <slug>`. Si el club no tiene escudo en Wikipedia, poné `-` en la columna `wikipedia` y el script lo saltea.
4. Commit de los PNG nuevos y `pnpm db:seed`.

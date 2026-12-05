# Escudos de clubes

Un PNG por club, con el slug del club en la app: `real-madrid.png`, `boca-juniors.png`. El slug es el nombre de `docs/clubes.md` en minúsculas, sin tildes y con guiones.

`pnpm db:seed:generate` le asigna `/crests/<slug>.png` a cada club que tenga archivo acá. No pisa un escudo cargado por otro lado (por ejemplo, desde Storage). Para sumar uno: copiá el PNG, hacé commit y corré el seed.

Origen de los primeros 133: repositorio público [luukhopman/football-logos](https://github.com/luukhopman/football-logos), con logos de las principales ligas europeas entre 2021-22 y 2026-27. Los escudos son marcas de cada club y se usan solo para identificar a los equipos.

/**
 * Corre en Supabase (remoto) cada archivo de supabase/seed/, en orden alfabético, con
 * `supabase db query --remote --yes -f`. Se usa `db query` y no `db push --include-seed`
 * porque esta última no vuelve a correr un seed que cambió.
 * Uso: pnpm db:seed (que antes regenera los seeds y aplica las migraciones).
 */
import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const dir = fileURLToPath(new URL("../supabase/seed/", import.meta.url));
const files = readdirSync(dir)
  .filter((f) => f.endsWith(".sql"))
  .sort();

for (const [i, file] of files.entries()) {
  console.log(`[${i + 1}/${files.length}] ${file}`);
  // shell: true para que en Windows encuentre supabase.cmd.
  const result = spawnSync("supabase", ["db", "query", "--remote", "--yes", "-f", `supabase/seed/${file}`], {
    stdio: "inherit",
    shell: process.platform === "win32",
  });
  if (result.status !== 0) {
    console.error(`Falló ${file}. Corregí el error y volvé a correr pnpm db:seed (es seguro repetirlo).`);
    process.exit(result.status ?? 1);
  }
}
console.log(`Listo: ${files.length} archivos de seed aplicados.`);

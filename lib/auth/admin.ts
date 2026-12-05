import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

type Claims = { email?: string; app_metadata?: { [key: string]: unknown } };

/** true si los claims del JWT tienen rol de admin (lo mismo que `is_admin()` en SQL). */
export function isAdminClaims(claims: Claims | null | undefined): boolean {
  return claims?.app_metadata?.role === "admin";
}

/**
 * Devuelve el cliente de Supabase y el email del admin logueado, o null si
 * quien llama no es admin. `getClaims()` valida la firma del JWT.
 */
export async function getAdmin() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (error || !isAdminClaims(claims)) return null;
  return { supabase, email: claims?.email ?? null };
}

/** Para páginas del admin: redirige al login si no hay un admin logueado. */
export async function requireAdmin() {
  const admin = await getAdmin();
  if (!admin) redirect("/login");
  return admin;
}

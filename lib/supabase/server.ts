import { createServerClient } from "@supabase/ssr";
import { io } from "next/cache";
import { cookies } from "next/headers";
import type { Database } from "@/types/database";
import { getSupabaseEnv } from "./env";

/**
 * Cliente para Server Components, Server Actions y Route Handlers.
 * Crear uno nuevo por request: nunca reutilizarlo entre requests.
 */
export async function createClient() {
  const { url, publishableKey } = getSupabaseEnv();
  const cookieStore = await cookies();
  // El cliente de Supabase lee Date.now() al iniciar: con Cache Components eso
  // tiene que pasar en tiempo de request, nunca en el prerender.
  await io();

  return createServerClient<Database>(url, publishableKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options),
          );
        } catch {
          // Desde un Server Component no se pueden escribir cookies. El proxy
          // ya refresca la sesión en cada request, así que se puede ignorar.
        }
      },
    },
  });
}

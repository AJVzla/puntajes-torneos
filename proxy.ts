import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  // Solo donde hay sesión: el panel de control, el admin y el login.
  // /live y las páginas públicas no necesitan refrescar cookies.
  matcher: ["/admin/:path*", "/login"],
};

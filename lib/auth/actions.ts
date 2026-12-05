"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isAdminClaims } from "./admin";
import { loginSchema } from "./schemas";

export type LoginResult = { ok: false; error: string };

export async function signIn(input: unknown): Promise<LoginResult> {
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Revisá el email y la contraseña." };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return { ok: false, error: "Email o contraseña incorrectos." };

  const { data } = await supabase.auth.getClaims();
  if (!isAdminClaims(data?.claims)) {
    await supabase.auth.signOut();
    return { ok: false, error: "Tu usuario no tiene rol de admin." };
  }

  redirect("/admin/control");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

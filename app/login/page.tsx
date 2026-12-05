import type { Metadata } from "next";
import { LoginForm } from "@/components/admin/login-form";

export const metadata: Metadata = { title: "Ingresar · Puntajes de torneos" };

export default function LoginPage() {
  return (
    <main className="flex flex-1 items-center justify-center px-6 py-16">
      <div className="w-full max-w-sm">
        <p className="text-xs font-semibold tracking-[0.24em] text-accent uppercase">Panel del streamer</p>
        <h1 className="mt-3 font-display text-5xl leading-none uppercase">Ingresar</h1>
        <p className="mt-3 text-sm text-muted">Solo para el admin. El público ve la vista en vivo y los rankings.</p>
        <LoginForm />
      </div>
    </main>
  );
}

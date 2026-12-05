"use client";

import { useState, useTransition } from "react";
import { CirclePlay, CircleStop, LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { endSession, startSession } from "@/lib/stream/actions";
import type { ControlState } from "@/lib/stream/types";

export function SessionBar({ session }: { session: ControlState["session"] }) {
  const [title, setTitle] = useState("");
  const [pending, startTransition] = useTransition();

  const run = (action: () => Promise<{ ok: boolean; error?: string }>, success: string) =>
    startTransition(async () => {
      const result = await action();
      if (result.ok) toast.success(success);
      else toast.error(result.error);
    });

  if (session) {
    return (
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface px-4 py-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold tracking-[0.2em] text-live uppercase">Sesión en curso</p>
          <p className="truncate text-lg font-semibold">{session.title}</p>
        </div>
        <Button variant="outline" disabled={pending} onClick={() => run(endSession, "Sesión cerrada")}>
          {pending ? <LoaderCircle className="animate-spin" /> : <CircleStop />}
          Cerrar sesión de stream
        </Button>
      </section>
    );
  }

  return (
    <form
      className="flex flex-wrap items-end gap-3 rounded-xl border border-dashed border-border bg-surface px-4 py-3"
      onSubmit={(event) => {
        event.preventDefault();
        run(() => startSession(title), "Sesión iniciada");
      }}
    >
      <label className="flex min-w-48 flex-1 flex-col gap-1.5 text-sm">
        <span className="text-xs font-semibold tracking-[0.2em] text-muted uppercase">Sin sesión de stream</span>
        <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ej.: Stream 1 · Copas de Europa" />
      </label>
      <Button type="submit" disabled={pending || title.trim() === ""}>
        {pending ? <LoaderCircle className="animate-spin" /> : <CirclePlay />}
        Iniciar sesión
      </Button>
    </form>
  );
}

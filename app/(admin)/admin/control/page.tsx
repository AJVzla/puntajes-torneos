import type { Metadata } from "next";
import { Suspense } from "react";
import { ControlBoard } from "@/components/control/control-board";
import { ControlSkeleton } from "@/components/control/control-skeleton";
import { requireAdmin } from "@/lib/auth/admin";
import { loadControlData } from "@/lib/stream/data";

export const metadata: Metadata = { title: "Panel de control · Puntajes de torneos" };

export default function ControlPage() {
  return (
    <Suspense fallback={<ControlSkeleton />}>
      <ControlData />
    </Suspense>
  );
}

async function ControlData() {
  const { supabase } = await requireAdmin();
  const data = await loadControlData(supabase);
  return <ControlBoard {...data} />;
}

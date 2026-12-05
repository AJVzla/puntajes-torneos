import { LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { signOut } from "@/lib/auth/actions";

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <header className="flex items-center justify-between border-b border-border px-4 py-3 md:px-6">
        <div className="flex items-center gap-3">
          <span className="size-2.5 rounded-full bg-live" aria-hidden />
          <span className="font-display text-xl tracking-wide uppercase">Panel de control</span>
        </div>
        <form action={signOut}>
          <Button type="submit" variant="ghost" size="sm">
            <LogOut />
            Salir
          </Button>
        </form>
      </header>
      {children}
    </div>
  );
}

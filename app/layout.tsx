import type { Metadata } from "next";
import { Anton, Inter } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const anton = Anton({
  variable: "--font-anton",
  weight: "400",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Puntajes de torneos",
  description: "Ranking de palmarés de clubes y selecciones, puntuado en vivo.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="es"
      className={`${inter.variable} ${anton.variable} dark h-full antialiased`}
    >
      {/* suppressHydrationWarning: extensiones como ColorZilla le agregan atributos al body. */}
      <body className="flex min-h-full flex-col" suppressHydrationWarning>
        {children}
        <Toaster />
      </body>
    </html>
  );
}

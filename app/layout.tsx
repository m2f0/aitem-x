import type { Metadata } from "next";
import { VT323 } from "next/font/google";
import "./globals.css";

const vt323 = VT323({ weight: "400", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "AITeam Team Overview",
  description: "Painel visual em estilo pixel art para acompanhar agentes BMAD",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR" className={vt323.className}>
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}

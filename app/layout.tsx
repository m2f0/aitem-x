import type { Metadata } from "next";
import { VT323 } from "next/font/google";
import "./globals.css";

const vt323 = VT323({ weight: "400", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "4AITEAM-X",
  description: "4AITEAM-X — Painel visual de agentes de IA",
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

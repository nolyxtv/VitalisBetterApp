import type { Metadata, Viewport } from "next";
import { Atkinson_Hyperlegible_Next } from "next/font/google";
import { Shell } from "@/components/shell";
import "./globals.css";

// Dessinée pour ne pas confondre 1, l et I, ni O et 0 : utile sur des numéros de bus.
const font = Atkinson_Hyperlegible_Next({ subsets: ["latin"], variable: "--font", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Vitaapp, les bus de Poitiers en direct", template: "%s · Vitaapp" },
  description: "Prochains passages des bus de Grand Poitiers, en direct. App non officielle pour le réseau Vitalis.",
  applicationName: "Vitaapp",
  appleWebApp: { capable: true, title: "Vitaapp" },
};
export const viewport: Viewport = {
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#00525e" },
    { media: "(prefers-color-scheme: dark)", color: "#0b262c" },
  ],
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" className={font.variable}>
      <body><Shell>{children}</Shell></body>
    </html>
  );
}

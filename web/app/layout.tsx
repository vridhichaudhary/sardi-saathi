import "./globals.css";
import type { Metadata, Viewport } from "next";
import { Shell } from "@/components/ui";

export const metadata: Metadata = {
  title: "Sardi Saathi: cold-wave and smoke safety for parents who live alone",
  description: "An AI agent that knows when to stay silent, and when to wake you up.",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body><Shell>{children}</Shell></body>
    </html>
  );
}

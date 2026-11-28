import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Midas — Simulated e-wallet",
  description: "Midas: a simulated digital wallet for ITD104 (Database Administration and Security).",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Inter+Tight:wght@500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen bg-ink text-fg antialiased">{children}</body>
    </html>
  );
}

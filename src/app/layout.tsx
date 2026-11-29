import type { Metadata } from "next";
import "./globals.css";
import Splash from "@/components/Splash";

export const metadata: Metadata = {
  title: "Midas — Simulated e-wallet",
  description: "Midas: a simulated digital wallet for ITD104 (Database Administration and Security).",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Inter+Tight:wght@500;600;700&display=swap"
          rel="stylesheet"
        />
        {/* Hide the intro before first paint if it already played in this tab */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{if(sessionStorage.getItem("midas:intro-seen")==="1"&&!/[?&]intro\\b/.test(location.search))document.documentElement.classList.add("intro-seen")}catch(e){}`,
          }}
        />
      </head>
      <body className="min-h-screen bg-ink text-fg antialiased">
        <Splash />
        {children}
      </body>
    </html>
  );
}

import type { Metadata } from "next";
import { DM_Sans, IBM_Plex_Mono, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import Splash from "@/components/Splash";
import { WalletProvider } from "@/components/WalletStore";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-jakarta",
  display: "swap",
});

const dmSans = DM_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-dm-sans",
  display: "swap",
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-ibm-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Midas — Custodial Cooperative Wallet",
  description: "Midas: institutional custodial digital wallet and tamper-evident ledger.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${plusJakarta.variable} ${dmSans.variable} ${ibmPlexMono.variable}`} suppressHydrationWarning>
      <head>
        {/* Hide the intro before first paint if it already played in this tab or on direct app routes */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var f=/[?&]intro\\b/.test(location.search);if(!f&&(location.pathname!=="/"||sessionStorage.getItem("midas:intro-seen")==="1"))document.documentElement.classList.add("intro-seen")}catch(e){}`,
          }}
        />
      </head>
      <body className="min-h-screen bg-ink text-fg antialiased" suppressHydrationWarning>
        <Splash />
        <WalletProvider>{children}</WalletProvider>
      </body>
    </html>
  );
}

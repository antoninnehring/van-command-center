import type { Metadata, Viewport } from "next";
import { Chakra_Petch } from "next/font/google";
import "./globals.css";
import { at } from "@/lib/base-path";

// 80s console feel without pixel fonts: Chakra Petch (squared, technical, still very legible)
const chakra = Chakra_Petch({ variable: "--font-tech", subsets: ["latin"], weight: ["300", "400", "500"] });

export const metadata: Metadata = {
  title: "Victron Dashboard",
  description: "Live battery, solar and temperatures from Victron Instant Readout over Bluetooth",
  manifest: at("/manifest.webmanifest"),
  icons: { icon: at("/icon-192.png"), apple: at("/apple-icon.png") },
  // added to the iPhone home screen it opens full screen, like an app
  appleWebApp: { capable: true, title: "Victron Dashboard", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = { themeColor: "#070402", viewportFit: "cover" };

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${chakra.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}

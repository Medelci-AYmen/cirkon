import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono, Inter, Space_Grotesk } from "next/font/google";
import { Hatches } from "./strata";
import { Toaster } from "./toast";
import "./globals.css";

/** Titres et grands nombres. */
const display = Space_Grotesk({ variable: "--font-space-grotesk", subsets: ["latin", "latin-ext"] });

const text = Inter({ variable: "--font-inter", subsets: ["latin", "latin-ext"] });

/** Codes, références et valeurs techniques. */
const mono = IBM_Plex_Mono({
  variable: "--font-plex-mono",
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600"],
  preload: false,
});

export const metadata: Metadata = {
  title: "SYMBIOSE",
  description:
    "SYMBIOSE connecte les acteurs du BTP pour anticiper, valoriser et tracer les matériaux issus de la construction et de la démolition.",
};

export const viewport: Viewport = { themeColor: "#202b2b" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="fr"
      data-scroll-behavior="smooth"
      className={`${display.variable} ${text.variable} ${mono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">
        <Hatches />
        {children}
        <Toaster />
      </body>
    </html>
  );
}

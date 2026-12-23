import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import "./globals.css";
import { Header } from "@/components/header";
import { AppFooter } from "@/components/shell";
import { LensProvider } from "@/lib/store";

const title = "ChurnLens: Customer Health Dashboard | Derrick Nguyen";
const description =
  "Customer health dashboard that finds the accounts most likely to leave, explains why and suggests the next step.";

export const metadata: Metadata = {
  title: { default: title, template: "%s | ChurnLens | Derrick Nguyen" },
  description,
  authors: [{ name: "Derrick Nguyen" }],
  openGraph: { title, description, type: "website", siteName: "ChurnLens" },
};

export const viewport: Viewport = { themeColor: "#faf9f7" };

/** Runs before first paint. Light unless this visitor chose dark before. */
const THEME = `try{if(localStorage.getItem("theme")==="dark")document.documentElement.classList.add("dark")}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={GeistSans.variable}>
      <body className="min-h-dvh font-sans">
        <script dangerouslySetInnerHTML={{ __html: THEME }} />
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-panel focus:px-4 focus:py-3"
        >
          Skip to Content
        </a>
        <LensProvider>
          <Header />
          <main id="main" className="s-wrap">
            {children}
          </main>
          <AppFooter
            note="Imported accounts stay in your browser."
            code="https://github.com/nguyen-derrick/ChurnLen"
          />
        </LensProvider>
      </body>
    </html>
  );
}

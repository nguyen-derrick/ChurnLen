import type { Metadata } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import "./globals.css";
import { LensProvider } from "@/lib/store";
import { Header } from "@/components/header";

export const metadata: Metadata = {
  title: "ChurnLens",
  description:
    "Churn risk scoring for a SaaS book of business: transparent weighted model, per-account drivers, and the accounts worth saving first.",
};

const THEME_SCRIPT = `try{var t=localStorage.getItem("theme");var d=t?t==="dark":matchMedia("(prefers-color-scheme: dark)").matches;document.documentElement.classList.toggle("dark",d)}catch(e){}`;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${GeistSans.variable} ${GeistMono.variable}`}
    >
      <body className="min-h-dvh antialiased">
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        <LensProvider>
          <Header />
          <main className="mx-auto w-full max-w-6xl px-4 pb-24 pt-6 md:px-8">
            {children}
          </main>
          <footer className="border-t border-edge">
            <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-5 text-xs text-ink-faint md:px-8">
              <span>
                Everything runs in your browser. Uploaded data is scored
                locally, stored only in this browser, and never sent anywhere.
              </span>
              <span className="font-mono">Weighted model · no black box</span>
            </div>
          </footer>
        </LensProvider>
      </body>
    </html>
  );
}

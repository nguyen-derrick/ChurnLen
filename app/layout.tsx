import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import "./globals.css";
import { LensProvider } from "@/lib/store";
import { Header } from "@/components/header";

export const metadata: Metadata = {
  title: "ChurnLens — transparent churn risk scoring",
  description:
    "Churn risk scoring for a SaaS book of business: a fully transparent weighted model, per-account drivers you can read, and the accounts worth saving first. Runs entirely in the browser.",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f7f9" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0b0e" },
  ],
};

/** Applied before first paint so a dark-mode reader never sees a white flash. */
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
      <body className="min-h-dvh font-sans antialiased">
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-surface-1 focus:px-3 focus:py-2 focus:text-sm focus:shadow-e3"
        >
          Skip to content
        </a>
        <LensProvider>
          <Header />
          <main
            id="main"
            className="mx-auto w-full max-w-[1180px] px-4 pb-20 pt-7 md:px-8"
          >
            {children}
          </main>
          <footer className="border-t border-line">
            <div className="mx-auto flex w-full max-w-[1180px] flex-col gap-3 px-4 py-6 text-xs text-ink-2 sm:flex-row sm:items-center sm:justify-between md:px-8">
              <p>
                Everything runs in your browser. Uploaded data is scored
                locally, stored only in this browser, and never sent anywhere.
              </p>
              <div className="flex items-center gap-3">
                <span>Derrick Nguyen</span>
                <span aria-hidden="true" className="text-ink-3">
                  ·
                </span>
                <a
                  href="https://github.com/nguyen-derrick/ChurnLen"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-accent-ink hover:underline"
                >
                  Source
                </a>
                <a
                  href="https://www.linkedin.com/in/nguyen-derrick/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-accent-ink hover:underline"
                >
                  LinkedIn
                </a>
              </div>
            </div>
          </footer>
        </LensProvider>
      </body>
    </html>
  );
}

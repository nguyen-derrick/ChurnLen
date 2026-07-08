"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ThemeToggle } from "./theme-toggle";
import { useLens } from "@/lib/store";

const LINKS = [
  { href: "/", label: "Overview" },
  { href: "/accounts", label: "Accounts" },
  { href: "/settings", label: "Settings" },
];

export function Header() {
  const pathname = usePathname();
  const { source } = useLens();
  return (
    <header className="sticky top-0 z-40 border-b border-edge bg-surface/90 backdrop-blur">
      <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between px-4 md:px-8">
        <div className="flex items-center gap-3">
          <Link href="/" className="flex flex-col">
            <span className="font-mono text-sm font-semibold leading-tight tracking-tight text-ink">
              churn<span className="text-accent">lens</span>
            </span>
            <span className="text-[10px] leading-tight text-ink-faint">
              by Derrick Nguyen
            </span>
          </Link>
          <span className="rounded-full border border-edge px-2 py-0.5 text-[11px] text-ink-dim">
            {source.kind === "csv" ? source.label : "synthetic book"}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <nav className="flex items-center gap-1">
            {LINKS.map((link) => {
              const active = pathname === link.href;
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={`rounded-md px-3 py-1.5 text-sm transition-colors ${
                    active ? "bg-panel text-ink" : "text-ink-dim hover:bg-panel hover:text-ink"
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}

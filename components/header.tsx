"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { IconLens } from "@/components/bits";
import { AppHeader } from "@/components/shell";
import { ThemeToggle } from "@/components/theme-toggle";

const LINKS = [
  { href: "/", label: "Overview" },
  { href: "/accounts", label: "Accounts" },
  { href: "/insights", label: "Insights" },
  { href: "/settings", label: "Scoring" },
];

export function Header() {
  const pathname = usePathname();
  return (
    <AppHeader name="ChurnLens" home={<Link href="/">ChurnLens</Link>} icon={<IconLens />} theme={<ThemeToggle />}>
      <nav className="s-nav" aria-label="Pages">
        {LINKS.map(({ href, label }) => (
          <Link key={href} href={href} aria-current={pathname === href ? "page" : undefined}>
            {label}
          </Link>
        ))}
      </nav>
    </AppHeader>
  );
}

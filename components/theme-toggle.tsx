"use client";

import { useEffect, useState } from "react";
import { IconMoon, IconSun } from "@/components/bits";

export function ThemeToggle() {
  const [dark, setDark] = useState(false);

  useEffect(() => setDark(document.documentElement.classList.contains("dark")), []);

  function toggle() {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem("theme", next ? "dark" : "light");
    } catch {
      /* storage unavailable: the button still works for this visit */
    }
  }

  const label = `Switch to ${dark ? "light" : "dark"} mode`;
  return (
    <button type="button" className="s-theme" onClick={toggle} aria-label={label} title={label}>
      {dark ? <IconSun /> : <IconMoon />}
    </button>
  );
}

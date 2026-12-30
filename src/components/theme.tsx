"use client";

import { useEffect, useState } from "react";
import { Icon } from "./icon";

type Theme = "light" | "dark";

export function ThemeToggle({ className }: { className?: string }) {
  const [theme, setTheme] = useState<Theme>("light");

  useEffect(() => {
    const stored = (typeof window !== "undefined" && window.localStorage.getItem("fb-theme")) as Theme | null;
    const initial: Theme = stored ?? (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    setTheme(initial);
    document.documentElement.classList.toggle("dark", initial === "dark");
  }, []);

  function toggle() {
    const next: Theme = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.documentElement.classList.toggle("dark", next === "dark");
    window.localStorage.setItem("fb-theme", next);
  }

  return (
    <button
      type="button"
      onClick={toggle}
      className={
        className ??
        "btn-icon"
      }
      aria-label="Toggle dark mode"
      title="Toggle dark mode"
    >
      <Icon name={theme === "dark" ? "sun" : "moon"} className="h-4.5 w-4.5" />
    </button>
  );
}

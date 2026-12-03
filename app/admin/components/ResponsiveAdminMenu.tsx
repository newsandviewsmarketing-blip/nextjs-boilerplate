"use client";

import { useEffect, useRef, type ReactNode } from "react";

export default function ResponsiveAdminMenu({ children }: { children: ReactNode }) {
  const menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 761px)");
    const sync = () => {
      if (menu.current) menu.current.open = desktop.matches;
    };
    sync();
    desktop.addEventListener("change", sync);
    return () => desktop.removeEventListener("change", sync);
  }, []);

  return (
    <details className="vc-sidebar-fold" ref={menu}>
      <summary>Management menu</summary>
      {children}
    </details>
  );
}

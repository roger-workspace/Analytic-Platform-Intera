"use client";
import { useLayoutEffect, useRef, type ReactNode } from "react";
import { Menu } from "lucide-react";

export function Navigation({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const menu = ref.current!;
    const bar = menu.closest<HTMLElement>(".top")!;
    if (!("popover" in HTMLElement.prototype)) {
      menu.removeAttribute("popover");
      bar.classList.add("wrapLinks");
      return;
    }
    let lastWidth = 0;
    function measure() {
      const width = bar.clientWidth;
      if (bar.classList.contains("compact") && width <= lastWidth) {
        lastWidth = width;
        return;
      }
      lastWidth = width;
      const open = menu.matches(":popover-open");
      bar.classList.remove("compact");
      menu.removeAttribute("popover");
      if (bar.scrollWidth > width) {
        bar.classList.add("compact");
        menu.setAttribute("popover", "auto");
        if (open) menu.showPopover();
      }
    }
    const observer = new ResizeObserver(measure);
    observer.observe(bar);
    observer.observe(menu);
    measure();
    return () => observer.disconnect();
  }, []);
  return (
    <nav aria-label="Principal">
      <button
        className="menuTrigger"
        type="button"
        popoverTarget="links"
        aria-controls="links"
      >
        <Menu aria-hidden="true" size={18} />
        <span>Menú</span>
      </button>
      <div id="links" className="navLinks" ref={ref} popover="auto">
        {children}
      </div>
    </nav>
  );
}

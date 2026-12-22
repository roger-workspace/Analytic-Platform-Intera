"use client";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Menu, PanelLeftClose, PanelLeftOpen } from "lucide-react";

export function Navigation({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [collapsed, setCollapsed] = useState(false);
  useLayoutEffect(() => {
    const menu = ref.current!;
    const compact = window.matchMedia("(max-width: 760px)");
    const sync = () => {
      if (compact.matches && "popover" in HTMLElement.prototype)
        menu.setAttribute("popover", "auto");
      else menu.removeAttribute("popover");
    };
    sync();
    compact.addEventListener("change", sync);
    return () => compact.removeEventListener("change", sync);
  }, []);
  const label = collapsed ? "Expandir barra lateral" : "Contraer barra lateral";
  return (
    <nav aria-label="Principal" className={collapsed ? "collapsed" : ""}>
      <button
        className="menuTrigger"
        type="button"
        popoverTarget="links"
        aria-controls="links"
        aria-label="Menú"
      >
        <Menu aria-hidden="true" size={20} />
      </button>
      <div id="links" className="navLinks" ref={ref} popover="auto">
        {children}
        <button
          type="button"
          className="railToggle"
          onClick={() => setCollapsed(!collapsed)}
          aria-label={label}
          title={label}
        >
          {collapsed ? (
            <PanelLeftOpen size={17} />
          ) : (
            <PanelLeftClose size={17} />
          )}
          <span>{label}</span>
        </button>
      </div>
    </nav>
  );
}

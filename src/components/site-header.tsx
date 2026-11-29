"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Menu, X } from "lucide-react";
import { StorageModeBadge } from "./badges";

const NAV = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/history", label: "History" },
  { href: "/rules", label: "Rules" },
  { href: "/settings", label: "Settings" },
];

export function SiteHeader() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  return (
    <header className="no-print sticky top-0 z-30 border-b border-line bg-surface/95 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-4 px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight">
          <span aria-hidden="true" className="grid h-6 w-6 place-items-center rounded bg-fg text-[10px] font-bold text-bg">
            RTL
          </span>
          RTLCheck PK
        </Link>
        <nav aria-label="Main" className="ml-auto hidden items-center gap-1 md:flex">
          {NAV.map((n) => (
            <NavLink key={n.href} {...n} active={path === n.href || path.startsWith(`${n.href}/`)} />
          ))}
        </nav>
        <div className="hidden md:block">
          <StorageModeBadge />
        </div>
        <button
          type="button"
          className="ml-auto rounded p-2 md:hidden"
          aria-expanded={open}
          aria-controls="mobile-nav"
          aria-label={open ? "Close menu" : "Open menu"}
          onClick={() => setOpen((o) => !o)}
        >
          {open ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
        </button>
      </div>
      {open && (
        <nav id="mobile-nav" aria-label="Main" className="border-t border-line px-4 py-2 md:hidden">
          <ul className="flex flex-col">
            {NAV.map((n) => (
              <li key={n.href}>
                <Link
                  href={n.href}
                  onClick={() => setOpen(false)}
                  aria-current={path === n.href ? "page" : undefined}
                  className="block rounded px-2 py-2 aria-[current=page]:font-semibold"
                >
                  {n.label}
                </Link>
              </li>
            ))}
            <li className="px-2 py-2">
              <StorageModeBadge />
            </li>
          </ul>
        </nav>
      )}
    </header>
  );
}

function NavLink({ href, label, active }: { href: string; label: string; active: boolean }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className="rounded px-3 py-1.5 text-sm text-muted hover:bg-subtle hover:text-fg aria-[current=page]:bg-subtle aria-[current=page]:font-medium aria-[current=page]:text-fg"
    >
      {label}
    </Link>
  );
}

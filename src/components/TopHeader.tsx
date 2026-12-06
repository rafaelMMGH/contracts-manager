"use client";

import { usePathname } from "next/navigation";
import {
  Building2,
  FileText,
  Home,
  KeyRound,
  Users,
  type LucideIcon,
} from "lucide-react";
import { Search } from "lucide-react";
import CommandPalette, {
  openCommandPalette,
} from "@/components/desktop/CommandPalette";
import { useShortcutLabel } from "@/components/desktop/commands";
import HomeSearch from "@/components/desktop/HomeSearch";

const PAGES: { prefix: string; title: string; icon: LucideIcon }[] = [
  { prefix: "/houses", title: "Inmuebles", icon: Building2 },
  { prefix: "/contracts", title: "Contratos", icon: FileText },
  { prefix: "/tenants", title: "Inquilinos", icon: Users },
  { prefix: "/owners", title: "Propietarios", icon: KeyRound },
];

function getPage(pathname: string) {
  return (
    PAGES.find(
      (p) => pathname === p.prefix || pathname.startsWith(p.prefix + "/"),
    ) ?? {
      title: "Inicio",
      icon: Home,
    }
  );
}

export default function TopHeader() {
  const pathname = usePathname();
  const { title, icon: Icon } = getPage(pathname);
  const shortcut = useShortcutLabel();
  // The home page carries its own <h1> (the greeting); elsewhere the header names the page.
  const Title = pathname === "/" ? "p" : "h1";

  return (
    <header className="relative z-40 flex h-[52px] shrink-0 items-center gap-2 border-b border-border px-4">
      <Icon className="size-4 shrink-0 text-text-secondary" strokeWidth={1.8} />
      <Title className="truncate text-[14px] font-medium text-text-primary">
        {title}
      </Title>

      {/* Home shows the full search field here; other pages a compact button that opens ⌘K. */}
      {pathname === "/" ? (
        <div className="ml-auto w-full max-w-[440px]">
          <HomeSearch />
        </div>
      ) : (
      <button
        type="button"
        onClick={openCommandPalette}
        className="ml-auto flex h-8 items-center gap-2 rounded-lg border border-border bg-white pl-2.5 pr-1.5 text-[13px] text-text-secondary transition-colors hover:bg-black/[0.02] hover:text-text-primary"
      >
        <Search className="size-3.5" strokeWidth={2} aria-hidden />
        Buscar
        <kbd className="ml-3 inline-flex h-5 items-center rounded-[5px] border border-border bg-black/[0.02] px-1.5 font-sans text-[12px] text-text-muted">
          {shortcut}
        </kbd>
      </button>
      )}
      <CommandPalette />
    </header>
  );
}

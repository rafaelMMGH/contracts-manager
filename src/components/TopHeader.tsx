"use client";

import { usePathname } from "next/navigation";
import {
  Building2,
  FileText,
  Home,
  KeyRound,
  Plug,
  Users,
  type LucideIcon,
} from "lucide-react";
import CommandPalette from "@/components/desktop/CommandPalette";
import HomeSearch from "@/components/desktop/HomeSearch";

const PAGES: { prefix: string; title: string; icon: LucideIcon }[] = [
  { prefix: "/houses", title: "Inmuebles", icon: Building2 },
  { prefix: "/contracts", title: "Contratos", icon: FileText },
  { prefix: "/tenants", title: "Inquilinos", icon: Users },
  { prefix: "/owners", title: "Propietarios", icon: KeyRound },
  { prefix: "/connections", title: "Conexiones", icon: Plug },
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
  // The home page carries its own <h1> (the greeting); elsewhere the header names the page.
  const Title = pathname === "/" ? "p" : "h1";

  return (
    <header className="relative z-40 flex h-[52px] shrink-0 items-center gap-2 border-b border-border px-4">
      <Icon className="size-4 shrink-0 text-text-secondary" strokeWidth={1.8} />
      <Title className="shrink-0 text-[14px] font-medium text-text-primary">
        {title}
      </Title>

      <div className="ml-auto w-full min-w-0 max-w-[440px]">
        <HomeSearch />
      </div>
      <CommandPalette />
    </header>
  );
}

import { getServerSession } from "next-auth";
import { headers } from "next/headers";
import { userAgent } from "next/server";
import type { MobileHouseDto } from "@/components/mobile/types";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getMobileHouses } from "@/lib/mobileHouses";
import MobileDashboardClient from "./dashboard/MobileDashboardClient";
import DesktopHome from "@/components/desktop/DesktopHome";
import { getDesktopKpis } from "@/lib/desktopKpis";
import { getAttentionItems } from "@/lib/attentionQueue";
import { getRunningContracts } from "@/lib/runningContracts";
import { getRecentActivity } from "@/lib/recentActivity";
import { getPropertyTiles } from "@/lib/propertyTiles";

/** Mobile KPIs from the houses already loaded: no extra queries. Vigente = active and not past its end. */
function kpisFrom(houses: MobileHouseDto[]) {
  const vigentes = houses.filter((h) => h.contractStatus === "ACTIVE");
  return {
    totalHouses: houses.length,
    activeContracts: vigentes.length,
    monthlyIncome: vigentes.reduce((sum, h) => sum + (h.rentMxn ?? 0), 0),
    lapsedIncome: houses
      .filter((h) => h.badgeStatus === "vencido")
      .reduce((sum, h) => sum + (h.rentMxn ?? 0), 0),
  };
}

/** Greeting and date line for the web home, in the app's local time (es-MX). */
function getGreeting(name?: string | null) {
  const now = new Date();
  const timeZone = "America/Mexico_City";
  const hour = Number(
    new Intl.DateTimeFormat("es-MX", {
      hour: "numeric",
      hourCycle: "h23",
      timeZone,
    }).format(now),
  );
  const part =
    hour < 12 ? "Buenos días" : hour < 19 ? "Buenas tardes" : "Buenas noches";
  const firstName = name?.split(" ")[0];
  const date = new Intl.DateTimeFormat("es-MX", {
    weekday: "long",
    month: "long",
    day: "numeric",
    timeZone,
  }).format(now);
  return {
    greeting: firstName ? `${part}, ${firstName}` : part,
    // "domingo, 29 de noviembre" → "Domingo, 29 de noviembre"
    dateLabel: date.charAt(0).toUpperCase() + date.slice(1),
  };
}

export default async function HomePage() {
  const [session, h] = await Promise.all([getServerSession(authOptions), headers()]);
  const userId = session!.user.id;
  // Phones only ever see the mobile home: skip the web home and its queries.
  // Other devices get both, since a desktop window can be narrowed below md.
  const phone = userAgent({ headers: h }).device.type === "mobile";

  const [mobileHouses, owners, desktop] = await Promise.all([
    getMobileHouses(userId),
    prisma.owner.findMany({
      where: { userId },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    phone ? null : getDesktopData(userId),
  ]);

  const mobile = (
    <MobileDashboardClient
      userId={userId}
      userName={session?.user?.name}
      houses={mobileHouses}
      owners={owners}
      kpis={kpisFrom(mobileHouses)}
    />
  );
  if (!desktop) return mobile;

  const { greeting, dateLabel } = getGreeting(session?.user?.name);
  return (
    <>
      {mobile}
      <div className="hidden md:block">
        <DesktopHome greeting={greeting} dateLabel={dateLabel} {...desktop} />
      </div>
    </>
  );
}

async function getDesktopData(userId: string) {
  const [kpis, attention, running, recent, properties, tenants] = await Promise.all([
    getDesktopKpis(userId),
    getAttentionItems(userId),
    getRunningContracts(userId),
    getRecentActivity(userId),
    getPropertyTiles(userId),
    prisma.tenant.findMany({
      where: { userId },
      orderBy: { fullName: "asc" },
      select: { id: true, fullName: true },
    }),
  ]);
  return { kpis, attention, running, recent, properties, tenants };
}

import { getServerSession } from "next-auth";
import { headers } from "next/headers";
import { userAgent } from "next/server";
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

/** Greeting and date line for the home (web and phones), in the app's local time (es-MX). */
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

  // Cartera and Vencimientos are on both homes; the rest of the web home is web-only.
  const [mobileHouses, owners, kpis, attention, tenants, desktop] = await Promise.all([
    getMobileHouses(userId),
    prisma.owner.findMany({
      where: { userId },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    getDesktopKpis(userId),
    getAttentionItems(userId),
    prisma.tenant.findMany({
      where: { userId },
      orderBy: { fullName: "asc" },
      select: { id: true, fullName: true },
    }),
    phone ? null : getDesktopData(userId),
  ]);

  const { greeting, dateLabel } = getGreeting(session?.user?.name);
  const home = { greeting, dateLabel, kpis, attention, tenants };

  const mobile = (
    <MobileDashboardClient
      userId={userId}
      houses={mobileHouses}
      owners={owners}
      home={home}
    />
  );
  if (!desktop) return mobile;

  return (
    <>
      {mobile}
      <div className="hidden md:block">
        <DesktopHome {...home} {...desktop} />
      </div>
    </>
  );
}

async function getDesktopData(userId: string) {
  const [running, recent, properties] = await Promise.all([
    getRunningContracts(userId),
    getRecentActivity(userId),
    getPropertyTiles(userId),
  ]);
  return { running, recent, properties };
}

"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ChevronRight,
  FileText,
  Home,
  KeyRound,
  ChartNoAxesCombined,
  User,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import type { HouseDisplayStatus } from "@/lib/leaseRules";
import type { PropertyTile } from "@/lib/propertyTiles";
import type { RecentItem, RecentKind } from "@/lib/recentActivity";
import LeaseActionSheet, { type LeaseAction } from "@/components/leases/LeaseActionSheet";
import type { RunningContract } from "@/lib/runningContracts";
import AttentionPanel, { useAttentionQueue } from "./AttentionPanel";
import ContractSheet, { type ContractSheetState } from "./ContractSheet";
import Roll from "./Roll";
import type { AttentionItem } from "@/lib/attentionQueue";
import type { DesktopKpi, DesktopKpiId } from "@/lib/desktopKpis";

const KPI_ICON: Record<DesktopKpiId, LucideIcon> = {
  income: Wallet,
  occupancy: ChartNoAxesCombined,
  active: FileText,
};

/**
 * Identity tints for the Cartera tiles: non-status hues only (brand blue, fjord teal,
 * fjord slate), so they never read as Disponible / Por vencer / Sin renovar.
 */
const KPI_TONE: Record<DesktopKpiId, string> = {
  income: "bg-brand-600/10 text-brand-600",
  occupancy: "bg-[rgb(var(--fjord-teal)/0.12)] text-[rgb(var(--fjord-teal))]",
  active: "bg-[rgb(var(--fjord-slate)/0.14)] text-[rgb(74_100_140)]",
};

const RECENT_ICON: Record<RecentKind, LucideIcon> = {
  house: Home,
  tenant: User,
  owner: KeyRound,
  contract: FileText,
};

/** Status chips (DESIGN.md › Web shell › status). Hue is reserved for status. */
const STATUS_STYLE: Record<HouseDisplayStatus, { label: string; chip: string; dot: string }> = {
  RENTED: {
    label: "Rentado",
    chip: "bg-brand-50 text-brand-600",
    dot: "bg-brand-500",
  },
  AVAILABLE: {
    label: "Disponible",
    chip: "bg-ok-fill/[0.12] text-ok",
    dot: "bg-ok-fill",
  },
  RESERVED: {
    label: "Apartado",
    chip: "border border-dashed border-border text-text-secondary",
    dot: "bg-text-muted",
  },
  MAINTENANCE: {
    label: "Mantenimiento",
    chip: "bg-warn-fill/[0.14] text-warn",
    dot: "bg-warn-fill",
  },
};

/** Rentado whose only contract is Vencido (DESIGN.md › status › Crítico). */
const LAPSED_STYLE = {
  label: "Sin renovar",
  chip: "bg-crit/10 text-crit",
  dot: "bg-crit",
};

const rowLink =
  "home-row focus-inset flex w-full items-center gap-3 px-4 py-3 transition-colors hover:bg-black/[0.025]";

/** Neutral icon square used by every list on the web home. */
function RowIcon({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <span
      className="home-row-icon flex size-8 shrink-0 items-center justify-center rounded-lg bg-black/[0.04] text-text-secondary"
      aria-hidden
    >
      <Icon className="size-4" strokeWidth={1.8} />
    </span>
  );
}

function Panel({
  title,
  count,
  action,
  actionHref,
  delay = 0,
  children,
}: {
  title: string;
  /** Entrance delay in ms. */
  delay?: number;
  count?: number;
  action?: string;
  actionHref?: string;
  children: React.ReactNode;
}) {
  const id = `panel-${title.toLowerCase().replace(/\s+/g, "-")}`;
  return (
    <section
      aria-labelledby={id}
      className="enter-rise flex flex-col rounded-xl border border-border bg-white"
      style={{ ["--d" as string]: `${delay}ms` }}
    >
      <div className="flex items-baseline gap-2 px-4 pb-2 pt-4">
        <h2 id={id} className="text-[15px] font-semibold text-text-primary">
          {title}
        </h2>
        {count !== undefined ? (
          <span className="text-[12.5px] text-text-muted tabular-nums">
            {count}
          </span>
        ) : null}
        {action && actionHref ? (
          <Link
            href={actionHref}
            className="ml-auto rounded-md text-[13px] font-medium text-brand-600 hover:underline hover:underline-offset-4"
          >
            {action}
          </Link>
        ) : null}
      </div>
      {children}
    </section>
  );
}

function EmptyLine({ children }: { children: React.ReactNode }) {
  return (
    <p className="px-4 pb-5 pt-2 text-[13px] text-text-secondary">{children}</p>
  );
}

/** One line under the greeting: what needs you, then the month's rent. */
function buildSummary(visible: AttentionItem[], snoozed: number, kpis: DesktopKpi[]) {
  const pending = visible.length;
  const urgent = visible.filter((i) => i.severity === "crit").length;
  let first: string;
  if (pending > 0) {
    first = `${pending} ${pending === 1 ? "pendiente" : "pendientes"} en vencimientos`;
    first += urgent > 0 ? `, ${urgent} ${urgent === 1 ? "urgente" : "urgentes"}.` : ".";
  } else if (snoozed > 0) {
    first = `Nada urgente; ${snoozed} ${snoozed === 1 ? "pospuesto" : "pospuestos"}.`;
  } else {
    first = "Todo en orden.";
  }
  const active = Number(kpis.find((k) => k.id === "active")?.value ?? 0);
  const income = kpis.find((k) => k.id === "income")?.value;
  const lapsed = kpis.find((k) => k.id === "income")?.atRisk;
  let second = active > 0 && income ? `Renta vigente de ${income}.` : "Aún no tienes contratos vigentes.";
  if (lapsed) {
    // Never claim "no contracts" while a tenant may still be living under a lapsed lease.
    second =
      active > 0 && income
        ? `Renta vigente de ${income}, más ${lapsed}/mes sin renovar.`
        : `${lapsed}/mes en contratos sin renovar.`;
  }
  return `${first} ${second}`;
}

/** Cartera at a glance: three compact tiles beside the greeting. */
function KpiTiles({ kpis }: { kpis: DesktopKpi[] }) {
  return (
    <ul aria-label="Cartera" className="grid grid-cols-3 gap-3">
      {kpis.map((kpi, i) => {
        const Icon = KPI_ICON[kpi.id];
        return (
          <li
            key={kpi.id}
            className="enter-rise rounded-xl border border-border bg-white px-4 py-3"
            style={{ ["--d" as string]: `${180 + i * 60}ms` }}
          >
            <div className="flex items-center justify-between gap-2">
              <p className="truncate text-[12.5px] text-text-secondary">{kpi.label}</p>
              <span
                className={cn("flex size-6 shrink-0 items-center justify-center rounded-md", KPI_TONE[kpi.id])}
                aria-hidden
              >
                <Icon className="size-3.5" strokeWidth={2} />
              </span>
            </div>
            <p className="mt-1.5 text-[22px] font-semibold leading-none tracking-[-0.02em] text-text-primary tabular-nums">
              <Roll text={kpi.value} delay={260 + i * 70} />
            </p>
            {kpi.atRisk && kpi.atRiskHref ? (
              // Never a bare $0: the rent on leases sin renovar sits right under it.
              <Link
                href={kpi.atRiskHref}
                className="mt-1.5 block rounded text-[12px] font-medium text-crit tabular-nums hover:underline hover:underline-offset-4"
              >
                + {kpi.atRisk}/mes sin renovar
              </Link>
            ) : (
              <p className="mt-1.5 text-[12px] text-text-muted">{kpi.caption}</p>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Module state survives client navigation, not reloads: a reload is a fresh arrival. */
let entered = false;

/** Progress fill turns amber, then red, as the end date gets close. */
function progressTone(daysLeft: number) {
  if (daysLeft <= 15) return "bg-crit";
  if (daysLeft <= 30) return "bg-warn-fill";
  // Plenty of time left is not a status: neutral ink, not the accent.
  return "bg-text-secondary/60";
}

export default function DesktopHome({
  greeting,
  dateLabel,
  kpis,
  attention,
  running,
  recent,
  properties,
  tenants,
}: {
  greeting: string;
  dateLabel: string;
  kpis: DesktopKpi[];
  attention: AttentionItem[];
  running: { total: number; rows: RunningContract[] };
  recent: RecentItem[];
  properties: { total: number; tiles: PropertyTile[] };
  tenants: { id: string; fullName: string }[];
}) {
  const { visible, snoozed, snooze, unsnooze } = useAttentionQueue(attention);
  const summary = buildSummary(visible, snoozed.length, kpis);
  const [sheet, setSheet] = useState<ContractSheetState>(null);
  const [leaseAction, setLeaseAction] = useState<LeaseAction | null>(null);
  const router = useRouter();
  const lapsedRent = kpis.find((k) => k.id === "income")?.atRisk;
  // First arrival in this tab gets the full entrance; coming back to Inicio just settles.
  const [quick] = useState(() => entered);
  useEffect(() => {
    entered = true;
  }, []);

  return (
    <div className={cn("home-enter mx-auto w-full px-1 pb-6 pt-1", quick && "home-quick")}>
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-5">
        <div className="min-w-0 flex-1 basis-[320px] pt-1">
          <p className="enter-rise text-[12.5px] text-text-secondary">{dateLabel}</p>
          <h1
            className="enter-focus mt-1.5 text-balance text-[28px] font-semibold leading-tight tracking-[-0.02em] text-text-primary"
            style={{ ["--d" as string]: "60ms" }}
          >
            {greeting}
          </h1>
          <p
            className="enter-rise mt-1.5 text-pretty text-[13.5px] text-text-secondary"
            style={{ ["--d" as string]: "160ms" }}
          >
            {summary}
          </p>
        </div>
        <div className="w-full max-w-[600px] shrink-0 xl:w-[600px]">
          <KpiTiles kpis={kpis} />
        </div>
      </div>

      <div className="mt-7 grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          <AttentionPanel
            visible={visible}
            snoozed={snoozed}
            onSnooze={snooze}
            onUnsnooze={unsnooze}
            onOpenSheet={(item, mode) => setSheet({ mode, contract: item.contract })}
            onLeaseAction={setLeaseAction}
          />

          <Panel
            title="Contratos vigentes"
            count={running.total}
            action="Ver todos"
            actionHref="/contracts"
            delay={380}
          >
            {running.rows.length === 0 ? (
              <EmptyLine>
                {lapsedRent ? (
                  // Never a dead end while a lease is waiting to be renewed.
                  <>
                    No hay contratos vigentes. Los que están sin renovar ({lapsedRent}/mes)
                    se renuevan desde Vencimientos.
                  </>
                ) : (
                  "No hay contratos vigentes. Crea uno desde un inmueble disponible."
                )}
              </EmptyLine>
            ) : (
              <ul className="divide-y divide-border">
                {running.rows.map((c, i) => (
                  <li key={c.id}>
                    <Link href={`/houses/${c.houseId}`} className={rowLink}>
                      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-black/[0.05] text-[12px] font-semibold text-text-secondary">
                        {c.initials}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[14px] text-text-primary">
                          {c.title}
                        </p>
                        <p className="mt-0.5 truncate text-[12.5px] text-text-muted">
                          {c.meta}
                        </p>
                      </div>
                      <div className="w-[128px] shrink-0">
                        <div
                          role="progressbar"
                          aria-label={`Plazo transcurrido de ${c.title}`}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-valuenow={Math.round(c.progress * 100)}
                          className="h-1 overflow-hidden rounded-full bg-black/[0.07]"
                        >
                          <div
                            className={cn(
                              "enter-bar h-full rounded-full",
                              progressTone(c.daysLeft),
                            )}
                            // The term fills to today: how far into the lease each tenant is.
                            style={{
                              width: `${Math.round(c.progress * 100)}%`,
                              ["--d" as string]: "560ms",
                              ["--i" as string]: i,
                            }}
                          />
                        </div>
                        <p className="mt-2 text-right text-[12.5px] text-text-muted tabular-nums">
                          {c.remaining}
                        </p>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>

        {/* Below xl (incl. laptops with the sidebar open): side by side under the queue; xl+: right rail. */}
        <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2 xl:grid-cols-1">
          <Panel
            title="Inmuebles"
            count={properties.total}
            action="Ver todos"
            actionHref="/houses"
            delay={340}
          >
            {properties.tiles.length === 0 ? (
              <EmptyLine>Aún no tienes inmuebles.</EmptyLine>
            ) : (
              <ul className="divide-y divide-border">
                {properties.tiles.map((tile) => {
                  const style = tile.lapsed ? LAPSED_STYLE : STATUS_STYLE[tile.status];
                  return (
                    <li key={tile.id}>
                      <Link href={`/houses/${tile.id}`} className={rowLink}>
                        <RowIcon icon={Home} />
                        <p className="min-w-0 flex-1 truncate text-[14px] text-text-primary">
                          {tile.name}
                        </p>
                        <span
                          className={cn(
                            "inline-flex shrink-0 items-center gap-1.5 rounded-md px-1.5 py-0.5 text-[12px] font-medium",
                            style.chip,
                          )}
                        >
                          <span
                            className={cn("size-1.5 rounded-full", style.dot)}
                          />
                          {style.label}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>

          <Panel title="Recientes" delay={420}>
            {recent.length === 0 ? (
              <EmptyLine>Aún no hay actividad.</EmptyLine>
            ) : (
              <ul className="divide-y divide-border">
                {recent.map((item) => (
                  <li key={item.key}>
                    <Link href={item.href} className={rowLink}>
                      <RowIcon icon={RECENT_ICON[item.kind]} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[14px] text-text-primary">
                          {item.title}
                        </p>
                        <p className="mt-0.5 truncate text-[12.5px] text-text-muted">
                          {item.meta}
                        </p>
                      </div>
                      <ChevronRight
                        className="home-row-chevron size-4 shrink-0 text-text-muted"
                        strokeWidth={1.8}
                        aria-hidden
                      />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>

      <LeaseActionSheet
        action={leaseAction}
        onClose={() => setLeaseAction(null)}
        // A reopened lease is edited on its property page.
        onDone={({ kind, lease }) => {
          const item = attention.find((i) => i.contract.contractId === lease.id);
          if (kind === "reopen" && item) router.push(`/houses/${item.contract.houseId}?corregir=${lease.id}`);
        }}
      />
      <ContractSheet state={sheet} tenants={tenants} onClose={() => setSheet(null)} />
    </div>
  );
}

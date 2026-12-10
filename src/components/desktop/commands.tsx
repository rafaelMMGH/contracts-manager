"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import {
  ArrowRight,
  Building2,
  CornerDownLeft,
  FilePlus2,
  Home,
  KeyRound,
  UserRoundPlus,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  SEARCH_GROUPS,
  groupMatches,
  matches,
  useSearchIndex,
  type SearchKind,
} from "./searchCore";

/**
 * One command list for both search surfaces (top bar search and ⌘K palette):
 * create / go-to commands, record search, and the two-step "Nuevo contrato".
 */

export type Scope = "all" | SearchKind;

export type CommandRow = {
  id: string;
  label: string;
  detail?: string;
  href: string;
  icon: LucideIcon;
};
export type CommandSection = { label: string; rows: CommandRow[] };

export const SCOPES: { id: Scope; label: string }[] = [
  { id: "all", label: "Todo" },
  ...SEARCH_GROUPS.map((g) => ({ id: g.kind, label: g.label })),
];

export const NEW_CONTRACT_ID = "new-contract";

/** `kind` ties each command to a scope chip. */
const ACTIONS: (CommandRow & { kind: SearchKind; group: "create" | "go" })[] = [
  {
    // Not a link: picking it switches the list to "which property?".
    id: NEW_CONTRACT_ID,
    label: "Nuevo contrato",
    href: "",
    icon: FilePlus2,
    kind: "contract",
    group: "create",
  },
  {
    id: "new-house",
    label: "Nuevo inmueble",
    href: "/houses?nuevo=1",
    icon: Building2,
    kind: "house",
    group: "create",
  },
  {
    id: "new-tenant",
    label: "Nuevo inquilino",
    href: "/tenants?nuevo=1",
    icon: UserRoundPlus,
    kind: "tenant",
    group: "create",
  },
  {
    id: "new-owner",
    label: "Nuevo propietario",
    href: "/owners?nuevo=1",
    icon: KeyRound,
    kind: "owner",
    group: "create",
  },
  {
    id: "go-houses",
    label: "Ver inmuebles",
    href: "/houses",
    icon: ArrowRight,
    kind: "house",
    group: "go",
  },
  {
    id: "go-tenants",
    label: "Ver inquilinos",
    href: "/tenants",
    icon: Users,
    kind: "tenant",
    group: "go",
  },
  {
    id: "go-owners",
    label: "Ver propietarios",
    href: "/owners",
    icon: ArrowRight,
    kind: "owner",
    group: "go",
  },
];

/**
 * State for a command surface. `open` loads a fresh search index each time it
 * turns true. `choose(row)` returns the href to navigate to, or null when the
 * row only changed the list (e.g. "Nuevo contrato" → pick a property).
 */
export function useCommandList(open: boolean) {
  const [query, setQueryState] = useState("");
  const [scope, setScopeState] = useState<Scope>("all");
  const [picking, setPicking] = useState(false);
  const [active, setActive] = useState(0);
  const { index, failed } = useSearchIndex(open);

  const sections = useMemo<CommandSection[]>(() => {
    if (picking) {
      const free = (index ?? []).filter(
        (e) =>
          e.kind === "house" &&
          e.free &&
          matches(`${e.label} ${e.detail} ${e.owner ?? ""}`, query),
      );
      return [
        {
          label: "Inmuebles libres",
          rows: free.map((e) => ({
            id: e.id,
            label: e.label,
            detail: [e.owner, e.detail].filter(Boolean).join(" · "),
            href: e.newContractHref ?? `/houses/${e.id}?contrato=nuevo`,
            icon: Home,
          })),
        },
      ].filter((s) => s.rows.length > 0);
    }
    const inScope = ACTIONS.filter((a) => scope === "all" || a.kind === scope);
    if (!query.trim()) {
      return [
        { label: "Crear", rows: inScope.filter((a) => a.group === "create") },
        { label: "Ir a", rows: inScope.filter((a) => a.group === "go") },
      ].filter((s) => s.rows.length > 0);
    }
    const actions = inScope.filter((a) => matches(a.label, query));
    const groups = groupMatches(index, query, {
      kinds: scope === "all" ? undefined : [scope],
    });
    return [
      ...(actions.length ? [{ label: "Acciones", rows: actions }] : []),
      ...groups.map((g) => ({
        label: g.label,
        rows: g.items.map((e) => ({
          id: e.id,
          label: e.label,
          detail: e.detail,
          href: e.href,
          icon: g.icon,
        })),
      })),
    ];
  }, [index, query, scope, picking]);

  // Keyboard order across sections; each row keeps its position for highlight and aria ids.
  const flat = useMemo(() => sections.flatMap((s) => s.rows), [sections]);

  const setQuery = useCallback((q: string) => {
    setQueryState(q);
    setActive(0);
  }, []);
  const setScope = useCallback((s: Scope) => {
    setScopeState(s);
    setActive(0);
  }, []);
  const cancelPicking = useCallback(() => {
    setPicking(false);
    setQueryState("");
    setActive(0);
  }, []);
  const reset = useCallback(() => {
    setPicking(false);
    setQueryState("");
    setActive(0);
  }, []);

  const choose = useCallback((row: CommandRow | undefined): string | null => {
    if (!row) return null;
    if (row.id === NEW_CONTRACT_ID) {
      setPicking(true);
      setQueryState("");
      setActive(0);
      return null;
    }
    return row.href;
  }, []);

  const move = useCallback(
    (delta: 1 | -1) =>
      setActive((i) => Math.max(0, Math.min(i + delta, flat.length - 1))),
    [flat.length],
  );

  return {
    query,
    setQuery,
    scope,
    setScope,
    picking,
    cancelPicking,
    reset,
    active,
    setActive,
    move,
    sections,
    flat,
    index,
    failed,
    choose,
  };
}

export type CommandList = ReturnType<typeof useCommandList>;

export const Kbd = ({ children }: { children: React.ReactNode }) => (
  <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded-[5px] border border-border bg-surface px-1 font-sans text-[12px] text-text-muted">
    {children}
  </kbd>
);

const noopSubscribe = () => () => {};

/** "⌘ + k" on Apple platforms, "Ctrl + k" elsewhere. */
export function useShortcutLabel() {
  const mac = useSyncExternalStore(
    noopSubscribe,
    () => /Mac|iPhone|iPad/.test(navigator.platform),
    () => true,
  );
  return mac ? "⌘ + k" : "Ctrl + k";
}

/** Scope chips, or the "Nuevo contrato ×" pill while picking a property. */
export function CommandScopes({
  list,
  onRefocus,
}: {
  list: CommandList;
  onRefocus: () => void;
}) {
  if (list.picking) {
    return (
      <div className="flex items-center gap-1 px-1.5 pt-1.5">
        <span className="inline-flex h-7 items-center gap-1 rounded-full bg-brand-50 pl-2.5 pr-1 text-[12.5px] font-medium text-brand-600">
          Nuevo contrato
          <button
            type="button"
            aria-label="Cancelar nuevo contrato"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              list.cancelPicking();
              onRefocus();
            }}
            className="flex size-5 items-center justify-center rounded-full hover:bg-brand-600/10"
          >
            <X className="size-3" strokeWidth={2.4} aria-hidden />
          </button>
        </span>
      </div>
    );
  }
  // Radio group: one tab stop; ← → move and select.
  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const step =
      e.key === "ArrowRight" || e.key === "ArrowDown"
        ? 1
        : e.key === "ArrowLeft" || e.key === "ArrowUp"
          ? -1
          : 0;
    if (!step && e.key !== "Home" && e.key !== "End") return;
    e.preventDefault();
    const i = SCOPES.findIndex((s) => s.id === list.scope);
    const next =
      e.key === "Home"
        ? 0
        : e.key === "End"
          ? SCOPES.length - 1
          : (i + step + SCOPES.length) % SCOPES.length;
    list.setScope(SCOPES[next].id);
    e.currentTarget
      .querySelectorAll<HTMLButtonElement>('[role="radio"]')
      [next]?.focus();
  };
  return (
    <div
      role="radiogroup"
      aria-label="Buscar en"
      onKeyDown={onKeyDown}
      className="flex items-center gap-1 px-1.5 pt-1.5"
    >
      {SCOPES.map((s) => (
        <button
          key={s.id}
          type="button"
          role="radio"
          aria-checked={list.scope === s.id}
          tabIndex={list.scope === s.id ? 0 : -1}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            list.setScope(s.id);
            onRefocus();
          }}
          className={cn(
            "h-7 rounded-full px-2.5 text-[12.5px] transition-colors",
            list.scope === s.id
              ? "bg-brand-50 font-medium text-brand-600"
              : "text-text-secondary hover:bg-shade/[0.05]",
          )}
        >
          {s.label}
        </button>
      ))}
    </div>
  );
}

/** The listbox: sections, loading / empty / error states. */
export function CommandResults({
  list,
  idPrefix,
  onChoose,
  className,
}: {
  list: CommandList;
  idPrefix: string;
  onChoose: (row: CommandRow) => void;
  className?: string;
}) {
  const { sections, flat, active, setActive, index, failed, query, picking } =
    list;
  const searching = query.trim().length > 0;
  const positions = useMemo(
    () => new Map(flat.map((row, i) => [row, i])),
    [flat],
  );

  const listId = `${idPrefix}-list`;
  useEffect(() => {
    document
      .getElementById(listId)
      ?.querySelector(`[data-index="${active}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [active, listId]);

  let status: string | null = null;
  if (failed && (searching || picking))
    status = "No se pudo cargar la búsqueda. Revisa tu conexión y vuelve a abrirla.";
  else if ((searching || picking) && index === null)
    status = picking ? "Cargando inmuebles…" : "Buscando…";
  else if (picking && flat.length === 0)
    status = searching
      ? `Ningún inmueble libre coincide con “${query.trim()}”.`
      : "Todos tus inmuebles tienen un contrato vigente. Crea un inmueble o espera a que uno se libere.";
  else if (flat.length === 0) status = `Sin resultados para “${query.trim()}”.`;

  return (
    <div
      id={listId}
      role="listbox"
      aria-label={picking ? "Inmuebles libres" : "Resultados"}
      className={cn("overflow-y-auto p-1.5", className)}
    >
      {status ? (
        <p
          role="status"
          className="px-3 py-6 text-center text-[13px] text-text-secondary"
        >
          {status}
        </p>
      ) : (
        sections.map((section) => (
          <div
            key={section.label}
            role="group"
            aria-label={section.label}
            className="mb-1 last:mb-0"
          >
            <p
              aria-hidden
              className="px-2.5 pb-1 pt-2 text-[12px] text-text-muted"
            >
              {section.label}
            </p>
            {section.rows.map((row) => {
              const i = positions.get(row) ?? -1;
              return (
                <div
                  key={row.id}
                  id={`${idPrefix}-${i}`}
                  role="option"
                  aria-selected={i === active}
                  data-index={i}
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseMove={() => setActive(i)}
                  onClick={() => onChoose(row)}
                  className={cn(
                    "flex w-full cursor-default items-center gap-2.5 rounded-lg px-2.5 py-2 text-left",
                    i === active && "bg-shade/[0.05]",
                  )}
                >
                  <row.icon
                    className="size-4 shrink-0 text-text-secondary"
                    strokeWidth={1.8}
                    aria-hidden
                  />
                  <span className="truncate text-[13.5px] text-text-primary">
                    {row.label}
                  </span>
                  {row.detail ? (
                    <span className="ml-auto shrink-0 truncate pl-3 text-[12.5px] text-text-muted">
                      {row.detail}
                    </span>
                  ) : null}
                  {i === active ? (
                    <CornerDownLeft
                      className={cn(
                        "size-3.5 shrink-0 text-text-muted",
                        !row.detail && "ml-auto",
                      )}
                      strokeWidth={2}
                      aria-hidden
                    />
                  ) : null}
                </div>
              );
            })}
          </div>
        ))
      )}
    </div>
  );
}

/** Footer with keyboard hints, shared by both surfaces. */
export function CommandHints() {
  return (
    <div className="flex items-center gap-4 border-t border-border px-3.5 py-2 text-[12px] text-text-muted">
      <span className="flex items-center gap-1.5">
        <Kbd>↑</Kbd>
        <Kbd>↓</Kbd>
        Navegar
      </span>
      <span className="flex items-center gap-1.5">
        <Kbd>↵</Kbd>
        Abrir
      </span>
      <span className="flex items-center gap-1.5">
        <Kbd>esc</Kbd>
        Cerrar
      </span>
    </div>
  );
}

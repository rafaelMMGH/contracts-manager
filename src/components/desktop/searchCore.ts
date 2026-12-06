"use client";

import { useEffect, useState } from "react";
import { FileText, Home, KeyRound, User, type LucideIcon } from "lucide-react";
import {
  getSearchIndex,
  type SearchEntry,
} from "@/app/(dashboard)/searchActions";

export type SearchKind = SearchEntry["kind"];

export const SEARCH_GROUPS: {
  kind: SearchKind;
  label: string;
  icon: LucideIcon;
}[] = [
  { kind: "contract", label: "Contratos", icon: FileText },
  { kind: "house", label: "Inmuebles", icon: Home },
  { kind: "tenant", label: "Inquilinos", icon: User },
  { kind: "owner", label: "Propietarios", icon: KeyRound },
];

export function normalize(s: string) {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

/** Every word of the query must appear in the text, ignoring case and accents. */
export function matches(text: string, query: string) {
  const hay = normalize(text);
  return normalize(query)
    .split(/\s+/)
    .filter(Boolean)
    .every((t) => hay.includes(t));
}

/** Index entries that match, grouped by kind in SEARCH_GROUPS order, `perGroup` each. */
export function groupMatches(
  index: SearchEntry[] | null,
  query: string,
  { kinds, perGroup = 6 }: { kinds?: SearchKind[]; perGroup?: number } = {},
) {
  const found = (index ?? []).filter((e) =>
    matches(`${e.label} ${e.detail}`, query),
  );
  return SEARCH_GROUPS.filter((g) => !kinds || kinds.includes(g.kind))
    .map((g) => ({
      ...g,
      items: found.filter((e) => e.kind === g.kind).slice(0, perGroup),
    }))
    .filter((g) => g.items.length > 0);
}

/**
 * Loads the search index each time `active` turns true, so records created
 * since the last search show up. `index` is null while loading; `failed`
 * says the load errored (so callers don't present it as "no results").
 */
export function useSearchIndex(active: boolean) {
  const [state, setState] = useState<{ index: SearchEntry[] | null; failed: boolean }>({
    index: null,
    failed: false,
  });
  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    getSearchIndex()
      .then((entries) => !cancelled && setState({ index: entries, failed: false }))
      .catch(() => !cancelled && setState({ index: [], failed: true }));
    return () => {
      cancelled = true;
    };
  }, [active]);
  return state;
}

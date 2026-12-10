"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  CommandHints,
  CommandResults,
  CommandScopes,
  Kbd,
  useCommandList,
  useShortcutLabel,
  type CommandRow,
} from "./commands";

const HOME_SEARCH_INPUT_ID = "home-search-input";
/** Dispatched on the input by ⌘K and "/" to focus it with the list open. */
export const HOME_SEARCH_OPEN = "home-search-open";

/**
 * The search input, or null when the user can't reach it: the top bar is hidden
 * (mobile widths) or a modal or sheet covers it.
 */
export function getReachableSearchInput() {
  const input = document.getElementById(HOME_SEARCH_INPUT_ID);
  if (!input) return null;
  const { left, top, width, height } = input.getBoundingClientRect();
  const hit = document.elementFromPoint(left + width / 2, top + height / 2);
  return hit === input ? input : null;
}

function isTypingTarget(el: EventTarget | null) {
  return (
    el instanceof HTMLElement &&
    (el.isContentEditable ||
      ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName))
  );
}

/**
 * Top bar search, on every page: one 36px field; scopes, commands and results open below it.
 * Press "/" or ⌘K to focus it.
 */
export default function HomeSearch() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const list = useCommandList(open);
  const shortcut = useShortcutLabel();
  const { query, setQuery, picking, flat, active } = list;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || isTypingTarget(e.target))
        return;
      if (!getReachableSearchInput()) return;
      e.preventDefault();
      inputRef.current?.focus();
      setOpen(true);
    };
    const input = inputRef.current;
    const onOpen = () => setOpen(true);
    window.addEventListener("keydown", onKey);
    input?.addEventListener(HOME_SEARCH_OPEN, onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      input?.removeEventListener(HOME_SEARCH_OPEN, onOpen);
    };
  }, []);

  const close = () => {
    setOpen(false);
    list.reset();
  };

  const choose = (row: CommandRow | undefined) => {
    const href = list.choose(row);
    if (!href) return; // "Nuevo contrato" switched the list; focus stays in the input.
    setOpen(false);
    list.reset();
    // The top bar stays mounted across pages, so let go of focus.
    inputRef.current?.blur();
    router.push(href);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      list.move(1);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      list.move(-1);
    } else if (e.key === "Enter") {
      e.preventDefault();
      choose(flat[active]);
    } else if (e.key === "Escape") {
      if (picking) {
        list.cancelPicking();
        return;
      }
      close();
    }
  };

  const refocus = () => inputRef.current?.focus();

  return (
    <div
      ref={wrapRef}
      className="relative z-20"
      // Stay open while focus moves between the input and the scope chips.
      onBlur={(e) => {
        if (!wrapRef.current?.contains(e.relatedTarget as Node | null)) close();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape" && e.target !== inputRef.current) {
          close();
          inputRef.current?.focus();
        }
      }}
    >
      <div
        className={cn(
          "flex h-9 items-center gap-2.5 rounded-lg border bg-surface px-3 transition-colors duration-150",
          // Visible focus: the 2px brand ring lives on the field, not the bare input.
          "focus-within:border-brand-600 focus-within:[outline:2px_solid_rgb(var(--brand-600))] focus-within:[outline-offset:2px]",
          open ? "border-brand-600" : "border-border hover:border-shade/20",
        )}
      >
        <Search
          className="size-4 shrink-0 text-text-muted"
          strokeWidth={2}
          aria-hidden
        />
        <input
          ref={inputRef}
          id={HOME_SEARCH_INPUT_ID}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          // Opens on click, typing, ↓, "/" or ⌘K — not on Tab, so tabbing past it stays quiet.
          onMouseDown={() => setOpen(true)}
          onKeyDown={onKeyDown}
          role="combobox"
          aria-label={
            picking ? "Elige el inmueble del nuevo contrato" : "Buscar o ejecutar un comando"
          }
          aria-expanded={open}
          aria-controls="home-search-list"
          aria-autocomplete="list"
          aria-activedescendant={
            open && flat[active] ? `home-search-${active}` : undefined
          }
          placeholder={
            picking
              ? "¿En qué inmueble es el nuevo contrato?"
              : "Busca un contrato, inmueble, inquilino o propietario…"
          }
          className="h-full min-w-0 flex-1 border-0 bg-transparent p-0 text-[13.5px] text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-0"
        />
        {!open ? <Kbd>{shortcut}</Kbd> : null}
      </div>

      {open ? (
        <div className="absolute inset-x-0 top-full mt-2 origin-top animate-[home-search-in_140ms_ease-out] overflow-hidden rounded-xl border border-border bg-surface shadow-[0_18px_40px_-16px_rgba(15,23,42,0.22)] motion-reduce:animate-none">
          <CommandScopes list={list} onRefocus={refocus} />
          <CommandResults
            list={list}
            idPrefix="home-search"
            onChoose={choose}
            className="max-h-[320px]"
          />
          <CommandHints />
        </div>
      ) : null}
    </div>
  );
}

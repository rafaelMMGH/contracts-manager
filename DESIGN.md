---
name: Contratos
description: Mexican arrendamiento operations — Lufga; blue primary on the web, olive forest on phones
# Web shell (md+) values. Phones remap brand-* to olive; see "Mobile shell".
colors:
  brand: "#1E68DC"
  brand-hover: "#1A54B4"
  brand-accent: "#2F80F7"
  brand-soft: "#EFF5FF"
  brand-mobile: "#3F5C48"
  gray: "#6B6B72"
  black: "#171719"
  white: "#FFFFFF"
  bg: "#F4F4F6"
  border: "#E7E7EB"
  status-ok: "#2E7D32"
  status-warn: "#B45309"
  status-crit: "#B91C1C"
typography:
  display:
    fontFamily: "Lufga, system-ui, sans-serif"
    fontWeight: 700
    letterSpacing: "-0.02em"
  title:
    fontFamily: "Lufga, system-ui, sans-serif"
    fontWeight: 600
  body:
    fontFamily: "Lufga, system-ui, sans-serif"
    fontWeight: 400
  label:
    fontFamily: "Lufga, system-ui, sans-serif"
    fontWeight: 500
rounded:
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "20px"
spacing:
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "32px"
components:
  button-primary:
    backgroundColor: "{colors.brand}"
    textColor: "{colors.white}"
    rounded: "{rounded.sm}"
    padding: "8px 16px"
  button-primary-hover:
    backgroundColor: "{colors.brand-hover}"
    textColor: "{colors.white}"
---

# DESIGN.md

## Overview

Operational UI for Mexican property managers, with **Lufga** as the single typeface (Regular / Medium / SemiBold / Bold). Expression lives in precise weight, color, and spacing — not decoration.

There are two shells with two palettes, split at the `md` breakpoint:

- **Mobile shell (`< md`):** olive forest `#3F5C48` on a cold **Fjord** aurora, with vivid liquid glass (see the last section).
- **Web shell (`md+`):** a neutral canvas, white panels and a **single blue primary** `#1E68DC` (`brand-600`; the lighter `#2F80F7` is only the accent hue). This is deliberate: the web shell is a dense desk tool and reads calmer without the aurora. See *Web shell* below.

Mode: **Operate** (dashboard, CRUD, mobile shell).

## Colors

This section is the **mobile shell** palette. The web shell's tokens are in *Web shell* below.

| Token | Hex | Role |
|---|---|---|
| Brand | `#3F5C48` | Primary actions, accents, active states |
| Slate muted | `#66767E` | Muted text (secondary text `#3A4A52`) |
| Slate ink | `#0E171C` | Primary text, high-emphasis labels |
| White | `#FFFFFF` | Surfaces, inverse text on brand |

Supporting (derived for product chrome, not on the board):

- Page background `#E6EEF1`
- Soft brand wash `#E8EEE9`
- Border `#D2DEE2`
- Workspace mesh: **Fjord aurora**, with deep teal `#2E7A78`, slate blue `#6280AA`, ice `#A0D2E2` and one low olive glow on `#E6EEF1` → `#DEE8EC`, applied edge-to-edge on dashboard `main` in the **mobile shell only** (not login; not sheets/dialogs). The web shell paints `.workspace-mesh` flat `#FBFBFC`. Channels: `--fjord-teal`, `--fjord-slate`, `--fjord-ice`, used only for ambient light and gradient endpoints
- Status ok / Disponible is green `#2E7D32` (`--ok`) on both shells; never the brand color
- Warn / crit keep amber and red for status semantics

Do not reintroduce retired primaries (`#1a7a56`, `#215A4E`, `#4A4038`, `#3F3A48`). `#3F5C48` is normative on mobile; `#1E68DC` is normative on web.

## Typography

**Family:** Lufga (self-hosted). Weights in use:

| Weight | CSS | Tailwind |
|---|---|---|
| Regular | 400 | `font-normal` |
| Medium | 500 | `font-medium` |
| SemiBold | 600 | `font-semibold` |
| Bold | 700 | `font-bold` |

One family only. No Outfit / Inter / system display as the brand voice. Tracking floor −0.04em; prefer −0.02em on large titles.

## Layout

Operate layouts stay dense and scannable: dashboard chrome, lists, forms. Mobile shell (`< md`) uses the floating tab bar; desktop keeps sidebar + top header.

## Elevation & Depth

Mobile: soft tinted shadows from the shell tint (`rgb(var(--tint) / …)`). Web: no shadows on panels; a 1px `line` border instead. Prefer one elevation signal (shadow *or* hairline border), not both stacked.

## Shapes

Web: panels and cards 20px, sheets 16px. Mobile: glass cards 22–28px. Pills only for chips and small controls. Tab bar remains near-full pill.

## Components

Primary buttons use `brand-600` (`.btn-primary`) with white text; hover `brand-700`. Status badges: Disponible soft brand wash; Por vencer warn; Rentado muted gray.

## Do's and Don'ts

**Do**

- Use Lufga at 400/500/600/700 only
- Drive interactive color from the shell's brand ramp: `brand-600` for buttons, links and focus, `brand-500` only as an accent (dots, progress, large text). Olive on mobile, blue on web
- Keep Spanish product copy and MXN formatting
- Keep workspace mesh in the cold Fjord family (teal / slate / ice); no warm stone, cream, or coral

**Don't**

- Swap in another display font for “premium”
- Use purple, cream+brass fashion meshes, or lavender/blush/peach as primary atmosphere
- Add decorative glass / gradient text

## Mobile shell — vibrant liquid glass (`< md`)

The mobile web app (below the `md` breakpoint) layers a **vibrant liquid-glass** treatment over the olive palette: olive brand, slate ink, Fjord aurora.

- **Tokens:** brand, ink and tint colors are RGB-channel CSS variables (`--brand-50…900`, `--ink`, `--ink-2`, `--ink-3`, `--bg`, `--line`, `--tint`, `--fjord-*`) defined in `:root` in `globals.css`. The web shell remaps them at `md+` (see below); mobile uses the base values.
- **Palette:** olive `brand-500` `#3F5C48` (`brand-600` `#334A3B` for text on white glass), slate ink `#0E171C`, secondary `#3A4A52`, muted `#66767E`.
- **Ambient light:** the shared Fjord `.workspace-mesh` is painted onto the scroll container, so the glass panes scroll over a fixed field of cold color.
- **Glass layers:** `.liquid-glass-tile` (bright white panes with a specular `::before` sheen), `.glass-vivid` (one olive → deep-teal tinted pane per screen, white text, e.g. the first KPI tile), `.liquid-glass` (controls), `.liquid-glass-brand` / `.floating-tab-fab` / `.btn-primary` (glossy olive → deep-teal gradient), `.glass-orb` (avatars), `.floating-tab-glass` + `.floating-tab-lens` (tab bar and its active-tab capsule).
- **Elevation:** diffuse, hue-tinted shadows with a negative spread (`0 24px 48px -18px rgb(var(--tint) / .28)`) plus a 1px white inner top highlight. Never hard or black shadows.
- **Contrast:** text sits on white glass (≥ 0.6 white) or on the vivid pane in white; never put body text directly on the aurora except the page title in ink.
- **Don't:** use neon fills, more than one vivid pane in view, or gradient text. Status colors (available / expiring / expired) keep their meaning.

## Web shell — neutral canvas, single blue primary (`md+`)

The web app at `md` and up (sidebar + top header) is a calm desk tool. It remaps the same RGB-channel tokens in a `@media (min-width: 768px) :root` block in `globals.css`; components keep using `brand-*`, `text-*`, `border` and never hard-code the accent.

| Token | Value | Role |
|---|---|---|
| `brand-500` | `#2F80F7` | The accent hue: dots, progress, selected washes, large text. Never a fill under small white text (3.8:1) |
| `brand-600` | `#1E68DC` | Primary button fill (white text 5.2:1), brand text and links on white, focus ring |
| `brand-700` | `#1A54B4` | Primary button hover |
| `brand-50` | `#EFF5FF` | Soft accent wash (selected rows, Rentado chip) |
| `ink` | `#171719` | Primary text |
| `ink-2` | `#5C5C62` | Secondary text |
| `ink-3` | `#6B6B72` | Muted text, captions, metadata. Passes 4.5:1 on white and on `bg` |
| `bg` | `#F4F4F6` | Sidebar and app background |
| `line` | `#E7E7EB` | Hairline borders and dividers |
| Canvas | `#FBFBFC` | `.workspace-mesh` on `main`: flat, no aurora |

Dark theme (web only, `:root.dark`): `brand-600` `#3478EE`, `bg` `#0F0F11`, surface `#1A1A1D`, canvas `#131316`, `ink` `#ECECF0`, `ink-2` `#ACACB4`, `ink-3` `#8C8C96`, `line` `#2E2E34`, crit `#F05252`, warn `#F0A83C`, ok `#60C878`. Components never pick these directly; they follow from the same tokens.

**Color is for status, not decoration.** The accent marks what you can act on; hue otherwise appears only as status:

| Status | Text | Tint | Use |
|---|---|---|---|
| Crítico | `#B91C1C` | `#B91C1C` @ 10% | Sin renovar, vence en ≤ 15 días |
| Aviso | `#B45309` | `#F59E0B` @ 14% | Vence en 16–30 días, Mantenimiento |
| Disponible | `#2E7D32` | `#4CAF50` @ 12% | Inmueble disponible |
| Rentado | `brand-600` | `brand-50` | Inmueble rentado (chips are outlined, with a `brand-500` dot) |
| Apartado / Borrador | `ink-2` | dashed `line` border | Free property with an unsigned lease; the lease itself |

Exception: the three Cartera tiles on the web home carry a small tinted icon chip for identity, in non-status hues only: Renta vigente `brand-600`, Ocupación `--fjord-teal`, Contratos vigentes `--fjord-slate` (icon `#4A648C` for contrast). Never green, amber or red there.

**Contract states** — one vocabulary on every surface (home, search, Contratos, sheets); labels live in `src/lib/contractStates.ts`, rules in `src/lib/leaseRules.ts`. The database only tells drafts (`DRAFT`) from signed leases; dates decide the rest.

| State | Meaning | Counted as |
|---|---|---|
| Borrador | Not signed yet; shown under "Falta firmar", with leases being corrected | Nothing |
| Próximo | Signed, starts later | Not in rent or Contratos vigentes until it starts |
| Vigente | In force today (first to last day, both included; one per house) | Renta vigente, Contratos vigentes |
| Por vencer | A Vigente contract ending within 60 days; a band, not a separate state | Vigente |
| Sin renovar | Latest lease of a house still Rentado, past its end date, nothing replacing it | Its own row/count; rent shown as "$X/mes sin renovar", never folded into Renta vigente |
| Terminado | Ended or cancelled; history | Terminados |

Never show "Activo" or "Vencido" to people on the web shell. A money figure that is $0 because leases lapsed always carries the "sin renovar" amount beside it.

Icons in panels, KPI rows, tiles and lists are neutral (`ink-2` on a `shade/[0.04]` square). No per-item or per-position rainbow tints, and no file-type colors.

- **Focus:** one ring for every control, set globally in `globals.css`: `2px solid brand-600`, offset 2px. Rows inside a panel add `.focus-inset` (offset −2px). Components don't add their own `ring-*` focus styles (the rule applies at `md+`; phone cards keep their own soft ring). The theme control is the one exception: it shows no ring, only a gray fill.
- **Surfaces:** white panels with a 1px `line` border and 20px radius, no shadow. The inset content frame (sidebar on `bg`, page on a white framed pane) is app chrome, not a card. Panels are never nested inside another panel; sub-items inside a panel use dividers or a `shade/[0.035]` fill.
- **Type scale:** Inicio's greeting 28px/600; page titles on table pages and the property page 20px/600; panel title 15px/600, row text 14px, metadata 12.5px (`ink-3`). Nothing below 12px, on either shell.
- **Table pages** (Inmuebles, Contratos, Inquilinos, Propietarios): all built on `TablePage`. Two white cards: a header card (title, main button, status tabs), then the table card (search, Filtros, Exportar, sortable columns, pagination, and a dashed group panel: drag a header in, or use Agrupar, to group rows by it). Drop a header on another one, or press Shift + ← →, to move the column; the first column stays put (it can still be grouped: Contratos by Inquilino, the others by first letter). Selected tab is `brand-50` with `brand-600` text. Status chips are outlined and only the dot carries the status color.
- **Theme (web only):** the account menu opens with "Tema": an icon-only segmented control: monitor, sun and moon for Sistema, Claro and Oscuro (`ThemeChoice`; names for screen readers and as a hover hint, a soft gray fill on hover, no ring). A white raised pill (a soft light lift in dark) slides to the choice while the page crossfades into the new colors. Sistema follows the computer and changes with it. The choice is saved in localStorage and applied before paint by a script in `<head>`. Never hard-code white or black tints: use `bg-surface` for cards, fields and menus, `shade` for quiet tints (`bg-shade/[0.04]`, `border-shade/20`), and `--canvas` for the content area. Black stays only for scrims over photos and dialogs. Phones keep the light olive look.
- **Vencimientos bands:** two tinted groups side by side: the horizon (Sin renovar, 0–15, 16–30, 31–60 días) and paperwork (Falta firmar, Sin contrato). Each band shows a severity dot and its count; empty bands recede (gray dot, lighter medium-weight 0), bands with work get the severity color in semibold. One white card slides between bands to show the filter, and the hairlines beside it hide.
- **Row actions:** table rows, Inicio's Vencimientos rows (beside their one blue button) and the property page's contracts show their actions as 32px icon buttons (`IconAction`), never a ⋮ menu. In tables they sit centered in a last column sized to fit them. Phones keep one menu per contract, since touch has no hover to name an icon. Each names itself in a small dark tooltip on hover or keyboard focus (350ms, then instant while moving along the row). Delete turns red on hover. Tables use one order: **view the related record first (Eye), then the main action, then Eliminar.** Inmuebles, Inquilinos and Propietarios show Ver · Editar · Eliminar; Contratos shows Ver inmueble · Ver PDF (or Crear contrato). When an action can't run for a row, its button stays, faded, and the tooltip says why (`RowAction.unavailable`), so every row has the same buttons in the same place.
- **Motion:** Inicio, the table pages and the property page share one entrance (`.home-enter` in `globals.css`): the title comes into focus, figures roll up, the table rises, rows arrive in order, all within about a second. On the property page the rent rolls up and the term bar fills to today, as in Contratos vigentes. Coming back to a page in the same session is a 180ms fade. The selected tab's fill slides to the new one, and rows swap in 220ms after a tab, filter, sort or page change. Reduced motion keeps only the fades.
- **Property page:** on the web, cards like the table pages: a header card (64px photo tile, status, main button, and under a divider the lease summary: tenant, rent and payment day, and the term as a start-to-end bar with time left, toned like Contratos vigentes), then contracts beside photos and data. The photo-first glass layout is mobile only.
- **Sheets:** every web sheet is a centered modal (`SlideSheet`, 16px radius) with a tinted footer and Cancelar beside the main button. Lease actions (sign, end, correct, delete) use 520px; delete confirmations use the same look at 420px.
- **Record forms** (Inmueble, Inquilino, Propietario, Contrato): a 640px sheet built from `SheetForm` pieces. A 64px tile (photos or initials) sits beside the name, and new records end with a "Después, …" panel of what is still empty. Its tinted footer says what is missing or what saving does. Fields filled from a property in the same colonia flash `brand-100` and name that property ("Igual que Casa Centro"); they never overwrite what the person typed.
- **Home layout:** the greeting directly on the canvas with the three *Cartera* tiles beside it (white 20px cards, never a gray strip), then *Vencimientos* (60-day horizon plus the queue) and contracts in progress beside properties and recent activity.
- **Login:** Lufga like the rest. The photo is an inset 20px card; the form is a white card with the tinted footer.
- **Don't:** bring the Fjord aurora, olive or liquid glass up into the web shell, or tint icons by category.

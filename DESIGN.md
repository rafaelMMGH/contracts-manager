---
name: Contratos
description: Mexican arrendamiento operations — Lufga, neutral canvas, one blue primary on every screen size
colors:
  brand: "#1E68DC"
  brand-hover: "#1A54B4"
  brand-accent: "#2F80F7"
  brand-soft: "#EFF5FF"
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

One visual system for every screen size: a neutral canvas, white cards with hairline borders and a **single blue primary** `#1E68DC` (`brand-600`; the lighter `#2F80F7` is only the accent hue). Light and dark themes apply everywhere. Two layouts, split at the `md` breakpoint (768px):

- **Web (`md+`):** sidebar + top header, dense tables, centered sheets. See *Shared visual system* below.
- **Phones (`< md`):** floating tab bar, photo-first property cards, bottom sheets, touch sizes. See *Phone layout* at the end. Phones follow every rule of the shared system; only the layout differs.

Mode: **Operate** (dashboard, CRUD, phone layout).

## Colors

The palette lives in *Shared visual system* below. A few standing rules:

- Status ok / Disponible is green `#2E7D32` (`--ok`); never the brand color. Warn / crit keep amber and red for status semantics.
- `--fjord-teal` and `--fjord-slate` survive only as non-status identity tints for the Cartera / KPI tiles.
- Do not reintroduce retired primaries (`#1a7a56`, `#215A4E`, `#4A4038`, `#3F3A48`, and the olive `#3F5C48` of the old phone shell). `#1E68DC` is normative everywhere.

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

Operate layouts stay dense and scannable: dashboard chrome, lists, forms. Phones (`< md`) use the floating tab bar; the web keeps sidebar + top header.

## Elevation & Depth

Cards and panels have no shadow; a 1px `line` border instead. Only things that float over content get one soft shadow from `--tint` (the phone tab bar, the + button, the Mapa pill, sheets, menus). Never stack shadow and border on a card.

## Shapes

Panels and cards 20px; web sheets 16px; phone bottom sheets 20px at the top; controls and buttons 8–12px. Pills only for chips, avatars and floating controls (tab bar, Mapa).

## Components

Primary buttons use `brand-600` (`.btn-primary`) with white text; hover `brand-700`. Status chips are outlined with a status dot (`TableStatus` on the web, `StatusBadge` on phones).

## Do's and Don'ts

**Do**

- Use Lufga at 400/500/600/700 only
- Drive interactive color from the brand ramp: `brand-600` for buttons, links and focus, `brand-500` only as an accent (dots, progress, large text)
- Keep Spanish product copy and MXN formatting
- Keep the page canvas flat and neutral (`--bg` on phones, `--canvas` on the web)

**Don't**

- Swap in another display font for “premium”
- Use purple, cream+brass fashion meshes, or lavender/blush/peach as primary atmosphere
- Add glass, blur, aurora meshes or gradient text; tint icons or placeholders with the brand color

## Shared visual system — neutral canvas, single blue primary

One set of RGB-channel tokens in `:root` in `globals.css` (`--brand-50…900`, `--ink`, `--ink-2`, `--ink-3`, `--bg`, `--line`, `--tint`, `--surface`, `--shade`, `--canvas`, status channels), the same on every screen size; `:root.dark` swaps them for the dark theme. Components use `brand-*`, `text-*`, `border`, `bg-surface`, `shade` and never hard-code a color.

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
| Canvas | `#FBFBFC` | `.workspace-mesh` on the web's `main`: flat. Phones paint it `bg` so white cards stand out |

Dark theme (`:root.dark`, every screen size): `brand-600` `#3478EE`, `bg` `#0F0F11`, surface `#1A1A1D`, canvas `#131316`, `ink` `#ECECF0`, `ink-2` `#ACACB4`, `ink-3` `#8C8C96`, `line` `#2E2E34`, crit `#F05252`, warn `#F0A83C`, ok `#60C878`. Components never pick these directly; they follow from the same tokens.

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

Never show "Activo" or "Vencido" to people. A money figure that is $0 because leases lapsed always carries the "sin renovar" amount beside it.

Icons in panels, KPI rows, tiles and lists are neutral (`ink-2` on a `shade/[0.04]` square). No per-item or per-position rainbow tints, and no file-type colors.

- **Focus:** one ring for every control, set globally in `globals.css`: `2px solid brand-600`, offset 2px. Rows inside a panel add `.focus-inset` (offset −2px). Components don't add their own `ring-*` focus styles. The web theme menu is the one exception: it shows no ring, only a gray fill.
- **Surfaces:** white panels with a 1px `line` border and 20px radius, no shadow. The inset content frame (sidebar on `bg`, page on a white framed pane) is app chrome, not a card. Panels are never nested inside another panel; sub-items inside a panel use dividers or a `shade/[0.035]` fill.
- **Type scale:** Inicio's greeting 28px/600; page titles on table pages and the property page 20px/600; panel title 15px/600, row text 14px, metadata 12.5px (`ink-3`). Nothing below 12px, on either shell.
- **Table pages** (Inmuebles, Contratos, Inquilinos, Propietarios): all built on `TablePage`. Two white cards: a header card (title, main button, status tabs), then the table card (search, Filtros, Exportar, sortable columns, pagination, and a dashed group panel: drag a header in, or use Agrupar, to group rows by it). Drop a header on another one, or press Shift + ← →, to move the column; the first column stays put (it can still be grouped: Contratos by Inquilino, the others by first letter). Selected tab is `brand-50` with `brand-600` text. Status chips are outlined and only the dot carries the status color.
- **Theme:** on the web the account menu opens with "Tema": an icon-only segmented control: monitor, sun and moon for Sistema, Claro and Oscuro (`ThemeChoice`; names for screen readers and as a hover hint, a soft gray fill on hover, no ring). A white raised pill (a soft light lift in dark) slides to the choice while the page crossfades into the new colors. Sistema follows the computer and changes with it. The choice is saved in localStorage and applied before paint by a script in `<head>`. Never hard-code white or black tints: use `bg-surface` for cards, fields and menus, `shade` for quiet tints (`bg-shade/[0.04]`, `border-shade/20`), and `--canvas` for the content area. Black stays only for scrims over photos and dialogs. On phones the same control sits in the profile sheet as a card, with labels beside the icons (touch has no hover to name them): `ThemeChoiceInline`, a radio group.
- **Vencimientos bands:** two tinted groups side by side: the horizon (Sin renovar, 0–15, 16–30, 31–60 días) and paperwork (Falta firmar, Sin contrato). Each band shows a severity dot and its count; empty bands recede (gray dot, lighter medium-weight 0), bands with work get the severity color in semibold. One white card slides between bands to show the filter, and the hairlines beside it hide.
- **Row actions:** table rows, Inicio's Vencimientos rows (beside their one blue button) and the property page's contracts show their actions as 32px icon buttons (`IconAction`), never a ⋮ menu. In tables they sit centered in a last column sized to fit them. Phones keep one menu per contract, since touch has no hover to name an icon. Each names itself in a small dark tooltip on hover or keyboard focus (350ms, then instant while moving along the row). Delete turns red on hover. Tables use one order: **view the related record first (Eye), then the main action, then Eliminar.** Inmuebles, Inquilinos and Propietarios show Ver · Editar · Eliminar; Contratos shows Ver inmueble · Ver PDF (or Crear contrato). When an action can't run for a row, its button stays, faded, and the tooltip says why (`RowAction.unavailable`), so every row has the same buttons in the same place.
- **Motion:** Inicio, the table pages and the property page share one entrance (`.home-enter` in `globals.css`): the title comes into focus, figures roll up, the table rises, rows arrive in order, all within about a second. On the property page the rent rolls up and the term bar fills to today, as in Contratos vigentes. Coming back to a page in the same session is a 180ms fade. The selected tab's fill slides to the new one, and rows swap in 220ms after a tab, filter, sort or page change. Reduced motion keeps only the fades.
- **Property page:** on the web, cards like the table pages: a header card (64px photo tile, status, main button, and under a divider the lease summary: tenant, rent and payment day, and the term as a start-to-end bar with time left, toned like Contratos vigentes), then contracts beside photos and data. Phones keep a photo-first layout (see *Phone layout*).
- **Sheets:** every web sheet is a centered modal (`SlideSheet`, 16px radius) with a tinted footer and Cancelar beside the main button. Lease actions (sign, end, correct, delete) use 520px; delete confirmations use the same look at 420px.
- **Record forms** (Inmueble, Inquilino, Propietario, Contrato): a 640px sheet built from `SheetForm` pieces. A 64px tile (photos or initials) sits beside the name, and new records end with a "Después, …" panel of what is still empty. Its tinted footer says what is missing or what saving does. Fields filled from a property in the same colonia flash `brand-100` and name that property ("Igual que Casa Centro"); they never overwrite what the person typed.
- **Home layout:** the greeting directly on the canvas with the three *Cartera* tiles beside it (white 20px cards, never a gray strip), then *Vencimientos* (60-day horizon plus the queue) and contracts in progress beside properties and recent activity.
- **Login:** Lufga like the rest. The photo is an inset 20px card; the form is a white card with the tinted footer.
- **Don't:** bring back the Fjord aurora, olive or liquid glass, or tint icons by category.

## Phone layout (`< md`)

Phones use the shared visual system above; only the layout is phone-specific.

- **Canvas and cards:** the page is `bg`; cards are `bg-surface` with a 1px `line` border and 20px radius, no shadow (`.liquid-glass-tile` keeps its old name, but it is the web card now). Controls (search, icon buttons, chips, buttons on photos) are white with a hairline (`.liquid-glass`).
- **Tab bar:** floating at the bottom, a solid surface pill with a hairline and one soft shadow (`.floating-tab-glass`). The active tab gets `brand-50` with a `brand-600` icon and label (`.floating-tab-lens`), the rest are `ink-3`. The + button is a flat `brand-600` circle (`.floating-tab-fab`).
- **Header:** the avatar is the web's inverted tile (`ink` fill, `surface` initials); notifications is a white control.
- **Home:** the web home's top, with the same data (`MobileOverview`): date, greeting (28px) and summary; Cartera (the web's `KpiTiles`, scrolling sideways); Vencimientos (the web's `AttentionPanel` in `compact` mode: the bands scroll sideways, each row puts its main button under the text and the other actions in one ⋯ menu, because touch has no hover to name icons; the same contract sheets open from it). Then search and Filtros, filter chips (selected: `brand-50` / `brand-600`, like the web's selected tab), then property cards.
- **Property cards and page:** photo-first. A card is one white 20px card: the photo on top, then the outlined status chip and type chip, title (17px), address, rent in `ink`. On the property page the photo leads, then a `bg` sheet with the title, three white stat cards and the contracts. Chips and buttons over photos are solid white pills; a dark scrim only where a control needs it (closing the map card).
- **Status:** `StatusBadge` is the web's outlined chip with a status dot (`HOUSE_STATUS_DOT`; Por vencer `warn-fill`, Sin renovar `crit`).
- **Initials and icons:** neutral tiles (`shade/[0.045]` with `ink-2`), like the web's table thumbs. Placeholders (no photo) are neutral too.
- **Sheets:** bottom sheets (swipe down to close), `bg-surface` body, 20px top radius, the web's tinted footer with Cancelar beside the primary button, both full height for touch (44px). Fields keep 16px text so iOS does not zoom.
- **Lists:** Inquilinos and Propietarios are white 20px cards with a 64px initials tile; swipe left reveals Eliminar in `crit`.
- **Map:** white controls and messages with one soft shadow; pins are `brand-600` dots with a white ring.


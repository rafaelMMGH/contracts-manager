---
target: dashboard page (web)
total_score: 25
max_score: 40
na_heuristics: 
p0_count: 0
p1_count: 2
target_identity: "file:/Users/rafael/Developer/contracts-manager/src/app/(dashboard)/page.tsx"
target_fingerprint: "sha256:2bc00e9d3170a4d67bd12a0acbe0cbcc443b21dfc00714f5e778c5b3f046d06b"
target_path: /Users/rafael/Developer/contracts-manager/src/app/(dashboard)/page.tsx
timestamp: 2026-11-29T19-31-33Z
slug: src-app-dashboard-page-tsx
---
# Critique (re-run): desktop dashboard home (src/app/(dashboard)/page.tsx), web md+

## Design Health Score
| # | Heuristic | Score | Key Issue |
|---|---|---|---|
| 1 | Visibility of System Status | 2 | Lapsed-but-occupied lease: queue urgent, Inmuebles Rentado, Cartera "0 activos / $0", summary "Aún no tienes contratos activos" |
| 2 | Match System / Real World | 3 | "5 / tarde" badge reads as an English calque |
| 3 | User Control and Freedom | 3 | Deshacer everywhere; Posponer is browser-local |
| 4 | Consistency and Standards | 2 | Home search vs ⌘K palette differ; search card 16px + shadow vs 12px panels |
| 5 | Error Prevention | 2 | Nuevo contrato picker hides houses with an expired contract; empty copy misleading |
| 6 | Recognition Rather Than Recall | 3 | Picker rows lack owner |
| 7 | Flexibility and Efficiency | 3 | No queue shortcuts; Renovar is Tab stop 24 |
| 8 | Aesthetic and Minimalist Design | 3 | Calm; Recientes duplicated with sidebar |
| 9 | Error Recovery | 2 | Search index failure shows "Sin resultados" |
| 10 | Help and Documentation | 2 | Bands, Posponer scope, Renovar (edits in place) unexplained |
| Total | | 25/40 | Acceptable (was 23) |

## Design Specificity Verdict
Mostly product-specific now (60-day horizon, día badges, owner + MXN rent per row, orphan detection, Nuevo contrato → elige inmueble). Generic frame remains: greeting + big search, Cartera icon list, Recientes, dead workspace chevron. Detector CLI: 0 findings (was 8). Overlay: 17 (9 visible): low-contrast Renovar white on #2F80F7 3.78:1 (real); nested-cards x6 vs layout.tsx content frame (soft); sidebar width transition; orphan height-transition banner. 7 mobile-only hidden = FP.

## Priority Issues
- [P1] Primary blue fill fails AA (3.78:1); focus rings ring-brand-500/40 ~1.6:1; sidebar/chips lack focus-visible — audit/polish
- [P1] Contradictory facts for lapsed-but-occupied leases (desktopKpis counts ACTIVE only) — harden/clarify
- [P2] Nuevo contrato picker excludes houses with any expired contract; empty copy false; no owner in rows — harden
- [P2] Two competing searches; search dropdown covers Vencimientos; search card breaks panel spec — distill/layout
- [P3] Sub-12px text (badge units 10.5, initials 11, kbd 11/11.5, email 11.5); dead chevron; "ubicaciónCompletar" collision; content frame nests panels — polish

## Persona Red Flags
Alex: no queue shortcuts, ⌘K has no commands, Posponer not synced. Sam: failing focus rings, search input unnamed, palette rows not options, no aria-current, aria-live on whole list. Gestor (~30 leases): no owner grouping/rollup, 3–4 row caps, Renovar edits contract in place (history/PDF provenance).

## Minor Observations
Disabled bands look interactive; "Mostrar menos" lingers after filtering; title-derived panel ids; blue used as "safe" progress status; no Contratos nav item; ⌘ shown on all platforms.

## Questions to Consider
Why does search outrank the queue at the top? Should "sin renovar" be a first-class lease state? Why organize by entity type rather than by propietario?

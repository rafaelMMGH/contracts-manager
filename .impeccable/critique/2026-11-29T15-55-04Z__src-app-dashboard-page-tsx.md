---
target: dashboard page (web)
total_score: 23
max_score: 40
na_heuristics: 
p0_count: 0
p1_count: 4
target_identity: "file:/Users/rafael/Developer/contracts-manager/src/app/(dashboard)/page.tsx"
target_fingerprint: "sha256:6014fa6771f746a84a048c18553c7c5dcc719f5389c9a643de139c086feb1343"
target_path: /Users/rafael/Developer/contracts-manager/src/app/(dashboard)/page.tsx
timestamp: 2026-11-29T15-55-04Z
slug: src-app-dashboard-page-tsx
---
# Critique: desktop dashboard home (src/app/(dashboard)/page.tsx), web md+

## Design Health Score
| # | Heuristic | Score | Key Issue |
|---|---|---|---|
| 1 | Visibility of System Status | 3 | 20% occupancy beside 0 active contracts; Rentado house with no contract never flagged (attentionQueue.ts:56) |
| 2 | Match System / Real World | 2 | English headline "Good morning" + en-US date (page.tsx:41,45) |
| 3 | User Control and Freedom | 2 | Marcar vencido/disponible mutate in one click, no confirm/undo |
| 4 | Consistency and Standards | 2 | Two search systems; desktop blue vs mobile olive; "Contratos en curso" → "Ver inmuebles" |
| 5 | Error Prevention | 2 | Mutating button same weight as Descartar; dismissals localStorage-only |
| 6 | Recognition Rather Than Recall | 3 | Cmd+K invisible; contracts not searchable |
| 7 | Flexibility and Efficiency | 3 | / and Cmd+K exist; no Nuevo contrato / Generar PDF command |
| 8 | Aesthetic and Minimalist Design | 2 | Rainbow icon tints; Inmuebles x3; Recientes x2 |
| 9 | Error Recovery | 2 | Generic toast; search index failure reads as "no results" |
| 10 | Help and Documentation | 2 | Nothing explains 60-day window, Fichas completas, Marcar vencido |
| Total | | 23/40 | Acceptable |

## Design Specificity Verdict
Category-interchangeable workspace dashboard. md+ remaps brand to blue #2F80F7 (globals.css:42-60) and flattens Fjord mesh (globals.css:1041-1047), contradicting DESIGN.md. Rainbow tints in DesktopHome.tsx:32-37,90-97, Glyphs.tsx:4-13 (8 detector findings, design-system-color). Leftover file-kind glyphs (sheet/slides/board). Detector overlay: 14 low-contrast (#808087 ~3.9:1), 9 nested-cards (likely partial FP), 1 tiny-text 11.5px, 1 width transition; 8 mobile-only hidden findings = FP.

## Priority Issues
- [P1] Desktop palette/canvas override the brand system (decide: revert or rewrite DESIGN.md) — colorize / document
- [P1] English headline on Spanish product — clarify
- [P1] Expiry handling lacks severity, safety (undo), next steps (Renovar/PDF), deep links — layout + harden
- [P1] Contracts missing from search and create; Cmd+K has no actions or trigger — shape/harden
- [P2] Muted text 3.9:1 fails AA; tiles truncate status at 1280 — audit/adapt

## Persona Red Flags
Alex: two searches, no contract search/commands, recents open edit forms. Sam: 3 h1s, default focus rings, unnamed Descartar buttons, no live region, KPI div soup. Gestor (~30 leases): no owner dimension, 3-row caps, billed vs collected ambiguity, PDF status invisible.

## Minor Observations
Dev "N" badge over avatar; 3 pill styles in panel headers; search keeps query after Esc; palette "Cargando…" on empty query; progress bars unlabeled; duplicate #8B5CF6; propertyTiles.ts:8 docstring stale; Folder icon for houses.

## Questions to Consider
Why KPIs + recents instead of a 60-day renewal calendar grouped by owner? Was blue deliberate? Where is the lease PDF on home?

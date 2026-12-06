---
target: dashboard page (web)
total_score: 27
max_score: 40
na_heuristics: 
p0_count: 0
p1_count: 2
target_identity: "file:/Users/rafael/Developer/contracts-manager/src/app/(dashboard)/page.tsx"
target_fingerprint: "sha256:2bc00e9d3170a4d67bd12a0acbe0cbcc443b21dfc00714f5e778c5b3f046d06b"
target_path: /Users/rafael/Developer/contracts-manager/src/app/(dashboard)/page.tsx
timestamp: 2026-11-29T19-54-55Z
slug: src-app-dashboard-page-tsx
---
# Critique (round 3): desktop dashboard home (src/app/(dashboard)/page.tsx), web md+

## Design Health Score
| # | Heuristic | Score | Key Issue |
|---|---|---|---|
| 1 | Visibility of System Status | 3 | Snoozed rows make the summary say "Todo en orden"; no route loading/error boundaries |
| 2 | Match System / Real World | 3 | Queue subtitle "próximos 60 días" wrong for overdue/orphan rows; bare "atraso" |
| 3 | User Control and Freedom | 3 | Deshacer everywhere; renewal sheet has no close button |
| 4 | Consistency and Standards | 2 | Renovar lands in the mobile liquid-glass house detail; owner icon drift |
| 5 | Error Prevention | 3 | Search labels a past-due Activo as Rentado, unlike the queue |
| 6 | Recognition Rather Than Recall | 3 | Snoozed items invisible |
| 7 | Flexibility and Efficiency | 3 | No "Renovar …" search command; no queue keyboard path |
| 8 | Aesthetic and Minimalist Design | 3 | Sin renovar x4, days twice per row, triple house lists |
| 9 | Error Recovery | 2 | Generic toasts; no error.tsx |
| 10 | Help and Documentation | 2 | Sin renovar / Posponer / Fichas unexplained |
| Total | | 27/40 | Acceptable (23 → 25 → 27) |

## Design Specificity Verdict
Domain modelling now specific (sin renovar state, MXN at risk, owner in rows, horizon bands, free-house picker). Structure still a generic workspace template; no owner grouping, no contracts index, PDF in ⋯. Detector CLI 0 findings; overlay 15 (6 visible: nested-cards x5 = FP, sibling panels on canvas; sidebar width transition; orphan height banner). No low-contrast. Renovar 5.16:1; global focus ring verified.

## Priority Issues
- [P1] Renovar flow leaves the web shell: mobile liquid-glass house detail, .btn-primary still brand-500 (3.8:1), sheet without close/label, mobile CTA bar over sidebar — adapt/polish
- [P1] No contracts index: /contracts redirects home, no nav item, panels capped, no owner filter — shape
- [P2] Queue labels/counts mismatch: subtitle, orphan rows outside bands, invisible snoozes, no "inquilino se fue" path for lapsed — clarify/harden
- [P2] Search keyboard/a11y gaps: input has no ring, chips unreachable by keyboard, opens on focus, empty buckets ~2.5:1 — audit/harden
- [P3] Repetition and icon drift: triple house lists, days twice per row, two search entry points on home, owner icon, truncated Fichas caption — distill/polish

## Persona Red Flags
Alex: no Renovar/PDF commands, no j/k queue path, snoozes not synced. Sam: search focus invisible, chips unreachable, sheet unlabeled, Cartera dd order, low-contrast empty buckets. Gestor: no contracts index or owner rollup, Inmuebles sorted by edit, queue capped at 4.

## Minor Observations
Mobile + desktop data both fetched; clunky "Sin contratos activos; $X/mes pendiente de renovar"; duplicated picker hint; interim wordmark; dev indicator overlaps avatar.

## Questions to Consider
Should renewing ever leave the queue row? Why not organize by propietario? Should snoozing a lapsed lease require a visible reason?

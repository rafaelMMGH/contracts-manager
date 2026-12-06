---
target: dashboard page, web design
total_score: 25
max_score: 40
na_heuristics: 
p0_count: 0
p1_count: 3
target_identity: "file:/Users/rafael/Developer/contracts-manager/src/app/(dashboard)/page.tsx"
target_fingerprint: "sha256:3852ffe8c1fc891a6c5456d7de62bb113374b1cc0676721f04f642047d91d163"
target_path: /Users/rafael/Developer/contracts-manager/src/app/(dashboard)/page.tsx
timestamp: 2026-11-29T21-19-36Z
slug: src-app-dashboard-page-tsx
---
# Critique: desktop web home (round 4)

## Design Health Score
| # | Heuristic | Score | Key Issue |
|---|-----------|-------|-----------|
| 1 | Visibility of System Status | 3 | Cartera "Renta mensual $0" reads as no income while a lapsed tenant may still pay |
| 2 | Match System / Real World | 2 | Lifecycle words disagree: Activo / Vigente / Sin renovar / Vencido |
| 3 | User Control and Freedom | 3 | Undo everywhere, Esc returns focus; "liberar inmueble" fires with no confirm |
| 4 | Consistency and Standards | 2 | Home "Contratos activos 0" vs /contracts "1 contrato vigente"; three selected-state styles |
| 5 | Error Prevention | 2 | Destructive move-out styled like benign items; renewal copies rent without prompt |
| 6 | Recognition Rather Than Recall | 3 | Scopes, grouped commands, hints; snooze lives in one browser |
| 7 | Flexibility and Efficiency | 3 | / and ⌘K, inline sheet; no row shortcuts, no Renovar on /contracts |
| 8 | Aesthetic and Minimalist Design | 3 | Calm and tidy; 5-cell band strip of zeros, permanent Fichas nag |
| 9 | Error Recovery | 2 | Generic "Revisa tu conexión" toast; search no-results has no next step |
| 10 | Help and Documentation | 2 | Renewal explainer good; snooze and states unexplained |
| **Total** | | **25/40** | **Acceptable** |

## Design Specificity Verdict
Domain-specific where it matters (lease horizons, sin renovar, move-out, renewal-as-new-contract copy); the frame (greeting + search + 2:1 panels + KPI icon list + Recientes) is SaaS-generic. Detector: CLI clean (0). Browser overlay 15 (home) / 7 (/contracts): mostly mobile-only hidden elements and sibling-panel nested-cards false positives; one real minor: sidebar animates width. Contrast all ≥4.5:1 (lowest 4.57 Disponible chip), min text 12px, every Tab stop has the 2px brand-600 ring including the search field.

## Priority Issues
- [P1] Status vocabulary and counts contradict across surfaces (Cartera $0/0 activos vs /contracts "1 vigente", search "Vencido"). Fix: one glossary (Vigente / Por vencer / Sin renovar / Terminado) + one counting rule; Renta mensual shows "$0 vigente · $3,400 sin renovar". Command: clarify.
- [P1] Contract form labels not associated (ContractFormFields.tsx:48-53, input.labels empty). Fix: useId + htmlFor, aria-describedby hints. Command: harden.
- [P1] "El inquilino se fue: liberar inmueble" cancels a contract in one click, styled benign. Fix: destructive style, bottom after separator, confirm stating consequence, keep undo. Command: harden.
- [P2] Renewal sheet lacks decision data: no old/new term, no new end date, no rent adjustment, Día de pago 24 vs start 23 contradicts hint. Fix: summary strip + optional % adjustment + fix day sync. Command: shape.
- [P2] Selected state drawn three ways (ink pill, white inset, grey) against DESIGN.md brand-50 wash. Fix: one selected token. Command: polish.

## Persona Red Flags
- Alex: no row shortcuts; /contracts rows can't renew, no "Nuevo contrato"; palette lacks "Renovar X"; snooze is per-browser; Enter on empty query opens Nuevo contrato.
- Sam: unlabelled contract fields; band names read "Sin renovar1"; sidebar group titles are not headings; English "Notifications alt+T" region.
- Busy landlord: home answers expirations but not money; Cartera $0 misleads; Inmuebles/Recientes low value at 30+ units; Fichas nag permanent.

## Minor Observations
Owner select text clipped on /contracts; Vencimientos subtitle truncates and repeats band labels; sidebar owner links go to edit forms; "Ver contratos"/"Ver en Contratos"/"Ver todos" phrasing drift; sidebar width transition; header "Inicio" redundant above greeting.

## Questions to Consider
- If Sin renovar is the most important state, why is the biggest numeral on the page $0?
- Should Renovar be a decision (term, rent, notify, PDF) rather than a form copy?
- What would the home look like built around the landlord's week (sign, collect, re-rent)?

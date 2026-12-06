---
target: dashboard page, web design
total_score: 27
max_score: 40
na_heuristics: 
p0_count: 0
p1_count: 2
target_identity: "file:/Users/rafael/Developer/contracts-manager/src/app/(dashboard)/page.tsx"
target_fingerprint: "sha256:3852ffe8c1fc891a6c5456d7de62bb113374b1cc0676721f04f642047d91d163"
target_path: /Users/rafael/Developer/contracts-manager/src/app/(dashboard)/page.tsx
timestamp: 2026-11-30T00-16-05Z
slug: src-app-dashboard-page-tsx
closed: true
---
# Critique: desktop web home (round 5)

## Design Health Score
| # | Heuristic | Score | Key Issue |
|---|-----------|-------|-----------|
| 1 | Visibility of System Status | 3 | Renta vigente $0 caption truncated at 1440 ("…$3,400/mes sin …") |
| 2 | Match System / Real World | 3 | Overdue phrased three ways: "5 atraso" / "hace 5 d" / "venció 23 nov" |
| 3 | User Control and Freedom | 3 | Undo everywhere, confirmed move-out; snooze is per-browser |
| 4 | Consistency and Standards | 2 | Overdue phrasing drift; owner select draws its own ring and clips |
| 5 | Error Prevention | 3 | Move-out confirm excellent; renewal shows no end date, past start unflagged |
| 6 | Recognition Rather Than Recall | 3 | Renewal makes you compute start + plazo |
| 7 | Flexibility and Efficiency | 2 | Search and Contratos only navigate; no record actions or queue keys |
| 8 | Aesthetic and Minimalist Design | 3 | "Sin renovar 1" repeated four times above the fold; four zero bands |
| 9 | Error Recovery | 3 | Specific toasts; sheet save error generic |
| 10 | Help and Documentation | 2 | "Sin contrato", snooze scope, "atraso" unexplained |
| **Total** | | **27/40** | **Acceptable** |

## Design Specificity Verdict
Core is domain-authored (overdue badge, 60-day lease bands, honest "más $X sin renovar", move-out asked as "¿X ya dejó Casa Verde?", renewal as successor contract). Shell (greeting + search, Cartera/Inmuebles/Recientes column) remains template-like. Detector: CLI 0; browser 15 home / 7 contracts, all mobile-hidden or verified sibling-panel false positives except sidebar width transition (minor). Contrast ≥4.58:1, min 12px, all 25 Tab stops ringed, all 9 renewal fields labelled, dialog focus trap and return verified.

## Priority Issues
- [P1] Renewal sheet doesn't show the outcome: no computed end date, past start silently prefilled, no rent adjustment, Día de pago contradiction, no PDF next step. Fix: live summary "23 nov 2026 → 23 feb 2027 · $3,400/mes", retroactive flag, optional ajuste %, "Generar PDF" after save. Command: shape.
- [P1] $0 disclosure truncated in Cartera (DesktopHome.tsx truncate). Fix: at-risk amount on its own crit line under Renta vigente; drop redundant Sin renovar KPI row. Command: layout.
- [P2] Search and Contratos are navigation-only. Fix: record commands (Renovar/Editar/PDF) on results and a row menu on the Contratos table. Command: shape.
- [P2] Snooze is device-local and silent. Fix: store server-side or label "en este navegador". Command: harden.
- [P3] Overdue phrasing and band density: "5 atraso" ungrammatical; four zero bands. Fix: one phrasing ("venció hace 5 días"), collapse zero bands. Command: clarify.

## Persona Red Flags
- Alex: no j/k/r queue keys; ⌘K can't act; Contratos read-only, no bulk renew; plazo capped at 12.
- Sam: zero-count bands disabled so skipped; desktop sidebar nav unlabeled; sheet focus lands on Inquilino.
- Busy landlord: no "who owes me this week" despite stored día de pago; right column noise at scale; Fichas nag on every page.

## Minor Observations
Horizon comment says four buckets; owner select clips; "Ver contratos"/"Ver en Contratos" toggle; heavy blur behind move-out dialog; "Ninguno firmado este mes" under "Contratos vigentes" mixes metrics; sidebar width transition.

## Questions to Consider
- Should a renewal stay open in the queue until a PDF exists?
- Is Cartera earning its column, or should it be rent collected vs expected?
- Should snooze become an explicit "En negociación" status?

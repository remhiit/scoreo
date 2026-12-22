# Automation state machine

The formal contract behind `doc/workflows/automation-plan.md`: every state an
issue or a pull request can be in, every event that moves it, which
component owns that transition, and whether it's automatic or requires a
human. `doc/workflows/automation-plan.md` stays the narrative — architecture rationale,
phases, incidents. This document is the reference table an implementer (or a
routine's own skill file) checks against to answer "given this label state
and this event, what happens next" without ambiguity.

If the two ever disagree, treat it as a bug: either this table is stale
(update it) or a routine no longer matches its documented contract (fix the
routine). `doc/workflows/automation-plan.md` §4–§9 documents the reasoning and the
incidents that shaped each rule below; this file doesn't repeat that
history, only the resulting contract.

All automation labels carry the `automation:` prefix (issue #415 — a
migration from the earlier unprefixed names `queued`/`ready`/`in-progress`/
`needs-review`/`review-pass`/`needs-fix`/`needs-human`/`attempt-1`/
`attempt-2`/`attempt-3`/`auto`, kept only in already-marked historical
sections of `doc/workflows/automation-plan.md`). Priority labels (`P0`…`P3`) and `blocked`
are business labels, outside this migration.

## 1. Entities

Two independent label-driven state machines, **Issue** and **Pull
Request**, each layered on top of GitHub's own open/closed axis (orthogonal
to the labels below — an issue can be open with any control label, or
closed with `state_reason` `completed`/`not_planned`).

A PR is always linked to the issue it closes (`Closes #N`); the issue's own
`automation:in-progress` label persists for the PR's entire review/fix
lifecycle **while automation still owns it** — R2 sets it once and neither
R3 nor R4's normal review/fix cycling on the PR ever touches it. The two
ways it stops persisting are the PR merging (issue closes) or the pipeline
escalating: escalation is not "a human intervenes on the label live" — it's
the escalating routine itself (R2 directly on the issue, row #6; or R4,
mirroring from the PR, rows #19/#20) that clears the issue's
`automation:in-progress`, in the same run, following the fixed three-step
order in §6 below, so the pipeline's single in-flight slot is freed without
waiting for a human to touch anything. The PR's labels below are what
actually cycles.

## 2. Labels: six categories

| Label | Category | Meaning | Set by | Cleared by |
|---|---|---|---|---|
| `P0`…`P3` | Business | Priority, independent of pipeline state | R1 (human, at grooming) | Never automatically |
| `blocked` | Business | Issue has an open native `blocked_by` dependency — **derived display signal only** (visible in the UI and the Project view); never read as a dispatch condition. The native `blocked_by` link is what `dispatch-ready.mjs` and `unblock-issues.mjs` actually decide on, so this label can lag or go stale (a leftover `blocked` with every native blocker closed doesn't hold up a promotion; a missing `blocked` with an open native blocker doesn't let one through, #432). This label plus the native link are the **sole** carriers of dependency-blocking state (#449) — the issue's readiness verdict never duplicates it, so a blocked issue with a spec-complete `READY_FOR_IMPLEMENTATION` verdict is the expected nominal case, not a contradiction | R1 (human, alongside a `## Dépendances` section) — no automation ever sets it | `unblock-issues.yml`, once every native blocker is closed — this cleanup is independent of whether a queue label (`automation:queued`/`automation:ready`/`automation:in-progress`) is already present, so a dependent that reached the queue before its blockers closed still gets `blocked` cleared; only `automation:needs-human` (terminal escalation) suppresses it |
| `automation:queued` | État/file | Spec validated, waiting for a dispatch slot | R1 (issue), `unblock-issues.yml` (dependent issue, once unblocked) | `dispatch-ready.mjs` |
| `automation:ready` | État/déclencheur R2 | Dispatched, next in line for R2 — this is R2's trigger. `.automation/routines.yml` currently declares this trigger against the `coordinator` skill rather than `implement-task` (#469) — see § "The coordinator" below; `implement-task` remains what actually runs, as that skill's own sub-agent | `dispatch-ready.mjs`, `requeue-lost-events.mjs` (re-posing an orphaned one) | R2/the coordinator (`implement-task`), in its first action |
| `automation:in-progress` | Contrôle | A routine currently owns this item ("claim the run") | R2 on an issue (or the coordinator, on an issue, for its own run's entire lifetime — § "The coordinator" below); R3 or R4 on a PR | On a PR: the routine that set it, once its run ends (success or escalation), or the hourly sweeper (`requeue-lost-events.mjs`) once it's been posed for more than `STALE_OWNERSHIP_THRESHOLD_MINUTES` (180 min — the routine died without ever resuming, row #25). On an issue: persists across R3/R4's entire review/fix cycling on the linked PR (or across the coordinator's own review/fix rounds) — cleared only by R2/the coordinator itself on stop-and-ask (row #6), by the PR merging, by R4 mirroring an escalation from the PR onto the issue (rows #19/#20), or by the same stale-ownership sweeper (row #25), always as the last of three ordered steps (§6) |
| `automation:coordinator-owned` | Contrôle | The coordinator owns this PR and is already driving its own review/fix loop in-session — guards `needs-review-label.yml` from also queuing it for R3, which would otherwise double-review every push the coordinator makes on its own PR | The coordinator, at the start of its run | Never by the coordinator: it is deliberately kept after the run, converged or escalated, in both the automated and the manual mode, so a PR that already went through the coordinator's review/fix cycle is never picked up by a standalone R3/R4. Only a human removes it, which hands the PR back to R3 (`needs-review-label.yml`, `unlabeled`) |
| `automation:manual` | Contrôle | A human-requested coordinator run owns this issue outside the pipeline (`coordinator/SKILL.md` § "Mode manuel") — `dispatch-ready.mjs` never promotes it, `unblock-issues.mjs` never re-queues it, `sync-project-status.mjs` shows it "In progress". Replaces `automation:in-progress` for that run: not counted against the in-flight cap, never escalated by the stale-ownership sweep | The coordinator in manual mode, as its first action (before removing any `automation:queued`/`automation:ready`) | The coordinator in manual mode, as the last step of a converged run; on an escalated run it stays until the human decides |
| `automation:arbitrated` | Observabilité | A real arbitration verdict was rendered on this PR (conditions 1 or 3 of the coordinator's escalation logic, with arbitration mode `apply`) — a marker only, never a gate or trigger. Used for analysis and human disagreement rate tracking (issue #496, tranches 1/5, #497). Never removed automatically | The coordinator, on the **PR** (if one exists — condition 1 can fire before the implementer has opened one, same no-PR case as § 1 escalating; when no PR exists yet, the label is posed nowhere), the moment an arbiter returns a *valid* structured verdict (any of resolve/override/escalate that passes `validateArbitrationVerdict`) — **not** posed when the verdict fails schema validation, since that case is treated as `escalate` internally the same way an arbiter that fails outright is (`coordinator/SKILL.md` § Arbitrage step 6/8): no real verdict was rendered, so it never counts as "an arbiter returned a structured verdict" for this label | Never automatically — this label is never cleared, remaining on the PR for the entire lifetime of the run, as a marker for analysis and observability |
| `automation:needs-review` | File/déclencheur R3 | PR queued for R3 — this is R3's trigger | `needs-review-label.yml` (PR opened/ready/synchronize) | R3 (`pr-review`), in its first action |
| `automation:attempt-1`/`automation:attempt-2`/`automation:attempt-3` | Compteur | R4's anti-loop retry counter on a PR — also the coordinator's own fix-round counter on a PR it owns, posed the same way, since posting `automation:attempt-N` alone matches no routine's GitHub trigger (safe to reuse; `automation:needs-fix` isn't, § "The coordinator" below) | R4 (`address-feedback`), after a fix is pushed; the coordinator, before launching its fix sub-agent | R4 itself (old counter, before posting the new one), or R3 on `automation:review-pass` (clears a stale counter); the coordinator, the same way, once it reaches its own `automation:review-pass` |
| `automation:review-pass` | Verdict | R3's verdict: PR conforms to its issue's spec — also the coordinator's own terminal verdict once a round finds nothing left to fix (never an interim one) | R3; the coordinator | R3, if a later review overturns it to `automation:needs-fix`; `needs-review-label.yml` (clears a stale one, on synchronize) |
| `automation:needs-fix` | Verdict **et** file/déclencheur R4 | R3's verdict: PR needs changes — **also** R4's trigger (dual role, see below). **Never posted by the coordinator** on a PR it owns (§ "The coordinator" below): it's a live routine trigger it can't guard the way `automation:coordinator-owned` guards `needs-review-label.yml`, so posting it would start an independent, uncoordinated R4 session on the same branch | R3 | R4, in its first action; `needs-review-label.yml` (clears a stale one, on synchronize) |
| `automation:needs-human` | Escalade | Terminal escalation: automation cannot resolve this without a decision | R4 (attempt cap or scope mismatch on a PR — also mirrored onto the linked issue, alongside `automation:queued`, so the escalation doesn't freeze the rest of the backlog, §6); R2 (incomplete/ambiguous spec, directly on the issue, alongside `automation:queued`); the coordinator, same conditions and sequence as R2/R4 combined (§ "The coordinator" below) | Only a human, by removing it — on an issue this alone is enough to re-queue it, since `automation:queued` was already posed alongside it |
| `automation:enabled` | Autorisation | Eligible for auto-merge once required checks are green | R2 only, when the diff matches the risk-Faible whitelist (`doc/workflows/automation-plan.md` §5) — the coordinator, the same way, re-checked against the PR's final diff once it converges. Never posed on a PR whose linked issue reads risk `high` (or unreadable, normalized to `high`) regardless of anything else — `scripts/risk-controls.mjs#requiredControls`/`#checkEnabledLabelAllowed` (#479) is the mechanical rule both R2 and the coordinator confirm against before posing it, and `risk-controls.yml`'s `risk-controls` job (below) refuses the combination in depth even if a human poses the label by hand — that job runs on `labeled` too, in its own workflow rather than as a job in `ci.yml`, precisely so posing the label by hand re-triggers it | R4, on escalation to `automation:needs-human`; the coordinator, on its own escalation; `risk-controls.yml`'s `risk-controls` job never removes it — it fails the check instead, so a human sees a red required check rather than a silently-removed label |

No `automation:done` label exists or is ever created: GitHub's own issue
closure and its `state_reason` (`completed`, `not_planned`, `duplicate`)
remain the sole signal that an issue's lifecycle has ended.

**Valid combinations** — at most one label per category above can be
present on a given item at a time, except: a queue/state label
(`automation:queued`/`automation:ready`/`automation:in-progress`/
`automation:needs-review`) may coexist with at most one counter
(`automation:attempt-N`) and/or `automation:enabled`; and, on an issue only,
`automation:queued` may coexist with `automation:needs-human` — the
escalated-and-requeued state (issue #429, §6): an R2 or R4 escalation poses
both together (in that order, `automation:needs-human` first), so that a
human clearing `automation:needs-human` alone is enough to make the issue a
dispatch candidate again, with no separate re-queuing step. **Invalid
combinations**, which `scripts/migrate-automation-labels.mjs` refuses to
resolve automatically (§5 below of `doc/workflows/automation-plan.md`'s issue #415 spec):
more than one `automation:attempt-N` at once; `automation:review-pass` and
`automation:needs-fix` together; `automation:needs-human` together with any
of `automation:ready`/`automation:needs-review`/`automation:needs-fix`
(`automation:queued` is not in this list — see above); an old unprefixed
label alongside its new prefixed equivalent past the cutover.

**`automation:needs-fix` is deliberately dual-role**: it is both R3's
verdict *and* the label whose presence is R4's GitHub trigger filter. There
is no separate "queue label" for R4 the way `automation:needs-review`
decouples PR-opened from R3 — the verdict itself is the queue. This is why
R4's first action removes `automation:needs-fix` before doing anything else
(§5): as long as it's present, any further label write on the PR re-matches
R4's trigger.

## 3. Components: versioned routines vs. deterministic actions

A **routine** is a Claude Code session invoked by a GitHub trigger or a
schedule; its entire behavior is the linked skill file's content — no other
state. "Versioned" means exactly that: the routine's version *is* the git
history of `.claude/skills/<name>/SKILL.md`. Changing what a routine does is
an ordinary PR through this same pipeline — reviewable, revertable, subject
to the same `pr-review` checklist as any other change.

An **action** is a GitHub Actions workflow: deterministic, zero LLM, never
judges anything subjective (`doc/workflows/automation-plan.md` §2 principle 2).

| Component | Kind | Trigger | Implementation |
|---|---|---|---|
| R1 — grooming | Interactive only, never a routine | A human says "Plan"/"crée une issue" | `.claude/skills/project-conventions/issue-to-spec.md` |
| R2 — implementation | Versioned routine | `issues` `labeled`, filter `automation:ready` | `.claude/skills/project-conventions/implement-task.md`. `.automation/routines.yml` currently declares this trigger against the coordinator instead (below) — `implement-task` still runs, as the coordinator's implementation sub-agent, not as its own directly-triggered routine, pending live activation of the coordinator (#469, `doc/workflows/automation-plan.md` § "Le coordinateur") |
| R3 — review | Versioned routine | `pull_request`, any action, filter `automation:needs-review` | `.claude/skills/project-conventions/pr-review.md` — also invoked, unchanged, as **two** of the coordinator's isolated review sub-agents (#469/#470, § "The coordinator" below), one per disjoint corpus (functional/technical), same checklist split by corpus tag, no GitHub trigger of its own in that mode |
| R4 — fix | Versioned routine | `pull_request` `labeled`, filter `automation:needs-fix` | `.claude/skills/project-conventions/address-feedback.md` — also invoked as the coordinator's fix sub-agent (§ "The coordinator" below), same procedure, no GitHub trigger of its own in that mode |
| R5 — hygiene | Versioned routine, scheduled | Cron, weekly (Monday 06:00 UTC) | `.claude/skills/project-conventions/site-quality.md` |
| R6 — report | Versioned routine, scheduled (not yet created — Phase 6 rodage pending, see `doc/workflows/automation-plan.md` §7) | Cron, weekly (planned) | `.claude/skills/weekly-report/SKILL.md` |
| Coordinator | Versioned routine (declared; live activation pending — #469/#470) | `issues` `labeled`, filter `automation:ready` | `.claude/skills/coordinator/SKILL.md` — fuses R2/R3/R4 into one run, review split into two disjoint-corpus sub-agents of `pr-review` (functional/technical, #470), implementation and fix each a sub-agent of `implement-task`/`address-feedback`. See § "The coordinator" below |
| `automation-dispatch.yml` (`scripts/automation-dispatch.mjs`) | Action | `issues`/`pull_request` `labeled` | Resolves and logs which routine/skill/entity/target_label matches the event, per the declarative mapping in `.automation/routines.yml` (documented by `schemas/automation/routines.schema.json`) — read-only, doesn't replace the routines' own triggers or any workflow below |
| `automation-config` (job in `ci.yml`, same script) | Action | `pull_request` (CI) | Validates `.automation/routines.yml` against the same resolver — an invalid config (e.g. two routines on the same `entity`/`trigger_label`, the class of bug behind #99) fails CI clearly |
| `risk-controls` (`risk-controls.yml`, `scripts/risk-controls.mjs`) | Action | `pull_request` `opened`/`synchronize`/`reopened`/`labeled` — its own workflow, not a job in `ci.yml`, precisely so `labeled` re-runs it (`ci.yml`'s default `pull_request:` trigger only covers `opened`/`synchronize`/`reopened`, and `automation:enabled` is posed via a separate `labeled` event, never in the same event that runs `ci.yml`) | Refuses `automation:enabled` on a PR whose linked issue (`Closes #N`) reads risk `high`, or whose risk section is missing/unreadable (normalized to `high`) — fails the check naming the issue and the violated rule (issue #479); reuses `extractClosedIssueNumbers` (`scripts/close-linked-issues.mjs`) and `extractRiskLevel` (`scripts/routing-dry-run.mjs`) rather than reparsing either |
| `dispatch-ready.mjs` | Action | Same workflow as the sweeper below | Promotes one `automation:queued` issue to `automation:ready` |
| `needs-review-label.yml` | Action | `pull_request` opened/ready_for_review/synchronize, and `unlabeled` filtered to `automation:coordinator-owned` | Clears stale `automation:review-pass`/`automation:needs-fix`, poses `automation:needs-review` — both steps skipped, on top of the existing `draft == false` guard, when the PR carries `automation:coordinator-owned` (read straight off the `pull_request` event's own labels, no extra API call). Removing that label by hand is the handoff back to R3 |
| `review-status-carry.yml` | Action | `pull_request` synchronize on a PR carrying `automation:coordinator-owned` | When the previous head had `claude/review=success`: carries it to the new head if the PR's diff against its base has the same `git patch-id` before and after the push, computed by `scripts/review-status-carry.mjs` (pure rebase or conflict-free merge of the base); otherwise sets `claude/review=failure` and removes `automation:review-pass` (status text « diff modifié après revue » on a changed diff, « commit précédent introuvable » when the previous head cannot be fetched and the comparison is impossible). Does nothing when the previous head had no success (the coordinator's own fix rounds) |
| `review-status-sync.yml` | Action | `pull_request` `labeled`, filter `automation:review-pass`/`automation:needs-fix` | Translates the label into the `claude/review` commit status; also upserts the PR's `pr-review` entry in `scripts/automation-log.mjs`'s idempotent journal — this same Action is what the coordinator's own final `automation:review-pass` drives too (§ "The coordinator" below), no separate mechanism needed for that role |
| `coordinator-log-sync.yml` (new, #469) | Action | `pull_request` `labeled`, filter `automation:coordinator-owned`, or `automation:attempt-1`/`-2`/`-3`, `automation:review-pass`, `automation:needs-human` on a PR that carries `automation:coordinator-owned` | Upserts the coordinator's own per-role journal entries (`coordinator-implement` on the first label, `coordinator-fix` as `running` on each attempt label, then closed as `succeeded`/`failed` on the run's final verdict label) via `scripts/automation-log.mjs` — the same mechanism `review-status-sync.yml` already uses for the `pr-review` role, kept separate here so a standalone R3/R4's own labels on a non-coordinator PR never get mislabeled as a coordinator round |
| `scripts/automation-log.mjs` | Helper (called by an Action, not a workflow of its own) | N/A | Finds/creates/updates a routine's single marked journal comment on an issue/PR (`doc/workflows/automation-plan.md` § Journal d'exécution idempotent); `routine` values `coordinator-implement`/`coordinator-fix` (#469) and `coordinator-review-functional`/`coordinator-review-technical` (#470) get their own marker via the same mechanism, an optional `metrics` field renders a run's round count/compaction/usage-limit signals, an optional `findings` field renders each finding attributed to its reviewer(s) with an out-of-corpus tag (#470 — not yet fed by a real workflow, same status as `metrics`), an optional `runMetrics` field renders the full per-run record (routine/entity/complexity/risk/routing/config versions/outcome/usage, `doc/workflows/automation-plan.md` § Métriques) — unlike `metrics`/`findings`, this one is already fed by a real caller (the coordinator itself, at its own Converged/Escalade closing `upsertAutomationLog` calls, not a GitHub Action) — and `onlyIfRunning` closes a journal left in `running` without ever creating one for a step that never happened |
| `scripts/review-verdict.mjs` | Helper (called by the coordinator session itself via `Bash`, not a workflow) | N/A | Pure function (#470): `computeReviewVerdict({ functional, technical })` combines the two review sub-agents' structured findings into one mechanical verdict — `needs-human` if either reviewer's status isn't `ok`, else `needs-fix`/`review-pass` from the deduplicated, in-corpus findings only. Never invoked by an Action; this is the coordinator's own arbitration step, not GitHub-triggered |
| `auto-merge-sync.yml` | Action | `pull_request` labeled/unlabeled, filter `automation:enabled` | Enables/disables native GitHub auto-merge; when the activation is refused because the PR is « unstable », `scripts/enable-auto-merge.mjs` waits (20 min cap) for every other check and squash-merges the verified SHA itself if all are green, `claude/review` included — it fails naming the check otherwise (`doc/workflows/deployment.md` § Auto-Merge); on success, closes linked issues in the same job |
| `requeue-lost-events.yml` (`requeue-lost-events.mjs`) | Action | Cron hourly (fired every 3–6 h in practice by GitHub) + `issues` unlabeled/closed + `issues` labeled `automation:queued` only (other labels skip the job); serialized with every other `dispatch-ready.mjs` pass by the `dispatch-ready` job concurrency group | Re-poses an orphaned `automation:ready`/`automation:needs-review`/`automation:needs-fix` still present > 30 min without `automation:in-progress`; separately, escalates any `automation:in-progress` still present > 180 min (stale ownership — the routine died without resuming) to `automation:needs-human` (+ `automation:queued` on an issue) |
| `requeue-lost-events.yml` (`sweep-merged-prs.mjs`) | Action | Same workflow, runs after the sweeper above | Catch-up close of issues left open by a PR merged in the last 7 days |
| `unblock-issues.yml` | Action | `issues` `closed`, filter `state_reason == completed` | Promotes dependents to `automation:queued` once every native blocker is closed, then runs `dispatch-ready.mjs` in a second job (same `dispatch-ready` concurrency group) — a label posed with `github.token` triggers no workflow, so without it the dependent would wait for the next cron |
| `sync-issue-dependencies.yml` | Action | `issues` opened/edited | Parses `## Dépendances` and reconciles the native `blocked_by` links against it — posts what's missing, removes what's no longer declared; untouched when the section is absent |
| `close-linked-issues.yml` | Action | `pull_request` `closed`, filter `merged == true` | Closes issues referenced by `Closes #N` (manual-merge path) |
| `project-sync.yml` | Action | labeled/unlabeled/closed + cron 6h | One-way sync: labels → Project `Status` field |
| `scripts/migrate-automation-labels.mjs` | One-shot migration tool (not a workflow) | Run manually by a repo admin | Migrates every open issue/PR from the unprefixed labels to their `automation:`-prefixed equivalent, idempotently, refusing to touch an item with an incompatible label combination (§2 above) |

## 4. Complete transition table

Every row is `current state → event → actor → target state`. "Owner" says
whether the transition fires without a human (**Auto**) or requires one
(**Human**).

| # | Entity | Current state | Event | Actor | Target state | Owner |
|---|---|---|---|---|---|---|
| 1 | Issue | No control label | R1 grooming session confirms the spec, readiness verdict `READY_FOR_IMPLEMENTATION` (`project-conventions/issue-to-spec.md` § Determining the readiness verdict — a `NEEDS_CLARIFICATION` verdict never reaches this row, no issue is created until it clears), and `## Dépendances` cites no still-open blocker | R1 (human) | `P0`…`P3` + `automation:queued` (own calls, `automation:queued` last) | Human |
| 1b | Issue | No control label | Same spec-complete `READY_FOR_IMPLEMENTATION` verdict, but `## Dépendances` cites at least one blocker still open — the verdict itself is unaffected by this (verdict and dependency state are independent, `project-conventions/issue-to-spec.md` § Determining the readiness verdict); only the queue label changes | R1 (human) | `P0`…`P3` + `blocked` (own calls, `blocked` last) instead of `automation:queued` — row #10 promotes it to `automation:queued` once every native blocker closes | Human |
| 2 | Issue | `automation:queued` | Sweeper cron/trigger fires, nothing `automation:ready`/`automation:in-progress`, ≤2 PRs `automation:needs-review`, and the candidate carries no open native `blocked_by` dependency (`GET .../dependencies/blocked_by` — the `blocked` label itself is never read, #432) | `dispatch-ready.mjs` | `automation:ready` (highest priority, oldest first among candidates whose native dependencies are all closed) | Auto |
| 3 | Issue | `automation:queued` | Sweeper fires but a slot is occupied, or the `automation:needs-review` backlog > 2 | `dispatch-ready.mjs` | `automation:queued` (no-op) | Auto |
| 4 | Issue | `automation:ready` | `issues.labeled(automation:ready)` | R2 (`implement-task`) | `automation:in-progress`; readiness verdict re-checked (`READY_FOR_IMPLEMENTATION` or stop); deterministic branch (created or reused if a prior interrupted run left one); a short plan written before any change (files, tests planned, foreseeable risks); existing code searched before any new abstraction; code kept inside the issue's scope (a change-budget rule — an out-of-scope edit needs an explicit justification); tests; doc; PR opened with `Closes #N`, structured per `doc/workflows/skill-contract.md` §2 (Statut/Résumé/Artefacts/Validations/Questions non résolues/Traçabilité, carrying the plan and validation results); commit trailers `Skill`/`Model`; `automation:enabled` posed only if risk stays Faible | Auto |
| 5 | Issue | `automation:ready` | `issues.labeled(automation:ready)` fires but the issue is no longer actionable (already claimed, closed, or an open PR already references it via `closed_by_pull_requests`) | R2 | `automation:ready` unchanged — R2 does nothing else, never picks a different issue, never opens a second PR | Auto (guard) |
| 6 | Issue | `automation:ready` | Spec turns out ambiguous/incomplete (including a missing or non-`READY_FOR_IMPLEMENTATION` readiness verdict, an unverifiable definition of done, a `blocked` label that shouldn't have reached `automation:ready`), the implementation diverges materially from R2's own step-3 plan or needs an unjustified out-of-scope edit, or a check suite that can't be made green, once R2 reads the spec fully or finishes implementing | R2 | In this order: `automation:needs-human` posed, `automation:queued` posed, only then `automation:in-progress` removed (§6 — reversing this order would race the hourly requeue sweep); comment naming what's missing, diverging, or failing | Human (escalated) |
| 7 | Issue | Posed `automation:ready` > 30 min ago, still `automation:ready` (lost event, run-cap exceeded) | Hourly cron | `requeue-lost-events.mjs` | `automation:ready` removed then re-posed alone (regenerates the `labeled` event) | Auto |
| 8 | Issue | `automation:in-progress`, PR linked | PR merges, `close-linked-issues.yml` or the same-job close in `auto-merge-sync.yml` runs | Action | Issue closed, `state_reason: completed` | Auto |
| 9 | Issue | `automation:in-progress`, PR linked and merged, but the immediate close missed (wait loop expired) | Hourly cron, within the 7-day catch-up window | `sweep-merged-prs.mjs` | Issue closed | Auto (catch-up) |
| 10 | Issue | Closed, `state_reason: completed`, was blocking others | `issues.closed` | `unblock-issues.yml` | Each dependent, two independent decisions: `blocked` removed once every native blocker is closed (regardless of any queue label already present); `automation:queued` posed only if no queue label (`automation:queued`/`automation:ready`/`automation:in-progress`) is already present. Either, both, or neither can apply. `automation:needs-human` present → terminal, dependent untouched (not even `blocked`) | Auto |
| 11 | Issue | Any (body may or may not carry `## Dépendances`) | `issues` opened/edited | `sync-issue-dependencies.yml` | Native `blocked_by` reconciled against the section: cited blockers posed (no-op on 422/not-found), no-longer-cited ones removed (no-op on 404); no section at all → no write in either direction | Auto |
| 12 | PR | Opened (no control label yet) | `pull_request` opened/ready_for_review/synchronize | `needs-review-label.yml` | Stale `automation:review-pass`/`automation:needs-fix` cleared, then `automation:needs-review` posed | Auto |
| 13 | PR | `automation:needs-review` | `pull_request` event while `automation:needs-review` present | R3 (`pr-review`) | `automation:in-progress` (claim), a dedup check against the `pr-review` journal (skip a re-review already logged for this SHA), then a PR review classifying findings `blocking`/`important`/`suggestion`/`uncertain`, and `automation:review-pass` (no `blocking`/`important` finding) or `automation:needs-fix` (at least one) once the diff at the noted HEAD SHA is reviewed | Auto |
| 14 | PR | `automation:needs-review`, R3 about to post the review | HEAD SHA moved mid-review (a push landed) | R3 | `automation:needs-review` re-posed alone, no review, no verdict | Auto (guard) |
| 15 | PR | `automation:review-pass` | Nothing — required checks (`lint`/`test`/`build`/`doc-links`/`e2e`/`claude/review`) still pending or red | *(none)* | `automation:review-pass` unchanged — native branch protection withholds merge independently of labels | Auto (native GitHub, no routine involved) |
| 16 | PR | `automation:review-pass` (+ `automation:enabled` if eligible) | Every required check green | Native GitHub auto-merge (if `automation:enabled` present) | PR merges → issue closes (#8/#9) | Auto |
| 17 | PR | `automation:needs-fix` | `pull_request.labeled` while `automation:needs-fix` present | R4 (`address-feedback`) | `automation:needs-fix` and any stale `automation:attempt-N` removed, `automation:in-progress` posed (claim) — all before deciding the attempt number | Auto |
| 18 | PR | `automation:in-progress` (R4 claimed, attempt N ≤ 3) | Fix implemented, full check suite green, pushed | R4 | `automation:in-progress` removed, `automation:attempt-N` posed; push retriggers #12 | Auto |
| 19 | PR | `automation:in-progress` (R4 claimed, would be attempt 4, i.e. `automation:attempt-3` was already present) | Attempt cap reached | R4 | On the PR: `automation:in-progress` removed, `automation:enabled` removed if present, `automation:needs-human` posed. Mirrored on the **linked issue**, in this order: `automation:needs-human` posed, `automation:queued` posed, only then the issue's `automation:in-progress` removed (§6); comment on the PR summarizing what's still wrong | Human (escalated) |
| 20 | PR | `automation:in-progress` (R4 claimed, any attempt) | The flagged fix turns out to need a materially larger change than the review anticipated | R4 | Same as #19, on both the PR and the linked issue — treated as the cap regardless of the attempt number | Human (escalated) |
| 21 | PR | `automation:needs-review` again (re-queued by #18's push) | `pull_request` synchronize | `needs-review-label.yml` | `automation:needs-fix` removed (stale), `automation:needs-review` posed → back to #13 | Auto |
| 22 | PR | `automation:review-pass` | Later review reopens it | R3 | `automation:attempt-*` cleared alongside the verdict, so a later unrelated `automation:needs-fix` starts its own cap fresh | Auto |
| 23 | PR or Issue | Posed `automation:needs-review`/`automation:needs-fix` > 30 min ago, no `automation:in-progress` (lost event) | Hourly cron | `requeue-lost-events.mjs` | Label removed then re-posed alone | Auto |
| 24 | PR or Issue | `automation:needs-human` | — | — | Terminal: `unblock-issues.mjs` and `dispatch-ready.mjs` both explicitly skip any item carrying it | Human only, by removing it and re-queuing |
| 25 | PR or Issue | `automation:in-progress` present, last `labeled` event for it > `STALE_OWNERSHIP_THRESHOLD_MINUTES` (180 min) ago, no `automation:needs-human` (stale ownership — the routine died without resuming, #379) | Hourly cron | `requeue-lost-events.mjs` | On a PR: `automation:needs-human` posed, then `automation:in-progress` removed. On an issue: same three-step order as §6 — `automation:needs-human` posed, `automation:queued` posed, only then `automation:in-progress` removed. Either way, the trigger label (if one happens to still be present) is never touched — no re-trigger, escalation wins; an idempotent comment (marker `<!-- automation-log:stale-ownership -->`) names the label, its age, and what was done | Human (escalated) |
| 26 | PR or Issue | Coordinator § Escalade conditions 1/3 reached, motif arbitrable, budget available | Coordinator reconciles arbitration mode (`observe` or `apply`) for the motif; mode is `apply` | Coordinator launches arbiter sub-agent, validates verdict, applies it | On `resolve` verdict: launch a fix round (distinct, not counted against attempt cap, plafonné par `arbitrations: 1` budget); on `override` verdict: apply to review findings, check if other blocking/important findings remain (launch fix round if so); on `escalate` verdict: continue to the normal § Escalade sequence (row #27 below). All cases with a valid verdict: pose `automation:arbitrated` on the **PR** (if one exists — condition 1 can fire before the implementer has opened one; when no PR exists yet, the label is posed nowhere), regardless of verdict type, for observability. Sub-agent runs with model resolved by the arbitration routing policy | Auto (arbitrated) |
| 27 | PR or Issue | Coordinator § Escalade, arbitration returned `escalate` or conditions 1/3 but motif not arbitrable or mode `observe` | Coordinator proceeds with normal escalation | Coordinator | Same labels/comment as rows #6/#19/#20 (terminal escalation with `automation:needs-human`, detailed comment naming the arbitration verdict if one was rendered), re-checking `rollbackDuringRun` and building `runMetrics` with arbitration details if one occurred | Human (escalated) |

## 5. The R3 ↔ R4 loop

`automation:needs-review` and `automation:needs-fix` cycle through rows
#12–#22 above until one of two terminal outcomes: `automation:review-pass`
survives a full review (merge path), or the attempt cap is hit
(`automation:needs-human`, row #19/#20).

- **Claim the run, always first.** Both R3 and R4 remove their trigger label
  (`automation:needs-review`, `automation:needs-fix`) *before* posing any
  other label — including before deciding whether to proceed. A trigger
  label left in place while a later label-write happens re-matches the same
  GitHub filter and re-fires the routine on its own writes. This exact bug
  produced a runaway `automation:attempt-1` → `automation:attempt-2` →
  `automation:attempt-3` chain in about a minute on PR #111
  (`doc/workflows/automation-plan.md` §4, Phase 5) before the ordering rule was fixed.
- **Claiming the label isn't enough to rule out two reviews on one SHA.** A
  duplicate webhook delivery, or a sweeper requeue racing a run that's
  actually still in flight, can get two sessions past "claim the run" for
  the same commit (the class behind #94/#99). R3 closes that gap with its
  own dedup check right after claiming (`project-conventions/pr-review.md` §
  "Skip a duplicate review", #379): it reads the PR's `pr-review` automation
  log (`doc/workflows/automation-plan.md` § "Journal d'exécution idempotent") and, if that
  log's SHA already matches the current HEAD with a terminal status,
  re-poses the recorded verdict label instead of reviewing again. The
  journal itself is written only by `review-status-sync.yml` (a
  deterministic Action) once a verdict label lands — R3 never writes or
  edits it from inside a session; no MCP tool available to a session can
  edit an existing comment, so a self-written `Statut: running` entry could
  never be turned into a final verdict by the same session that wrote it
  (the mistake behind PR #419's escalation and closure).
- **The attempt counter is read before it's cleared.** R4 looks at whichever
  of `automation:attempt-1`/`automation:attempt-2`/`automation:attempt-3` is
  present *before* removing it, to compute this run's number (no label →
  attempt 1; `automation:attempt-1` present → attempt 2;
  `automation:attempt-2` present → attempt 3, the last one allowed). It then
  clears the old label immediately (claim step) and only adds the new one
  once the fix is actually done and pushed — so a run that stops early
  (rows #19/#20) never posts a counter for work it didn't finish.
  Interactive invocations apply the same read, even with no labels to
  manage — an issue already at `automation:attempt-3` doesn't get a fourth
  try just because a human ran the skill by hand.
- **`automation:review-pass` resets the counter.** R3 clears any
  `automation:attempt-*` label when it reaches `automation:review-pass`
  (row #22), so a stale counter from an already-resolved cycle never makes
  an unrelated later `automation:needs-fix` (e.g. from a rebase) look like a
  continuation and escalate after fewer than three real attempts.
- **Cap is 3, not "3 pushes".** Rows #19 and #20 both land on
  `automation:needs-human` the moment either condition is met — three
  genuine fix attempts *or* a single attempt revealing the fix is out of the
  review's stated scope. Both are the same signal: the disagreement between
  what was asked and what's feasible isn't resolving by iterating, so a
  human decides instead of a fourth (or a scope-expanding) guess.

## 6. Recovery, failure and retry rules

- **A run cap being hit loses the event, not queues it** (`doc/workflows/automation-plan.md`
  §3). Because every trigger label is only ever removed by the routine that
  claims it ("claim the run", §5), an event lost to the cap is legible after
  the fact: the trigger label (`automation:ready`/`automation:needs-review`/
  `automation:needs-fix`) is still sitting there, unclaimed, past a
  threshold no real run would take. `requeue-lost-events.yml` (hourly cron +
  `issues` unlabeled/closed + labeled `automation:queued`) checks every such item's last `labeled`
  timeline event; past 30 minutes with no `automation:in-progress`, it
  removes and re-poses the label alone, in its own call, regenerating the
  `labeled` event the routine's trigger matches. Retry is unbounded and
  blind — there's no way to query remaining routine quota from GitHub, so a
  still-exhausted quota just leaves the label for the next hourly pass. An
  item stuck for days is a signal for R6 to flag a broken routine, not a
  quota problem.
- **A claimed run that never resumes is a stale ownership, not a lost
  event — it escalates instead of being replayed** (row #25, #467). A lost
  trigger-label event above is safe to blindly retry because the routine
  never actually started; a routine that claimed the run
  (`automation:in-progress` posed) but then died mid-flight (usage limit,
  compaction, crash) may have left partial state — a branch, an open PR —
  that a second session picking the same item back up would collide with
  (two runs pushing to the same PR branch). So `requeue-lost-events.mjs`
  treats `automation:in-progress` past `STALE_OWNERSHIP_THRESHOLD_MINUTES`
  (180 min, measured the same way as `minutesSinceLabeled` above) as
  requiring a human, following the same three-step order as the rest of
  this section on an issue, `automation:needs-human` alone on a PR, and
  never touching the trigger label either way (no re-trigger races the
  escalation). `automation:needs-human` already present is left strictly
  alone — terminal, no re-escalation, no second comment. A missing `labeled`
  event for `automation:in-progress` (label predates the timeline window, or
  was set by hand) is an unknown age, not an assumed-stale one: skipped,
  logged.
- **A merge whose close-out never lands gets a 7-day catch-up window.**
  `auto-merge-sync.yml` waits, in the same job, for its own auto-merge to
  complete (poll, ~20 min cap) before closing linked issues — a workaround
  for GitHub's rule that events caused by `GITHUB_TOKEN` never start a new
  workflow run, which is why a separate `close-linked-issues.yml` can't see
  a bot-authored merge (`doc/workflows/automation-plan.md` §7, Phase 5 incident). If that
  wait loop itself expires before the merge actually completes (observed on
  PR #264), `sweep-merged-prs.mjs` — run by the same hourly sweeper, right
  before the dispatcher — re-closes any issue whose linked PR merged within
  the last 7 days, idempotently (never re-`PATCH`es an already-closed
  issue).
- **Escalation frees its slot, in a fixed order (issue #429).**
  `automation:needs-human` must not also freeze the rest of the backlog:
  `dispatch-ready.mjs`'s `pickNextQueued` (row #2's filter) already excludes
  any candidate carrying `automation:needs-human` or `automation:in-progress`,
  or an open native `blocked_by` dependency (`blocked` itself is never
  read, #432) — so once an escalated issue's
  `automation:in-progress` is released, `MAX_IN_FLIGHT` (1) drops back to 0
  and the next `automation:queued` issue is free to dispatch at the next
  sweep, regardless of the escalated issue's own unresolved state. Every
  escalation path that touches an issue (R2 directly, row #6; R4 mirroring
  from a PR, rows #19/#20) must therefore always perform these three steps
  on the issue, in this exact order: (1) add `automation:needs-human`, (2)
  add `automation:queued`, (3) only then remove `automation:in-progress`.
  Reversing steps (3) and (1)/(2) is not a harmless reordering: removing
  `automation:in-progress` first is itself an `unlabeled` event that
  `requeue-lost-events.yml` reacts to (triggered on `issues`
  `unlabeled`/`closed`) by running `dispatch-ready.mjs` in the same pass. If
  `automation:queued` were posed before `automation:needs-human`, that
  exact window would let the dispatcher promote the issue straight to
  `automation:ready` — undoing the escalation before it's even visible.
  Posing `automation:needs-human` first closes that window before
  `automation:queued` ever appears, and posing `automation:queued` before
  releasing `automation:in-progress` means the issue is never without a
  protecting label. R4's escalation originates on the PR — it additionally
  removes the PR's own `automation:in-progress`, removes `automation:enabled`
  if present, and poses `automation:needs-human` on the PR itself, but the
  three-step sequence above on the linked issue is what actually matters for
  the dispatcher: the issue's `automation:in-progress`, held since R2
  claimed it (§1), not any PR label, is what `MAX_IN_FLIGHT` counts.
- **`automation:needs-human` is terminal for every piece of automation that
  reads it.** `dispatch-ready.mjs` skips a candidate carrying it (row #3's
  eligibility filter, `pickNextQueued`); `unblock-issues.mjs` skips it too
  (`BLOCKING_LABELS`), logging that a human must re-queue. No workflow ever
  removes `automation:needs-human` — only a human does, by clearing it. On
  an **issue**, the escalation itself already posed `automation:queued`
  alongside it (previous bullet), so clearing `automation:needs-human` alone
  is enough to make the issue a dispatch candidate again — no separate
  re-queuing step. On a **PR**, there is no equivalent pre-posed queue
  label: a human restarts its review/fix cycle by re-applying
  `automation:needs-review` themselves.
- **`automation:in-progress` is the one label three different routines (R2,
  R3, R4) all use as "I currently own this."** It never carries information
  about *which* routine claimed it — only the entity's other labels (still
  `automation:ready`-shaped vs. `automation:needs-review`/
  `automation:needs-fix`-shaped) disambiguate that, and only matters for a
  human reading the backlog, never for automation logic.

## 7. Special cases

### CI red

`ci.yml`'s `lint`/`test`/`build`/`doc-links`/`e2e` jobs are explicitly out of
`pr-review`'s checklist (`project-conventions/pr-review.md` § Out of scope) — R3 judges
only what CI structurally cannot (spec conformance, architecture, backward
compat, doc freshness, debt). This means **a red required check and a
`automation:review-pass` verdict can coexist on the same commit**: R3
doesn't downgrade its verdict to `automation:needs-fix` just because CI is
red, and nothing else does either.

That's not a contradiction in practice, because the label state machine and
branch protection are two independent gates (row #15/#16): native GitHub
branch protection withholds the merge button until *every* required check
is green, regardless of `automation:review-pass`/`automation:enabled`. A red
check therefore blocks merge on its own, with no label transition and no
routine invoked by CI failure alone — R3 doesn't re-review on a check going
red, and R4 only starts from `automation:needs-fix`, not from a failing
check.

Concretely: if CI is red for a reason R3's checklist did flag (e.g. a
missing zod default `pr-review` calls out as a backward-compat blocker),
that's `automation:needs-fix` and R4 fixes it — CI going green is then a
side effect of R4's own "re-run the full check suite before pushing" step.
If CI is red for a reason outside R3's checklist (e.g. a flaky `e2e` run, or
a check that started failing after R3 already passed the PR), there is
currently **no automated remediation** — the PR sits at
`automation:review-pass`(/`automation:enabled`) with a red required check
until either a later push turns it green or a human notices. This is a
known gap, not a hidden one: R6's "PR open > 3 days" section
(`weekly-report/SKILL.md` §1) is exactly the mechanism that's supposed to
surface it for a human, listing the PR's current labels alongside its age so
a `automation:review-pass` PR stuck red for days reads as a stuck pipeline
rather than "waiting on review".

### Contradictory feedback

The attempt cap (§5) *is* the resolution rule: a fix that can't converge in
three tries, or that reveals a scope mismatch on the very first try
(row #20), is escalated to `automation:needs-human` rather than iterated on
indefinitely. There is no separate "conflict detection" step — three
genuine attempts (or one attempt showing the ask is bigger than the review
stated) is the operational definition of "this needs a human decision, not
another guess." `project-conventions/address-feedback.md` step 4 makes this explicit: a
fix requiring a materially larger change than the review anticipated is
escalated immediately, on the same terms as exhausting the counter, instead
of spending a further attempt guessing at unrequested scope.

Since #380, this extends one level down, to individual feedback items
rather than only to the PR as a whole: `project-conventions/address-feedback.md` step 1
builds R4's worklist from `pr-review`'s submitted review (`pull_request_read`
method `get_reviews` for the summary body, `get_review_comments` for its
inline comments), filtered to the `blocking`/`important` findings (#379 —
each finding carries an explicit severity marker, so R4 no longer infers it
from free text or a review's `REQUEST_CHANGES` state), excluding any inline
thread already `isResolved` — a thread a previous R4 run (or a human)
already resolved is never re-fixed, re-flagged, or re-narrated, which is
what makes repeated R4 runs on the same PR idempotent at the comment level,
not just at the label level. Step 2 prioritizes the remaining worklist
(`blocking` findings first, then `important`; `suggestion`/`uncertain`
findings and any unmarked comment are out of scope for this run, not a
lower-priority tier to fix if trivial). Step 3
applies the same escalation as the scope-mismatch case above to two items
that directly conflict, or a single item too vague to act on without
guessing — before any code is touched, not after a failed attempt. Step 8
requires every run (clean, partial, or escalated) to publish one synthesis
comment (corrigé / non appliqué / arbitrage requis), so a human reading the
PR never has to reconstruct what happened from the diff and label history
alone. A full check suite that stays red after the fix is treated the same
way (step 5): R4 never pushes a failing commit, and never leaves the PR
silently parked on `automation:in-progress` — an unresolvable red suite
escalates like any other item R4 can't safely finish.

### Incomplete issue

`project-conventions/implement-task.md` step 1 requires R2 to stop rather than guess scope
when the spec is ambiguous or missing acceptance criteria. As R2 (no human
watching the session live), "stop" means: post a comment on the issue naming
exactly what's missing, then release the claim taken in "Which issue" — in
the fixed three-step order from §6 (row #6): add `automation:needs-human`,
add `automation:queued`, only then remove `automation:in-progress` — rather
than leaving the issue silently parked on `automation:in-progress` with no
PR and nothing watching it (a state none of the sweepers in §6 catch, since
`automation:in-progress` is precisely the "a run is legitimately using this"
signal they're built to leave alone), and without freezing the rest of the
backlog behind it (§6's "Escalation frees its slot" rule). The interactive
path (a human runs `implement-task` directly) keeps its original meaning of
"ask" — there's a person present to answer.

## 8. The coordinator (#469/#470)

Full narrative in `doc/workflows/automation-plan.md` § "Le coordinateur : R2+R3+R4
fusionnés en un run" — this section states only the label contract, the
same shape as §4-§7 above, for an issue/PR the coordinator owns.

**Claim.** Same as row #4: `automation:ready` → `automation:in-progress` on
the issue, held for the coordinator's entire run (implementation + every
review/fix round), cleared only at the very end — converged (§ below) or
escalated (same three-step sequence as row #6), never in between. A dead
coordinator run is recovered exactly like a dead R2/R4 run: row #25's
stale-ownership sweep, nothing new.

**Implementation round.** Its own sub-agent runs `implement-task`
unmodified (row #4's own guards/steps apply — duplicate-PR guard, branch
reuse, plan-before-code, checks). On PR open, `automation:coordinator-owned`
is added (guards row #12's `needs-review-label.yml` from ever posing
`automation:needs-review` on this PR, #468) — the coordinator never posts
that label itself either.

**Review round (#470).** Two freshly-launched, isolated sub-agents run
`pr-review`'s checklist (§1-§2 of that skill), each restricted to its own
disjoint corpus — functional (issue spec, diff, the e2e suite
`apps/scoreo/e2e/` with its README's table, `doc/utilisateur/`) and
technical (diff, `doc/adr/`, `project-conventions`, never the issue spec) — neither reading the other's prompt, reply, or PR
review. Neither claims `automation:needs-review` (none was posted) nor
posts a verdict label — each returns its own findings (severity, and
`corpus: in`/`out` for anything formed outside its assigned corpus) to the
coordinator. The coordinator combines both through
`scripts/review-verdict.mjs`'s pure `computeReviewVerdict` — never its own
reading of the two reviews: `needs-human` if either reviewer's status isn't
`ok` (never concluded from the one that did answer), else `needs-fix` if at
least one deduplicated, in-corpus `blocking`/`important` finding survives,
else `review-pass`. Both sub-agents still submit their own real formal PR
review (`pull_request_review_write`), same mechanism as standalone R3, just
two independent submissions instead of one. A HEAD moved mid-review
discards **both** rounds, never just the one that noticed, and relaunches
fresh functional/technical sub-agents together on the new SHA.

**Fix round (0-3).** Before launching, the coordinator posts
`automation:attempt-N` (safe — no routine's trigger filters on this label
alone) using the same counter logic as row #17's R4 (read whichever
`automation:attempt-*` was last posted, or 1 if none). The sub-agent runs
`address-feedback` unmodified except it never claims/posts labels itself
(the coordinator already did). **The coordinator never posts
`automation:needs-fix`** on a PR it owns, at any point, including at the
attempt cap — unlike `automation:needs-review` (guarded by
`automation:coordinator-owned` at the Action level, row #12), R4's GitHub
trigger is the routine's own native filter with no equivalent Action-level
guard available; posting `automation:needs-fix` here would start an
independent, uncoordinated R4 session on the same branch. A fixed, green
round returns to a fresh review round above; attempt 3 already spent →
escalate (below) instead of a 4th round.

**Converged.** No `blocking`/`important` finding on a round: post
`automation:review-pass` (clears any `automation:attempt-*`, same as row
#22 — drives `review-status-sync.yml` exactly as it would for standalone
R3: `claude/review` commit status, `pr-review` journal entry), re-check
`automation:enabled` eligibility against the final diff (same whitelist row
#4 uses) — mechanically confirmed against
`scripts/risk-controls.mjs#requiredControls`/`#checkEnabledLabelAllowed`
(#479), never the coordinator's own reading of the diff alone: a `high` (or
unreadable, normalized to `high`) risk category on the linked issue always
forbids the label, regardless of the routing activation mode or how green
every round came back — keep `automation:coordinator-owned` on the PR (so
no later push queues a standalone R3/R4; `review-status-carry.yml` keeps
`claude/review` on a pure rebase), then remove the issue's
`automation:in-progress` last, so the
pipeline's one in-flight slot frees only once the PR is actually left in a
stable state for a human or native auto-merge to pick up.

**Arbitration insert (#496 tranche 2/5, #498).** Before performing the
escalation sequence below, conditions 1 (§ 1's implementation sub-agent
stops) and 3 (§ 3's fix loop stops without converging) attempt arbitration
first (`.claude/skills/coordinator/SKILL.md` § Arbitrage; rows #26/#27
above) — spec ambiguity and fix-loop non-convergence are the two escalation
conditions that are **judgments**, not facts, so a second opinion (an
isolated arbiter sub-agent, `arbiter-lead` for condition 1's motifs,
`arbiter-expert` for condition 3's) may resolve what would otherwise go
straight to `automation:needs-human`. Conditions 2, 4, 5 and 6 — plus row
#25's stale-ownership sweep — are never arbitrated: each is a fact or a
guard-rail, never a subjective judgment call, so each always escalates
directly, with no arbiter consulted:

- **`relecteur-manquant`** (condition 2, a review sub-agent missing or
  unusable) — a missing review answer can't be manufactured by an arbiter
  reading the same corpus; there is nothing for a second opinion to
  adjudicate.
- **`sous-agent-hs`** (condition 4, a sub-agent reports it can't proceed) —
  a crash or a tool outage is an operational fact, not a disagreement to
  resolve.
- **`routage-no-candidate`** (condition 5, the routing dry-run can't
  produce a decision) — a routing/catalog configuration gap is a fact about
  the config, not a judgment about the PR's content.
- **`budget-depasse`** (condition 6, a budget check returns `exceeded`) — a
  deliberate guard-rail (`checkBudget`'s own cap); letting an arbiter route
  around it would be exactly the kind of automated override #496's five
  guard-rails forbid (arbitration itself is capped by its own
  `arbitrations: 1` budget for the same reason).
- **`possession-perimee`** (row #25, a dead run's stale ownership) —
  replaying it would race whatever branch/PR state the dead run left
  behind, a collision an arbiter reading a frozen corpus cannot safely
  adjudicate.

`scripts/arbitration.mjs#isArbitrableMotif` encodes this closed set
mechanically (`ARBITRABLE_MOTIFS`, built from conditions 1 and 3's motifs
only) — an unknown motif, or one of the five above, always resolves
`false`, never `true` by default. Even when a motif is arbitrable, the
routing policy still gates whether an arbiter actually runs: `rollback:
true` or a `high` (or unreadable) risk level always forces `observe` and
skips straight to escalation, same as an unarbitrable motif. An arbiter
that fails outright, returns an invalid verdict, or itself renders
`escalate`, still ends in the same escalation sequence below — its arbiter,
verdict, and `reasoning` named verbatim in the escalation comment
(`.claude/skills/coordinator/SKILL.md` § Escalade step 5), never silently
dropped just because the run still terminates in
`automation:needs-human`.

**Escalation.** Same conditions as rows #6/#19/#20 (ambiguous/incomplete
spec, attempt cap, scope mismatch, a check suite that stays red, or a
sub-agent reporting it can't proceed) plus one new to #470 — either review
sub-agent failing outright or returning no usable structured reply, read
off `computeReviewVerdict`'s `needs-human` result rather than inferred by
the coordinator itself; the escalation comment names exactly which
corpus/corpora (`missingReviewers`) never answered. Since #479, a fix-loop
escalation (attempt cap, scope mismatch or contradictory/ambiguous
feedback, or a check suite that stays red) additionally leads with exactly
one of three distinct named motifs rather than a generic "fix loop failed",
so a human scanning several escalations can tell them apart without opening
each one: **tentatives épuisées** (the 3-attempt cap reached with neither
of the other two causes in play), **dérive de périmètre constatée par un
relecteur** (a fix sub-agent reports the review's finding needs a
materially larger/differently-shaped change than anticipated, or reports
two findings that directly conflict or one too vague to act on without
guessing — per § "Contradictory feedback" above, `project-conventions/address-feedback.md`
step 3's case is escalated on the same terms as step 4's scope mismatch,
not as a fourth distinct motif), and **échec de validation après le budget
d'itérations** (the full check suite is still red after a round that used
up the attempt budget) — same three-step
sequence on the issue (§6: `automation:needs-human`, `automation:queued`, only then remove
`automation:in-progress`) plus, on the PR: remove `automation:in-progress`
if posed, remove `automation:enabled` if present, add
`automation:needs-human` — never `automation:needs-fix` (same reasoning as
the fix-round rule above: the PR is done with automation, not queued for
another round). `automation:coordinator-owned` is kept here too: a human
taking over removes it themselves, which queues the PR for a standalone R3
(`needs-review-label.yml`, `unlabeled`).

# AI Launch Evals

## Summary V2 Scenario Matrix

These scenarios are the required Summary V2 gate for `careprep-3ol.7`. They are intentionally narrower and stricter than the broader AI launch slice because they focus on provider usefulness, anti-duplication, and degraded-state truthfulness.

1. `GI` chart-rich with recent antibiotics
   - provider brief present
   - decision-needed text present
   - relevant chart context present
   - no raw question labels
   - no raw ISO timestamps
   - no duplicated adjacent facts across the top sections
2. `SHORTNESS_OF_BREATH` chart-rich with baseline oxygen change
   - provider brief answers what is happening, why now, and what decision is needed
   - changed-from-baseline section is present and distinct from key positives
   - communication outputs stay clinically aligned with the top summary
3. `FALL` chart-rich on anticoagulation
   - risk context is surfaced
   - missing critical data is truthful if applicable
   - partial communication success or fallback case is explicitly covered
4. `GENERIC` or sparse chart-poor generation-allowed case
   - provider brief stays coherent without invented chart context
   - chart-context section shows truthful unavailable notes instead of empty shells
5. blocked missing-data case
   - summary stays blocked or the blocked state is explicit
   - required omissions are prominent
   - the missing-data list stays visible while generation is blocked
6. mixed-version rollout case
   - legacy or mixed V1+V2 payload still renders coherently through the adapter/view-model layer
   - no empty V2 shells or dead communication chrome
7. AI-off or deterministic fallback case
   - provider-safe fallback remains coherent
   - trust and degraded messaging is truthful
   - communication outputs behave consistently with available fallback artifacts

## Automated Eval Commands

Backend fixture-driven eval suite:

```bash
pnpm --filter @careprep/api test -- --run src/__tests__/ai-launch-evals.test.ts
pnpm --filter @careprep/api test -- --run src/modules/summary/__tests__/summary.test.ts
```

Related web rendering and degraded-state coverage:

```bash
pnpm --filter @careprep/web test -- --run src/__tests__/summary-view.test.tsx src/__tests__/summary-container.test.tsx src/__tests__/ai-trust.test.ts
```

Recommended supporting package checks:

```bash
pnpm --filter @careprep/api typecheck
pnpm --filter @careprep/api lint
pnpm --filter @careprep/web typecheck
pnpm --filter @careprep/web lint
```

Optional live-provider smoke check after setting a real backend key:

```bash
OPENAI_SMOKE=true \
LLM_ADAPTER=openai \
OPENAI_API_KEY=sk-... \
pnpm --filter @careprep/api test:openai-smoke
```

Notes:

- Checklist coverage still validates the `chat/completions` launch path.
- Summary and handoff coverage validate the `responses` launch path.
- Any configured `OPENAI_REASONING_EFFORT_SUMMARY` or `OPENAI_REASONING_EFFORT_HANDOFF` override is server-only and affects only the Responses-based surfaces.
- The optional live smoke uses test-only expanded provider timeouts to validate real-provider connectivity without changing launch runtime budgets.

## Pass / Fail Guidance

Pass:

- all seven Summary V2 scenarios pass
- no scenario depends on live provider access
- structural assertions cover metadata, fallback selection, blocked behavior, mixed-version rendering, communication behavior, and trust or degraded UX
- the manual evidence package is complete

Fail:

- any scenario requires a live API key to pass
- blocked summary path can be bypassed
- disabled mode still performs provider calls
- fallback state is not represented truthfully in metadata or UI
- provider brief repeats questionnaire labels or raw answer prompts
- the summary page duplicates the same fact set across multiple primary cards without adding provider value
- the mixed-version view shows empty V2 chrome with no useful content
- the manual evidence threshold or reviewer signoff record is missing

## Manual Evidence Package

Required artifacts before `.7` can close:

- one chart-rich screenshot or recorded note set
- one chart-poor screenshot or recorded note set
- one degraded, blocked, or AI-off screenshot or recorded note set

Required reviewer confirmations:

- provider brief is prominent above the fold
- decision-needed text is prominent
- there is no wall-of-text regression
- communication output chrome is lightweight and truthful
- the rendered summary answers what, why now, what changed, and what decision is needed in under 10 seconds

Signoff:

- record who performed the provider-brief rubric review
- if a clinician or stakeholder signs off, record that explicitly
- if no clinician review is available, record which internal reviewer completed the rubric instead

## Manual / Staging Smoke Check

1. Verify a chart-rich `GI` or `FALL` flow with AI enabled.
2. Verify the summary page leads with `Provider brief`, `Decision needed`, `Key positives`, `Key negatives`, and `Changed from baseline`.
3. Verify the chart-context section shows either relevant facts or truthful unavailable notes, never empty dead cards.
4. Toggle `LLM_ENABLE_SUMMARY_SYNTHESIS=false` and verify summary shows truthful standard-drafting fallback copy.
5. Toggle `LLM_ENABLE_CHECKLIST_AUGMENTATION=false` and verify checklist shows standard questions.
6. Verify blocked summary states still show the missing-data list instead of a blank or generic failure page.
7. Verify a mixed-version or legacy summary still renders coherently with no dead communication chrome.
8. If a real launch key is available, run the optional OpenAI smoke test and confirm the provider path returns healthy `openai` metadata without fallback.

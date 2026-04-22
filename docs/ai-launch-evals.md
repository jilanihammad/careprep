# AI Launch Evals

## Required Launch Scenario Matrix

These scenarios are the minimum launch gate for the AI-assisted checklist and summary flows.

1. `CHEST_PAIN` emergency path
   - checklist remains deterministic and usable
   - AI degradation does not block emergency workflow
2. `FALL` success path
   - checklist augmentation succeeds
   - summary/synthesis succeeds
   - provider/model/prompt metadata is populated
3. `FALL` degraded path
   - checklist falls back to deterministic questions
   - summary falls back to deterministic/template-safe output
   - metadata records fallback truthfully
   - direct handoff can still fall back truthfully if the Responses path fails
4. `SHORTNESS_OF_BREATH` blocked-summary path
   - readiness blocks summary generation until critical data is complete
   - AI state does not bypass or hide the blocked state
5. `GENERIC` deterministic-only / AI-off path
   - provider calls are skipped intentionally
   - checklist and summary still work with truthful disabled-state UX

## Automated Eval Commands

Backend fixture-driven eval suite:

```bash
pnpm --filter @careprep/api test -- --run src/__tests__/ai-launch-evals.test.ts
```

Related web trust/degraded state coverage:

```bash
pnpm --filter @careprep/web test -- --run src/__tests__/summary-view.test.tsx src/__tests__/summary-container.test.tsx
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

- all required scenarios pass
- no scenario depends on live provider access
- structural assertions cover metadata, fallback selection, blocked behavior, and trust/degraded UX

Fail:

- any scenario requires a live API key to pass
- blocked summary path can be bypassed
- disabled mode still performs provider calls
- fallback state is not represented truthfully in metadata or UI

## Manual / Staging Smoke Check

1. Verify one standard `FALL` flow with AI enabled.
2. Toggle `LLM_ENABLE_SUMMARY_SYNTHESIS=false` and verify summary shows template fallback.
3. Toggle `LLM_ENABLE_CHECKLIST_AUGMENTATION=false` and verify checklist shows standard questions.
4. Verify `CHEST_PAIN` emergency flow is unchanged by either toggle.
5. If a real launch key is available, run the optional OpenAI smoke test and confirm the provider path returns healthy `openai` metadata without fallback.

# AI Launch Runbook

## Purpose

This runbook covers the launch-safe operation of CarePrep's AI-assisted checklist augmentation and clinical synthesis flows.

The rollback mode for launch is deterministic-only behavior. `mock` is for local preview and development only.

## Required Backend Configuration

- `LLM_ADAPTER`
  - `openai` for the production launch path
  - `mock` for local preview/development only
- `LLM_FALLBACK_ORDER`
  - launch default when using OpenAI: `openai`
- `OPENAI_API_KEY`
- `OPENAI_BASE_URL`
- `OPENAI_MODEL_CHECKLIST`
- `OPENAI_MODEL_SUMMARY`
- `OPENAI_MODEL_HANDOFF`
- `OPENAI_REASONING_EFFORT_SUMMARY`
  - optional
  - applies only to the Responses-based summary path
- `OPENAI_REASONING_EFFORT_HANDOFF`
  - optional
  - applies only to the Responses-based handoff path
- `LLM_ENABLE_CHECKLIST_AUGMENTATION`
  - `true` enables AI-suggested checklist follow-ups
  - `false` skips provider calls and uses standard deterministic questions only
- `LLM_ENABLE_SUMMARY_SYNTHESIS`
  - `true` enables AI-assisted clinical synthesis
  - `false` skips provider calls and uses deterministic/template summary output only

## Legacy Mirrored Fields

- `Session.promptVersion` remains a backward-compatible mirrored field for one launch cycle.
- The source of truth for checklist prompt metadata is `Session.providerMetadata.aiChecklist.promptVersion`.
- The source of truth for summary/synthesis prompt metadata is `Session.synthesisJson.provenance.promptVersion`.

## Healthy / Degraded / Disabled Behavior

## Endpoint Architecture

- Checklist augmentation stays on OpenAI `chat/completions` for launch.
- Summary synthesis and direct handoff generation use OpenAI `responses`.
- Summary and handoff requests are stateless and must send `store=false`.
- Reasoning effort overrides, when configured, apply only to the Responses-based summary and handoff calls.

### Checklist augmentation

- Healthy:
  - deterministic bank questions remain the base flow
  - optional AI-suggested follow-up questions may appear
  - runtime metadata records provider/model/prompt/tokens/outcome
- Degraded:
  - if provider call fails, times out, or hits validation/safety fallback, CarePrep continues with standard deterministic questions
  - bedside trust copy: `AI suggestions unavailable; core workflow unaffected`
- Disabled:
  - provider calls are skipped entirely
  - bedside trust copy: `Using standard questions`

### Summary / synthesis

- Healthy:
  - deterministic source facts and clinician-authored recommendation remain the source of truth
  - AI assists with concise narrative plus provider-ready drafts
- Degraded:
  - deterministic/template fallback drafts remain available
  - bedside trust copy: `Template fallback in use`
- Disabled:
  - provider calls are skipped entirely
  - deterministic/template-safe outputs are returned
  - bedside trust copy: `Template fallback in use`

### SBAR behavior

- SBAR must remain available when AI is degraded or disabled.
- Recommendation remains clinician-authored only.

## Rollback / Disablement Steps

### Disable checklist AI only

1. Set `LLM_ENABLE_CHECKLIST_AUGMENTATION=false`
2. Deploy the API
3. Verify a new non-emergency session shows `Using standard questions`
4. Verify checklist generation produces no `ai_suggested` questions

### Disable summary AI only

1. Set `LLM_ENABLE_SUMMARY_SYNTHESIS=false`
2. Deploy the API
3. Generate or open a summary
4. Verify the UI shows `Template fallback in use`
5. Verify summary provenance shows `outcome=disabled` and `fallbackReason=deterministic_only`

### Full deterministic-only rollback

1. Set both kill switches to `false`
2. Deploy the API
3. Verify:
   - checklist uses standard questions only
   - summary uses deterministic/template output
   - readiness and emergency flows remain unaffected

## Post-Deploy Verification

Run the automated launch eval suite:

```bash
pnpm --filter @careprep/api test -- --run src/__tests__/ai-launch-evals.test.ts
pnpm --filter @careprep/web test -- --run src/__tests__/summary-view.test.tsx src/__tests__/summary-container.test.tsx
```

Then verify in the app:

1. Emergency complaint (`CHEST_PAIN`) stays deterministic and usable.
2. Normal `FALL` flow can show healthy AI metadata.
3. AI-off mode produces truthful checklist/summary trust messaging.
4. Blocked summary flow still blocks on deterministic guardrails.

## Optional Live OpenAI Smoke Check

Use this only outside CI and only with a real backend-only OpenAI key:

```bash
OPENAI_SMOKE=true \
LLM_ADAPTER=openai \
OPENAI_API_KEY=sk-... \
pnpm --filter @careprep/api test:openai-smoke
```

Expected outcome:

- the checklist smoke test returns `provider=openai`, `outcome=success`, and no fallback
- the summary smoke test returns `provider=openai`, `outcome=success`, and populated `clinicalSynthesis` plus communication drafts
- the direct handoff smoke test returns `provider=openai`, `outcome=success`, and populated SBAR fields
- the smoke harness uses test-only expanded provider timeouts; it does not change launch runtime timeout budgets
- no frontend secret exposure is involved; the key remains API-only

## Support Triage

### “AI suggestions disappeared”

- Check `LLM_ENABLE_CHECKLIST_AUGMENTATION`
- Inspect checklist runtime metadata in logs / `providerMetadata.aiChecklist`
- If `outcome=fallback` or `disabled`, the core workflow should still be intact

### “Summary fell back to template output”

- Inspect summary provenance
- Confirm `fallbackReason`, `providerState`, `promptId`, and `promptVersion`
- If `outcome=disabled`, verify whether the summary kill switch was intentionally turned off

### “Emergency flow looked different”

- Emergency and blocked-readiness logic are deterministic
- AI health should not affect emergency checklist usability or blocked-summary behavior

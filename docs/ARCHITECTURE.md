# BriefReady architecture

BriefReady is a stateless application that turns one request and any appended client replies into an evidence-backed draft. The server validates every model response before the browser receives a result. The browser handles review, labelled edits, evidence selection, and clipboard exports.

## Components

| Location | Responsibility |
| --- | --- |
| `src/` | React review workspace, intake, filters, source highlighting, editable brief, copy actions, responsive styling |
| `shared/types.ts` | API and UI contracts |
| `shared/schema.ts` | Strict extraction schema |
| `shared/engine.ts` | Span verification, conservative issue gates, missing fields, question ranking, brief construction |
| `shared/` demo data | Explicitly predefined example inputs and extraction fixtures |
| `server/` | Provider configuration, structured-output call, validation/retry boundary, local server |
| `api/analyse.ts` | Vercel Node endpoint |
| `tests/` | Unit/API and browser verification |
| `benchmarks/requests.json` | Authored requests, expected properties, splits, exact extraction fixtures |
| `scripts/benchmark.ts` | Offline pipeline and live-provider evaluation runner |

## Request lifecycle

1. The client preserves the user's exact source string. Validation rejects blank input and input over 8,000 UTF-16 code units.
2. The server selects live or predefined demo processing explicitly. Missing credentials do not silently switch arbitrary text into simulated results.
3. A live provider request separates fixed system policy from untrusted client data. The model is asked for atomic categories, statuses, issue types, and quoted source spans through a strict JSON Schema response format.
4. Zod rejects malformed shapes, unsupported enums, and unexpected fields. The server validates all evidence spans before accepting the extraction.
5. The engine applies conservative lexical safeguards for conditional wording, ambiguity, prompt-like instructions, negation loss, and certain contradictions. These are supporting safeguards, not a complete semantic proof system.
6. Displayed requirement text comes from verified quotations, not unrestricted model paraphrases. Required template categories without established information are added as missing items without evidence.
7. Unresolved items are grouped and ranked into at most six questions. Conflicts and conditional decisions are prioritised; category ordering favours scope, deliverables, and timing.
8. Brief sections are constructed directly from confirmed requirements. Other sections say **To be confirmed**.
9. The browser shows the result with its live/demo/manual provenance. User edits have a pending-confirmation label and do not rewrite the verified source or its evidence.

## Evidence invariant

For each stated requirement, every evidence object must satisfy:

```ts
Number.isInteger(start)
Number.isInteger(end)
start >= 0
end > start
end <= source.length
source.slice(start, end) === quote
```

Evidence may not split a UTF-16 surrogate pair. No Unicode normalisation, whitespace trimming, newline conversion, or fuzzy match is used to repair model evidence. Astral characters such as emoji use two UTF-16 units; a visual grapheme can use still more. Missing requirements must have an empty evidence array.

This establishes only that the quotation is present at the claimed location. It does **not** establish that the quote entails the category, that the selected span preserves all relevant context, or that the model found every requirement. Human review and separately measured semantic evaluation are necessary.

## Failure boundary

The server makes at most two provider attempts: the initial request and one retry for recoverable failures. A bounded total timeout prevents unlimited retries. Input-validation and missing-configuration failures should not consume provider calls. Terminal analysis failures preserve source input and provide a deterministic manual template with no established AI facts.

Errors use stable codes and safe messages. The UI preserves the request, reports the failure, and exposes the fallback. Provider responses, client content, and secrets are not written to application logs. Tests use injected provider responses and timers to exercise failure paths without implying a real provider was called.

## Data, secrets, and deployment

There is no database, account system, local-storage project history, or durable client-content store. Browser state and server request memory carry the workflow. Copying is an explicit action that places chosen content on the user's clipboard.

`LLM_API_KEY` / `OPENAI_API_KEY`, `LLM_BASE_URL`, `LLM_MODEL`, and `LLM_TIMEOUT_MS` exist only on the server. The browser sends only source and mode information to `/api/analyse`. Never use a `VITE_` prefix for secrets. The provider endpoint is operator configuration, not user-controlled request data.

Vite builds static frontend assets into `dist`; Vercel serves them and invokes `api/analyse.ts` for analysis. The local Node server implements the same analysis service. The external provider receives source text for live analysis and has its own retention and processing policies; BriefReady cannot promise that the provider stores nothing.

## Proposal requirement mapping

| Proposal | Implementation or evidence |
| --- | --- |
| Pages 2, 7: split concrete deliverable from vague details | Atomic extraction, separate statuses, vague website fixture BR-001 |
| Pages 5, 13: no proof, no claim | Strict schemas and `verifyEvidence`; displayed facts derived from quotes |
| Page 6: Paste → Analyse → Review → Share | Intake, three-panel review, edits, separate clipboard actions, reply rerun |
| Pages 6, 14: one retry then safe fallback | Server retry boundary and manual-analysis template |
| Page 8: maximum P1–P6 questions | Deterministic unresolved-item ranking and six-question cap |
| Pages 8, 14: edits labelled; human sign-off | Pending-confirmation edit state; drafts remain unapproved |
| Page 9: stateless serverless API | Vercel Node endpoint; no database or authentication |
| Page 10: 30+ requests and evaluation | 40 authored requests, development/holdout labels, offline/live runners |
| Page 10: two reviewers and freelancer pilots | Protocol documented; not claimed as completed |
| Page 14: privacy and accessibility | Server-only secrets, memory-only workflow, keyboard controls and feedback |
| Page 15: limitations and provider dependence | Explicit limitations; no semantic or latency guarantee |
| Page 17: libraries and AI disclosure | README attribution and package manifest |

The proposal's API names were illustrative. The implementation uses `source` and `requirements` consistently, plus an explicit `mode` so live, demo, and manual results cannot be confused.

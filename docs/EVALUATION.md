# Evaluation protocol and results

BriefReady distinguishes deterministic software tests, live-provider evaluation, and human validation. A passing fixture is not a successful real-model extraction. The proposal's thresholds remain targets until the relevant evaluation has actually been run.

## Corpus

`benchmarks/requests.json` contains **40 authored requests**: **28 development** and **12 holdout-labelled** cases. Each entry records its ID, tags, source, expected classifications/evidence properties, an exact extraction fixture, and reviewer notes.

The corpus covers the five requested examples, omissions, vague terms, contradictions, quantities, exclusions, conditional requirements, prompt injection, Unicode surrogate pairs and combining marks, CRLF, repeated quotations, currency constraints, ownership, acceptance criteria, HTML/SQL-looking text, client replies, and the 8,000-unit boundary.

Holdout labels reserve a subset for separately reported evaluation. Because the complete corpus is published, it is an **open reserved subset**, not a blind benchmark. Independent reviewers should add new unseen requests for a stronger final evaluation. Do not tune prompts on holdout results and then report them as unseen accuracy.

## Automated modes

### Authored-fixture pipeline

```sh
npm run benchmark
npm run benchmark -- --split=holdout --json
```

This passes human-authored extraction fixtures through the real schema/evidence/brief engine. It checks source preservation, exact UTF-16 spans, status/issue consistency, expected classifications, confirmed-only brief construction, unresolved-question references, duplicate questions, and the six-question limit.

A pass measures those deterministic properties. It does not measure LLM extraction, API availability, model latency, or semantic recall.

### Live provider rubric

```sh
npm run benchmark:live
npm run benchmark:live -- --split=holdout --json
```

Requires a configured server-side key and makes billable provider requests. Each request uses the real analysis service, including schema validation, evidence verification, retries, and fallback behavior. The runner reports only case IDs, safe failure descriptions, and timings; it does not print source strings, credentials, raw model output, or exception details.

Automated expected-phrase/category checks are a **screening rubric**. A valid alternate atomic segmentation can fail a phrase match, while a matching phrase can still be semantically wrong. Review both failures and passes manually. Record model, provider, date, prompt/schema version, sample count, retry/failure rates, and latency percentiles with live results. Do not combine demo, manual, and live cases in an accuracy percentage.

## Human review protocol — pending

1. Freeze a model/configuration and corpus revision before evaluation.
2. Two reviewers independently annotate each request's atomic facts, uncertainty, gaps, and contradictions. Reviewers should see the source, generated result, and evidence, without seeing one another's decisions.
3. Score semantic support (including negation, condition, quantity, and date preservation), requirement coverage, blocker detection, and question usefulness. Resolve disagreements in a separate adjudication pass and retain both initial labels.
4. Use a reserved unseen set for final reporting. Report denominators, exclusions, uncertainty, failures, and inter-reviewer agreement rather than only headline percentages.
5. Recruit 5–8 representative freelancers for a counterbalanced manual-versus-BriefReady task. Measure completion, assistance, time to a reviewable brief, unsupported assumptions, and unresolved blockers. Obtain permission before retaining any participant material.

Planned targets from the Round 1 proposal: 100% verified quoted spans, ≥95% semantically supported extracted claims, ≥90% blockers flagged, at least 4 of 5 pilots completing without help, no crashes in the tested workflow, and analysis under ten seconds. These are **not claimed achieved results**.

## Actual verification record

The implementation verification record is completed only after commands are executed against the final source revision. Record the exact command, result counts, environment, and any skipped checks here; do not infer success from test files existing.

| Check | Recorded result |
| --- | --- |
| Unit/API suite (`npm test`) | Passed locally: 65 tests, including 8 static Pages checks |
| Type check and production build (`npm run build`) | Passed locally: TypeScript and Vite production build |
| Playwright HTTP suite (`npm run test:e2e -- tests/e2e/http.spec.ts`) | Passed locally: 6 checks across both configured project profiles; no browser required |
| Browser suite (`npm run test:e2e`) | Local launch blocked by macOS sandbox Mach-port permissions; 28 browser cases authored, not executed. GitHub CI activation blocked by credential workflow scope |
| Authored-fixture corpus (`npm run benchmark`) | Passed locally: 40/40 authored fixtures (28 development + 12 open reserved cases) |
| Live-provider corpus (`npm run benchmark:live`) | Not run; requires configured credentials |
| Independent semantic reviewers | Not conducted |
| Freelancer usability pilot | Not conducted |
| Public deployment/live API smoke check | Pages files pushed to `gh-pages`; site activation blocked by repository settings permissions. No public live AI deployment verified |

Any later report must identify the revision tested and update these rows with observed results. A local build is not evidence that a public deployment exists, and mocked provider tests are not a live integration test.

Local checks were executed on 6 December 2026 with Node 24.22.3 on macOS arm64. The complete dependency audit reported zero vulnerabilities. The Codex app browser verified the demo workspace, source highlighting, pending-confirmation edit labels, all three clipboard exports, dim mode, and responsive panel stacking. These observations are separate from the automated Playwright suite. Live model credentials were absent.

Additional final app-browser checks: all five requested examples; evidence highlighting; confirmed filters and review marks; edit/restore; distinct clipboard exports; help and share dialogs; client-reply rerun with missing-key fallback and preserved combined source; new-request reset; light/dim mode; desktop three-panel and narrow stacked layouts without horizontal page overflow. Browser checks used predefined demos and the real unconfigured-provider failure path, not live-model results.

Publishing: application source pushed to `codex/briefready-full-stack`. GitHub refused workflow-file creation because the available Git credential lacks `workflow` scope, so the workflow is supplied as `docs/ci.workflow.yml` for installation by an authorised maintainer. CI has not been claimed to pass.

### GitHub Pages preparation — 7 December 2026

`npm test` passed all 65 tests. Both `npm run build` and `npm run build:pages` passed TypeScript and Vite production compilation. The Pages artifact has `/BriefReady/` asset paths and `.nojekyll`; its JavaScript contains neither `/api/config` nor `/api/analyse`. The added tests check all six predefined examples, exact evidence spans, demo provenance, changed examples, client replies, and arbitrary/instruction-like text falling back to a manual template.

The app browser verified the compiled Pages artifact: an example with exclusions and a date, clickable source evidence, pending-confirmation edit labels, all three real clipboard exports, reply preservation with a manual template, and light/dim mode. Desktop (1440px) and narrow (390px) layouts had no horizontal overflow. No browser console errors or warnings were observed. These are manual browser observations, not a claimed Playwright browser-suite pass. The static edition does not use a live model. The existing Playwright HTTP suite was also rerun and passed all 6 checks.

Generated files were pushed to `gh-pages` at `e8e4d69`. The authenticated Pages creation request returned HTTP 404; the connected repository account has `push: true`, `admin: false`, and `maintain: false`. Pages configuration requires administrator, maintainer, or equivalent Pages settings permission. The owner must select **Settings → Pages → Deploy from a branch → gh-pages → / (root)**. No public site deployment success is claimed until GitHub enables/builds the site and its URL is verified.

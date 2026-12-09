# [BriefReady](https://shreyaskr06.github.io/BriefReady/)

**Team Mezzanine · CodeAstra India 2026**

Turn vague client requests into structured, evidence-backed project briefs. **No proof, no claim.**

BriefReady implements **Paste → Analyse → Review → Share**. It separates confirmed, unclear, and missing information, links stated requirements to verified source spans, and builds an editable draft from confirmed facts. People review meaning and resolve uncertainty; quotation matching does not guarantee semantic correctness or approve project scope.

The original [Round 1 proposal](BriefReady-Mezzanine.pdf) is preserved. The team's original repository overview is preserved in [docs/ROUND1-README.md](docs/ROUND1-README.md). The implementation follows those requirements and the current build specification. [Click here to view live](https://shreyaskr06.github.io/BriefReady/)

## Run locally

Prerequisite: Node.js **22.12 or later** and npm.

```sh
npm install
cp .env.example .env
npm run dev
```

Open **http://127.0.0.1:5173**. Vite proxies `/api` to the local Node server on port 3001. Frontend edits reload automatically; restart the dev command after changing server code or environment variables.

To use real analysis, put your provider key in `.env`:

```dotenv
LLM_API_KEY=your_server_side_key
LLM_BASE_URL=https://api.openai.com/v1
LLM_MODEL=gpt-4.1-mini
LLM_TIMEOUT_MS=9000
```

`OPENAI_API_KEY` is also accepted. Never prefix these variables with `VITE_`: that prefix would expose a value to the browser. The provider must support the OpenAI-compatible Chat Completions API and strict JSON Schema structured output. Configuration is server-side; users cannot override the provider endpoint through the request body.

Without a key, the app still offers clearly labelled, predefined **Demo** examples. Demo results do not call a model and are never labelled live AI analysis. Arbitrary client text requires live analysis; a missing key produces an explicit error and a manual template.

## Use the workspace

1. Paste a nonblank request up to 8,000 JavaScript UTF-16 code units. The original text, including whitespace, is retained.
2. Analyse with the configured provider, or select a predefined demo example.
3. Filter the requirement checklist by status and select evidence to highlight its exact location in the original request.
4. Review the brief and clarification questions. Unresolved fields remain **To be confirmed**. Manual edits are labelled **User edited — pending confirmation**.
5. Copy the brief, evidence checklist, or questions independently. Incorporate a client reply and rerun analysis when new evidence arrives.

Everything remains a draft. Final project sign-off takes place outside BriefReady. Content exists in memory for the current session; reload/close discards it. The app does not create accounts, a database, or permanent project history.

## Verification

```sh
npm test                    # Deterministic engine and server tests
npm run build               # TypeScript check and production frontend build
npx playwright install chromium
npm run test:e2e             # Browser interactions and responsive layouts
npm run benchmark           # 40 authored fixtures through the real verification engine
npm run benchmark:live      # Real provider evaluation; requires a key and incurs API usage
```

Benchmark options:

```sh
npm run benchmark -- --split=development
npm run benchmark -- --split=holdout --json
npm run benchmark:live -- --split=holdout --json
```

Offline benchmark results measure deterministic processing of **authored extraction fixtures**, not LLM accuracy. The live rubric checks expected categories, statuses, and quoted phrases; it is also not a substitute for independent semantic review. See [evaluation protocol and actual results](docs/EVALUATION.md).

## Deploy to Vercel

1. Import this repository into Vercel and select the Vite framework preset.
2. Use install command `npm ci`, build command `npm run build`, and output directory `dist`.
3. Configure `LLM_API_KEY`, `LLM_BASE_URL`, `LLM_MODEL`, and `LLM_TIMEOUT_MS` as server environment variables for the intended environments.
4. Deploy. `api/analyse.ts` runs as a Node serverless function; `vercel.json` supplies the deployment configuration.
5. Verify a live request, missing-key/error handling in a separate preview environment, and the demo examples. Provider credentials and Vercel project access are required to verify a public live deployment.

`npm run preview` previews the compiled frontend only; it does not emulate Vercel functions. Use `npm run dev` for the complete local workflow, or Vercel's development tooling when testing deployment-specific behavior.

A public deployment should configure provider spend limits and hosting rate controls. The app intentionally has no account system; anonymous access is not a billing boundary.

The CI workflow is provided as [docs/ci.workflow.yml](docs/ci.workflow.yml). Copy it to `.github/workflows/ci.yml` using a GitHub credential with workflow permission to enable the full test pipeline. The current publishing credential cannot modify workflow files.

## Deploy to GitHub Pages

GitHub Pages hosts the **static demo and manual brief editor**. It cannot run the Node.js AI endpoint. This build labels its hosting mode explicitly, runs predefined examples locally through the same evidence engine, and offers a manual template for custom requests and client replies. It makes no analysis API calls and does not extract requirements from arbitrary text. Use the Vercel deployment above for live AI.

```sh
npm ci
npm run build:pages
npm run preview:pages -- --port 4173
```

Preview at **http://127.0.0.1:4173/BriefReady/**. The Pages build sets the asset base to `/BriefReady/` and emits `.nojekyll`. The normal `npm run build` keeps the full-stack frontend and root asset paths.

Publish the contents of `dist`, including `.nojekyll`, to the root of the `gh-pages` branch. In **Settings → Pages**, select **Deploy from a branch**, **gh-pages**, and **/ (root)**. A repository administrator, maintainer, or a user with permission to manage Pages settings must enable this. The intended site URL is **https://shreyaskr06.github.io/BriefReady/**. A successful build or branch push alone does not establish that Pages is enabled.

The `gh-pages` branch contains generated public frontend files only. Rebuild and publish it after source changes; pushes to `main` do not automatically rebuild this static branch. No custom Actions workflow or provider key is required for this deployment.

## API

`POST /api/analyse` accepts JSON:

```json
{ "source": "Build a three-page website with no checkout.", "mode": "live" }
```

Demo requests use `"mode": "demo"` and a supported `exampleId` with the exact predefined source. `shared/types.ts` defines the public contracts.

Success returns the unchanged `source`, explicit `mode`, `requirements`, at most six prioritised `questions`, deterministic `brief` sections, `warnings`, and execution `meta`. Each stated requirement carries a category, status, issue, and one or more `{ quote, start, end }` spans.

Errors return `{ "error": { "code", "message", "retryable" }, "fallback"? }`. Recoverable provider or verification failures receive at most one server-side retry. A terminal analysis failure includes a manual draft rather than an invented result; invalid requests receive a structured validation error. No raw provider exception or client content is returned in error messages.

The proposal's illustrative `{ request, projectType? } → items[]` contract is implemented as the typed `{ source, mode, exampleId? } → requirements[]` contract above. `mode` makes demo/live provenance explicit; `projectType` was not added because it would introduce an unevidenced classification input.

## Architecture and trust

```text
Client request
  → input validation
  → server-side LLM extraction
  → strict Zod schema validation
  → UTF-16 evidence verification
  → conservative uncertainty checks
  → prioritised clarification questions
  → deterministic brief construction
  → human review and labelled edits
```

The engine requires `source.slice(start, end) === quote`, rejects malformed spans and fabricated quotations, and derives displayed requirement text from verified source quotations. It does not trust model-written prose as established facts. Missing information has no invented evidence.

- [Architecture and proposal mapping](docs/ARCHITECTURE.md)
- [Known limitations and privacy](docs/LIMITATIONS.md)
- [Evaluation protocol and actual results](docs/EVALUATION.md)
- [40-request benchmark corpus](benchmarks/requests.json)

## Stack and attribution

React, TypeScript, Vite, Tailwind CSS, shadcn-style UI primitives with Radix Slot, Lucide icons, Node.js, Zod, Vitest, Playwright, and Vercel. The provider integration uses server-side HTTP requests to a configurable compatible endpoint.

**Team Mezzanine:** Shreyas Kumar, Sameer Kumar Karn, and Shubham Choudhary. Original research, proposal, and credits remain in the preserved Round 1 documents. This implementation was developed with AI coding assistance; reviewers should inspect the source and recorded verification evidence.

No repository-wide licence was present in the original contribution. Team ownership and third-party package licences remain applicable; the team should choose a project licence before granting broader reuse rights.

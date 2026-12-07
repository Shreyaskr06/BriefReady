# Limitations, privacy, and operating boundaries

## Evidence is necessary but insufficient

Exact UTF-16 span matching detects fabricated quotations and invalid locations. It does not prove semantic correctness, requirement coverage, client authority, feasibility, legal validity, or final agreement. A quote can be real but too narrow, misclassified, or contradicted elsewhere. Users must review the source context and the draft before sharing or agreeing scope.

The application derives confirmed text from verified quotes to avoid invented prose. That is a deliberately conservative presentation strategy: briefs can be less polished than a free-form rewrite, and a source fragment may need human editing. Manual edits remain pending confirmation.

## Extraction and uncertainty

The LLM can miss implicit details, misunderstand conditionals, overlook negation, merge separate requirements, choose an unsuitable category, or fail to detect conflicts. Lexical and structural safeguards catch selected patterns, not every phrasing or language. They can also overflag valid requirements. A conservative unclear result is a request for review, not a declaration that the client is wrong.

Relative dates may lack a reference date or time zone. Explicit revisions can resemble contradictions. The product asks for clarification instead of silently treating the latest phrase as authoritative. Multilingual fixtures verify Unicode handling; they do not establish multilingual extraction accuracy.

The fixed category template is not universal. Some missing fields may be irrelevant to a project, while project-specific gaps may not be represented. Six questions is a prioritisation cap, not proof that no further questions are necessary.

## Privacy and provider processing

BriefReady has no authentication, database, permanent project history, or client-content analytics. The application does not intentionally log client text or raw provider responses. Browser refresh or closure discards in-memory work. Users can explicitly copy outputs, and copied data then follows the user's clipboard and destination-app policies.

Live analysis sends the request to the configured external provider. Provider retention, location, abuse monitoring, and processing terms depend on the account and deployment. Hosting platforms may keep operational metadata. Operators must configure their services appropriately; the app's memory-only design does not guarantee zero retention by third parties.

Input is untrusted. Fixed system instructions and strict output validation reduce prompt-injection risk, but no prompt can guarantee that all attacks are defeated. The application does not execute supplied HTML, JavaScript, SQL, or model-produced commands. Keep provider credentials server-side, restrict deployment configuration access, and configure provider spending limits for anonymous public access.

## Reliability and performance

The GitHub Pages build is a static demo and manual editor. It processes exact predefined fixtures locally, but does not run an LLM or extract requirements from custom input. Custom requests and appended replies produce an explicitly labelled manual template. Live AI requires the separate Node.js backend, such as the included Vercel deployment. No provider keys belong in a Pages build.

Under ten seconds is a target from the proposal, not an unmeasured guarantee. The configured timeout bounds provider work, but network delays, function cold starts, provider congestion, and retries affect end-to-end time. One recoverable retry can still end in a manual template. Provider models must support the structured-output contract; an endpoint that only looks OpenAI-compatible may reject it.

Input is capped at 8,000 JavaScript UTF-16 code units and must contain non-whitespace content. This differs from user-perceived grapheme count for emoji and some scripts. The original string is preserved; offsets refer to that exact version.

No attachment ingestion, persistent project history, collaboration accounts, version comparison, legal approval workflow, or external project-management integration is included. Clipboard sharing is the MVP handoff mechanism.

## Validation boundaries

Unit tests and authored fixture benchmarks establish deterministic behavior under the tested conditions. Browser tests establish the interactions and viewport conditions they actually exercise. Neither establishes real-model semantic accuracy, a production latency service level, or usability success with representative freelancers.

The proposal's ≥95% semantic support, ≥90% blocker detection, two-reviewer assessment, and 5–8-person pilot remain evaluation goals until independently measured. Public holdout-labelled cases are a reproducible reserved subset, not a blinded test set. See [EVALUATION.md](EVALUATION.md) for the protocol and actual recorded results.

The provider deadline is clamped to 1,000–12,000 ms (default 9,000) to leave time for a fallback inside the 15-second Vercel function budget. Provider response bodies are streamed with a 250,000-byte cap. Local dev uses a lightweight Node process; restart it after server edits.

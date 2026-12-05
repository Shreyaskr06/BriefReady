# BriefReady
### Turning vague client requests into clear, actionable project briefs.

**Team Mezzanine | CodeAstra India 2026 National Hackathon**

##  Overview:

BriefReady is a proposed AI-assisted solution designed to help freelancers, independent developers, small agencies and clients turn informal or unclear project requests into structured, reviewable project briefs.

Clients often communicate their requirements through scattered messages, incomplete instructions and loosely defined expectations. This creates confusion around project scope, deliverables, timelines and responsibilities.

BriefReady aims to solve this problem by analysing the original request, identifying confirmed information, highlighting missing or conflicting details, and preparing an editable project brief backed by evidence from the client's own words.

**The core principle: AI should identify what is missing, not invent what was never specified.**

## Problem Statement:

A project deliverable is not the same as an agreed scope.

When clients and development teams begin working without clearly defined requirements, they risk:
- Misunderstanding project expectations.
- Disagreements over deliverables and responsibilities.
- Unclear timelines and project boundaries.
- Repeated clarification rounds.
- Scope creep and unnecessary rework.

BriefReady addresses this gap before the actual work begins.

## Our Solution:

BriefReady takes an informal client request and transforms it into a structured draft that people can review and edit.

It focuses on three key principles:

1. **Evidence-backed information:** Confirmed requirements are linked to the exact words used in the original request.
2. **Uncertainty detection:** Vague, missing or contradictory information is clearly highlighted instead of being treated as confirmed.
3. **Human-controlled decisions:** The generated brief remains editable, and final approval always stays with the people involved.

## How It Works:

The proposed product workflow consists of four major stages:

1. **Input Validation:** Accepts the client's project request and validates its length while preserving the original input.
2. **Requirement Extraction:** Breaks the request into smaller, identifiable claims and checks whether each claim is supported by the original text.
3. **Gap Detection:** Identifies unclear requirements, missing information and conflicting statements.
4. **Brief Generation:** Produces an editable project brief, an evidence checklist and prioritised clarification questions for client review.

## Key Features:

- **Editable Draft Brief:** A structured project document generated from the client's original request.
- **Evidence Checklist:** Every confirmed requirement can be traced back to an exact source quotation.
- **Prioritised Clarification Questions:** Highlights the most important unanswered questions first.
- **Uncertainty Labelling:** Separates confirmed, unclear and missing information.
- **Human Review:** Keeps the final decision and approval process under human control.
- **Safe Failure Handling:** Includes a retry mechanism and a manual template fallback to avoid silent failures or data loss.

## Proposed Technology Stack:

The initial technical direction includes:

| Component | Technology |
|---|---|
| Frontend | React + TypeScript |
| Backend | Node.js |
| API | Serverless API architecture |
| AI / Language Processing | Language model provider (to be selected) |
| Data Handling | Structured JSON responses |

The architecture is designed to keep the initial implementation focused on one complete workflow before expanding into additional capabilities.

## Validation Plan:

The proposed validation process includes:

- Testing with at least 30 diverse project requests.
- Two independent reviewers evaluating the generated results.
- A reserved test set for evaluation.
- Feedback from five freelancers comparing manual requirement analysis with BriefReady.
- Checking quotation accuracy, requirement coverage, uncertainty detection, usability and response reliability.

These are planned evaluation activities, not completed test results.

## Privacy & Trust:

BriefReady is designed around responsible AI usage.

- Original client input should remain unchanged.
- Unsupported requirements should never be presented as confirmed facts.
- API keys should remain server-side.
- Client content should not be unnecessarily logged.
- Generated drafts should remain unapproved until human review.
- Failures should preserve the original input and provide a manual fallback.

## Current Scope & Limitations:

BriefReady is intended as a planning and development proposal at this stage.

Some important considerations include:
- AI may miss implicit requirements or misunderstand context.
- Human verification is necessary before approving a project scope.
- Legal terms, feasibility and project authority require human judgement.
- Validation benchmarks and performance improvements still need to be measured.

## Future Possibilities:

Potential future improvements include:
- Version-controlled project briefs.
- Multilingual requirement analysis.
- Project history and change tracking.
- Integration with project management platforms.
- Improved collaboration between clients and development teams.

These features would be considered after validating the core workflow.

## Team Mezzanine:

**Shreyas Kumar** – Product Marketing & Research  
**Shubham Choudhary** – Technical Development & Testing Support  
**Sameer Kumar Karn** – Product Development & Technical Architect

## Hackathon Submission:

**Event:** CodeAstra India 2026 National Hackathon  
**Project:** BriefReady  
**Team:** Team Mezzanine

*BriefReady aims to make project communication clearer, expectations more transparent and collaboration more reliable, one well-defined brief at a time.*

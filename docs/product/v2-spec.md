## Problem Statement

An entregador needs a clear view of earnings across apps, an explanation of additional rewards, and current destination guidance. The research defines these as one S05 package. V2 needs an executable MVP that demonstrates the complete journey with traceable inputs and results.

## Solution

Build a Brazilian Portuguese, mobile-first MVP in V2 using the complete V1 frontend, framework, visual assets, and screen inventory. A seeded shift demonstrates S05 with five capabilities: simulated rewards, reward tiers, cross-platform earnings comparison, collaborative destination reports, and AI-assisted report extraction with human review. S01 runs from the same starting facts with the package disabled.

## User Stories

1. As an entregador, I want familiar V1 navigation in Portuguese, so that I can find my shift, earnings, and reports.
2. As an entregador, I want to compare platform earnings for an equivalent time slot, so that I can interpret the comparison fairly.
3. As an entregador, I want to see source, time period, and coverage, so that I can distinguish declared earnings from verified records.
4. As an entregador, I want to see conventional delivery payment separately from the simulated reward, so that I understand the total shown.
5. As an entregador, I want each simulated reward to show the applicable rule, tier, and delivery, so that I can trace the amount.
6. As an entregador, I want to see my Silver, Gold, or Platinum tier and its seeded criteria, so that I understand the benefit shown.
7. As an entregador, I want destination guidance to show its date and evidence, so that I can judge whether to rely on it.
8. As an entregador, I want to see conflicting reports, so that I can recognize unresolved guidance.
9. As an entregador, I want to submit or correct a report about an entrance, waiting, an incident, or payment, so that others can use what I learned.
10. As an entregador, I want editable AI suggestions with evidence, so that I can check what was extracted.
11. As an entregador, I want unknown values to stay unknown, so that missing information does not become instructions.
12. As an entregador, I want to accept, correct, or reject a draft, so that I control which facts I publish.
13. As an entregador, I want to finish the report manually when the model is unavailable, so that my work can continue.
14. As an entregador, I want shared reports to omit personal information and access codes, so that guidance can be shared safely.
15. As a demo presenter, I want to switch between S01 and S05 and reset the fixtures, so that the walkthrough is repeatable.
16. As an evaluator, I want to see whether extraction ran live, used a fixture, or fell back to manual entry, so that I can interpret the demo.
17. As an evaluator, I want S01 and S05 to begin with the same facts, so that the functional comparison is reproducible.
18. As an evaluator, I want documented provenance and test results, so that I can distinguish demonstrated behavior, simulated amounts, and unmeasured business outcomes.

## Implementation Decisions

- Build V2 as a separate application with a FastAPI modular monolith, Next.js/React/TypeScript, and a single SQLite database. SQLite provides relational joins, constraints, and transactions with a small local setup. PostgreSQL, a document database, and independently deployed services add work that the MVP does not need.
- Organize the backend around earnings, rewards, and destination knowledge, with report review in destination knowledge. Keep domain rules independent of HTTP, persistence, and model adapters. Reuse compatible V1 contracts and fixture behavior.
- Expose only the public operations needed by the reused UI and approved journey. Use typed OpenAPI contracts for comparison, simulated reward detail, destination guidance, report submission and editing, extraction, and review. Reserve scenario selection and reset for the local demo.
- Preserve the V1 route-assistant screen. Adapt its MVP flow to reviewed destination guidance and report drafting. Open-ended route chat and new autonomous assistant actions are outside scope.
- Use versioned research data for market evidence, courier activity, destination knowledge, reports, and AI evaluation. Retain source, version, seed, period, granularity, access restrictions, and transformation provenance as applicable. Keep synthetic, self-reported, verified, and real aggregate records distinguishable. Validate complete comparisons before presentation. Add Pandera only where it removes duplication or covers a needed tabular check. Defer NeMo Data Designer until a specific fixture coverage gap requires it.
- Account for all 12 research variables. The seven core inputs are platform, delivery payment, time slot, working time, courier report, reward tier, and reward per delivery. Derive delivery count, link via destination ID, retain sourced distance with its measurement method, and keep contribution margin and incremental orders as unmeasured business outcomes.
- Use S05's versioned reward rules with seeded Silver, Gold, and Platinum tiers and simulated amounts of R$0.50, R$1.00, and R$1.50. Preserve eligibility and calculation provenance. Show fixture-backed statuses where available. Real progression, settlement, reversal, and contest operations are outside scope.
- Default to local Ollama Llama 3.2 3B for extraction, because the research already uses that runtime and model for fixture wording. Pin the actual configuration used for evaluation. Its extraction quality remains unverified. Use one model and a manual fallback.
- Return a structured draft containing report ID and source date, candidate fields and values, evidence references, and explicit unknowns. Store human review status and timestamp separately. Treat report content as data, validate field types and evidence, and redact restricted content before shared output.
- Use OpenSpec for accepted requirements, ADRs for consequential decisions, GitHub Issues for work, Superpowers where useful, and Oxide/RTK for local execution. Use Luna medium for delegated reading and coding and batch independent work.

## Testing Decisions

- Test externally visible results. Prefer public FastAPI endpoints with a seeded SQLite database for workflow integration and reuse V1's public contract, grounding, and fallback test patterns. Test persistence and repeatable reset at that seam.
- Run one mobile end-to-end walkthrough for S01 and one for S05. Verify the S05 shift, collection and review of a report, visibility of simulated rewards, and absence of LastMile capabilities in S01.
- Use deterministic checks for money arithmetic, provenance, scenario starting-fact parity, and allowed module dependencies. Keep these checks small and focused.
- Run exactly five fixture-based AI evaluations via a subagent harness. Default to the repo's existing subagent SDK if available, otherwise use the OpenAI Agents SDK as the harness with local inference. Record the SDK and model configuration used. The five cases verify grounded extraction, preservation of unknowns, no fabricated value, correct source attribution, and blocked publication of personal data or access codes. Use general pass/fail expectations. No PR gate, model leaderboard, or model-judged acceptance threshold is required.
- Report enabled features, starting-fact parity, simulated reward cost, fixture/live/fallback mode, and verification results for S01 and S05. Record D30 retention, incremental orders, and contribution margin as unmeasured. The comparison cannot isolate an individual component's business effect.

## Out of Scope

Field pilots, participant recruitment, real payouts, payment settlement or disputes, production or private iFood integrations, new navigation or autonomous routing, open-ended route chat, and business-impact claims. V1 screens retained for visual reuse do not expand the five-capability MVP or require new backend workflows.

## Further Notes

The LastMile Research PRD, S01/S05 definitions, data dictionary, and fixture manifest are the product evidence. The V1 application is the interface and technical reference. Label evidence as proposed, implemented, simulated, verified, or measured as applicable. This issue is the implementation specification and authorizes no production launch.

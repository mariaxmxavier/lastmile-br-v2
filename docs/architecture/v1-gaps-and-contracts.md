# V1 gaps and reuse contracts

This is a V2 planning note based on the adjacent V1 repository. It does not modify or supersede V1, and it does not claim that V1's placeholders are production services.

## Reuse

- Reuse the V1 Next.js/React/TypeScript frontend, visual system/assets, and existing screens across the existing screen inventory. V1's `DESIGN.md` describes App and Campaign registers, pt-BR copy, light theme, and courier-first interaction constraints.
- Reuse useful fixtures and API schemas only after checking that each field/action supports S05 and has correct provenance. Preserve fixture mode as an explicit demo/offline path.
- Treat V1's four capability areas (users, delivery, assistant, gamification) as reference material, not V2 service boundaries. V2 uses one FastAPI application with modular feature ownership and SQLite per ADR-0002.

## Known V1 gaps against accepted V2 scope

| V2 need | V1 reference/contract | V2 gap or boundary |
| --- | --- | --- |
| Additional payment per eligible delivery, with distinct estimate/approval/credit/reversal/contest states | V1 delivery OpenAPI includes route earnings breakdown; V1 PRODUCT describes a Fidelidade add-on | No accepted V2 contract for experiment eligibility, explicit lifecycle, or contest review. V1 mock fields are not payment authorization. |
| Silver/Gold/Platinum progression with criteria and period | V1 profile and gamification mock contracts/seeds | Reconcile V1's Score (1–3) and loyalty presentation with the S05 research tiers; do not treat them as equivalent. V2 criteria/benefit rules need a spec. |
| Cross-platform earnings comparison with source and coverage | V1 delivery/users contracts model iFood demo earnings and profile indicators | No evidence-grounded comparison contract with platform, period, working-time coverage, declared/verified status, and pre-presentation fixture completeness validation. |
| Collaborative destination/incident reports | V1 route assistant reads synthetic current-route facts; V1 dataset includes simulated GPS/chat | No V2 versioned destination/report lifecycle, correction/moderation, conflicting reports, source date, or safe publication contract. V1's assistant is not a community-report system. |
| AI structured suggestions requiring human confirmation | V1 assistant offers grounded route Q&A and free-text support responses | No V2 report-extraction output contract or review state. Model output must remain a draft until human acceptance. |
| Research-backed provenance across 12 variables and original source catalogs | V1 has original, processed, and synthetic data; research repo contains the functional dataset and 172 source references in its current manifest | No V2 ingestion/model contract. Preserve source references and restrictions; keep synthetic and observed/aggregate data distinct. |

## Contract rules for V2 specs

1. Specify observable courier actions, request/response fields, validation, errors, and state changes for only the S05 actions needed by the user journey.
2. Label every value as source claim, courier report, verified record, derived value, or synthetic fixture. Include source/date/coverage when available; unknown stays null/unknown.
3. For comparison, validate and use only fixtures complete for the requested calculation; reject or exclude incomplete fixtures before presentation. Do not silently impute or create an insufficient-data user journey.
4. For AI suggestions, return candidate fields, evidence, unknowns, source, and a distinct human decision. Prevent personal data and access codes from being published.
5. Keep S01 as the no-package comparison fixture and S05 as the full five-feature package. Do not claim feature-level causal effects from this package comparison.
6. Keep non-required operations out of the API; do not introduce gateway or network service contracts without a new accepted decision.

## References and limitations

V1 references: `lastmile-br/PRODUCT.md`, `README.md`, `DESIGN.md`, `services/{users,delivery,assistant,gamification}/contract/`, and `docs/dataset/`. Research references: `lastmile-research/docs/product/{prd,mvp-scope,scenarios,variables,datasets,metrics}.md`, `lastmile-research/dataset/README.md`, and its `manifest.json`. These are adjacent-repository paths, not vendored V2 documents; verify their current revisions before implementation. V1 mocks, synthetic data, and API examples demonstrate contracts only, not observed outcomes or production capabilities.

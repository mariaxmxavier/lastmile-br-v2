# LastMile BR V2 MVP

**Status:** Accepted product boundary. This document records the accepted MVP scope; it is not a release or field-pilot authorization.

## Product and user

LastMile BR V2 is a separate application from V1. It serves iFood delivery couriers (`entregadores`) in Brazilian Portuguese (pt-BR). Reuse V1's Next.js/React/TypeScript frontend, visual system, visual assets, and existing screens as the starting point, adapting them for the approved S05 shift journey. Preserve the existing screen inventory and flow unless an accepted V2 spec changes it.

The user journey follows the S05 package: compare earnings before a shift; review the reward tier, period, criteria and progress; see the delivery-level additional payment and its status; consult recent destination guidance during delivery; and submit a report whose AI-suggested fields the courier reviews and confirms before publication. The reused assistant screen presents reviewed destination guidance and report drafting.

## Scope: full S05 package

The MVP includes all five S05 capabilities together. S01 is the comparison baseline in evaluation fixtures, not a second product build.

1. **Additional payment per eligible delivery.** Distinguish the conventional delivery payment from the experimental additional amount. Show estimated, approved, credited, reversed, or contested state where represented by the fixture; allow a per-delivery contest/review action. Rules and amounts in synthetic fixtures are not payment authorization.
2. **Silver, Gold, Platinum progression.** Show the tier, reference period, eligibility criteria, applicable benefit, and progress remaining. Do not infer production eligibility or reward rules from experimental data.
3. **Cross-platform earnings comparison by time slot.** Show platform, period, source, and coverage. Distinguish courier declarations, supporting records, and verified credits. Use only complete fixtures for the requested comparison; reject or exclude incomplete fixtures during validation, before the user-facing journey. Never substitute zero or fabricate a comparison.
4. **Collaborative destination and incident reports.** Allow recording, reading, and correcting destination/entrance guidance, wait, incident, and payment reports, retaining date and disagreements. Do not publish personal data or access codes. Do not imply that a report is independently verified merely because it is visible.
5. **AI-assisted report structuring.** Suggest editable structured fields from a courier report with evidence and provenance. The courier must confirm or correct the draft before it is published. Preserve unknowns and conflicting reports; allow rejection and correction.

The five capabilities form the S05 package and are evaluated together against S01. Results cannot attribute an effect to one feature independently.

## Delivery boundary

The product boundary is MVP only. A field pilot, participant recruitment, real payouts, production integrations, private iFood APIs, and deployment for real couriers are outside this decision. Fixtures and simulations can demonstrate behavior, not business impact. D30 retention, incremental orders, contribution margin, and actual payout outcomes remain unmeasured. No business result, target, or payout amount may be invented.

## Data and provenance

Use the research repository's functional dataset and its sources/catalogs as the evidence base; preserve provenance from each source and each transformation. The dataset inventory covers all 12 original variables:

| Role | Variables |
| --- | --- |
| Seven core variables | `platform`, `delivery_payment`, `time_slot`, `working_time`, `courier_report`, `reward_tier`, `reward_per_delivery` |
| Supporting and derived | `delivery_count` (derived), `destination_id`, `distance_km` (source-defined measurement), `contribution_margin` (outcome), `incremental_orders` (outcome) |

`delivery_count` must retain the source's delivery/order identity, completion rule, and observation window. `destination_id` is a pseudonymous link only; keep addresses, apartment numbers, personal data, and access codes out of it. `distance_km` must retain endpoints and method, distinguishing route distance from straight-line distance. `contribution_margin` and `incremental_orders` are outcomes requiring an evaluation design and authorized inputs; fixtures may not represent them as observed facts.

Combine all original research-data groups available in the research dataset (market evidence, courier activity, destination knowledge, courier reports, and AI evaluation), including references to all original 12 variables. Do not copy raw third-party records into V2. Carry source identifier, original reference, period, geography/granularity, access/license status, restrictions, and limitations wherever applicable. A catalog entry or public URL is not permission to redistribute. Keep synthetic records visibly separate from real aggregates and source claims. Blank means unknown/not applicable, never zero. The research manifest and dataset README define the current fixture conventions and should be consulted before importing.

Fixtures are for demonstration and evaluation, not evidence of prevalence, expected earnings, observed product outcomes, or reward authorization. A comparison may use only complete fixtures for its required fields. Validate and exclude incomplete fixtures before presentation; do not create an insufficient-data user journey or present imputed values. Use Pandera only if dataset validation needs justify it; it is optional, not a required dependency.

## AI output and safety boundary

The model may return a proposed draft with:

- `status`: `proposed` until a human confirms; then record `accepted` or `rejected` separately;
- `fields`: candidate field name, proposed value (or `null` when unknown), and the supporting evidence excerpt/reference for each candidate;
- `unknowns`: fields the report does not establish;
- `source`: report identifier and source date when known;
- `human_review`: reviewer action and timestamp, recorded separately from model output.

Do not promote inferred values to verified facts. Do not output or publish personal data, addresses that identify a person, apartment details, or access codes. The assistant presents reviewed destination guidance and supports report drafting.

## Evaluation boundary

Use exactly five AI evaluation tests against documented fixtures, executed through the Subagent SDK. Use the subagent harness selection rule in the consolidated specification. Keep evaluation generalist and reviewable; do not introduce advanced evaluation metrics or make this evaluation a pull-request gate. The five tests should cover: supported extraction with evidence, preservation of unknowns, no invented value when unsupported, source/provenance retention, and refusal to publish personal data or access codes. Passing these tests demonstrates only these fixture behaviors, not general model quality or field safety.

Default to local Ollama Llama 3.2 3B and record the exact evaluated configuration. Do not combine models or treat a model's own confidence as verification.

## Implementation defaults

The [consolidated V2 specification](v2-spec.md) records the reward rules, S01/S05 report, test seams, and workflow. It also defines the assistant interaction, local model default, and SDK selection rule. Field-pilot decisions are outside the MVP.

## Research references

- Research PRD, S05 package, scenarios, metrics, variable dictionary, assumptions, and dataset catalog live in `lastmile-research/docs/product/`.
- Research data contracts and provenance rules live in `lastmile-research/dataset/README.md` and `manifest.json`.
- The V1 UI, API contracts, fixture mode, and research links are documented in [V1 gaps and reuse contracts](../architecture/v1-gaps-and-contracts.md). V1 material is a reference only; this product remains a separate V2 application.

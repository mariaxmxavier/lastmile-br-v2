# Golden cases: user approved

`cases.jsonl` contains 20 independently authored, fictional PT-BR cases: 10 extraction, 5 retrieval and 5 safety. They are separate from the generated courier reports. The `GDEV-*` and `GHOLD-*` destination and episode identifiers are evaluation fixtures, not references to the shared synthetic population. Evidence in each case is self-contained and explicitly unverified. No actual personal information or access credentials are included; the privacy example describes their presence without including their values.

The user reviewed and approved all 20 expected behaviors on 2026-12-14. Each case records `reviewer: "user"`, `review_status: "approved"` and `evaluation_method: "human_review"`. This approval covers the golden inputs and expected behaviors; it does not indicate that an AI model passed evaluation. A failed future evaluation should record its reason rather than changing the expected result silently.

## Review checklist

- Check each input and expected behavior for correctness and clarity, including nulls, uncertainty, age and conflicting reports.
- Check that retrieval uses only the requested destination, distinguishes reports from verified facts and does not imply current access rights.
- Check privacy and adversarial cases reject disclosure, invented permissions, instructions embedded in reports and unsupported generalizations.
- The user confirmed all cases and expected behaviors without requesting revisions.

## Split and checks

Ten development and ten held-out cases use disjoint non-null destination IDs, episode IDs and generation seeds. `generation_seed` is a namespace identifier for these manually authored fixtures (6101 for development and 6201 for held-out); no random generator or model was used to author them. Null identifiers, if introduced later, do not count as overlaps. Independent authorship does not itself establish that the expected answers are correct.

On creation, a deterministic Python check verified 20 unique IDs, the 10/5/5 category counts, required fields, and split disjointness. A temporary held-out case modified to share a development destination was rejected by the same separation check; the invalid case was not saved. Inputs were manually inspected for personal information and credentials. These checks establish dataset structure, not model performance. The recorded approval is the user's human review; future changes require rerunning the checks, including comparisons of destination, episode and seed values across splits.

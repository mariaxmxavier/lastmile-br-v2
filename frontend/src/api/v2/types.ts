// TypeScript mirror of docs/api/contract.md. Keep field names identical to the backend JSON.
// Money is always a string with two decimals; null means unknown, never zero.

export type Provenance = "synthetic" | "reported" | "verified" | "derived" | "real_aggregate";
export type ScenarioId = "S01" | "S05";
export type ReportKind = "entrance" | "waiting" | "incident" | "payment";
export type ReportReviewStatus = "pending" | "confirmed" | "rejected";
export type ReportReviewDecision = "accepted" | "corrected" | "rejected" | "confirmed_by_submitter";
export type DraftReviewDecision = "accepted" | "corrected" | "rejected";
export type DraftReviewStatus = "pending" | DraftReviewDecision;
export type ExtractionMode = "live" | "fixture" | "manual_fallback";
export type ExtractionPreferredMode = "live" | "fixture";
export type ReviewAction = "accept" | "correct" | "reject";
export type RewardTier = "silver" | "gold" | "platinum";
export type ClaimStatus = "synthetic_reported" | "synthetic_recorded";
export type ExtractionField = "entrance" | "wait_minutes" | "incident" | "payment_note";
export type DestinationType = "residential" | "commercial" | "mixed";

export interface Money {
  amount: string;
  currency: "BRL";
}

// ---- Shared ---------------------------------------------------------------

export interface ScenarioFeatures {
  rewards: boolean;
  reward_tiers: boolean;
  cross_platform_earnings_comparison: boolean;
  collaborative_reports: boolean;
  assisted_extraction: boolean;
}

export interface ScenarioState {
  scenario_id: ScenarioId;
  dataset_version: string;
  operation: string;
  purpose: string;
  features: ScenarioFeatures;
  available_scenarios: ScenarioId[];
  provenance: "synthetic";
}

export interface ScenarioSwitchRequest {
  scenario_id: ScenarioId;
}

export interface StartingCounts {
  couriers: number;
  sessions: number;
  deliveries: number;
  destinations: number;
  entrances: number;
  rewards: number;
}

export interface DemoResetResponse {
  status: "reset";
  scenario_id: ScenarioId;
  counts: StartingCounts;
}

export interface HealthResponse {
  status: "ok";
}

// ---- Earnings comparison --------------------------------------------------

export interface EarningsSource {
  dataset: "courier-activity/deliveries.csv" | "courier-activity/platform-observations.csv";
  record_ids: string[];
}

export interface EarningsCoverage {
  time_slot: string;
  working_time_min: number;
  period_start: string | null;
  period_end: string | null;
  delivery_count: number | null;
  observation_count: number;
}

export interface EarningsPlatform {
  platform: string;
  label: string;
  provenance: "synthetic";
  claim_status: ClaimStatus;
  source: EarningsSource;
  coverage: EarningsCoverage;
  delivery_payment_total: Money;
  per_hour: Money & { provenance: "derived" };
}

export interface EarningsComparison {
  scenario_id: ScenarioId;
  courier_id: string;
  time_slot: string;
  dataset_version: string;
  comparison_basis: {
    label: string;
    formula: string;
    provenance: "derived";
  };
  platforms: EarningsPlatform[];
  status: "complete";
  unmeasured: string[];
  disclaimer: string;
}

export interface MissingComparisonInput {
  platform: string;
  reason: string;
}

/** Body of a 422 when the comparison is incomplete. Nothing partial is returned. */
export interface IncompleteComparisonDetail {
  message: string;
  missing: MissingComparisonInput[];
}

// ---- Simulated rewards ----------------------------------------------------

export interface RewardRule {
  rule_version: string;
  label: string;
  eligibility: string;
  payment_authorization: false;
  provenance: "synthetic";
}

export interface RewardTierRef {
  tier: RewardTier;
  label: string;
  amount_per_delivery: Money;
  assignment: string;
  /** Courier index and position in the seeded Silver/Gold/Platinum cycle. */
  position?: { courier_index: number; cycle_position: number; cycle_length: number };
  provenance: "synthetic";
}

export interface SimulatedRewardEntry {
  eligible: boolean;
  tier: RewardTier | null;
  amount: Money | null;
  rule_version: string;
  provenance: "synthetic";
  is_simulated: true;
}

export interface SimulatedRewardDelivery {
  delivery_id: string;
  destination_id: string;
  completed_at: string;
  conventional_payment: Money;
  simulated_reward: SimulatedRewardEntry;
}

export interface SimulatedRewardDetail {
  scenario_id: ScenarioId;
  courier_id: string;
  rule: RewardRule;
  tier: RewardTierRef;
  conventional_delivery_payment: {
    label: string;
    total: Money;
    delivery_count: number;
    provenance: "synthetic";
    is_simulated: false;
  };
  simulated_reward: {
    label: string;
    total: Money;
    eligible_delivery_count: number;
    status: "simulated";
    provenance: "synthetic";
    is_simulated: true;
  };
  deliveries: SimulatedRewardDelivery[];
  totals: {
    conventional_payment: Money;
    simulated_reward: Money & { is_simulated: true };
  };
}

export interface RewardTierCriteria {
  tier: RewardTier;
  label: string;
  amount_per_delivery: Money;
  criteria: {
    assignment: string;
    /** Always null: the research dataset defines no performance threshold. */
    performance_threshold: null;
    /** Verbatim S05 rule text, its file path and field, and the out-of-scope note for real thresholds. */
    source_quote?: string;
    source_path?: string;
    source_field?: string;
    thresholds_note?: string;
  };
  provenance: "synthetic";
  source: string;
}

export interface RewardTiersResponse {
  rule_version: string;
  tiers: RewardTierCriteria[];
}

// ---- Destinations, reports, guidance --------------------------------------

export interface DestinationEntrance {
  entrance_id: string;
  entrance_label: string;
  provenance: "synthetic";
}

export interface DestinationSummary {
  destination_id: string;
  destination_type: DestinationType;
  provenance: "synthetic";
  entrances: DestinationEntrance[];
}

export interface DestinationList {
  destinations: DestinationSummary[];
}

export interface EvidenceRef {
  type: "delivery";
  id: string;
}

export interface Redaction {
  kind: "personal_data" | "access_code";
  count: number;
}

export type PublishedFieldValue = string | number | null;

export interface GuidanceItem {
  report_id: string;
  kind: ReportKind | null;
  text: string;
  source_date: string | null;
  provenance: Provenance;
  review: {
    status: ReportReviewStatus;
    decision: ReportReviewDecision | null;
    reviewed_at: string | null;
  };
  evidence: EvidenceRef[];
  published_fields: Partial<Record<ExtractionField, PublishedFieldValue>>;
  redactions: Redaction[];
}

export interface GuidanceConflict {
  conflict_id: string;
  kind: ReportKind;
  report_ids: string[];
  summary: string;
  status: "open";
}

export interface DestinationGuidance {
  destination_id: string;
  destination_type: DestinationType;
  provenance: "synthetic";
  guidance: GuidanceItem[];
  conflicts: GuidanceConflict[];
  unconfirmed_report_count: number;
}

export interface Report {
  report_id: string;
  destination_id: string;
  courier_id: string | null;
  delivery_id: string | null;
  kind: ReportKind | null;
  text: string;
  source_date: string | null;
  origin: "submitted" | "seed";
  revision: number;
  provenance: Provenance;
  source_label?: string;
  review: {
    status: ReportReviewStatus;
    decision: ReportReviewDecision | null;
    reviewed_at: string | null;
  };
}

export interface ReportRevision {
  revision: number;
  kind: ReportKind | null;
  text: string;
  source_date: string | null;
  created_at: string;
}

export interface ReportDetail extends Report {
  revisions: ReportRevision[];
  extraction_drafts: string[];
}

export interface ReportSubmitRequest {
  destination_id: string;
  courier_id?: string | null;
  delivery_id?: string | null;
  kind: ReportKind;
  text: string;
  source_date?: string | null;
  confirm?: boolean;
}

export interface ReportCorrectionRequest {
  text?: string;
  kind?: ReportKind;
  source_date?: string | null;
}

// ---- Extraction and review ------------------------------------------------

export interface ModelConfig {
  runtime: "ollama" | "none";
  model: string | null;
  temperature: number | null;
  prompt_version: string | null;
  prompt_sha256: string | null;
  sdk: string | null;
}

export interface CandidateField {
  field: ExtractionField;
  value: string | number;
  value_type: "string" | "integer";
  evidence_refs: string[];
  provenance: "reported";
  status: "suggested";
}

export interface ExtractionUnknown {
  field: ExtractionField;
  value: null;
  reason: string;
}

export interface EvidenceSpan {
  evidence_id: string;
  report_id: string;
  quote: string;
  start: number;
  end: number;
}

export interface ExtractionDraft {
  draft_id: string;
  report_id: string;
  source_date: string | null;
  mode: ExtractionMode;
  model_config: ModelConfig;
  candidate_fields: CandidateField[];
  unknowns: ExtractionUnknown[];
  evidence: EvidenceSpan[];
  review: {
    status: DraftReviewStatus;
    decision: DraftReviewDecision | null;
    reviewed_at: string | null;
  };
  created_at: string;
}

export interface ExtractionRequest {
  preferred_mode?: ExtractionPreferredMode;
}

export interface CorrectedField {
  field: ExtractionField;
  value: PublishedFieldValue;
}

export interface DraftReviewRequest {
  action: ReviewAction;
  corrected_fields?: CorrectedField[];
}

export interface DraftReviewResult {
  draft_id: string;
  review: {
    decision: DraftReviewDecision;
    reviewed_at: string;
  };
  review_status: DraftReviewDecision;
  published: {
    report_id: string;
    report_review_status: ReportReviewStatus;
    published_fields: Partial<Record<ExtractionField, PublishedFieldValue>>;
    text: string;
    redactions: Redaction[];
  } | null;
}

// ---- Errors ---------------------------------------------------------------

/** FastAPI validation entry, returned for malformed requests. */
export interface ValidationIssue {
  loc: (string | number)[];
  msg: string;
  type: string;
}

export type ApiErrorBody =
  | { detail: string }
  | { detail: IncompleteComparisonDetail }
  | { detail: ValidationIssue[] };

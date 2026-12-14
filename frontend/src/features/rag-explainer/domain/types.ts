/**
 * Trace contract for the RAG explainer. Mirrors the route assistant's no-model
 * question workflow (design.md, "Trace contract"). Pure types, no React.
 */

export type FactId = "gate_color" | "entry_street" | "building_has_doorman";

export interface Fact {
  id: FactId;
  value: string | boolean;
}

export interface SourceField {
  path: string;
  value: string | boolean;
  kept: boolean;
  reason: string;
}

export interface Redaction {
  type: string;
  original: string;
  replacement: string;
}

export type GuardrailResult =
  | { status: "ready"; question: string; redactions: Redaction[] }
  | {
      status: "unsafe_question";
      reason: "invalid" | "injection" | "secret_request";
      fallbackMessage: string;
    };

export interface Selection {
  method: "keyword_fallback";
  normalized: string;
  rule: string | null;
  matchedTerms: string[];
  factIds: FactId[];
}

export interface Validation {
  checks: { id: string; inSnapshot: boolean }[];
  accepted: Fact[];
}

export type ResponseStatus = "answered" | "unknown" | "unsafe_question";

export interface RagTrace {
  input: string;
  routeId: string;
  source: SourceField[];
  snapshot: Fact[];
  guardrail: GuardrailResult;
  /** null when the guardrail refused */
  selection: Selection | null;
  /** null when the guardrail refused */
  validation: Validation | null;
  response: { status: ResponseStatus; message: string };
}

export type ChapterId = "pergunta" | "guardrail" | "evidencias" | "selecao" | "validacao" | "resposta";

export interface Chapter {
  id: ChapterId;
  index: number;
  title: string;
  from: number;
  durationInFrames: number;
  narration: string;
  skipped: boolean;
}

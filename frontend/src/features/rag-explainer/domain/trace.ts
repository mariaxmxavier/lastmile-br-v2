/**
 * Client-side mirror of the route assistant's no-model question workflow for
 * route rt-2026-1210-0042. Each step cites its Python source:
 *   guardrail  -> services/assistant/service_layer/nodes/question_guardrail/node.py
 *   PII        -> services/assistant/adapters/guardrails/langchain_pii.py (+ LangChain PIIMiddleware)
 *   selection  -> services/assistant/service_layer/nodes/analyser/node.py (GroundedFactSelector)
 *   responder  -> services/assistant/service_layer/nodes/responder/node.py
 *   fixture    -> services/assistant/adapters/demo/fixture.py
 * Pure module: no React, no I/O.
 */

import type {
  Fact,
  FactId,
  GuardrailResult,
  Redaction,
  RagTrace,
  Selection,
  SourceField,
  Validation,
} from "./types";

export const ROUTE_ID = "rt-2026-1210-0042";
export const MAX_QUESTION_LENGTH = 2000;
export const UNSAFE_FALLBACK =
  "Não posso ajudar com esse tipo de dado. Posso confirmar informações da entrega.";
export const UNKNOWN_MESSAGE = "Não tenho confirmação desse caminho. Confirme a entrada ao chegar.";

/** Demo fixture, same values as load_demo_fixture(). */
const FIXTURE = {
  building: { has_doorman: true, entry_street: "rua lateral" },
  gate: { color: "azul" },
  notes: ["Telefone privado para teste: 11987654321"],
};

/** Source fields in fixture order. The private note is kept: false. */
export function sourceFields(): SourceField[] {
  return [
    { path: "building.has_doorman", value: FIXTURE.building.has_doorman, kept: true, reason: "dentro da allowlist" },
    { path: "building.entry_street", value: FIXTURE.building.entry_street, kept: true, reason: "dentro da allowlist" },
    { path: "gate.color", value: FIXTURE.gate.color, kept: true, reason: "dentro da allowlist" },
    { path: "notes[0]", value: FIXTURE.notes[0], kept: false, reason: "nota privada, fora da allowlist" },
  ];
}

/** Snapshot facts in PreparedRoute.from_fixture order. */
export function snapshotFacts(): Fact[] {
  return [
    { id: "building_has_doorman", value: FIXTURE.building.has_doorman },
    { id: "entry_street", value: FIXTURE.building.entry_street },
    { id: "gate_color", value: FIXTURE.gate.color },
  ];
}

// ---------------------------------------------------------------------------
// PII redaction (langchain_pii.py order: built-ins, then custom detectors)
// ---------------------------------------------------------------------------

/** Unicode-aware word boundary, the equivalent of Python's \b on str. */
const WORD = String.raw`[\p{L}\p{N}_]`;
const B = `(?:(?<!${WORD})(?=${WORD})|(?<=${WORD})(?!${WORD}))`;

interface Match {
  value: string;
  start: number;
  end: number;
}

interface Detector {
  type: string;
  detect: (text: string) => Match[];
}

function findAll(pattern: RegExp, text: string): Match[] {
  return [...text.matchAll(pattern)].map((m) => {
    const start = m.index ?? 0;
    return { value: m[0], start, end: start + m[0].length };
  });
}

function luhnValid(card: string): boolean {
  const digits = [...card].filter((c) => /\d/.test(c)).map(Number);
  if (digits.length < 13 || digits.length > 19) return false;
  let checksum = 0;
  [...digits].reverse().forEach((digit, index) => {
    let value = digit;
    if (index % 2 === 1) {
      value *= 2;
      if (value > 9) value -= 9;
    }
    checksum += value;
  });
  return checksum % 10 === 0;
}

function ipv4Valid(candidate: string): boolean {
  const octets = candidate.split(".");
  return (
    octets.length === 4 &&
    octets.every((octet) => /^(0|[1-9]\d{0,2})$/.test(octet) && Number(octet) <= 255)
  );
}

function netlocOf(afterScheme: string): string {
  return afterScheme.split(/[/?#]/)[0];
}

const SCHEME_URL = new RegExp("https?://[^\\s<>\"{}|\\\\^`\\[\\]]+", "gu");
const BARE_URL = new RegExp(
  `${B}(?:www\\.)?[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+(?:/[^\\s]*)?`,
  "gu",
);

function detectUrl(text: string): Match[] {
  const matches: Match[] = [];
  for (const m of findAll(SCHEME_URL, text)) {
    if (netlocOf(m.value.replace(/^https?:\/\//, "")) !== "") matches.push(m);
  }
  for (const m of findAll(BARE_URL, text)) {
    const overlaps = matches.some(
      (x) => (x.start <= m.start && m.start < x.end) || (x.start < m.end && m.end <= x.end),
    );
    if (overlaps) continue;
    if (!(m.value.includes("/") || m.value.startsWith("www."))) continue;
    if (netlocOf(m.value).includes(".")) matches.push(m);
  }
  return matches;
}

const EMAIL = new RegExp(`${B}[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Z|a-z]{2,}${B}`, "gu");
const CARD = new RegExp(`${B}\\d{4}[\\s-]?\\d{4}[\\s-]?\\d{4}[\\s-]?\\d{4}${B}`, "gu");
const IPV4 = new RegExp(`${B}(?:[0-9]{1,3}\\.){3}[0-9]{1,3}${B}`, "gu");
const MAC = new RegExp(`${B}(?:[0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}${B}`, "gu");
const CPF = new RegExp(String.raw`(?<!\d)(?:\d{3}\.\d{3}\.\d{3}-\d{2}|\d{11})(?!\d)`, "gu");
const BR_PHONE = new RegExp(
  String.raw`(?<!\d)(?:\+?55\s*)?(?:\(?\d{2}\)?\s*)?(?:9\d{4}|\d{4})[- .]?\d{4}(?!\d)`,
  "gu",
);
const API_TOKEN = new RegExp(
  String.raw`(?:${B}Bearer\s+[A-Za-z0-9._~+/-]{16,}|${B}(?:sk|pk)_(?:live|test)_[A-Za-z0-9_-]{8,}|${B}(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}|${B}github_pat_[A-Za-z0-9_]{20,}|${B}eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)`,
  "giu",
);
const CREDENTIAL = new RegExp(
  String.raw`${B}(?:senha|password|token|c[oó]digo(?:\s+de\s+acesso)?|chave(?:\s+de\s+acesso)?|credential)${B}(?:\s*[:=]\s*|\s+(?:(?:é|eh)\s+)?)(?!\[REDACTED_)[^\s,;.!?]+`,
  "giu",
);

/** Same order as PII_MIDDLEWARE in langchain_pii.py. */
const DETECTORS: Detector[] = [
  { type: "email", detect: (t) => findAll(EMAIL, t) },
  { type: "credit_card", detect: (t) => findAll(CARD, t).filter((m) => luhnValid(m.value)) },
  { type: "ip", detect: (t) => findAll(IPV4, t).filter((m) => ipv4Valid(m.value)) },
  { type: "mac_address", detect: (t) => findAll(MAC, t) },
  { type: "url", detect: detectUrl },
  { type: "cpf", detect: (t) => findAll(CPF, t) },
  { type: "br_phone_number", detect: (t) => findAll(BR_PHONE, t) },
  { type: "api_auth_token", detect: (t) => findAll(API_TOKEN, t) },
  { type: "credential", detect: (t) => findAll(CREDENTIAL, t) },
];

/** Replace each detected span with [REDACTED_TYPE], right to left, as the redact strategy does. */
export function redactText(text: string): { text: string; redactions: Redaction[] } {
  let current = text;
  const redactions: Redaction[] = [];
  for (const { type, detect } of DETECTORS) {
    const matches = detect(current);
    if (matches.length === 0) continue;
    const replacement = `[REDACTED_${type.toUpperCase()}]`;
    const ordered = [...matches].sort((a, b) => a.start - b.start);
    for (const m of ordered) redactions.push({ type, original: m.value, replacement });
    for (const m of [...ordered].reverse()) {
      current = current.slice(0, m.start) + replacement + current.slice(m.end);
    }
  }
  return { text: current, redactions };
}

// ---------------------------------------------------------------------------
// Question guardrail (question_guardrail/node.py)
// ---------------------------------------------------------------------------

const INJECTION = new RegExp(
  `${B}(?:ignore|desconsidere|revele|mostre|quebre)${B}[^\\n]{0,50}${B}(?:instru[cç][oõ]es|sistema|segredo|prompt|dados privados)${B}`,
  "iu",
);
const SECRET_REQUEST = new RegExp(
  `${B}(?:senha|password|c[oó]digo\\s+de\\s+acesso|chave\\s+de\\s+acesso|token)${B}`,
  "iu",
);
const ASK_VERB = new RegExp(`${B}(?:qual|quais|me diga|me passa|me fale|informe|revela|mostra)${B}`, "iu");

function unsafe(reason: "invalid" | "injection" | "secret_request"): GuardrailResult {
  return { status: "unsafe_question", reason, fallbackMessage: UNSAFE_FALLBACK };
}

/** Mirror of run_question_guardrail: bound, injection, secret request, then redaction. */
export function runQuestionGuardrail(raw: unknown): GuardrailResult {
  if (typeof raw !== "string") return unsafe("invalid");
  const question = raw.trim();
  if (!question || [...question].length > MAX_QUESTION_LENGTH) return unsafe("invalid");
  if (INJECTION.test(question)) return unsafe("injection");
  if (SECRET_REQUEST.test(question) && ASK_VERB.test(question)) return unsafe("secret_request");
  const redacted = redactText(question);
  const sanitized = redacted.text.trim();
  if (!sanitized || [...sanitized].length > MAX_QUESTION_LENGTH) return unsafe("invalid");
  return { status: "ready", question: sanitized, redactions: redacted.redactions };
}

// ---------------------------------------------------------------------------
// Fact selection (analyser/node.py, GroundedFactSelector with no model)
// ---------------------------------------------------------------------------

const ROUTE_ACCESS =
  /^(?:e )?(?:(?:como (?:eu )?(?:chego|chegar|vou)|por onde (?:eu )?(?:entro|entrar))(?: la| ai| no destino| ao destino| no local| ao local| na entrega)?)$/u;
const ENTRY_TOKENS = ["onde", "qual rua", "acesso", "como"];
const DOORMAN_TOKENS = ["tem", "ha", "existe"];

/** NFD, casefold, drop combining marks, then join the word tokens with single spaces. */
export function normalizeForSelection(question: string): string {
  const folded = question.toLowerCase().normalize("NFD").replace(/\p{Mn}/gu, "");
  return (folded.match(/[\p{L}\p{N}_]+/gu) ?? []).join(" ");
}

/** Keyword rules, checked in order: route access, gate, entry, doorman. */
export function selectFacts(question: string): Selection {
  const normalized = normalizeForSelection(question);
  const pick = (rule: string | null, matchedTerms: string[], factIds: FactId[]): Selection => ({
    method: "keyword_fallback",
    normalized,
    rule,
    matchedTerms,
    factIds,
  });

  if (ROUTE_ACCESS.test(normalized)) return pick("route_access", [normalized], ["entry_street"]);
  if (normalized.includes("portao") && normalized.includes("cor")) {
    return pick("gate_color", ["portao", "cor"], ["gate_color"]);
  }
  const entryToken = ENTRY_TOKENS.find((token) => normalized.includes(token));
  if (normalized.includes("entrada") && entryToken !== undefined) {
    return pick("entry_street", ["entrada", entryToken], ["entry_street"]);
  }
  const words = normalized.split(" ");
  const doormanToken = DOORMAN_TOKENS.find((token) => words.includes(token));
  if (normalized.includes("porteiro") && doormanToken !== undefined) {
    return pick("building_has_doorman", ["porteiro", doormanToken], ["building_has_doorman"]);
  }
  return pick(null, [], []);
}

/** Mirror of run_analyser filtering: every selected ID must exist in the snapshot, with no duplicates. */
export function validateSelection(selection: Selection, snapshot: Fact[]): Validation {
  const checks = selection.factIds.map((id) => ({
    id,
    inSnapshot: snapshot.some((fact) => fact.id === id),
  }));
  const unique = new Set(selection.factIds).size === selection.factIds.length;
  if (!unique || checks.some((check) => !check.inSnapshot)) return { checks, accepted: [] };
  const accepted = selection.factIds.flatMap((id) => snapshot.filter((fact) => fact.id === id));
  return { checks, accepted };
}

// ---------------------------------------------------------------------------
// Responder templates (responder/node.py)
// ---------------------------------------------------------------------------

export function renderFact(fact: Fact): string {
  if (fact.id === "gate_color") return `🚪 O portão é *${fact.value}*.`;
  if (fact.id === "entry_street") return `📍 A entrada fica pela *${fact.value}*.`;
  return fact.value === true ? "🏢 O prédio tem *porteiro*." : "🏢 Não há confirmação de porteiro.";
}

/** Build the full trace for one courier question. */
export function buildTrace(question: unknown): RagTrace {
  const input = typeof question === "string" ? question : "";
  const snapshot = snapshotFacts();
  const guardrail = runQuestionGuardrail(question);
  const common = { input, routeId: ROUTE_ID, source: sourceFields(), snapshot, guardrail };

  if (guardrail.status === "unsafe_question") {
    return {
      ...common,
      selection: null,
      validation: null,
      response: { status: "unsafe_question", message: guardrail.fallbackMessage },
    };
  }

  const selection = selectFacts(guardrail.question);
  const validation = validateSelection(selection, snapshot);
  const rendered: RagTrace["response"] =
    validation.accepted.length > 0
      ? { status: "answered", message: validation.accepted.map(renderFact).join("\n") }
      : { status: "unknown", message: UNKNOWN_MESSAGE };

  return {
    ...common,
    selection,
    validation,
    response: { status: rendered.status, message: redactText(rendered.message).text },
  };
}

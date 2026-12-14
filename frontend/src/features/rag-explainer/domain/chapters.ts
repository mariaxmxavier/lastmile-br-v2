/**
 * Chapter timing and pt-BR narration derived from a RagTrace. Pure module.
 * Timing rule (design.md): about 15 characters per second, at least 4 seconds;
 * skipped chapters last 2.5 seconds.
 */

import type { Chapter, ChapterId, Fact, FactId, GuardrailResult, RagTrace, Selection, Validation } from "./types";

export const CHAPTER_TITLES: Record<ChapterId, string> = {
  pergunta: "Pergunta",
  guardrail: "Guardrail",
  evidencias: "Banco de evidências",
  selecao: "Seleção",
  validacao: "Validação",
  resposta: "Resposta",
};

const CHARS_PER_SECOND = 15;
const MIN_NARRATION_SECONDS = 4;
const SKIPPED_SECONDS = 2.5;

const FACT_LABEL: Record<FactId, string> = {
  gate_color: "a cor do portão",
  entry_street: "a entrada",
  building_has_doorman: "o porteiro",
};

const REDACTION_LABEL: Record<string, string> = {
  email: "um e-mail",
  url: "um link",
  credit_card: "um cartão",
  ip: "um endereço IP",
  mac_address: "um endereço MAC",
  cpf: "um CPF",
  br_phone_number: "um telefone",
  api_auth_token: "um token de acesso",
  credential: "uma credencial",
};

/** Join Portuguese list items: "a", "a e b", "a, b e c". */
function joinPt(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} e ${items[items.length - 1]}`;
}

function factPhrase(fact: Fact): string {
  if (fact.id === "gate_color") return `o portão é ${fact.value}`;
  if (fact.id === "entry_street") return `a entrada fica pela ${fact.value}`;
  return fact.value === true ? "o prédio tem porteiro" : "não há porteiro confirmado";
}

function narratePergunta(input: string): string {
  const text = input.trim();
  return text ? `A pergunta chegou como: "${text}".` : "A pergunta chegou vazia, então o guardrail vai recusá-la.";
}

function narrateGuardrail(guardrail: GuardrailResult): string {
  if (guardrail.status === "unsafe_question") {
    if (guardrail.reason === "injection") {
      return "O guardrail bloqueou uma tentativa de mudar as instruções do sistema, e nenhum modelo recebeu a pergunta.";
    }
    if (guardrail.reason === "secret_request") {
      return "O guardrail bloqueou um pedido de senha ou credencial, e nenhum modelo recebeu a pergunta.";
    }
    return "O guardrail recusou a pergunta porque ela está vazia, não é texto ou passa de 2000 caracteres.";
  }
  if (guardrail.redactions.length === 0) {
    return "O guardrail não encontrou dado pessoal e liberou a pergunta para a análise.";
  }
  const labels = [...new Set(guardrail.redactions.map((r) => r.type))].map(
    (type) => REDACTION_LABEL[type] ?? "um dado pessoal",
  );
  return `O guardrail removeu ${joinPt(labels)} antes de qualquer modelo ver a pergunta.`;
}

function narrateEvidence(trace: RagTrace): string {
  const count = trace.snapshot.length;
  const unit = count === 1 ? "fato" : "fatos";
  const dropped = trace.source.filter((field) => !field.kept).map((field) => field.reason);
  const kept = `O banco de evidências liberou ${count} ${unit}: ${joinPt(trace.snapshot.map(factPhrase))}.`;
  return dropped.length > 0 ? `${kept} Ficou de fora: ${joinPt(dropped)}.` : kept;
}

function narrateSelection(selection: Selection | null): string {
  if (selection === null) {
    return "Seleção pulada: a pergunta foi recusada antes de chegar aos fatos.";
  }
  if (selection.factIds.length === 0) {
    return "Nenhuma regra de palavras-chave combinou com a pergunta, então nenhum fato foi escolhido.";
  }
  const terms = joinPt(selection.matchedTerms.map((term) => `"${term}"`));
  const chosen = joinPt(selection.factIds.map((id) => FACT_LABEL[id]));
  return `A seleção por palavras-chave achou ${terms} e escolheu ${chosen}.`;
}

function narrateValidation(validation: Validation | null): string {
  if (validation === null) {
    return "Validação pulada: nada foi selecionado para conferir.";
  }
  if (validation.accepted.length === 0) {
    return "A validação não aceitou nenhum fato, então a resposta será desconhecida.";
  }
  const checked = validation.checks.length;
  const unit = checked === 1 ? "fato" : "fatos";
  return `A validação conferiu ${checked} ${unit} no banco e aceitou ${joinPt(validation.accepted.map(factPhrase))}.`;
}

function narrateResponse(message: string): string {
  const plain = message
    .replace(/\p{Extended_Pictographic}|️/gu, "")
    .replace(/\*/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return `A resposta enviada ao entregador: "${plain}".`;
}

/** Build the six timed chapters for a trace. Frames are contiguous: each `from` is the previous chapter's end. */
export function buildChapters(trace: RagTrace, fps = 30): Chapter[] {
  const refused = trace.guardrail.status === "unsafe_question";
  const drafts: { id: ChapterId; narration: string; skipped: boolean }[] = [
    { id: "pergunta", narration: narratePergunta(trace.input), skipped: false },
    { id: "guardrail", narration: narrateGuardrail(trace.guardrail), skipped: false },
    { id: "evidencias", narration: narrateEvidence(trace), skipped: false },
    { id: "selecao", narration: narrateSelection(trace.selection), skipped: refused },
    { id: "validacao", narration: narrateValidation(trace.validation), skipped: refused },
    { id: "resposta", narration: narrateResponse(trace.response.message), skipped: false },
  ];

  let from = 0;
  return drafts.map((draft, index) => {
    const seconds = draft.skipped
      ? SKIPPED_SECONDS
      : Math.max(MIN_NARRATION_SECONDS, draft.narration.length / CHARS_PER_SECOND);
    const durationInFrames = Math.ceil(seconds * fps);
    const chapter: Chapter = {
      id: draft.id,
      index,
      title: CHAPTER_TITLES[draft.id],
      from,
      durationInFrames,
      narration: draft.narration,
      skipped: draft.skipped,
    };
    from += durationInFrames;
    return chapter;
  });
}

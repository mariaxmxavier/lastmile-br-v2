import { ApiError, api } from "../../../api/client";
import type { RagTrace } from "../domain/types";

export type LiveCheckResult =
  | { kind: "match"; message: string }
  | { kind: "difference"; client: string; api: string }
  | { kind: "unavailable"; reason: string };

/**
 * Asks the real route assistant the same question, through the API client, so the requests appear in the dataflow
 * panel. Needs an active route. Never throws: every failure becomes an `unavailable` result with its reason.
 */
export async function checkAgainstApi(trace: RagTrace): Promise<LiveCheckResult> {
  try {
    const route = await api.getCurrentRoute();
    if (!route) return { kind: "unavailable", reason: "É preciso uma rota ativa para conferir na API. Aceite uma rota e tente de novo." };

    const briefing = await api.startRouteAssistantBriefing(route.id);
    const answer = await api.askRouteAssistantQuestion(route.id, {
      conversationId: briefing.conversationId,
      question: trace.input,
    });
    return answer.message === trace.response.message
      ? { kind: "match", message: answer.message }
      : { kind: "difference", client: trace.response.message, api: answer.message };
  } catch (error) {
    if (error instanceof ApiError) {
      return { kind: "unavailable", reason: `A API recusou a conferência (${error.code}). ${error.message}`.trim() };
    }
    return { kind: "unavailable", reason: "Não foi possível falar com a API. Confira se a API simulada está em execução." };
  }
}

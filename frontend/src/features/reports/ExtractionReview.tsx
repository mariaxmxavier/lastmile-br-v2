"use client";

import { useState } from "react";
import { ApiV2Error, reviewDraft } from "../../api/v2/client";
import type { DraftReviewResult, ExtractionDraft, ExtractionField } from "../../api/v2/types";
import styles from "./reports.module.css";
import {
  EXTRACTION_FIELD_OPTIONS,
  MODE_BADGE,
  UNKNOWN_LABEL,
  buildCorrections,
  type ExtractionDraftView,
  fallbackReasonText,
  changedFields,
  initialEdits,
  type DraftEdits,
} from "./reportModel";

interface ExtractionReviewProps {
  draft: ExtractionDraft;
  onReviewed: (result: DraftReviewResult) => void;
}

/** Mode badge: tells the reviewer whether the draft came from the live model, a fixture, or manual entry. */
export function ModeBadge({ mode }: { mode: ExtractionDraft["mode"] }) {
  const badge = MODE_BADGE[mode];
  return (
    <span className={styles.modeBadge} data-mode={mode} title={badge.hint}>
      Modo: {badge.label}
    </span>
  );
}

/** Editable AI draft. Nothing is published until a person accepts, corrects, or rejects it. */
export function ExtractionReview({ draft, onReviewed }: ExtractionReviewProps) {
  const [edits, setEdits] = useState<DraftEdits>(() => initialEdits(draft));
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<ExtractionField, string>>>({});
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<DraftReviewResult | null>(null);

  const alreadyReviewed = draft.review.status !== "pending" || result !== null;
  const dirty = changedFields(draft, edits).length > 0;
  const evidenceById = new Map(draft.evidence.map((span) => [span.evidence_id, span]));

  async function run(action: "accept" | "correct" | "reject") {
    if (pending || alreadyReviewed) return;
    setError(null);
    let body;
    if (action === "correct") {
      const built = buildCorrections(draft, edits);
      if (!built.ok) {
        setFieldErrors(built.errors);
        return;
      }
      body = { action, corrected_fields: built.corrected };
    } else {
      body = { action };
    }
    setFieldErrors({});
    setPending(true);
    try {
      const reviewed = await reviewDraft(draft.draft_id, body);
      setResult(reviewed);
      onReviewed(reviewed);
    } catch (caught) {
      setError(caught instanceof ApiV2Error ? caught.message : "Não foi possível registrar a revisão. Tente de novo.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section className={styles.draft} aria-labelledby="draft-title">
      <header className={styles.draftHeader}>
        <h3 id="draft-title" className={styles.sectionTitle}>
          Rascunho extraído com IA
        </h3>
        <ModeBadge mode={draft.mode} />
      </header>

      <p className={styles.hint}>
        Modelo: {draft.model_config.model ?? UNKNOWN_LABEL}
        {draft.model_config.prompt_version ? ` · prompt ${draft.model_config.prompt_version}` : ""}. Revise cada campo antes de
        publicar.
      </p>

      {draft.mode === "manual_fallback" ? (
        <p className={styles.notice} role="status">
          {fallbackReasonText((draft as ExtractionDraftView).fallback_reason)} Preencha os campos manualmente.
        </p>
      ) : null}

      <ul className={styles.fieldList}>
        {EXTRACTION_FIELD_OPTIONS.map((option) => {
          const candidate = draft.candidate_fields.find((item) => item.field === option.field);
          const unknown = draft.unknowns.find((item) => item.field === option.field);
          const evidence = (candidate?.evidence_refs ?? [])
            .map((ref) => evidenceById.get(ref))
            .filter((span): span is NonNullable<typeof span> => Boolean(span));
          const inputId = `draft-${draft.draft_id}-${option.field}`;
          return (
            <li key={option.field} className={styles.fieldItem} data-field={option.field}>
              <label htmlFor={inputId} className={styles.label}>
                {option.label}
                {candidate ? <span className={styles.suggested}> sugerido · relato</span> : null}
              </label>
              <input
                id={inputId}
                className={styles.input}
                type="text"
                inputMode={option.type === "integer" ? "numeric" : "text"}
                value={edits[option.field]}
                placeholder={UNKNOWN_LABEL}
                disabled={alreadyReviewed}
                onChange={(event) => setEdits((current) => ({ ...current, [option.field]: event.target.value }))}
              />
              {!candidate && unknown ? (
                <p className={styles.hint}>
                  {UNKNOWN_LABEL}: {unknown.reason}
                </p>
              ) : null}
              {!candidate && !unknown ? <p className={styles.hint}>{UNKNOWN_LABEL}</p> : null}
              {evidence.map((span) => (
                <p key={span.evidence_id} className={styles.evidence}>
                  Evidência: “{span.quote}” ({span.start}–{span.end})
                </p>
              ))}
              {fieldErrors[option.field] ? (
                <p className={styles.error} role="alert">
                  {fieldErrors[option.field]}
                </p>
              ) : null}
            </li>
          );
        })}
      </ul>

      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}

      {alreadyReviewed ? (
        <p className={styles.notice} role="status">
          Rascunho revisado: {(result?.review_status ?? draft.review.decision) ?? "pendente"}.
          {result?.published ? " Relato publicado na orientação." : " O relato continua pendente."}
        </p>
      ) : (
        <div className={styles.actions}>
          <button type="button" className={styles.primary} disabled={pending || dirty} onClick={() => run("accept")}>
            Aceitar
          </button>
          {dirty ? <p className={styles.hint}>Campos alterados: use “Corrigir e publicar”.</p> : null}
          <button type="button" className={styles.outline} disabled={pending || !dirty} onClick={() => run("correct")}>
            Corrigir e publicar
          </button>
          <button type="button" className={styles.outline} disabled={pending} onClick={() => run("reject")}>
            Rejeitar
          </button>
        </div>
      )}
    </section>
  );
}



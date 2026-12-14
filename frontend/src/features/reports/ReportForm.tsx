"use client";

import { useState, type FormEvent } from "react";
import { ApiV2Error, submitReport } from "../../api/v2/client";
import type { Report, ReportKind } from "../../api/v2/types";
import styles from "./reports.module.css";
import { REPORT_KIND_OPTIONS, REPORT_TEXT_MAX, normalizeReportText, normalizeSourceDate } from "./reportModel";

interface ReportFormProps {
  destinationId: string;
  courierId?: string | null;
  deliveryId?: string | null;
  onSubmitted: (report: Report) => void;
}

/** Manual report about an entrance, waiting, incident or payment. Also the path when extraction is unavailable. */
export function ReportForm({ destinationId, courierId = null, deliveryId = null, onSubmitted }: ReportFormProps) {
  const [kind, setKind] = useState<ReportKind>("entrance");
  const [text, setText] = useState("");
  const [sourceDate, setSourceDate] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const normalized = normalizeReportText(text);
    if (!normalized.ok) {
      setError(normalized.message);
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const report = await submitReport({
        destination_id: destinationId,
        courier_id: courierId,
        delivery_id: deliveryId,
        kind,
        text: normalized.text,
        source_date: normalizeSourceDate(sourceDate),
        confirm,
      });
      setText("");
      setSourceDate("");
      setConfirm(false);
      onSubmitted(report);
    } catch (caught) {
      setError(caught instanceof ApiV2Error ? caught.message : "Não foi possível salvar o relato. Tente de novo.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className={styles.form} onSubmit={onSubmit} aria-label="Novo relato do destino">
      <fieldset className={styles.fieldset}>
        <legend className={styles.legend}>Tipo de relato</legend>
        <div className={styles.kindGroup}>
          {REPORT_KIND_OPTIONS.map((option) => (
            <label key={option.kind} className={styles.kindOption} data-checked={kind === option.kind}>
              <input
                type="radio"
                name="report-kind"
                value={option.kind}
                checked={kind === option.kind}
                onChange={() => setKind(option.kind)}
              />
              {option.label}
            </label>
          ))}
        </div>
      </fieldset>

      <label className={styles.field}>
        <span className={styles.label}>Relato</span>
        <textarea
          className={styles.textarea}
          value={text}
          maxLength={REPORT_TEXT_MAX}
          rows={4}
          onChange={(event) => setText(event.target.value)}
          placeholder="Ex.: a entrada fica no portão azul"
        />
        <span className={styles.hint}>
          {text.length}/{REPORT_TEXT_MAX}. Não escreva telefone, e-mail, CPF ou códigos de acesso.
        </span>
      </label>

      <label className={styles.field}>
        <span className={styles.label}>Data do relato (opcional)</span>
        <input
          className={styles.input}
          type="date"
          value={sourceDate}
          onChange={(event) => setSourceDate(event.target.value)}
        />
      </label>

      <label className={styles.checkbox}>
        <input type="checkbox" checked={confirm} onChange={(event) => setConfirm(event.target.checked)} />
        Confirmo que o relato está correto e pode aparecer na orientação
      </label>

      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}

      <button type="submit" className={styles.primary} disabled={saving}>
        {saving ? "Salvando…" : "Salvar relato"}
      </button>
    </form>
  );
}

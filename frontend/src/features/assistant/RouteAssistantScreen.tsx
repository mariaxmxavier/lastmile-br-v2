"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  ApiV2Error,
  correctReport,
  createExtraction,
  getDestinationGuidance,
  getScenario,
  listDestinations,
} from "../../api/v2/client";
import type { DestinationGuidance, DestinationSummary, ExtractionDraft, Report, ScenarioState } from "../../api/v2/types";
import { ExtractionReview } from "../reports/ExtractionReview";
import { ReportForm } from "../reports/ReportForm";
import { listPendingReports } from "../reports/pendingApi";
import {
  REPORT_KIND_OPTIONS,
  REPORT_TEXT_MAX,
  kindLabel,
  normalizeReportText,
  normalizeSourceDate,
} from "../reports/reportModel";
import { DestinationGuidancePanel } from "./DestinationGuidancePanel";
import styles from "./RouteAssistant.module.css";
import { formatSourceDate } from "./routeAssistantModel";

type ExtractionState =
  | { state: "idle" }
  | { state: "loading" }
  | { state: "ready"; draft: ExtractionDraft }
  | { state: "unavailable"; message: string };

interface RouteAssistantScreenProps {
  /** Destination to open first, from the `destino` query parameter. Falls back to the first destination. */
  initialDestinationId?: string | null;
}

/**
 * Route assistant, adapted from the V1 screen. Shows reviewed destination guidance and lets the courier
 * report and review AI drafts. Open-ended chat is not part of the MVP. Hidden when the active scenario
 * disables collaborative reports (S01).
 */
export function RouteAssistantScreen({ initialDestinationId = null }: RouteAssistantScreenProps) {
  const [scenario, setScenario] = useState<ScenarioState | null>(null);
  const [scenarioFailed, setScenarioFailed] = useState(false);
  const [destinations, setDestinations] = useState<DestinationSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(initialDestinationId);
  const [guidance, setGuidance] = useState<DestinationGuidance | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [submitted, setSubmitted] = useState<Report | null>(null);
  const [extraction, setExtraction] = useState<ExtractionState>({ state: "idle" });
  const [notice, setNotice] = useState<string | null>(null);
  const [pendingReports, setPendingReports] = useState<Report[]>([]);
  const [pendingError, setPendingError] = useState<string | null>(null);

  const enabled = scenario?.features.collaborative_reports === true;
  const assisted = scenario?.features.assisted_extraction === true;

  useEffect(() => {
    let cancelled = false;
    getScenario()
      .then((state) => {
        if (!cancelled) setScenario(state);
      })
      .catch(() => {
        if (!cancelled) setScenarioFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    listDestinations()
      .then((list) => {
        if (cancelled) return;
        setDestinations(list.destinations);
        setSelectedId((current) => {
          const known = list.destinations.some((item) => item.destination_id === current);
          return known ? current : list.destinations[0]?.destination_id ?? null;
        });
      })
      .catch(() => {
        if (!cancelled) setLoadError("Não foi possível carregar os destinos.");
      });
    return () => {
      cancelled = true;
    };
  }, [enabled]);

  useEffect(() => {
    if (!enabled || !selectedId) return;
    let cancelled = false;
    getDestinationGuidance(selectedId)
      .then((result) => {
        if (!cancelled) setGuidance(result);
      })
      .catch((caught: unknown) => {
        if (!cancelled) setLoadError(caught instanceof ApiV2Error ? caught.message : "Não foi possível carregar a orientação.");
      });
    return () => {
      cancelled = true;
    };
  }, [enabled, selectedId, refreshKey]);

  // Pending queue: reloads on destination change and after every review or save, without a page reload.
  useEffect(() => {
    if (!enabled || !selectedId) return;
    let cancelled = false;
    listPendingReports(selectedId)
      .then((list) => {
        if (!cancelled) {
          setPendingReports(list);
          setPendingError(null);
        }
      })
      .catch(() => {
        if (!cancelled) setPendingError("Não foi possível carregar os relatos pendentes.");
      });
    return () => {
      cancelled = true;
    };
  }, [enabled, selectedId, refreshKey]);

  function chooseDestination(destinationId: string) {
    setSelectedId(destinationId);
    setGuidance(null);
    setPendingReports([]);
    setSubmitted(null);
    setExtraction({ state: "idle" });
    setNotice(null);
    setLoadError(null);
  }

  function onReportSaved(report: Report) {
    setSubmitted(report);
    setExtraction({ state: "idle" });
    setNotice("Relato salvo.");
    setRefreshKey((key) => key + 1);
  }

  function reviewPending(report: Report) {
    setSubmitted(report);
    setExtraction({ state: "idle" });
    setNotice(null);
  }

  async function extract(report: Report) {
    setExtraction({ state: "loading" });
    try {
      const draft = await createExtraction(report.report_id);
      setExtraction({ state: "ready", draft });
    } catch {
      setExtraction({
        state: "unavailable",
        message: "Não foi possível extrair com IA agora. Conclua o relato manualmente.",
      });
    }
  }

  if (scenarioFailed) {
    return (
      <div className={styles.screen}>
        <p className={styles.notice} role="alert">
          Não foi possível carregar o cenário da demonstração.
        </p>
      </div>
    );
  }
  // Hidden in S01: the screen does not render when collaborative reports are disabled.
  if (!scenario || !enabled) return null;

  const selectedDestination = destinations.find((item) => item.destination_id === selectedId) ?? null;

  return (
    <div className={styles.screen}>
      <header className={styles.header}>
        <h1 className={styles.title}>Orientação da rota</h1>
        <p className={styles.subtitle}>Relatos confirmados sobre destinos desta rota simulada</p>
      </header>

      {destinations.length > 0 ? (
        <label className={styles.field}>
          <span className={styles.label}>Destino</span>
          <select
            className={styles.select}
            value={selectedId ?? ""}
            onChange={(event) => chooseDestination(event.target.value)}
          >
            {destinations.map((item) => (
              <option key={item.destination_id} value={item.destination_id}>
                {item.destination_id}
              </option>
            ))}
          </select>
        </label>
      ) : null}

      {loadError ? (
        <p className={styles.notice} role="alert">
          {loadError}
        </p>
      ) : null}

      {guidance ? <DestinationGuidancePanel guidance={guidance} /> : null}

      {selectedDestination && selectedId ? (
        <section className={styles.panel} aria-labelledby="report-title">
          <h2 id="report-title" className={styles.sectionTitle}>
            Relatar neste destino
          </h2>
          <ReportForm destinationId={selectedId} onSubmitted={onReportSaved} />
        </section>
      ) : null}

      <section className={styles.panel} aria-labelledby="pending-title">
        <h2 id="pending-title" className={styles.sectionTitle}>
          Relatos pendentes
        </h2>
        {pendingError ? (
          <p className={styles.notice} role="alert">
            {pendingError}
          </p>
        ) : null}
        {pendingReports.length === 0 && !pendingError ? (
          <p className={styles.hint}>Nenhum relato pendente neste destino.</p>
        ) : (
          <ul className={styles.pendingList}>
            {pendingReports.map((report) => (
              <li key={report.report_id} className={styles.pendingItem} data-report-id={report.report_id}>
                <p className={styles.meta}>
                  {kindLabel(report.kind)} · {formatSourceDate(report.source_date)} · {report.report_id}
                </p>
                <p>{report.text}</p>
                <button type="button" className={styles.outline} onClick={() => reviewPending(report)}>
                  Revisar relato
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {notice ? (
        <p className={styles.notice} role="status">
          {notice}
        </p>
      ) : null}

      {submitted ? (
        <section className={styles.panel} aria-label="Relato em revisão">
          <p className={styles.meta}>
            {kindLabel(submitted.kind)} · {formatSourceDate(submitted.source_date)} · revisão: {submitted.review.status}
          </p>
          {submitted.review.status === "pending" ? (
            <p className={styles.hint}>Relato pendente: só aparece na orientação depois de confirmado.</p>
          ) : null}

          {assisted && extraction.state === "idle" ? (
            <button type="button" className={styles.primary} onClick={() => void extract(submitted)}>
              Extrair com IA
            </button>
          ) : null}
          {extraction.state === "loading" ? (
            <p className={styles.hint} role="status">
              Extraindo sugestões…
            </p>
          ) : null}
          {extraction.state === "ready" ? (
            <ExtractionReview
              key={extraction.draft.draft_id}
              draft={extraction.draft}
              onReviewed={(result) => {
                setRefreshKey((key) => key + 1);
                setNotice(result.published ? "Orientação atualizada com o relato revisado." : "Relato continua pendente.");
              }}
            />
          ) : null}
          {extraction.state === "unavailable" ? (
            <ManualCompletion
              key={submitted.report_id}
              report={submitted}
              message={extraction.message}
              onSaved={(updated) => {
                setSubmitted(updated);
                setNotice("Relato atualizado manualmente.");
              }}
            />
          ) : null}
        </section>
      ) : null}
    </div>
  );
}

/** Manual completion used when the model is unavailable: edits the saved report through corrections. */
function ManualCompletion({
  report,
  message,
  onSaved,
}: {
  report: Report;
  message: string;
  onSaved: (updated: Report) => void;
}) {
  const [kind, setKind] = useState(report.kind ?? "entrance");
  const [text, setText] = useState(report.text);
  const [sourceDate, setSourceDate] = useState(report.source_date ?? "");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalized = normalizeReportText(text);
    if (!normalized.ok) {
      setError(normalized.message);
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const updated = await correctReport(report.report_id, {
        text: normalized.text,
        kind,
        source_date: normalizeSourceDate(sourceDate),
      });
      onSaved(updated);
    } catch (caught) {
      setError(caught instanceof ApiV2Error ? caught.message : "Não foi possível salvar a correção.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className={styles.manual} onSubmit={onSubmit} aria-label="Concluir relato manualmente">
      <p className={styles.notice} role="status">
        {message}
      </p>
      <label className={styles.field}>
        <span className={styles.label}>Tipo de relato</span>
        <select className={styles.select} value={kind} onChange={(event) => setKind(event.target.value as typeof kind)}>
          {REPORT_KIND_OPTIONS.map((option) => (
            <option key={option.kind} value={option.kind}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
      <label className={styles.field}>
        <span className={styles.label}>Relato</span>
        <textarea
          className={styles.textarea}
          value={text}
          maxLength={REPORT_TEXT_MAX}
          rows={4}
          onChange={(event) => setText(event.target.value)}
        />
      </label>
      <label className={styles.field}>
        <span className={styles.label}>Data do relato (opcional)</span>
        <input className={styles.input} type="date" value={sourceDate} onChange={(event) => setSourceDate(event.target.value)} />
      </label>
      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}
      <button type="submit" className={styles.primary} disabled={saving}>
        {saving ? "Salvando…" : "Concluir manualmente"}
      </button>
    </form>
  );
}


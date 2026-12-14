import type { DestinationGuidance } from "../../api/v2/types";
import { kindLabel } from "../reports/reportModel";
import styles from "./RouteAssistant.module.css";
import {
  destinationTypeLabel,
  evidenceLabel,
  formatSourceDate,
  provenanceLabel,
  redactionSummary,
} from "./routeAssistantModel";

/** Confirmed guidance for one destination: date, evidence, provenance, and open conflicts. */
export function DestinationGuidancePanel({ guidance }: { guidance: DestinationGuidance }) {
  return (
    <section className={styles.panel} aria-labelledby="guidance-title">
      <header className={styles.panelHeader}>
        <h2 id="guidance-title" className={styles.sectionTitle}>
          Orientação do destino
        </h2>
        <span className={styles.meta}>
          {guidance.destination_id} · {destinationTypeLabel(guidance.destination_type)} · {provenanceLabel(guidance.provenance)}
        </span>
      </header>

      {guidance.guidance.length === 0 ? (
        <p className={styles.empty}>Nenhum relato confirmado para este destino.</p>
      ) : (
        <ul className={styles.list}>
          {guidance.guidance.map((item) => {
            const redactions = redactionSummary(item.redactions);
            return (
              <li key={item.report_id} className={styles.guidanceItem} data-report-id={item.report_id}>
                <p className={styles.guidanceMeta}>
                  <span className={styles.kindTag}>{kindLabel(item.kind)}</span>
                  <span>Data do relato: {formatSourceDate(item.source_date)}</span>
                  <span>{provenanceLabel(item.provenance)}</span>
                </p>
                <p className={styles.guidanceText}>{item.text}</p>
                {item.evidence.length > 0 ? (
                  <p className={styles.evidence}>{item.evidence.map(evidenceLabel).join(" · ")}</p>
                ) : (
                  <p className={styles.evidence}>Sem evidência vinculada</p>
                )}
                {redactions ? <p className={styles.hint}>{redactions}</p> : null}
              </li>
            );
          })}
        </ul>
      )}

      {guidance.conflicts.length > 0 ? (
        <div className={styles.conflicts} role="region" aria-label="Conflitos em aberto">
          {guidance.conflicts.map((conflict) => (
            <p key={conflict.conflict_id} className={styles.conflict} data-conflict-id={conflict.conflict_id}>
              <strong>Conflito em aberto ({kindLabel(conflict.kind)}).</strong> {conflict.summary} Relatos: {conflict.report_ids.join(", ")}.
            </p>
          ))}
        </div>
      ) : null}

      {guidance.unconfirmed_report_count > 0 ? (
        <p className={styles.hint}>
          {guidance.unconfirmed_report_count}{" "}
          {guidance.unconfirmed_report_count === 1 ? "relato aguarda" : "relatos aguardam"} confirmação e não aparece
          {guidance.unconfirmed_report_count === 1 ? "" : "m"} na orientação.
        </p>
      ) : null}
    </section>
  );
}

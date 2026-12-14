"use client";

import { Card } from "../../ui/Card";
import { SimulatedLabel } from "../../ui/SimulatedLabel";
import type { EarningsComparison } from "../../api/v2/types";
import styles from "./EarningsScreen.module.css";
import { Loading, Problem } from "./parts";
import { platformViews, unmeasuredLabels, verificationSummary } from "./model";
import type { Section } from "./useEarnings";

/** Cross-platform comparison: source, period, coverage, declared vs recorded, and derived per-hour values. */
export function ComparisonSection({ section, onRetry }: { section: Section<EarningsComparison>; onRetry: () => void }) {
  if (section.status === "off") return null;
  if (section.status === "loading") return <Loading label="Carregando comparação de ganhos…" />;
  if (section.status === "error") {
    return <Problem title="Não deu pra carregar a comparação." text="Confira sua conexão e tente de novo." onRetry={onRetry} />;
  }
  if (section.status === "incomplete") {
    return (
      <Card>
        <div className={styles.card}>
          <p className={styles.problemTitle}>{section.detail.message}</p>
          <ul className={styles.missing}>
            {section.detail.missing.map((item) => (
              <li key={item.platform}>
                {item.platform}: {item.reason}
              </li>
            ))}
          </ul>
        </div>
      </Card>
    );
  }

  const comparison = section.data;
  return (
    <section className={styles.section} aria-label="Comparação entre plataformas">
      <h2 className={styles.sectionTitle}>Comparação entre plataformas</h2>
      <Card>
        <div className={styles.captionRow}>
          <p className={styles.caption}>
            <span className={styles.problemTitle}>{comparison.comparison_basis.label}</span>
            <br />
            Cálculo: valor total × 60 ÷ tempo trabalhado em minutos. Não é previsão.
          </p>
          <SimulatedLabel />
        </div>
        <p className={styles.meta}>
          Turno: {comparison.time_slot === "day" ? "dia" : comparison.time_slot} · {verificationSummary(comparison)}
        </p>
        <p className={styles.meta}>
          Declarado: valor informado pela plataforma. Registrado: linha de entrega do dataset. Nenhum dos dois é renda
          verificada.
        </p>

        {platformViews(comparison).map((view) => (
          <article className={styles.platform} key={view.id} data-testid="comparison-platform">
            <div className={styles.platformHead}>
              <p className={styles.platformName}>{view.label}</p>
              <div className={styles.pills}>
                <span className={styles.pill}>{view.claim}</span>
                <span className={styles.pill}>{view.provenance}</span>
              </div>
            </div>
            <p className={styles.meta}>{view.source}</p>
            <p className={styles.meta}>{view.coverage}</p>
            <dl className={styles.figures}>
              <div className={styles.figure}>
                <dt>Pagamento total de entregas</dt>
                <dd className={styles.money} data-size="total">
                  {view.total}
                </dd>
              </div>
              <div className={styles.figure}>
                <dt>
                  Por hora <span className={styles.pill}>Calculado</span>
                </dt>
                <dd className={styles.money} data-size="total">
                  {view.perHour}
                </dd>
              </div>
            </dl>
          </article>
        ))}

        <p className={styles.unmeasured}>Não medido: {unmeasuredLabels(comparison.unmeasured).join(", ")}.</p>
        <p className={styles.disclaimer}>{comparison.disclaimer}</p>
      </Card>
    </section>
  );
}

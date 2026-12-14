"use client";

import { useEffect, useState } from "react";
import { Card } from "../../ui/Card";
import styles from "./EarningsScreen.module.css";
import { loadMarketEvidence, type MarketEvidenceResult } from "./marketEvidence";

const PROVENANCE_LABEL: Record<string, string> = {
  real_aggregate: "Agregado real de mercado",
  synthetic: "Sintético",
  self_reported: "Autodeclarado",
  verified: "Verificado",
};

/** Small 'Contexto de mercado' section. Renders nothing while loading or when the endpoint is absent. */
export function MarketContext() {
  const [result, setResult] = useState<MarketEvidenceResult | null>(null);
  useEffect(() => {
    let cancelled = false;
    loadMarketEvidence().then((r) => {
      if (!cancelled) setResult(r);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!result || result.status !== "ready") return null;
  return (
    <section className={styles.section} aria-label="Contexto de mercado">
      <h2 className={styles.sectionTitle}>Contexto de mercado</h2>
      <Card>
        <ul className={styles.rows}>
          {result.items.map((item) => (
            <li className={styles.row} key={item.evidence_id} data-testid="market-evidence">
              <p className={styles.rowLabel}>
                {item.description}:{" "}
                {item.value === null ? "Indisponível" : `${item.value}${item.unit ? ` ${item.unit}` : ""}`}
              </p>
              <p className={styles.meta}>
                Fonte {item.source_id ?? "não informada"} · {item.evidence_id}
                {item.period ? ` · período ${item.period}` : ""}
              </p>
              <p className={styles.meta}>
                Proveniência: {item.provenance ? (PROVENANCE_LABEL[item.provenance] ?? item.provenance) : "não informada"}
                {item.verification_state ? ` · ${item.verification_state}` : ""}
              </p>
              {item.scope ? <p className={styles.meta}>Escopo: {item.scope}</p> : null}
            </li>
          ))}
        </ul>
        <p className={styles.disclaimer}>Referência de mercado, não específica do app e sem uso nos cálculos de ganhos.</p>
      </Card>
    </section>
  );
}

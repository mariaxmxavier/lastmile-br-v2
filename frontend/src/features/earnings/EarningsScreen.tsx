"use client";

import { Card } from "../../ui/Card";
import styles from "./EarningsScreen.module.css";
import { ComparisonSection } from "./ComparisonSection";
import { MarketContext } from "./MarketContext";
import { Problem } from "./parts";
import { RewardsSection, TiersSection } from "./RewardsSection";
import { hasLastMileFeatures, scenarioLabel } from "./model";
import { useEarnings } from "./useEarnings";

/**
 * Ganhos on the V2 API. LastMile parts (comparison, simulated rewards, tiers) follow the scenario's feature
 * flags, so S01 shows none of them. Every figure comes from data/dataset via the API.
 */
export function EarningsScreen() {
  const view = useEarnings();
  const scenario = view.scenario.status === "ready" ? view.scenario.data : null;
  const current = view.rewards.status === "ready" ? view.rewards.data.tier.tier : null;

  return (
    <div className={styles.root}>
      <h1>Ganhos</h1>

      {view.scenario.status === "error" ? (
        <Problem title="Não deu pra carregar seus ganhos." text="Confira sua conexão e tente de novo." onRetry={view.retry} />
      ) : null}

      {scenario ? (
        <div className={styles.scenarioRow}>
          <span className={styles.pill}>{scenarioLabel(scenario)}</span>
          <span className={styles.caption}>Dados sintéticos para teste funcional.</span>
        </div>
      ) : null}

      {scenario && !hasLastMileFeatures(scenario) ? (
        <Card>
          <p className={styles.caption}>Este cenário não inclui comparação de ganhos nem recompensas simuladas.</p>
        </Card>
      ) : null}

      {view.scenario.status === "error" ? null : (
        <>
          <ComparisonSection section={view.comparison} onRetry={view.retry} />
          <RewardsSection section={view.rewards} onRetry={view.retry} />
          <TiersSection section={view.tiers} current={current} onRetry={view.retry} />
          <MarketContext />
        </>
      )}
    </div>
  );
}

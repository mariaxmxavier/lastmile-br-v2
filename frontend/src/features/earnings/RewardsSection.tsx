"use client";

import { Card } from "../../ui/Card";
import { SimulatedLabel } from "../../ui/SimulatedLabel";
import type { RewardTier, RewardTiersResponse, SimulatedRewardDetail } from "../../api/v2/types";
import styles from "./EarningsScreen.module.css";
import { Loading, Problem, TierBadge } from "./parts";
import { TIER_LABEL, deliveryRewardRows, formatMoney, rewardTotals, tierViews } from "./model";
import type { Section } from "./useEarnings";

/**
 * Per-delivery conventional payment, kept apart from the simulated reward. Each reward row shows its
 * rule, tier and delivery so the total can be traced. The two totals are never added together.
 */
export function RewardsSection({ section, onRetry }: { section: Section<SimulatedRewardDetail>; onRetry: () => void }) {
  if (section.status === "off") return null;
  if (section.status === "loading") return <Loading label="Carregando recompensas simuladas…" />;
  if (section.status !== "ready") {
    return <Problem title="Não deu pra carregar as recompensas." text="Confira sua conexão e tente de novo." onRetry={onRetry} />;
  }

  const detail = section.data;
  const totals = rewardTotals(detail);
  const rows = deliveryRewardRows(detail);

  return (
    <section className={styles.section} aria-label="Recompensas simuladas">
      <h2 className={styles.sectionTitle}>Recompensas simuladas</h2>
      <Card>
        <dl className={styles.rewardTotals}>
          <div className={styles.totalItem}>
            <dt>{detail.conventional_delivery_payment.label}</dt>
            <dd className={styles.money} data-size="total">
              {totals.conventional}
            </dd>
            <dd className={styles.meta}>{totals.conventionalCount} entregas · não simulado</dd>
          </div>
          <div className={styles.totalItem}>
            <dt>
              {detail.simulated_reward.label} <SimulatedLabel />
            </dt>
            <dd className={styles.money} data-size="total">
              {totals.simulated}
            </dd>
            <dd className={styles.meta}>
              {totals.eligibleCount} de {totals.conventionalCount} entregas elegíveis
            </dd>
          </div>
        </dl>

        <p className={styles.ruleText}>
          <strong>{detail.rule.label}.</strong> {detail.rule.eligibility}
        </p>
        <p className={styles.meta}>
          Regra {detail.rule.rule_version} · Sem autorização de pagamento · Valores simulados
        </p>

        <div className={styles.tierRow}>
          <span className={styles.meta}>Seu nível</span>
          <TierBadge tier={detail.tier.tier} current />
          <span className={styles.meta}>{formatMoney(detail.tier.amount_per_delivery)} por entrega (simulado)</span>
        </div>
        <p className={styles.meta}>{detail.tier.assignment}</p>
        {detail.tier.position ? (
          <p className={styles.meta} data-testid="tier-position">
            Posição: entregador nº {detail.tier.position.courier_index} · posição {detail.tier.position.cycle_position} de{" "}
            {detail.tier.position.cycle_length} no ciclo (Prata → Ouro → Platina)
          </p>
        ) : null}

        <ul className={styles.rows} aria-label="Entregas">
          {rows.map((row) => (
            <li className={styles.row} key={row.deliveryId} data-testid="reward-delivery">
              <div className={styles.rowHead}>
                <p className={styles.rowLabel}>
                  {row.deliveryId} · {row.destination}
                </p>
                <span className={styles.money}>{row.conventional}</span>
              </div>
              <p className={styles.meta}>
                {row.completed} · pagamento convencional
              </p>
              <div className={styles.rowReward}>
                <span className={styles.rowRewardText}>
                  {row.eligible ? `Recompensa simulada ${row.reward}` : "Sem recompensa simulada"} · Regra {row.ruleVersion}
                </span>
                {row.tier ? <TierBadge tier={row.tier} /> : null}
              </div>
            </li>
          ))}
        </ul>
      </Card>
    </section>
  );
}

/** Tier criteria from the reward_tiers feature. The current tier comes from the reward detail. */
export function TiersSection({
  section,
  current,
  onRetry,
}: {
  section: Section<RewardTiersResponse>;
  current: RewardTier | null;
  onRetry: () => void;
}) {
  if (section.status === "off") return null;
  if (section.status === "loading") return <Loading label="Carregando níveis…" />;
  if (section.status !== "ready") {
    return <Problem title="Não deu pra carregar os níveis." text="Confira sua conexão e tente de novo." onRetry={onRetry} />;
  }

  return (
    <section className={styles.section} aria-label="Níveis de recompensa">
      <h2 className={styles.sectionTitle}>Níveis de recompensa</h2>
      <Card>
        <ul className={styles.tierList}>
          {tierViews(section.data, current).map((view) => (
            <li className={styles.tierItem} key={view.tier} data-testid="tier-criteria">
              <div className={styles.tierRow}>
                <TierBadge tier={view.tier} current={view.current} />
                <span className={styles.meta}>{view.amount}</span>
                {view.current ? <span className={styles.pill}>Nível atual</span> : null}
              </div>
              <p className={styles.meta}>Critério: {view.assignment}</p>
              {view.sourceQuote ? (
                <blockquote className={styles.meta} data-testid="tier-source-quote">
                  “{view.sourceQuote}” <code>{view.sourcePath}</code>
                </blockquote>
              ) : null}
              <p className={styles.meta}>{view.threshold}</p>
            </li>
          ))}
        </ul>
        <p className={styles.disclaimer} data-testid="thresholds-out-of-scope">
          Critério semeado (S05): a atribuição é cíclica por índice do entregador. Limites reais de progressão de
          nível estão fora do escopo; o dataset não os define.
        </p>
        <p className={styles.disclaimer}>
          Níveis {Object.values(TIER_LABEL).join(", ")}. Valores simulados, sem pagamento real.
        </p>
      </Card>
    </section>
  );
}

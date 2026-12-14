"use client";

import type { EarningsComparison, SimulatedRewardDetail } from "../../api/v2";
import { SimulatedLabel } from "../../ui/SimulatedLabel";
import { useScenario } from "../scenario";
import { claimLabel, formatMoneyValue, formatShiftPeriod, formatWorkingTime, unmeasuredLabel } from "./shiftFormat";
import { useShift, type Resource } from "./useShift";
import styles from "./Home.module.css";

/**
 * "Seu turno" card at the top of Início. The conventional shift facts show in every scenario
 * that exposes them; LastMile blocks (comparison, simulated rewards) show only when enabled.
 */
export function ShiftSection() {
  const { status, scenario } = useScenario();
  const shift = useShift();
  const comparisonOn = shift.comparison.status !== "off";
  const rewardsOn = shift.rewards.status !== "off";

  return (
    <section className={styles.shift} aria-labelledby="home-shift">
      <h2 id="home-shift" className={styles.shiftTitle}>
        Seu turno
        {scenario && <span className={styles.shiftScenario}>{scenario.scenario_id}</span>}
      </h2>

      {!shift.scenarioKnown ? (
        <p className={styles.status} role={status === "error" ? "alert" : undefined}>
          {status === "error" ? "Turno indisponível: a API da demonstração não respondeu." : "Carregando turno…"}
        </p>
      ) : (
        <>
          {!comparisonOn && !rewardsOn && (
            <p className={styles.status}>Detalhes do turno indisponíveis neste cenário.</p>
          )}
          {comparisonOn && <ComparisonBlock resource={shift.comparison} />}
          {rewardsOn && <RewardsBlock resource={shift.rewards} />}
        </>
      )}
    </section>
  );
}

function ComparisonBlock({ resource }: { resource: Resource<EarningsComparison> }) {
  if (resource.status === "loading") return <p className={styles.status}>Carregando comparação de ganhos…</p>;
  if (resource.status === "error") {
    return (
      <p className={styles.status} role="alert">
        {resource.message}
      </p>
    );
  }
  if (resource.status === "incomplete") {
    return (
      <div role="alert" className={styles.shiftBlock}>
        <p className={styles.status}>{resource.message}</p>
        <ul className={styles.shiftList}>
          {resource.missing.map((reason) => (
            <li key={reason} className={styles.meta}>
              {reason}
            </li>
          ))}
        </ul>
      </div>
    );
  }
  if (resource.status !== "ready") return null;

  const data = resource.data;
  const ifood = data.platforms.find((platform) => platform.platform === "ifood");
  const period = ifood ? formatShiftPeriod(ifood.coverage.period_start, ifood.coverage.period_end) : null;

  return (
    <div className={styles.shiftBlock}>
      <dl className={styles.shiftFacts}>
        <div>
          <dt>Período</dt>
          <dd>{period ?? "Sem horário registrado"}</dd>
        </div>
        <div>
          <dt>Tempo trabalhado</dt>
          <dd>{ifood ? formatWorkingTime(ifood.coverage.working_time_min) : "—"}</dd>
        </div>
        <div>
          <dt>Entregas</dt>
          <dd>{ifood?.coverage.delivery_count ?? "—"}</dd>
        </div>
      </dl>

      <h3 className={styles.shiftSubtitle}>{data.comparison_basis.label}</h3>
      <ul className={styles.shiftList}>
        {data.platforms.map((platform) => (
          <li key={platform.platform} className={styles.shiftPlatform}>
            <span className={styles.shiftPlatformName}>
              {platform.label}
              <span className={styles.meta}> · {claimLabel(platform.claim_status)}</span>
            </span>
            <span className={styles.shiftPlatformValue}>
              {formatMoneyValue(platform.delivery_payment_total)}
              <span className={styles.meta}> · {formatMoneyValue(platform.per_hour)}/h</span>
            </span>
          </li>
        ))}
      </ul>

      <p className={styles.meta}>{data.disclaimer}</p>
      {data.unmeasured.length > 0 && (
        <p className={styles.meta}>Não medido: {data.unmeasured.map(unmeasuredLabel).join(", ")}.</p>
      )}
    </div>
  );
}

function RewardsBlock({ resource }: { resource: Resource<SimulatedRewardDetail> }) {
  if (resource.status === "loading") return <p className={styles.status}>Carregando recompensa simulada…</p>;
  if (resource.status !== "ready") {
    return (
      <p className={styles.status} role="alert">
        {resource.status === "off" ? "" : resource.message}
      </p>
    );
  }

  const data = resource.data;
  return (
    <div className={styles.shiftBlock}>
      <dl className={styles.shiftFacts}>
        <div>
          <dt>{data.conventional_delivery_payment.label}</dt>
          <dd>{formatMoneyValue(data.totals.conventional_payment)}</dd>
        </div>
        <div>
          <dt>
            {data.simulated_reward.label} <SimulatedLabel />
          </dt>
          <dd>{formatMoneyValue(data.totals.simulated_reward)}</dd>
        </div>
      </dl>
      <p className={styles.meta}>
        {data.tier.label}: {formatMoneyValue(data.tier.amount_per_delivery)} por entrega. {data.rule.eligibility}
      </p>
      <p className={styles.meta}>Recompensa simulada: não é pagamento nem autorização de pagamento.</p>
    </div>
  );
}

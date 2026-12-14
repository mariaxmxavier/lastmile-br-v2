import { Button } from "../../ui/Button";
import { Card } from "../../ui/Card";
import type { RewardTier } from "../../api/v2/types";
import styles from "./EarningsScreen.module.css";
import { TIER_LABEL } from "./model";

/** Tier badge: Prata (grey), Ouro (mustard dot), Platina (mint dot with ink ring). */
export function TierBadge({ tier, current = false }: { tier: RewardTier; current?: boolean }) {
  return (
    <span className={styles.tier} data-tier={tier} data-current={current}>
      <span className={styles.tierDot} aria-hidden="true" />
      {TIER_LABEL[tier]}
    </span>
  );
}

export function Problem({ title, text, onRetry }: { title: string; text?: string; onRetry?: () => void }) {
  return (
    <Card>
      <div className={styles.problem} role="alert">
        <p className={styles.problemTitle}>{title}</p>
        {text ? <p className={styles.problemText}>{text}</p> : null}
        {onRetry ? (
          <Button variant="outline" onClick={onRetry}>
            Tentar de novo
          </Button>
        ) : null}
      </div>
    </Card>
  );
}

export function Loading({ label }: { label: string }) {
  return (
    <Card>
      <p className={styles.caption} aria-busy="true">
        {label}
      </p>
    </Card>
  );
}

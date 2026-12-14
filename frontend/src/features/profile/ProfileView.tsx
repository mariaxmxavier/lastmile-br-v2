import Link from "next/link";
import { formatBRL } from "../../ui/formatMoney";
import { ProgressBar } from "../../ui/ProgressBar";
import { SimulatedLabel } from "../../ui/SimulatedLabel";
import {
  SCORE_MIN_HOURS,
  TIER_LABEL,
  VEHICLE_LABEL,
  formatDayMonth,
  formatUpdatedAt,
  indicatorRows,
  initials,
  type BadgeList,
  type Courier,
  type Loyalty,
} from "./format";
import styles from "./Profile.module.css";

const SCORE_LEVELS = [1, 2, 3] as const;
const WEEKS_WINDOW = 13;

export interface ProfileViewProps {
  courier: Courier;
  loyalty: Loyalty;
  badges: BadgeList;
}

export function ProfileView({ courier, loyalty, badges }: ProfileViewProps) {
  return (
    <div className={styles.screen}>
      <h1 className={styles.screenTitle}>Perfil</h1>
      <Identity courier={courier} />
      <ScoreCard courier={courier} />
      <LoyaltyCard loyalty={loyalty} />
      <BadgesRow badges={badges} />
    </div>
  );
}

function Identity({ courier }: { courier: Courier }) {
  return (
    <header className={styles.identity}>
      {courier.photoUrl ? (
        // Remote profile photos come from the contract; next/image would need a domain allowlist.
        // eslint-disable-next-line @next/next/no-img-element
        <img className={styles.avatar} src={courier.photoUrl} alt="" width={56} height={56} />
      ) : (
        <span className={styles.avatar} aria-hidden="true">
          {initials(courier.name)}
        </span>
      )}
      <div className={styles.identityText}>
        <h2 className={styles.name}>{courier.name}</h2>
        <p className={styles.meta}>
          <VehicleIcon vehicle={courier.vehicle} />
          <span>{VEHICLE_LABEL[courier.vehicle]}</span>
          <span aria-hidden="true">·</span>
          <span>{courier.city}</span>
        </p>
      </div>
    </header>
  );
}

function ScoreCard({ courier }: { courier: Courier }) {
  const { score, onlineHours28d } = courier;
  const level = score.level;
  const updated = formatUpdatedAt(score.updatedAt);

  return (
    <section className={styles.card} aria-labelledby="score-title">
      <div className={styles.scoreHead}>
        {level === null ? (
          <div className={styles.scorePending}>
            <h2 id="score-title" className={styles.scoreValue}>
              {onlineHours28d}/{SCORE_MIN_HOURS}h online
            </h2>
            <p className={styles.secondary}>Score disponível após {SCORE_MIN_HOURS}h online</p>
            <ProgressBar
              value={(onlineHours28d / SCORE_MIN_HOURS) * 100}
              label={`${onlineHours28d} de ${SCORE_MIN_HOURS} horas online`}
            />
          </div>
        ) : (
          <>
            <h2 id="score-title" className={styles.scoreValue}>
              Score {level} de 3
            </h2>
            <ol className={styles.meter} aria-hidden="true">
              {SCORE_LEVELS.map((step) => (
                <li key={step} className={styles.meterStep} data-filled={step <= level} />
              ))}
            </ol>
          </>
        )}
      </div>
      <p className={styles.caption}>
        {level === null ? null : <span>Define sua prioridade no Planejamento</span>}
        <span className={styles.captionLine}>
          {updated ? <span>Atualizado em {updated}</span> : null}
          <SimulatedLabel />
        </span>
      </p>

      <dl className={styles.indicators}>
        {indicatorRows(score.indicators).map((row) => (
          <div key={row.key} className={styles.indicator}>
            <dt>{row.label}</dt>
            <dd data-empty={row.value === null}>{row.value ?? "Sem dados ainda"}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function LoyaltyCard({ loyalty }: { loyalty: Loyalty }) {
  const { tier, next } = loyalty;
  const hasTier = tier !== "NONE";
  const weeksFilled = Math.min(WEEKS_WINDOW, Math.max(0, loyalty.weeksAtScore3));
  const evaluated = formatDayMonth(loyalty.evaluatedAt);

  return (
    <section className={styles.loyalty} data-tier={tier} aria-labelledby="loyalty-title">
      <div className={styles.loyaltyHead}>
        <div className={styles.loyaltyTitle}>
          <h2 id="loyalty-title" className={styles.display}>
            <span className={styles.displayThin}>Fidelidade</span>{" "}
            <span className={styles.displayHeavy}>{TIER_LABEL[tier]}</span>
          </h2>
          <SimulatedLabel />
        </div>
        <TierMark tier={tier} />
      </div>

      {hasTier ? (
        <p className={styles.addOn}>
          <span className={styles.addOnValue}>+{formatBRL(loyalty.addOnPerDelivery)}</span>{" "}
          <span className={styles.addOnUnit}>por entrega</span>
        </p>
      ) : (
        <p className={styles.loyaltyNote}>Cada entrega paga mais a partir do nível Ouro.</p>
      )}

      {next ? (
        <div className={styles.progressBlock}>
          <p className={styles.progressText}>
            <strong>
              {loyalty.deliveries3m}/{next.deliveriesTarget}
            </strong>{" "}
            entregas para {TIER_LABEL[next.tier]}
          </p>
          <ProgressBar
            value={(loyalty.deliveries3m / next.deliveriesTarget) * 100}
            label={`${loyalty.deliveries3m} de ${next.deliveriesTarget} entregas para ${TIER_LABEL[next.tier]}`}
          />
        </div>
      ) : (
        <p className={styles.progressText}>Você está no nível máximo.</p>
      )}

      <div className={styles.progressBlock}>
        <p className={styles.progressText}>
          <strong>
            {loyalty.weeksAtScore3}/{WEEKS_WINDOW}
          </strong>{" "}
          semanas com Score 3{next ? ` · mínimo ${next.weeksTarget}` : null}
        </p>
        <ol className={styles.weeks} aria-hidden="true">
          {Array.from({ length: WEEKS_WINDOW }, (_, i) => (
            <li key={i} className={styles.week} data-filled={i < weeksFilled} />
          ))}
        </ol>
      </div>

      <p className={styles.loyaltyFoot}>
        Entregas dos últimos 3 meses{evaluated ? ` · avaliado em ${evaluated}` : null}
      </p>
    </section>
  );
}

function BadgesRow({ badges }: { badges: BadgeList }) {
  const earned = badges.badges.filter((badge) => badge.earned).length;
  const total = badges.badges.length;
  return (
    <Link href="/missoes#badges" className={styles.badgesRow}>
      <BadgeIcon />
      <span className={styles.badgesText}>
        <span className={styles.badgesTitle}>Conquistas</span>
        <span className={styles.secondary}>
          {earned} de {total} conquistadas
        </span>
      </span>
      <ChevronIcon />
    </Link>
  );
}

function TierMark({ tier }: { tier: Loyalty["tier"] }) {
  // Flat medal: disc plus a cut gem, no outlines (DESIGN.md › Illustrations).
  return (
    <svg className={styles.tierMark} viewBox="0 0 56 56" aria-hidden="true" data-tier={tier}>
      <circle cx="28" cy="28" r="26" className={styles.tierDisc} />
      <circle cx="28" cy="28" r="19" className={styles.tierRing} />
      <path d="M28 15 L39 28 L28 41 L17 28 Z" className={styles.tierGem} />
      <path d="M28 15 L39 28 L28 28 Z" className={styles.tierFacet} />
    </svg>
  );
}

function VehicleIcon({ vehicle }: { vehicle: Courier["vehicle"] }) {
  if (vehicle === "BIKE") {
    return (
      <svg className={styles.metaIcon} viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="5.5" cy="16.5" r="3.5" />
        <circle cx="18.5" cy="16.5" r="3.5" />
        <path d="M5.5 16.5 L9.5 8.5 H15 L18.5 16.5 M9.5 8.5 L12.5 16.5 L15 8.5 M8 6 H11" />
      </svg>
    );
  }
  return (
    <svg className={styles.metaIcon} viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="5.5" cy="16.5" r="3.5" />
      <circle cx="18.5" cy="16.5" r="3.5" />
      <path d="M9 16.5 H14 L16.5 10 H19 M16.5 10 L15 6.5 H12.5 M5.5 13 L8 10 H13" />
    </svg>
  );
}

function BadgeIcon() {
  return (
    <svg className={styles.badgeIcon} viewBox="0 0 40 40" aria-hidden="true">
      <circle cx="20" cy="17" r="12" className={styles.badgeDisc} />
      <path d="M13 26 L10 37 L16 34 L19 38 L20 29 Z M27 26 L30 37 L24 34 L21 38 L20 29 Z" className={styles.badgeRibbon} />
      <path d="M20 10.5 L22 15 L27 15.4 L23.2 18.6 L24.4 23.5 L20 20.8 L15.6 23.5 L16.8 18.6 L13 15.4 L18 15 Z" className={styles.badgeStar} />
    </svg>
  );
}

function ChevronIcon() {
  return (
    <svg className={styles.chevron} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M9 5 L16 12 L9 19" />
    </svg>
  );
}

"use client";

import Link from "next/link";
import { Pill } from "../../ui/Pill";
import { ProgressBar } from "../../ui/ProgressBar";
import { SimulatedLabel } from "../../ui/SimulatedLabel";
import { formatBRL } from "../../ui/formatMoney";
import { formatBRLShort, formatEndsAt, formatPoints } from "./format";
import { ChevronIcon, EyeIcon, EyeOffIcon, RouteIcon, WalletIcon } from "./icons";
import {
  useAvailability,
  useHiddenBalance,
  useHomeData,
  type Earnings,
  type Mission,
  type Promotions,
  type Ranking,
  type Section,
} from "./useHome";
import { ShiftSection } from "./ShiftSection";
import styles from "./Home.module.css";

export const MASKED_BALANCE = "R$ ••••";

export function HomeScreen() {
  const availability = useAvailability();
  const balance = useHiddenBalance();
  const data = useHomeData();

  return (
    <div className={styles.home}>
      <AvailabilityHeader {...availability} />

      <div className={styles.mapArea}>
        <HomeMap />
        <BalancePill
          earnings={data.earnings}
          hidden={balance.hidden}
          onToggle={balance.toggle}
          onRetry={data.retry.earnings}
        />
      </div>

      <div className={styles.sheet}>
        <div className={styles.grabber} aria-hidden="true" />

        <ShiftSection />

        {availability.available && (
          <Link href="/rotas" className={styles.cta}>
            <RouteIcon />
            Ver rotas disponíveis
          </Link>
        )}

        <PromotionsSection state={data.promotions} onRetry={data.retry.promotions} />
        <MissionsSection state={data.missions} onRetry={data.retry.missions} />
        <RankingSection state={data.ranking} onRetry={data.retry.ranking} />
      </div>
    </div>
  );
}

function AvailabilityHeader({
  available,
  pending,
  error,
  toggle,
}: ReturnType<typeof useAvailability>) {
  return (
    <header className={styles.header}>
      <button
        type="button"
        role="switch"
        aria-checked={available}
        aria-busy={pending}
        disabled={pending}
        onClick={toggle}
        className={styles.availability}
        data-available={available}
      >
        <span className={styles.availabilityText}>
          <span className={styles.availabilityLabel}>{available ? "Disponível" : "Indisponível"}</span>
          <span className={styles.availabilityHint}>
            {pending
              ? "Atualizando…"
              : available
                ? "Você está recebendo rotas"
                : "Toque para receber rotas"}
          </span>
        </span>
        <span className={styles.switchTrack} aria-hidden="true">
          <span className={styles.switchThumb} />
        </span>
      </button>
      {error && (
        <p className={styles.availabilityError} role="alert">
          {error}
        </p>
      )}
    </header>
  );
}

function HomeMap() {
  return (
    <div className={styles.map} role="img" aria-label="Mapa da sua região com 2 zonas de R$ 7 por rota">
      {/* Static illustration: the mockup has no map provider. */}
      <img src="/map/home-map.svg" alt="" className={styles.mapImage} draggable={false} />
      <span className={styles.zonePill} style={{ left: "76%", top: "47%" }}>
        R$ 7 por rota
      </span>
      <span className={styles.zonePill} style={{ left: "22%", top: "79%" }}>
        R$ 7 por rota
      </span>
    </div>
  );
}

function BalancePill({
  earnings,
  hidden,
  onToggle,
  onRetry,
}: {
  earnings: Section<Earnings>;
  hidden: boolean;
  onToggle: () => void;
  onRetry: () => void;
}) {
  return (
    <div className={styles.balance}>
      <span className={styles.balanceMark} aria-hidden="true">
        <WalletIcon width={20} height={20} />
      </span>
      <span className={styles.srOnly}>Ganhos da semana: </span>
      {earnings.status === "error" ? (
        <button type="button" className={styles.balanceRetry} onClick={onRetry}>
          Recarregar
        </button>
      ) : (
        <span className={styles.balanceValue} data-hidden={hidden} aria-live="polite">
          {earnings.status === "loading" ? (
            <span className={styles.balanceLoading}>R$ …</span>
          ) : hidden ? (
            MASKED_BALANCE
          ) : (
            formatBRL(earnings.data.total)
          )}
        </span>
      )}
      <button
        type="button"
        className={styles.eye}
        onClick={onToggle}
        aria-pressed={hidden}
        aria-label={hidden ? "Mostrar saldo" : "Esconder saldo"}
      >
        {hidden ? <EyeOffIcon /> : <EyeIcon />}
      </button>
    </div>
  );
}

function SectionHeading({ id, title, href, extra }: { id: string; title: string; href: string; extra?: React.ReactNode }) {
  return (
    <div className={styles.sectionHead}>
      <h2 id={id} className={styles.sectionTitle}>
        {title}
        {extra}
      </h2>
      <Link href={href} className={styles.more} aria-describedby={id}>
        Ver mais
      </Link>
    </div>
  );
}

function SectionStatus({ state, what, onRetry }: { state: Section<unknown>; what: string; onRetry: () => void }) {
  if (state.status === "loading") {
    return <p className={styles.status}>Carregando {what}…</p>;
  }
  return (
    <p className={styles.status} role="alert">
      Não deu para carregar {what}.{" "}
      <button type="button" className={styles.retry} onClick={onRetry}>
        Tentar de novo
      </button>
    </p>
  );
}

const PROMO_KIND: Record<Promotions[number]["kind"], string> = {
  EXCLUSIVE: "Exclusiva",
  ZONE: "Zona",
  ROUTE: "Rota",
};

function PromotionsSection({ state, onRetry }: { state: Section<Promotions>; onRetry: () => void }) {
  const count = state.status === "ready" ? state.data.length : null;
  const title =
    count === null ? "Promos ativas" : count === 1 ? "1 promo ativa" : `${count} promos ativas`;
  return (
    <section className={styles.section} aria-labelledby="home-promos">
      <SectionHeading id="home-promos" title={title} href="/ganhos" />
      {state.status !== "ready" ? (
        <SectionStatus state={state} what="as promos" onRetry={onRetry} />
      ) : state.data.length === 0 ? (
        <p className={styles.status}>Nenhuma promo ativa agora. Avisamos quando aparecer uma.</p>
      ) : (
        <ul className={styles.promoRail}>
          {state.data.map((promo) => (
            <li key={promo.id} className={styles.promoItem}>
              <Link href="/ganhos" className={styles.promoCard}>
                <span className={styles.promoTop}>
                  <Pill>{promo.zone ? `${PROMO_KIND[promo.kind]} ${promo.zone.name}` : PROMO_KIND[promo.kind]}</Pill>
                  <ChevronIcon width={20} height={20} className={styles.promoChevron} />
                </span>
                <span className={styles.promoValue}>
                  Ganhe até <span className={styles.money}>{formatBRLShort(promo.maxAmount)}</span>
                </span>
                <span className={styles.promoTitle}>{promo.title}</span>
                <span className={styles.progressRow}>
                  <ProgressBar
                    value={(promo.progress.current / Math.max(1, promo.progress.target)) * 100}
                    label={`Progresso: ${promo.progress.current} de ${promo.progress.target}`}
                    tone="money"
                  />
                  <span className={styles.progressCount}>
                    {promo.progress.current}/{promo.progress.target}
                  </span>
                </span>
                <span className={styles.meta}>{formatEndsAt(promo.endsAt)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

const PERIOD: Record<Mission["period"], string> = {
  DAILY: "Diária",
  WEEKLY: "Semanal",
  MONTHLY: "Mensal",
};

function MissionReward({ reward }: { reward: Mission["reward"] }) {
  if (reward.kind === "MONEY") return <span className={styles.rewardMoney}>{formatBRL(reward.amount)}</span>;
  return <span className={styles.xp}>{formatPoints(reward.amount)} XP</span>;
}

function MissionsSection({ state, onRetry }: { state: Section<Mission[]>; onRetry: () => void }) {
  return (
    <section className={styles.section} aria-labelledby="home-missions">
      <SectionHeading id="home-missions" title="Suas missões" href="/missoes" />
      {state.status !== "ready" ? (
        <SectionStatus state={state} what="as missões" onRetry={onRetry} />
      ) : state.data.length === 0 ? (
        <p className={styles.status}>Nenhuma missão em andamento. Veja as novas em Missões.</p>
      ) : (
          <ul className={styles.missionList}>
            {state.data.map((mission) => {
              const done = mission.status === "COMPLETED";
              return (
                <li key={mission.id} className={styles.mission} data-done={done}>
                  <div className={styles.missionHead}>
                    <span className={styles.missionTitle}>{mission.title}</span>
                    <MissionReward reward={mission.reward} />
                  </div>
                  <ProgressBar
                    value={(mission.progress.current / Math.max(1, mission.progress.target)) * 100}
                    label={`${mission.title}: ${mission.progress.current} de ${mission.progress.target}`}
                  />
                  <span className={styles.meta}>
                    {done ? (
                      <span className={styles.done}>Concluída · resgate em Missões</span>
                    ) : (
                      <>
                        {mission.progress.current} de {mission.progress.target} · {PERIOD[mission.period]}
                      </>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
      )}
    </section>
  );
}

const PRIZE: Record<Ranking["me"]["prize"], string> = {
  MOTORCYCLE: "uma moto",
  CASH_1000: "R$ 1.000",
  CASH_100: "R$ 100",
  NONE: "sem prêmio",
};

function RankingSection({ state, onRetry }: { state: Section<Ranking>; onRetry: () => void }) {
  return (
    <section className={styles.section} aria-labelledby="home-ranking">
      <SectionHeading
        id="home-ranking"
        title="Ranking do mês"
        href="/missoes"
        extra={state.status === "ready" && state.data.simulated ? <SimulatedLabel /> : null}
      />
      {state.status !== "ready" ? (
        <SectionStatus state={state} what="o ranking" onRetry={onRetry} />
      ) : (
        <div className={styles.rankingRow}>
          <span className={styles.medal} data-prize={state.data.me.prize}>
            {state.data.me.position}º
          </span>
          <div className={styles.rankingBody}>
            <p className={styles.rankingLine}>
              <strong>{state.data.me.position}º lugar</strong> em {state.data.city}
            </p>
            <p className={styles.meta}>
              {formatPoints(state.data.me.points)} pts · prêmio atual: {PRIZE[state.data.me.prize]}
            </p>
            {state.data.nextTier && (
              <p className={styles.rankingNext}>
                Faltam {formatPoints(state.data.nextTier.pointsNeeded)} pts para {PRIZE[state.data.nextTier.prize]}
              </p>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

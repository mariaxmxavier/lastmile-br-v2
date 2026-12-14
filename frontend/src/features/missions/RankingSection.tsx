import { SimulatedLabel } from "../../ui/SimulatedLabel";
import { formatMonth, formatPoints, nextTierText, prizeLabel, rankingName } from "./format";
import { PrizeIcon } from "./icons";
import prizeStyles from "./PrizeFeature.module.css";
import styles from "./missions.module.css";
import type { Ranking, RankingEntry, RankingPrize } from "./types";

const LEGEND: { prize: RankingPrize; range: string }[] = [
  { prize: "MOTORCYCLE", range: "1º e 2º" },
  { prize: "CASH_1000", range: "3º ao 10º" },
  { prize: "CASH_100", range: "11º ao 50º" },
];

const TOP_SIZE = 10;

function TopRow({ entry, isMe, name }: { entry: RankingEntry; isMe: boolean; name: string }) {
  return (
    <li className={styles.topRow} data-me={isMe} data-prize={entry.prize} value={entry.position}>
      <span className={styles.topPos}>{entry.position}</span>
      <span className={styles.topName}>
        <span className={styles.topNameText}>{name}</span>
        {isMe && name !== "Você" && (
          <span className={styles.youTag}>
            <span className={styles.visuallyHidden}>(</span>você<span className={styles.visuallyHidden}>)</span>
          </span>
        )}
      </span>
      <span className={styles.topPoints}>{formatPoints(entry.points)} pts</span>
      <span className={styles.topPrize} title={prizeLabel(entry.prize)}>
        <PrizeIcon prize={entry.prize} size={20} />
        <span className={styles.visuallyHidden}>{prizeLabel(entry.prize)}</span>
      </span>
    </li>
  );
}

interface RankingSectionProps {
  ranking: Ranking;
  /** Full name from the users contract; the ranking's `me` has no name. */
  courierName?: string | null;
}

export function RankingSection({ ranking, courierName = null }: RankingSectionProps) {
  const { me } = ranking;
  const myName = courierName ? rankingName(courierName) : "Você";
  const belowTop = me.position > TOP_SIZE;

  return (
    <>
      <p className={styles.sectionLead}>
        {ranking.city}, {formatMonth(ranking.month)}. Zera no dia 1º. <SimulatedLabel />
      </p>

      <div className={styles.standing}>
        <div className={styles.standingTop}>
          <p className={styles.position}>
            <span className={styles.visuallyHidden}>Sua posição: </span>#{me.position}
          </p>
          <dl className={styles.standingFacts}>
            <div>
              <dt>Pontos</dt>
              <dd className={styles.tabular}>{formatPoints(me.points)}</dd>
            </div>
            <div>
              <dt>Prêmio atual</dt>
              <dd className={styles.prizeValue} data-prize={me.prize}>
                <PrizeIcon prize={me.prize} size={20} />
                {prizeLabel(me.prize)}
              </dd>
            </div>
          </dl>
        </div>
        <p className={styles.nextTier}>{nextTierText(ranking)}</p>
      </div>

      <h3 className={styles.subhead}>Prêmios do mês</h3>
      <ul className={styles.legend}>
        {LEGEND.map((item) =>
          item.prize === "MOTORCYCLE" ? (
            <li key={item.prize}>
              <figure className={prizeStyles.feature}>
                <img
                  src="/illustrations/moto.webp"
                  alt="Yamaha MT-03, prêmio do 1º e 2º lugar"
                  width={800}
                  height={600}
                  loading="lazy"
                />
                <figcaption className={prizeStyles.caption}>
                  <div>
                    <strong>{prizeLabel(item.prize)}</strong>
                    <span>{item.range} lugares</span>
                  </div>
                  <small>Foto ilustrativa</small>
                </figcaption>
              </figure>
            </li>
          ) : (
            <li key={item.prize} className={styles.legendRow} data-prize={item.prize}>
              <span className={styles.legendIcon}>
                <PrizeIcon prize={item.prize} size={22} />
              </span>
              <span className={styles.legendRange}>{item.range}</span>
              <span className={styles.legendPrize}>{prizeLabel(item.prize)}</span>
            </li>
          )
        )}
      </ul>
      <h3 id="ranking-top-title" className={styles.subhead}>
        Top 10
      </h3>
      <div className={styles.board}>
        <ol className={styles.topList} aria-labelledby="ranking-top-title">
          {ranking.top.map((entry) => (
            <TopRow key={entry.position} entry={entry} isMe={entry.position === me.position} name={entry.name} />
          ))}
        </ol>
        {belowTop && (
          <>
            <p className={styles.topGap}>
              <span aria-hidden="true">…</span>
              <span className={styles.visuallyHidden}>posições omitidas</span>
            </p>
            <ol className={styles.topList} start={me.position} aria-label="Sua posição no ranking">
              <TopRow entry={{ ...me, name: myName }} isMe name={myName} />
            </ol>
          </>
        )}
      </div>

      <p className={styles.footnote}>
        Pontos = entregas do mês × multiplicador do Score (1,0 · 1,2 · 1,5). Prêmios em dinheiro entram em Ganhos.
      </p>
    </>
  );
}

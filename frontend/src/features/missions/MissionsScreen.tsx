import type { ReactNode } from "react";
import { SimulatedLabel } from "../../ui/SimulatedLabel";
import { BadgeGrid } from "./BadgeGrid";
import { CampaignHeader } from "./CampaignHeader";
import type { MissionsScreenData } from "./load";
import { MissionList } from "./MissionList";
import styles from "./missions.module.css";
import { RankingSection } from "./RankingSection";
import type { ClaimMission } from "./types";

interface SectionProps {
  id: string;
  thin: string;
  heavy: string;
  children: ReactNode;
}

function Section({ id, thin, heavy, children }: SectionProps) {
  return (
    <section id={id} className={styles.section} aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className={styles.sectionTitle}>
        <span className={styles.thin}>{thin}</span> <span className={styles.heavy}>{heavy}</span>
      </h2>
      {children}
    </section>
  );
}

function LoadError({ what }: { what: string }) {
  return (
    <p className={styles.error} role="status">
      Não foi possível carregar {what} agora. Tente de novo em instantes.
    </p>
  );
}

export function MissionsScreen({ data, claimMission }: { data: MissionsScreenData; claimMission?: ClaimMission }) {
  return (
    <div className={styles.screen}>
      <CampaignHeader />

      <Section id="missoes" thin="Suas" heavy="missões">
        <p className={styles.sectionLead}>
          Complete, resgate e o valor entra em Ganhos. <SimulatedLabel />
        </p>
        {data.missions.ok ? (
          <MissionList initialMissions={data.missions.data} claimMission={claimMission} />
        ) : (
          <LoadError what="suas missões" />
        )}
      </Section>

      <Section id="badges" thin="Seus" heavy="badges">
        {data.badges.ok ? <BadgeGrid badges={data.badges.data} /> : <LoadError what="seus badges" />}
      </Section>

      <Section id="ranking" thin="Ranking" heavy="da cidade">
        {data.ranking.ok ? <RankingSection ranking={data.ranking.data} courierName={data.courierName} /> : <LoadError what="o ranking" />}
      </Section>
    </div>
  );
}

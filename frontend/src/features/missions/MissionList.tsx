"use client";

import { useCallback, useRef, useState } from "react";
import { api } from "../../api/client";
import { Button } from "../../ui/Button";
import { ProgressBar } from "../../ui/ProgressBar";
import { formatExpiry, formatReward, periodLabel, progressPercent, sortMissions } from "./format";
import { CheckIcon } from "./icons";
import styles from "./missions.module.css";
import { RewardReveal } from "./RewardReveal";
import type { ClaimMission, Mission } from "./types";

interface MissionListProps {
  initialMissions: Mission[];
  claimMission?: ClaimMission;
}

export function MissionList({ initialMissions, claimMission = api.claimMission }: MissionListProps) {
  const [missions, setMissions] = useState(() => sortMissions(initialMissions));
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [failedId, setFailedId] = useState<string | null>(null);
  const [revealed, setRevealed] = useState<Mission | null>(null);
  const listRef = useRef<HTMLUListElement>(null);

  async function claim(mission: Mission) {
    setPendingId(mission.id);
    setFailedId(null);
    try {
      const result = await claimMission(mission.id);
      setMissions((current) => sortMissions(current.map((m) => (m.id === result.mission.id ? result.mission : m))));
      setRevealed(result.mission);
    } catch {
      setFailedId(mission.id);
    } finally {
      setPendingId(null);
    }
  }

  const closeReveal = useCallback(() => {
    const id = revealed?.id;
    setRevealed(null);
    // The claim button is gone; return focus to the claimed card.
    if (id) listRef.current?.querySelector<HTMLElement>(`[data-mission-id="${id}"]`)?.focus();
  }, [revealed]);

  if (missions.length === 0) {
    return <p className={styles.empty}>Nenhuma missão ativa no momento.</p>;
  }

  return (
    <>
      <ul className={styles.missionList} ref={listRef}>
        {missions.map((mission) => (
          <li key={mission.id} className={styles.stop}>
            <span className={styles.checkpoint} aria-hidden="true">
              {(mission.status === "COMPLETED" || mission.status === "CLAIMED") && <CheckIcon size={14} />}
            </span>
            <MissionCard
              mission={mission}
              pending={pendingId === mission.id}
              failed={failedId === mission.id}
              onClaim={() => claim(mission)}
            />
          </li>
        ))}
      </ul>
      {revealed && <RewardReveal mission={revealed} onClose={closeReveal} />}
    </>
  );
}

interface MissionCardProps {
  mission: Mission;
  pending: boolean;
  failed: boolean;
  onClaim: () => void;
}

function MissionCard({ mission, pending, failed, onClaim }: MissionCardProps) {
  const { current, target } = mission.progress;
  const percent = progressPercent(mission);
  const titleId = `mission-${mission.id}`;

  return (
    <article
      className={styles.mission}
      data-status={mission.status}
      data-mission-id={mission.id}
      aria-labelledby={titleId}
      tabIndex={-1}
    >
      <div className={styles.missionTop}>
        <h3 id={titleId} className={styles.missionTitle}>
          {mission.title}
        </h3>
        <span className={styles.reward} data-kind={mission.reward.kind}>
          {formatReward(mission.reward)}
        </span>
      </div>

      <div className={styles.progressRow}>
        <ProgressBar value={percent} label={`Progresso: ${current} de ${target}`} tone="red" />
        <span className={styles.count}>
          {current}/{target}
        </span>
      </div>

      <p className={styles.meta}>
        <span className={styles.period}>{periodLabel(mission.period)}</span>
        <span>{formatExpiry(mission.endsAt)}</span>
      </p>

      {mission.status === "COMPLETED" && (
        <div className={styles.claim}>
          <Button
            variant="outline"
            className={styles.claimButton}
            fullWidth
            onClick={onClaim}
            disabled={pending}
            aria-busy={pending}
          >
            {pending ? "Resgatando…" : "Resgatar recompensa"}
          </Button>
          {failed && (
            <p className={styles.error} role="alert">
              Não deu para resgatar agora. Confira sua conexão e tente de novo.
            </p>
          )}
        </div>
      )}

      {mission.status === "CLAIMED" && (
        <p className={styles.claimed}>
          <CheckIcon size={20} />
          Recompensa resgatada
        </p>
      )}
    </article>
  );
}

"use client";

import { useEffect, useRef } from "react";
import { formatRewardValue } from "./format";
import styles from "./missions.module.css";
import type { Mission } from "./types";

interface RewardRevealProps {
  mission: Mission;
  onClose: () => void;
}

/** Full-screen white sheet shown after a claim: illustration, display words, then the value. */
export function RewardReveal({ mission, onClose }: RewardRevealProps) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const money = mission.reward.kind === "MONEY";

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      // One focusable control: keep Tab on it while the sheet is open.
      if (event.key === "Tab") {
        event.preventDefault();
        closeRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose]);

  return (
    <div
      className={styles.reveal}
      role="dialog"
      aria-modal="true"
      aria-labelledby="reward-reveal-title"
      aria-describedby="reward-reveal-value"
    >
      <div className={styles.revealBody}>
        <img
          className={styles.revealArt}
          src="/illustrations/reward-coins.svg"
          alt=""
          width={200}
          height={170}
        />
        <h2 id="reward-reveal-title" className={styles.revealTitle}>
          <span className={styles.thin}>Missão</span>
          <span className={styles.heavy}>cumprida</span>
        </h2>
        <p className={styles.revealMission}>{mission.title}</p>
        <p id="reward-reveal-value" className={styles.revealValue} data-kind={mission.reward.kind}>
          {formatRewardValue(mission.reward)}
        </p>
        <p className={styles.revealNote}>
          {money ? "Entra nos seus Ganhos como Missão." : "Somado ao seu XP."}
        </p>
      </div>
      <button ref={closeRef} type="button" className={styles.revealCta} onClick={onClose}>
        Continuar
      </button>
    </div>
  );
}

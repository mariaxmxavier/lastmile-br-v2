"use client";

import { useState } from "react";
import { formatDate } from "./format";
import badgeStyles from "./BadgeGrid.module.css";
import { BadgeEmblem } from "./icons";
import styles from "./missions.module.css";
import type { Badge } from "./types";

export function BadgeGrid({ badges }: { badges: Badge[] }) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = badges.find((badge) => badge.id === selectedId) ?? null;
  const earnedCount = badges.filter((badge) => badge.earned).length;

  if (badges.length === 0) {
    return <p className={styles.empty}>Nenhum badge disponível ainda.</p>;
  }

  return (
    <>
      <p className={styles.sectionLead}>
        {earnedCount} de {badges.length} conquistados. Toque em um badge para ver como ganhar.
      </p>
      <ul className={styles.badgeGrid}>
        {badges.map((badge) => (
          <li key={badge.id}>
            <button
              type="button"
              className={styles.badge}
              data-earned={badge.earned}
              aria-pressed={badge.id === selectedId}
              aria-controls="badge-detail"
              onClick={() => setSelectedId((current) => (current === badge.id ? null : badge.id))}
            >
              <BadgeEmblem
                className={badgeStyles.emblem}
                id={badge.id}
                name={badge.name}
                locked={!badge.earned}
              />
              <span className={styles.badgeName}>{badge.name}</span>
              <span className={styles.visuallyHidden}>{badge.earned ? ", conquistado" : ", bloqueado"}</span>
            </button>
          </li>
        ))}
      </ul>
      <div id="badge-detail" className={styles.badgeDetail} aria-live="polite">
        {selected &&
          (selected.earned ? (
            <p>
              <strong>{selected.name}</strong>
              {selected.earnedAt ? ` · conquistado em ${formatDate(selected.earnedAt)}` : " · conquistado"}
            </p>
          ) : (
            <p>
              <strong>Como ganhar {selected.name}:</strong> {selected.unlockHint}
            </p>
          ))}
      </div>
    </>
  );
}

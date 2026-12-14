"use client";

import { useEffect, useState, type RefObject } from "react";
import type { PlayerRef } from "@remotion/player";
import type { Chapter } from "../domain/types";
import styles from "./ExplainerView.module.css";

interface ChapterBarProps {
  chapters: readonly Chapter[];
  playerRef: RefObject<PlayerRef | null>;
  active: number;
  disabled?: boolean;
  onJump: (chapter: Chapter) => void;
}

/** Six chapter buttons with per-chapter progress. Skipped chapters are marked. A click jumps to the chapter. */
export function ChapterBar({ chapters, playerRef, active, disabled = false, onJump }: ChapterBarProps) {
  const [frame, setFrame] = useState(0);

  useEffect(() => {
    const player = playerRef.current;
    if (!player) return;
    const onFrame = (event: { detail: { frame: number } }) => setFrame(event.detail.frame);
    player.addEventListener("frameupdate", onFrame);
    return () => player.removeEventListener("frameupdate", onFrame);
  }, [playerRef, chapters]);

  return (
    <ol className={styles.chapters} aria-label="Capítulos">
      {chapters.map((chapter, i) => {
        const progress = Math.min(1, Math.max(0, (frame - chapter.from) / chapter.durationInFrames));
        return (
          <li key={chapter.id} className={styles.chapterItem}>
            <button
              type="button"
              className={styles.chapter}
              data-active={i === active}
              data-skipped={chapter.skipped}
              aria-current={i === active ? "step" : undefined}
              disabled={disabled}
              onClick={() => onJump(chapter)}
            >
              <span className={styles.chapterTrack} aria-hidden="true">
                <span className={styles.chapterFill} style={{ transform: `scaleX(${progress})` }} />
              </span>
              <span className={styles.chapterTitle}>{chapter.title}</span>
              {chapter.skipped ? <span className={styles.chapterNote}>pulado</span> : null}
            </button>
          </li>
        );
      })}
    </ol>
  );
}

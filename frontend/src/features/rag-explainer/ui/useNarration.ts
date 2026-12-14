"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import type { PlayerRef } from "@remotion/player";
import type { Chapter } from "../domain/types";

/** Prefers a pt-BR voice and falls back to any Portuguese voice. */
export function pickVoice(voices: readonly SpeechSynthesisVoice[]): SpeechSynthesisVoice | undefined {
  const lang = (voice: SpeechSynthesisVoice) => voice.lang.replace("_", "-").toLowerCase();
  return voices.find((voice) => lang(voice) === "pt-br") ?? voices.find((voice) => lang(voice).startsWith("pt"));
}

export function chapterAt(chapters: readonly Chapter[], frame: number): number {
  const index = chapters.findIndex((chapter) => frame >= chapter.from && frame < chapter.from + chapter.durationInFrames);
  return index >= 0 ? index : chapters.length - 1;
}

function synth(): SpeechSynthesis | undefined {
  return typeof window !== "undefined" && "speechSynthesis" in window && typeof SpeechSynthesisUtterance !== "undefined"
    ? window.speechSynthesis
    : undefined;
}

interface Options {
  playerRef: RefObject<PlayerRef | null>;
  chapters: readonly Chapter[];
  muted: boolean;
}

/**
 * Speaks a chapter's narration when the chapter starts. Speech is cancelled on seek and mute, and paused with the
 * player. `available` is false without the speech API or without a Portuguese voice.
 */
export function useNarration({ playerRef, chapters, muted }: Options) {
  const [voice, setVoice] = useState<SpeechSynthesisVoice | undefined>(undefined);
  const spoken = useRef(-1);
  const [supported] = useState(() => synth() !== undefined);

  useEffect(() => {
    const speech = synth();
    if (!speech) return;
    const load = () => setVoice(pickVoice(speech.getVoices()));
    load();
    speech.addEventListener?.("voiceschanged", load);
    return () => speech.removeEventListener?.("voiceschanged", load);
  }, []);

  const available = supported && voice !== undefined;

  const speak = useCallback(
    (index: number) => {
      const speech = synth();
      if (!speech || !voice) return;
      speech.cancel();
      const chapter = chapters[index];
      if (!chapter) return;
      const utterance = new SpeechSynthesisUtterance(chapter.narration);
      utterance.lang = "pt-BR";
      utterance.voice = voice;
      speech.speak(utterance);
    },
    [chapters, voice],
  );

  /** Forget the chapter last spoken, so the next frame update speaks its chapter again. */
  const reset = useCallback(() => {
    spoken.current = -1;
    synth()?.cancel();
  }, []);

  useEffect(() => {
    const player = playerRef.current;
    if (muted) {
      synth()?.cancel();
      spoken.current = -1;
    }
    if (!player) return;
    const onFrame = (event: { detail: { frame: number } }) => {
      if (muted || !available) return;
      const index = chapterAt(chapters, event.detail.frame);
      if (index === spoken.current) return;
      spoken.current = index;
      speak(index);
    };
    const onPause = () => synth()?.pause();
    const onPlay = () => synth()?.resume();
    const onSeek = () => synth()?.cancel();
    player.addEventListener("frameupdate", onFrame);
    player.addEventListener("pause", onPause);
    player.addEventListener("play", onPlay);
    player.addEventListener("seeked", onSeek);
    return () => {
      player.removeEventListener("frameupdate", onFrame);
      player.removeEventListener("pause", onPause);
      player.removeEventListener("play", onPlay);
      player.removeEventListener("seeked", onSeek);
      synth()?.cancel();
    };
  }, [playerRef, chapters, muted, available, speak]);

  return { supported, available, reset };
}

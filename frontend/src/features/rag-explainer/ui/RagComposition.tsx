import { AbsoluteFill, Sequence, useCurrentFrame } from "remotion";
import type { Chapter, RagTrace } from "../domain/types";
import { DIM, DISPLAY, INK, LINE, MONO, RED, WHITE, ramp, settle } from "./canvas";
import { sceneFor } from "./Scenes";

export type RagCompositionProps = {
  trace: RagTrace;
  chapters: Chapter[];
  reduced: boolean;
};

const NODE_LABEL = ["pergunta", "guardrail", "evidências", "seleção", "validação", "resposta"];
const NODE_X0 = 64;
const NODE_SPAN = 1152;

/** The persistent mini pipeline: six nodes, the active one lit red, the path behind it filled as the chapter plays. */
function Pipeline({ chapters, frame, reduced }: { chapters: Chapter[]; frame: number; reduced: boolean }) {
  const active = Math.max(
    0,
    chapters.findIndex((chapter) => frame >= chapter.from && frame < chapter.from + chapter.durationInFrames),
  );
  const current = chapters[active];
  const local = reduced ? 1 : Math.min(1, (frame - current.from) / Math.max(1, current.durationInFrames * 0.4));
  const step = NODE_SPAN / (chapters.length - 1);

  return (
    <div style={{ position: "absolute", left: 0, top: 34, width: 1280, height: 60 }}>
      {chapters.map((chapter, i) => {
        const x = NODE_X0 + i * step;
        const past = i < active;
        const isActive = i === active;
        const pulse = isActive && !reduced ? settle(frame - current.from, 0, 10, 140) : 1;
        return (
          <div key={chapter.id}>
            {i > 0 ? (
              <>
                <div style={{ position: "absolute", left: x - step + 12, top: 11, width: step - 24, height: 2, background: LINE }} />
                <div
                  style={{
                    position: "absolute",
                    left: x - step + 12,
                    top: 11,
                    width: (step - 24) * (i <= active ? (i < active ? 1 : local) : 0),
                    height: 2,
                    background: chapters[i].skipped ? LINE : RED,
                  }}
                />
              </>
            ) : null}
            <div
              style={{
                position: "absolute",
                left: x - 12,
                top: 0,
                width: 24,
                height: 24,
                boxSizing: "border-box",
                borderRadius: 999,
                border: `2px solid ${isActive ? RED : past ? WHITE : LINE}`,
                background: isActive ? RED : past ? WHITE : INK,
                transform: `scale(${isActive ? 0.7 + 0.5 * pulse : 1})`,
              }}
            />
            {chapter.skipped ? (
              <div style={{ position: "absolute", left: x - 16, top: 11, width: 32, height: 2, background: DIM, transform: "rotate(-24deg)" }} />
            ) : null}
            <div
              style={{
                position: "absolute",
                left: x - 70,
                width: 140,
                top: 32,
                textAlign: "center",
                fontFamily: MONO,
                fontSize: 20,
                lineHeight: "26px",
                color: isActive ? WHITE : DIM,
                fontWeight: isActive ? 700 : 400,
                textDecoration: chapter.skipped ? "line-through" : "none",
              }}
            >
              {NODE_LABEL[i]}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function ChapterTitle({ chapter, reduced }: { chapter: Chapter; reduced: boolean }) {
  const raw = useCurrentFrame();
  const f = reduced ? 100000 : raw;
  const reveal = ramp(f, 0, 20);
  return (
    <div
      style={{
        position: "absolute",
        left: 64,
        top: 118,
        height: 84,
        overflow: "hidden",
        clipPath: `inset(0 ${(1 - reveal) * 100}% 0 0)`,
        fontFamily: DISPLAY,
        fontWeight: 800,
        fontSize: 76,
        lineHeight: "84px",
        textTransform: "uppercase",
        letterSpacing: "-0.01em",
        color: WHITE,
        whiteSpace: "nowrap",
      }}
    >
      {chapter.title}
    </div>
  );
}

export function RagComposition({ trace, chapters, reduced }: RagCompositionProps) {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: INK, color: WHITE, overflow: "hidden" }}>
      <Pipeline chapters={chapters} frame={frame} reduced={reduced} />
      {chapters.map((chapter) => {
        const Scene = sceneFor(chapter.id);
        return (
          <Sequence key={chapter.id} from={chapter.from} durationInFrames={chapter.durationInFrames} name={chapter.title}>
            <ChapterTitle chapter={chapter} reduced={reduced} />
            <Scene trace={trace} chapter={chapter} reduced={reduced} />
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
}

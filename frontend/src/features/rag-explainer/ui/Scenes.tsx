import type { CSSProperties, ReactNode } from "react";
import { useCurrentFrame } from "remotion";
import type { Chapter, FactId, RagTrace } from "../domain/types";
import {
  DIM,
  LINE,
  MONO,
  RED,
  STATUS_LABEL,
  UI,
  WHITE,
  clip,
  formatValue,
  ramp,
  segmentByRedactions,
  settle,
  termSpans,
  windowAround,
} from "./canvas";

/** The frame a scene draws. With reduced motion it is far past every animation, so each scene shows its settled frame. */
function useSceneFrame(reduced: boolean): number {
  const frame = useCurrentFrame();
  return reduced ? 100000 : frame;
}

const fill: CSSProperties = { position: "absolute", inset: 0 };

const monoLabel: CSSProperties = {
  position: "absolute",
  fontFamily: MONO,
  fontSize: 22,
  lineHeight: "28px",
  color: DIM,
};

interface SceneProps {
  trace: RagTrace;
  chapter: Chapter;
  reduced: boolean;
}

function Tick({ progress, color = WHITE, size = 30 }: { progress: number; color?: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M4 12.5l5 5L20 6.5"
        stroke={color}
        strokeWidth={2.6}
        strokeLinecap="round"
        strokeLinejoin="round"
        pathLength={1}
        strokeDasharray={1}
        strokeDashoffset={1 - progress}
      />
    </svg>
  );
}

function Cross({ progress, size = 30 }: { progress: number; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M5 5l14 14" stroke={RED} strokeWidth={2.8} strokeLinecap="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - Math.min(1, progress * 2)} />
      <path d="M19 5L5 19" stroke={RED} strokeWidth={2.8} strokeLinecap="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - Math.max(0, progress * 2 - 1)} />
    </svg>
  );
}

// ---------------------------------------------------------------------------
// 1. Pergunta: the question is typed in, then a hairline carries it toward the guardrail.
// ---------------------------------------------------------------------------

export function PerguntaScene({ trace, reduced }: SceneProps) {
  const f = useSceneFrame(reduced);
  const input = trace.input.replace(/\s+/g, " ").trim();
  const shown = clip(input, 150);
  const empty = shown === "";
  const typed = Math.floor(ramp(f, 6, Math.min(70, Math.max(18, shown.length * 1.1))) * shown.length);
  const caretOn = reduced ? false : Math.floor(f / 15) % 2 === 0;
  const rule = ramp(f, 4, 40);
  const meta = ramp(f, 40, 24);

  return (
    <div style={fill}>
      <div
        style={{
          position: "absolute",
          left: 64,
          top: 250,
          width: 1152,
          fontFamily: UI,
          fontSize: shown.length > 80 ? 36 : 54,
          lineHeight: 1.22,
          fontWeight: 600,
          color: empty ? DIM : WHITE,
          letterSpacing: "-0.01em",
        }}
      >
        {empty ? "(pergunta vazia)" : shown.slice(0, typed)}
        <span
          style={{
            display: "inline-block",
            width: 4,
            height: "0.95em",
            marginLeft: 6,
            verticalAlign: "-0.1em",
            background: RED,
            opacity: typed < shown.length || caretOn ? 1 : 0,
          }}
        />
      </div>
      <div style={{ position: "absolute", left: 64, top: 548, width: 1152 * rule, height: 2, background: LINE }} />
      <div style={{ position: "absolute", left: 64, top: 548, width: 140 * rule, height: 2, background: RED }} />
      <div style={{ ...monoLabel, left: 64, top: 570, opacity: meta }}>{`rota ${trace.routeId}`}</div>
      <div style={{ ...monoLabel, right: 64, top: 570, opacity: meta, fontVariantNumeric: "tabular-nums" }}>
        {`${trace.input.length} / 2000 caracteres`}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 2. Guardrail: a gate. A clean question passes (PII morphs to [REDACTED_*]); an unsafe one is stopped.
// ---------------------------------------------------------------------------

const CARD_BASE: CSSProperties = {
  position: "absolute",
  top: 290,
  width: 480,
  height: 220,
  border: `1.5px solid ${LINE}`,
  borderRadius: 10,
  padding: "52px 24px 24px",
  boxSizing: "border-box",
  overflow: "hidden",
  fontFamily: UI,
  fontSize: 27,
  lineHeight: 1.3,
  color: WHITE,
};

export function GuardrailScene({ trace, reduced }: SceneProps) {
  const f = useSceneFrame(reduced);
  const g = trace.guardrail;
  const blocked = g.status === "unsafe_question";
  const segments = blocked ? [{ text: clip(trace.input, 160) }] : segmentByRedactions(clip(trace.input, 400), g.redactions);

  const cardA = ramp(f, 0, 18);
  const morph = ramp(f, 34, 24);
  const travel = ramp(f, 58, 30);
  const open = settle(f, 60, 24, 90);
  const cardB = ramp(f, 90, 22);
  const bounce = settle(f, 78, 8, 160);

  // The packet crosses to the right when allowed, or runs into the closed gate and rebounds.
  const packetX = blocked ? 560 + (616 - 560) * travel - 56 * Math.min(1, bounce) * (f > 78 ? 1 : 0) : 560 + (720 - 560) * travel;
  const gateColor = blocked && f > 76 ? RED : WHITE;
  const gateWidth = blocked ? 6 + 6 * Math.min(1, bounce) : 6;
  const gap = blocked ? 0 : open * 70;

  return (
    <div style={fill}>
      <div style={{ ...CARD_BASE, left: 64, opacity: cardA }}>
        <div style={{ ...monoLabel, left: 24, top: 16 }}>entrada</div>
        <div style={{ overflowWrap: "anywhere" }}>
          {segments.map((segment, i) =>
            segment.redaction ? (
              <span key={i} style={{ display: "inline-grid", verticalAlign: "baseline" }}>
                <span
                  style={{
                    gridArea: "1 / 1",
                    opacity: 1 - morph,
                    filter: `blur(${morph * 6}px)`,
                    textDecoration: "line-through",
                    textDecorationColor: RED,
                    textDecorationThickness: 2,
                  }}
                >
                  {segment.text}
                </span>
                <span
                  style={{
                    gridArea: "1 / 1",
                    opacity: morph,
                    filter: `blur(${(1 - morph) * 6}px)`,
                    fontFamily: MONO,
                    fontSize: 22,
                    color: RED,
                    fontWeight: 700,
                  }}
                >
                  {segment.redaction.replacement}
                </span>
              </span>
            ) : (
              <span key={i}>{segment.text}</span>
            ),
          )}
        </div>
      </div>

      <div style={{ ...monoLabel, left: 540, width: 200, top: 200, textAlign: "center", color: blocked && f > 76 ? WHITE : DIM }}>
        guardrail
      </div>
      <div
        style={{
          position: "absolute",
          left: 640 - gateWidth / 2,
          top: 290 - gap,
          width: gateWidth,
          height: 110,
          background: gateColor,
        }}
      />
      <div
        style={{
          position: "absolute",
          left: 640 - gateWidth / 2,
          top: 400 + gap,
          width: gateWidth,
          height: 110,
          background: gateColor,
        }}
      />
      <div
        style={{
          position: "absolute",
          left: packetX,
          top: 389,
          width: 22,
          height: 22,
          marginLeft: -11,
          background: RED,
          borderRadius: 4,
          opacity: ramp(f, 54, 6) * (blocked ? 1 : 1 - ramp(f, 92, 10)),
        }}
      />
      {blocked ? (
        <div style={{ position: "absolute", left: 640 - 22, top: 524, opacity: ramp(f, 82, 10) }}>
          <Cross progress={ramp(f, 82, 18)} size={44} />
        </div>
      ) : null}

      <div
        style={{
          ...CARD_BASE,
          left: 736,
          opacity: cardB,
          transform: `translateX(${(1 - cardB) * 24}px)`,
          borderColor: blocked ? RED : "rgba(255,255,255,0.7)",
        }}
      >
        <div style={{ ...monoLabel, left: 24, top: 16, color: blocked ? WHITE : DIM }}>
          {blocked ? `recusada · ${g.reason}` : g.redactions.length > 0 ? `liberada · ${g.redactions.length} ${g.redactions.length === 1 ? "redação" : "redações"}` : "liberada"}
        </div>
        <div style={{ overflowWrap: "anywhere" }}>{blocked ? g.fallbackMessage : clip(g.question, 220)}</div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 3. Banco de evidências: fixture rows pass the allowlist into the snapshot; the private note is struck and dropped.
// ---------------------------------------------------------------------------

const ROW_H = 64;
const TABLE_TOP = 250;
const SRC_X = 64;
const SNAP_X = 716;
const TABLE_W = 500;
const SRC_W = 520;

function rowY(i: number): number {
  return TABLE_TOP + 46 + i * ROW_H;
}

export function EvidenciasScene({ trace, reduced }: SceneProps) {
  const f = useSceneFrame(reduced);
  const head = ramp(f, 0, 16);
  const filter = ramp(f, 14, 24);
  const keptRows = trace.source.map((field, index) => ({ field, index })).filter((entry) => entry.field.kept);

  return (
    <div style={fill}>
      <div style={{ ...monoLabel, left: SRC_X, top: TABLE_TOP, opacity: head }}>fixture · fonte</div>
      <div style={{ ...monoLabel, left: SNAP_X, top: TABLE_TOP, opacity: head }}>snapshot · o que o modelo pode ver</div>
      <div style={{ position: "absolute", left: SRC_X, top: TABLE_TOP + 36, width: SRC_W * head, height: 1.5, background: LINE }} />
      <div style={{ position: "absolute", left: SNAP_X, top: TABLE_TOP + 36, width: TABLE_W * head, height: 1.5, background: LINE }} />

      {/* the allowlist: a dashed rule the rows must cross */}
      <div
        style={{
          position: "absolute",
          left: 640,
          top: TABLE_TOP + 40,
          height: 4 * ROW_H * filter,
          borderLeft: `2px dashed ${LINE}`,
        }}
      />
      <div style={{ ...monoLabel, left: 570, width: 140, top: TABLE_TOP + 4 * ROW_H + 52, textAlign: "center", opacity: filter }}>
        allowlist
      </div>

      {trace.source.map((field, i) => {
        const enter = ramp(f, 12 + i * 7, 18);
        const strike = ramp(f, 118, 22);
        const dropped = !field.kept;
        const rowOpacity = dropped ? 1 - 0.62 * strike : 1;
        const departs = field.kept ? ramp(f, 56 + i * 12, 18) : 0;
        return (
          <div
            key={field.path}
            style={{
              position: "absolute",
              left: SRC_X,
              top: rowY(i),
              width: SRC_W,
              height: ROW_H - 8,
              display: "flex",
              alignItems: "center",
              gap: 16,
              opacity: enter * rowOpacity,
              transform: `translateX(${(1 - enter) * -20}px)`,
              borderBottom: `1px solid ${LINE}`,
              fontFamily: MONO,
              fontSize: 22,
              color: WHITE,
            }}
          >
            <span style={{ width: 280, flex: "none", color: DIM }}>{field.path}</span>
            <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {formatValue(field.value)}
            </span>
            <span style={{ flex: "none", width: 30, height: 30 }}>
              {field.kept ? <Tick progress={departs} /> : <Cross progress={strike} />}
            </span>
            {dropped ? (
              <div style={{ position: "absolute", left: 0, top: "50%", height: 3, width: `${strike * 100}%`, background: RED }} />
            ) : null}
          </div>
        );
      })}

      {/* the note's reason, stated where it is dropped */}
      <div style={{ ...monoLabel, left: SRC_X, top: rowY(3) + 62, opacity: ramp(f, 128, 16), color: WHITE }}>
        {trace.source.find((field) => !field.kept)?.reason ?? ""}
      </div>

      {/* kept rows travel across the allowlist into the snapshot */}
      {keptRows.map(({ field }, k) => {
        const start = 56 + keptRows[k].index * 12;
        const travel = settle(f, start, 24, 80);
        const landed = ramp(f, start + 18, 14);
        const fromY = rowY(keptRows[k].index) + 22;
        const toY = rowY(k) + 22;
        const x = SRC_X + 24 + (SNAP_X - SRC_X) * travel;
        const y = fromY + (toY - fromY) * travel;
        return (
          <div key={`ghost-${field.path}`}>
            <div
              style={{
                position: "absolute",
                left: x,
                top: y - 14,
                width: 14,
                height: 28,
                background: RED,
                borderRadius: 3,
                opacity: ramp(f, start, 4) * (1 - landed),
              }}
            />
            <div
              style={{
                position: "absolute",
                left: SNAP_X,
                top: rowY(k),
                width: TABLE_W,
                height: ROW_H - 8,
                display: "flex",
                alignItems: "center",
                gap: 20,
                opacity: landed,
                transform: `translateX(${(1 - landed) * -16}px)`,
                borderBottom: `1px solid ${LINE}`,
                fontFamily: MONO,
                fontSize: 22,
              }}
            >
              <span style={{ width: 280, flex: "none", color: DIM }}>{trace.snapshot[k] ? trace.snapshot[k].id : ""}</span>
              <span>{trace.snapshot[k] ? formatValue(trace.snapshot[k].value) : ""}</span>
            </div>
          </div>
        );
      })}

      {/* the private note walks to the allowlist, then drops away */}
      {trace.source.some((field) => !field.kept) ? (
        <div
          style={{
            position: "absolute",
            left: SRC_X + 24 + 300 * settle(f, 100, 26, 80),
            top: rowY(3) + 22 - 14 + 80 * ramp(f, 122, 20),
            width: 14,
            height: 28,
            background: RED,
            borderRadius: 3,
            opacity: ramp(f, 100, 4) * (1 - ramp(f, 124, 20)),
          }}
        />
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 4. Seleção: matched terms in the normalized question connect to the chosen fact.
// ---------------------------------------------------------------------------

const FONT_PX = 32;
const CARD_W = 368;
const CARD_Y = 492;
const BUS_Y = 392;
const FACT_ORDER: FactId[] = ["building_has_doorman", "entry_street", "gate_color"];

export function SelecaoScene({ trace, chapter, reduced }: SceneProps) {
  const f = useSceneFrame(reduced);
  const selection = trace.selection;
  if (selection === null) return <SkippedScene chapter={chapter} reduced={reduced} />;

  const view = windowAround(selection.normalized, selection.matchedTerms, 46);
  const spans = termSpans(view.text, selection.matchedTerms);
  const reveal = ramp(f, 4, 20);
  const underline = ramp(f, 30, 22);
  const bus = ramp(f, 56, 26);
  const drop = ramp(f, 78, 18);
  const none = selection.factIds.length === 0;
  const first = spans[0];
  const cx = (id: FactId) => 64 + FACT_ORDER.indexOf(id) * (CARD_W + 24) + CARD_W / 2;
  const t0 = first ? first.start + first.length / 2 : 0;

  return (
    <div style={fill}>
      <div style={{ ...monoLabel, left: 64, top: 226, opacity: reveal }}>pergunta normalizada</div>
      <div style={{ ...monoLabel, right: 64, top: 226, opacity: ramp(f, 40, 16), color: WHITE, textAlign: "right" }}>
        {selection.rule ? `regra · ${selection.rule}` : "nenhuma regra combinou"}
      </div>

      <div
        style={{
          position: "absolute",
          left: 64,
          top: 272,
          width: `${view.text.length}ch`,
          fontFamily: MONO,
          fontSize: FONT_PX,
          lineHeight: "44px",
          whiteSpace: "pre",
          color: DIM,
          opacity: reveal,
        }}
      >
        {view.text.split("").map((char, i) => {
          const hit = spans.some((s) => i >= s.start && i < s.start + s.length);
          return (
            <span key={i} style={{ color: hit ? WHITE : DIM, fontWeight: hit ? 700 : 400 }}>
              {char}
            </span>
          );
        })}
        {spans.map((s) => (
          <div
            key={`u-${s.start}`}
            style={{
              position: "absolute",
              left: `${s.start}ch`,
              width: `${s.length}ch`,
              top: 46,
              height: 5,
              background: RED,
              transformOrigin: "left",
              transform: `scaleX(${underline})`,
            }}
          />
        ))}
        {first && !none ? (
          <>
            {/* drop from the first matched term to the bus, then across, then down into each chosen fact */}
            <div style={{ position: "absolute", left: `calc(${t0}ch - 1px)`, top: 52, width: 2, height: BUS_Y - 272 - 52, background: RED, transformOrigin: "top", transform: `scaleY(${bus})` }} />
            {selection.factIds.map((id) => (
              <div key={`bus-${id}`}>
                <div
                  style={{
                    position: "absolute",
                    left: `min(${cx(id) - 64}px, ${t0}ch)`,
                    top: BUS_Y - 272 - 1,
                    width: `abs(calc(${cx(id) - 64}px - ${t0}ch))`,
                    height: 2,
                    background: RED,
                    clipPath: `inset(0 ${((1 - drop) / 2) * 100}% 0 ${((1 - drop) / 2) * 100}%)`,
                  }}
                />
                <div
                  style={{
                    position: "absolute",
                    left: cx(id) - 64 - 1,
                    top: BUS_Y - 272,
                    width: 2,
                    height: CARD_Y - BUS_Y,
                    background: RED,
                    transformOrigin: "top",
                    transform: `scaleY(${ramp(f, 90, 18)})`,
                  }}
                />
              </div>
            ))}
          </>
        ) : null}
      </div>

      {none ? (
        <div style={{ ...monoLabel, left: 64, top: 372, opacity: ramp(f, 50, 18), color: WHITE }}>
          nenhum fato escolhido
        </div>
      ) : null}

      {FACT_ORDER.map((id, i) => {
        const fact = trace.snapshot.find((item) => item.id === id);
        const chosen = selection.factIds.includes(id);
        const enter = ramp(f, 10 + i * 6, 18);
        const lit = chosen ? ramp(f, 100, 14) : 0;
        return (
          <div
            key={id}
            style={{
              position: "absolute",
              left: 64 + i * (CARD_W + 24),
              top: CARD_Y,
              width: CARD_W,
              height: 112,
              boxSizing: "border-box",
              padding: "18px 22px",
              border: `1.5px solid ${chosen && lit > 0 ? RED : LINE}`,
              borderRadius: 10,
              opacity: enter * (chosen || none ? 1 : 0.5 + 0.5 * (1 - lit)),
              transform: `translateY(${(1 - enter) * 16}px)`,
              fontFamily: MONO,
              fontSize: 22,
              lineHeight: "30px",
              background: chosen ? `rgba(234,29,44,${0.16 * lit})` : "transparent",
            }}
          >
            <div style={{ color: DIM }}>{id}</div>
            <div style={{ color: WHITE }}>{fact ? formatValue(fact.value) : ""}</div>
          </div>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 5. Validação: each selected id is checked against the snapshot with a tick or a cross.
// ---------------------------------------------------------------------------

const V_TOP = 276;
const V_ROW = 92;

export function ValidacaoScene({ trace, chapter, reduced }: SceneProps) {
  const f = useSceneFrame(reduced);
  const validation = trace.validation;
  if (validation === null) return <SkippedScene chapter={chapter} reduced={reduced} />;

  const head = ramp(f, 0, 16);
  const snapshotIds = trace.snapshot.map((fact) => fact.id as string);
  const checks = validation.checks;

  return (
    <div style={fill}>
      <div style={{ ...monoLabel, left: 64, top: 226, opacity: head }}>ids selecionados</div>
      <div style={{ ...monoLabel, left: 716, top: 226, opacity: head }}>snapshot</div>

      {trace.snapshot.map((fact, i) => {
        const matched = checks.findIndex((check) => check.id === fact.id && check.inSnapshot);
        const lit = matched >= 0 ? ramp(f, 56 + matched * 24, 14) : 0;
        return (
          <div
            key={fact.id}
            style={{
              position: "absolute",
              left: 716,
              top: V_TOP + i * V_ROW,
              width: 500,
              height: V_ROW - 16,
              boxSizing: "border-box",
              padding: "0 22px",
              display: "flex",
              alignItems: "center",
              gap: 20,
              border: `1.5px solid ${lit > 0 ? WHITE : LINE}`,
              borderRadius: 10,
              fontFamily: MONO,
              fontSize: 22,
              opacity: ramp(f, 4 + i * 5, 16) * (matched >= 0 || checks.length === 0 ? 1 : 0.72),
              background: `rgba(255,255,255,${0.08 * lit})`,
            }}
          >
            <span style={{ width: 280, flex: "none", color: DIM }}>{fact.id}</span>
            <span>{formatValue(fact.value)}</span>
          </div>
        );
      })}

      {checks.map((check, i) => {
        const y = V_TOP + i * V_ROW;
        const toIndex = snapshotIds.indexOf(check.id);
        const start = 24 + i * 24;
        const line = ramp(f, start, 22);
        const verdict = ramp(f, start + 24, 18);
        const ty = V_TOP + (toIndex >= 0 ? toIndex : i) * V_ROW + (V_ROW - 16) / 2;
        const sy = y + (V_ROW - 16) / 2;
        const endX = check.inSnapshot ? 716 : 600;
        return (
          <div key={check.id}>
            <div
              style={{
                position: "absolute",
                left: 64,
                top: y,
                width: 460,
                height: V_ROW - 16,
                boxSizing: "border-box",
                padding: "0 22px",
                display: "flex",
                alignItems: "center",
                border: `1.5px solid ${check.inSnapshot ? WHITE : RED}`,
                borderRadius: 10,
                fontFamily: MONO,
                fontSize: 22,
                opacity: ramp(f, 8 + i * 6, 16),
              }}
            >
              {check.id}
            </div>
            <svg style={{ position: "absolute", left: 0, top: 0, width: 1280, height: 720, overflow: "visible" }} aria-hidden="true">
              <line
                x1={524}
                y1={sy}
                x2={524 + (endX - 524) * line}
                y2={sy + (ty - sy) * line}
                stroke={check.inSnapshot ? RED : LINE}
                strokeWidth={2.5}
                strokeDasharray={check.inSnapshot ? undefined : "6 6"}
              />
            </svg>
            <div style={{ position: "absolute", left: 604, top: sy + (ty - sy) * 0.5 - 40, opacity: verdict, transform: `scale(${0.6 + 0.4 * settle(f, start + 24, 14, 200)})` }}>
              {check.inSnapshot ? <Tick progress={verdict} size={36} /> : <Cross progress={verdict} size={36} />}
            </div>
          </div>
        );
      })}

      {checks.length === 0 ? (
        <div style={{ ...monoLabel, left: 64, top: V_TOP, width: 520, opacity: ramp(f, 20, 18), color: WHITE, whiteSpace: "normal" }}>
          nada para conferir: nenhum fato foi selecionado
        </div>
      ) : null}

      <div style={{ ...monoLabel, left: 64, top: 590, opacity: ramp(f, 100, 18), color: WHITE }}>
        {validation.accepted.length > 0
          ? `aceitos · ${validation.accepted.map((fact) => `${fact.id} = ${formatValue(fact.value)}`).join(" · ")}`
          : "aceitos · nenhum"}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 6. Resposta: the message as the courier sees it, then the status.
// ---------------------------------------------------------------------------

/** Splits `*bold*` markup from the responder message into styled runs. */
function parseBold(message: string): { text: string; bold: boolean }[] {
  return message
    .split(/(\*[^*]+\*)/g)
    .filter((part) => part !== "")
    .map((part) => (/^\*[^*]+\*$/.test(part) ? { text: part.slice(1, -1), bold: true } : { text: part, bold: false }));
}

export function RespostaScene({ trace, reduced }: SceneProps) {
  const f = useSceneFrame(reduced);
  const runs = parseBold(trace.response.message);
  const total = runs.reduce((sum, run) => sum + run.text.length, 0);
  const typed = Math.floor(ramp(f, 14, Math.min(60, Math.max(20, total))) * total);
  const bubble = ramp(f, 0, 18);
  const status = trace.response.status;
  const chip = settle(f, 70, 18, 140);
  let remaining = typed;

  const trail: string[] = [
    trace.guardrail.status === "ready" ? "guardrail ok" : "guardrail bloqueou",
    `${trace.snapshot.length} fatos no snapshot`,
    trace.selection === null ? "seleção pulada" : trace.selection.factIds.length > 0 ? `selecionou ${trace.selection.factIds.join(", ")}` : "nada selecionado",
    trace.validation === null ? "validação pulada" : `${trace.validation.accepted.length} aceito${trace.validation.accepted.length === 1 ? "" : "s"}`,
  ];

  return (
    <div style={fill}>
      <div style={{ ...monoLabel, left: 64, top: 226, opacity: bubble }}>como o entregador recebe</div>
      <div
        style={{
          position: "absolute",
          left: 64,
          top: 272,
          width: 700,
          minHeight: 130,
          boxSizing: "border-box",
          padding: "28px 34px",
          background: WHITE,
          color: "#000",
          borderRadius: 26,
          borderBottomLeftRadius: 6,
          fontFamily: UI,
          fontSize: 36,
          lineHeight: 1.28,
          opacity: bubble,
          transform: `translateY(${(1 - bubble) * 24}px) scale(${0.97 + 0.03 * bubble})`,
          transformOrigin: "left bottom",
        }}
      >
        {runs.map((run, i) => {
          const take = Math.max(0, Math.min(run.text.length, remaining));
          remaining -= take;
          return (
            <span key={i} style={{ fontWeight: run.bold ? 800 : 500 }}>
              {run.text.slice(0, take)}
            </span>
          );
        })}
      </div>

      <div style={{ position: "absolute", left: 836, top: 272, opacity: chip, transform: `scale(${0.9 + 0.1 * chip})`, transformOrigin: "left top" }}>
        <div
          style={{
            display: "inline-block",
            padding: "12px 26px",
            borderRadius: 999,
            fontFamily: UI,
            fontSize: 30,
            fontWeight: 700,
            background: status === "unsafe_question" ? RED : status === "answered" ? WHITE : "transparent",
            color: status === "answered" ? "#000" : WHITE,
            border: status === "unknown" ? `2px solid ${WHITE}` : "2px solid transparent",
          }}
        >
          {STATUS_LABEL[status]}
        </div>
        <div style={{ ...monoLabel, position: "static", marginTop: 12 }}>{`status · ${status}`}</div>
      </div>

      <div style={{ position: "absolute", left: 64, top: 560, width: 1152, height: 1.5, background: LINE, transformOrigin: "left", transform: `scaleX(${ramp(f, 40, 30)})` }} />
      <div style={{ ...monoLabel, left: 64, top: 578, width: 1152, opacity: ramp(f, 56, 24), whiteSpace: "normal" }}>
        {trail.join("  ›  ")}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Skipped chapter: the stage keeps its place, shows the cut, and says why.
// ---------------------------------------------------------------------------

export function SkippedScene({ chapter, reduced }: { chapter: Chapter; reduced: boolean }) {
  const f = useSceneFrame(reduced);
  const line = ramp(f, 6, 30);
  const text = ramp(f, 18, 20);
  return (
    <div style={fill}>
      <div style={{ position: "absolute", left: 64, top: 400, width: 1152 * line, borderTop: `2px dashed ${LINE}` }} />
      <div style={{ position: "absolute", left: 64 + 1152 * line - 10, top: 391, width: 20, height: 20, background: RED, borderRadius: 3 }} />
      <div style={{ ...monoLabel, left: 64, top: 430, width: 1000, opacity: text, color: WHITE, whiteSpace: "normal", fontSize: 26 }}>
        {chapter.narration}
      </div>
    </div>
  );
}

export function sceneFor(id: Chapter["id"]): (props: SceneProps) => ReactNode {
  switch (id) {
    case "pergunta":
      return PerguntaScene;
    case "guardrail":
      return GuardrailScene;
    case "evidencias":
      return EvidenciasScene;
    case "selecao":
      return SelecaoScene;
    case "validacao":
      return ValidacaoScene;
    case "resposta":
      return RespostaScene;
  }
}


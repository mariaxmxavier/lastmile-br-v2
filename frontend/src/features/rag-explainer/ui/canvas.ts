/**
 * Explainer register tokens and motion helpers. The canvas is black with white text and one accent,
 * red-500. These values are the register's own: they exist only inside the console stage.
 */
import { Easing, interpolate, spring } from "remotion";

export const FPS = 30;
export const WIDTH = 1280;
export const HEIGHT = 720;

export const INK = "#000000";
export const WHITE = "#ffffff";
/** White at 62%: 7.3:1 on black. Secondary text. */
export const DIM = "rgba(255,255,255,0.62)";
/** White at 24%: rules, borders and idle strokes. Never text. */
export const LINE = "rgba(255,255,255,0.24)";
/** red-500 from tokens.css. Fills, strokes and large type only: it is 4.4:1 on black. */
export const RED = "#ea1d2c";

export const MONO = 'var(--font-mono, ui-monospace, "Cascadia Mono", Consolas, monospace)';
export const UI = 'var(--font-ui, -apple-system, "Segoe UI", system-ui, sans-serif)';
export const DISPLAY = 'var(--font-display, "Arial Narrow", sans-serif)';

const OUT = Easing.bezier(0.16, 1, 0.3, 1);

/** 0 to 1 over `duration` frames from `start`, exponential ease-out. */
export function ramp(frame: number, start: number, duration: number): number {
  return interpolate(frame, [start, start + duration], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: OUT,
  });
}

/** A damped spring that starts at `delay`. Settled (1) for any frame past its run. */
export function settle(frame: number, delay = 0, damping = 22, stiffness = 120): number {
  return spring({ frame: Math.max(0, frame - delay), fps: FPS, config: { damping, stiffness, mass: 1 } });
}

/** Shortens long text for the canvas. The full text stays in the trace. */
export function clip(text: string, max: number): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
}

export interface Segment {
  text: string;
  redaction?: { replacement: string };
}

/** Splits the raw input at each redacted original, in order, so the guardrail scene can morph them in place. */
export function segmentByRedactions(
  input: string,
  redactions: readonly { original: string; replacement: string }[],
): Segment[] {
  const segments: Segment[] = [];
  let cursor = 0;
  for (const redaction of redactions) {
    const at = input.indexOf(redaction.original, cursor);
    if (at < 0 || redaction.original === "") continue;
    if (at > cursor) segments.push({ text: input.slice(cursor, at) });
    segments.push({ text: redaction.original, redaction: { replacement: redaction.replacement } });
    cursor = at + redaction.original.length;
  }
  if (cursor < input.length) segments.push({ text: input.slice(cursor) });
  return segments;
}

/** A window of at most `max` characters that keeps the first matched term in view. */
export function windowAround(
  text: string,
  terms: readonly string[],
  max: number,
): { text: string; offset: number } {
  if (text.length <= max) return { text, offset: 0 };
  const first = terms.map((term) => text.indexOf(term)).filter((at) => at >= 0).sort((a, b) => a - b)[0] ?? 0;
  const offset = Math.max(0, Math.min(first - Math.floor(max / 4), text.length - max));
  return { text: text.slice(offset, offset + max), offset };
}

export interface Span {
  start: number;
  length: number;
}

/** Non-overlapping spans of each matched term inside the (windowed) text. */
export function termSpans(text: string, terms: readonly string[]): Span[] {
  const spans: Span[] = [];
  for (const term of terms) {
    const start = text.indexOf(term);
    if (start >= 0 && term !== "" && !spans.some((s) => start < s.start + s.length && s.start < start + term.length)) {
      spans.push({ start, length: term.length });
    }
  }
  return spans.sort((a, b) => a.start - b.start);
}

export const STATUS_LABEL: Record<"answered" | "unknown" | "unsafe_question", string> = {
  answered: "respondida",
  unknown: "sem confirmação",
  unsafe_question: "bloqueada",
};

export function formatValue(value: string | boolean): string {
  return typeof value === "boolean" ? String(value) : value;
}

// Flat, filled icons for the campaign register (no outlines, one 24px grid).
import type { RankingPrize } from "./types";

interface IconProps {
  className?: string;
  size?: number;
}

export function MotorbikeIcon({ className, size = 24 }: IconProps) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <circle cx="5.5" cy="16.5" r="3.5" fill="currentColor" />
      <circle cx="18.5" cy="16.5" r="3.5" fill="currentColor" />
      <circle cx="5.5" cy="16.5" r="1.4" fill="var(--surface-0)" />
      <circle cx="18.5" cy="16.5" r="1.4" fill="var(--surface-0)" />
      <path d="M8 14.5h6.5l2.2-5H19l1 2.6-2.4 3.9h-1.5L13 13H9.4z" fill="currentColor" />
      <path d="M14.2 6h2.6l.9 3.5h-1.6z" fill="currentColor" />
      <rect x="6" y="10" width="6" height="2.6" rx="1.3" fill="currentColor" />
    </svg>
  );
}

export function CashIcon({ className, size = 24 }: IconProps) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <rect x="2" y="6" width="20" height="12" rx="2.5" fill="currentColor" />
      <circle cx="12" cy="12" r="3" fill="var(--surface-0)" />
      <circle cx="5.5" cy="12" r="1.1" fill="var(--surface-0)" />
      <circle cx="18.5" cy="12" r="1.1" fill="var(--surface-0)" />
    </svg>
  );
}

export function FlagIcon({ className, size = 24 }: IconProps) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <rect x="4" y="3" width="2.4" height="19" rx="1.2" fill="currentColor" />
      <path d="M6.4 4h12.6l-3 4.5 3 4.5H6.4z" fill="currentColor" />
    </svg>
  );
}

export function LockIcon({ className, size = 24 }: IconProps) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path
        d="M7.5 10V7.8a4.5 4.5 0 0 1 9 0V10h-2.4V7.8a2.1 2.1 0 0 0-4.2 0V10z"
        fill="currentColor"
      />
      <rect x="5" y="10" width="14" height="11" rx="2.5" fill="currentColor" />
      <circle cx="12" cy="15.5" r="1.6" fill="var(--surface-0)" />
    </svg>
  );
}

export function StarIcon({ className, size = 24 }: IconProps) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path
        d="M12 2.5l2.9 6 6.6.8-4.9 4.5 1.3 6.5L12 17l-5.9 3.3 1.3-6.5-4.9-4.5 6.6-.8z"
        fill="currentColor"
      />
    </svg>
  );
}

export function CheckIcon({ className, size = 24 }: IconProps) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M9.5 16.2 5.3 12l-1.8 1.8 6 6L20.5 8.8 18.7 7z" fill="currentColor" />
    </svg>
  );
}

export function PrizeIcon({ prize, className, size }: IconProps & { prize: RankingPrize }) {
  if (prize === "MOTORCYCLE") return <MotorbikeIcon className={className} size={size} />;
  if (prize === "NONE") return null;
  return <CashIcon className={className} size={size} />;
}

// ---------- Badge emblems ----------
// One authored flat emblem per badge (campaign palette, no outlines). Locked badges draw
// the same emblem as a single-tone silhouette, so the courier sees what they are chasing.

type EmblemRole = "ground" | "figure" | "accent" | "detail";
type EmblemPalette = Record<EmblemRole, string>;

const SILHOUETTE_INK = "color-mix(in srgb, var(--ink-600) 40%, var(--line-200))";

const SILHOUETTE: EmblemPalette = {
  ground: "var(--line-200)",
  figure: SILHOUETTE_INK,
  accent: SILHOUETTE_INK,
  detail: SILHOUETTE_INK,
};

type EmblemKind = "first-delivery" | "streak" | "score" | "routes" | "diamond" | "generic";

// iFood palette: black, red, white; gold only as a medal accent. Earned emblems stay below the
// neon completed-mission card in loudness: one red-500 ground at most per row.
const EMBLEM_COLORS: Record<EmblemKind, EmblemPalette> = {
  "first-delivery": {
    ground: "var(--red-500)",
    figure: "var(--ink-900)",
    accent: "var(--mustard-400)",
    detail: "var(--surface-0)",
  },
  streak: {
    ground: "var(--ink-900)",
    figure: "var(--red-500)",
    accent: "var(--mustard-400)",
    detail: "var(--surface-0)",
  },
  score: {
    ground: "var(--red-50)",
    figure: "var(--ink-900)",
    accent: "var(--surface-0)",
    detail: "var(--ink-900)",
  },
  routes: {
    ground: "var(--red-50)",
    figure: "var(--ink-900)",
    accent: "var(--red-500)",
    detail: "var(--surface-0)",
  },
  diamond: {
    ground: "var(--ink-900)",
    figure: "var(--surface-0)",
    accent: "var(--red-50)",
    detail: "var(--surface-0)",
  },
  generic: {
    ground: "var(--red-50)",
    figure: "var(--ink-900)",
    accent: "var(--ink-900)",
    detail: "var(--ink-900)",
  },
};

// Ids from the gamification contract (listBadges examples); names are the fallback.
const EMBLEM_BY_ID: Record<string, EmblemKind> = {
  bdg_first_delivery: "first-delivery",
  bdg_streak_7: "streak",
  bdg_score_3_month: "score",
  bdg_fifty_routes: "routes",
  bdg_diamante: "diamond",
};

function emblemKind(id: string, name: string): EmblemKind {
  const byId = EMBLEM_BY_ID[id];
  if (byId) return byId;
  const n = name.toLowerCase();
  if (n.includes("primeira")) return "first-delivery";
  if (n.includes("sequ")) return "streak";
  if (n.includes("score")) return "score";
  if (n.includes("rota")) return "routes";
  if (n.includes("diamante")) return "diamond";
  return "generic";
}

function EmblemArt({ kind, c }: { kind: EmblemKind; c: EmblemPalette }) {
  switch (kind) {
    case "first-delivery":
      // Delivery bag with a "1" on its face.
      return (
        <>
          <circle cx="28" cy="28" r="26" style={{ fill: c.ground }} />
          <rect x="15" y="20" width="26" height="22" rx="3" style={{ fill: c.figure }} />
          <rect x="13" y="15" width="30" height="7" rx="2.5" style={{ fill: c.accent }} />
          <path d="M24.6 28.6 29 25.4h3.1V38h-3.6v-8.1l-2.4 1.6z" style={{ fill: c.detail }} />
        </>
      );
    case "streak":
      // Flame on a hexagon: days in a row without a gap.
      return (
        <>
          <path d="M28 2 50.5 15v26L28 54 5.5 41V15z" style={{ fill: c.ground }} />
          <path
            d="M28 11c4.6 6.6 11 10.6 11 20.2a11 11 0 0 1-22 0c0-6 3.6-9 5.6-13.6 1.7 3.4 2.8 5.2 5 6.6.3-4.6-.6-8.6.4-13.2z"
            style={{ fill: c.figure }}
          />
          <path
            d="M28 27.5c3 3 5.2 5.2 5.2 8.4a5.2 5.2 0 0 1-10.4 0c0-3.2 2.2-5.4 5.2-8.4z"
            style={{ fill: c.accent }}
          />
          <circle cx="28" cy="37" r="1.8" style={{ fill: c.detail }} />
        </>
      );
    case "score":
      // Shield with the three Score steps, all filled.
      return (
        <>
          <path d="M28 3 49 10v17c0 13-9 22-21 26C16 49 7 40 7 27V10z" style={{ fill: c.ground }} />
          <rect x="15" y="31" width="7" height="10" rx="1.5" style={{ fill: c.figure }} />
          <rect x="24.5" y="25" width="7" height="16" rx="1.5" style={{ fill: c.figure }} />
          <rect x="34" y="18" width="7" height="23" rx="1.5" style={{ fill: c.figure }} />
          <rect x="34" y="18" width="7" height="4" rx="1.5" style={{ fill: c.accent }} />
        </>
      );
    case "routes":
      // A winding route from a start dot to a map pin.
      return (
        <>
          <rect x="3" y="3" width="50" height="50" rx="15" style={{ fill: c.ground }} />
          <path
            d="M15 42c0-9 12-6 13-13s12-1 12-6"
            style={{ fill: "none", stroke: c.figure, strokeWidth: 4, strokeLinecap: "round" }}
          />
          <circle cx="15" cy="42" r="4.5" style={{ fill: c.figure }} />
          <circle cx="15" cy="42" r="1.8" style={{ fill: c.detail }} />
          <path
            d="M40 6a7.5 7.5 0 0 1 7.5 7.5C47.5 19 40 26 40 26s-7.5-7-7.5-12.5A7.5 7.5 0 0 1 40 6z"
            style={{ fill: c.figure }}
          />
          <circle cx="40" cy="13.5" r="2.8" style={{ fill: c.accent }} />
        </>
      );
    case "diamond":
      // Cut gem on an octagon: the Fidelidade top tier.
      return (
        <>
          <path d="M17 3h22l14 14v22L39 53H17L3 39V17z" style={{ fill: c.ground }} />
          <path d="M17 22.5 23 14h10l6 8.5L28 43z" style={{ fill: c.figure }} />
          <path d="M23 14h10l6 8.5H17z" style={{ fill: c.accent }} />
          <path d="M28 22.5h11L28 43z" style={{ fill: c.detail, fillOpacity: 0.45 }} />
        </>
      );
    default:
      return (
        <>
          <circle cx="28" cy="28" r="26" style={{ fill: c.ground }} />
          <path
            d="M28 13l4 8.4 9.2 1.1-6.8 6.3 1.8 9.1L28 33.4l-8.2 4.5 1.8-9.1-6.8-6.3 9.2-1.1z"
            style={{ fill: c.figure }}
          />
        </>
      );
  }
}

export function BadgeEmblem({
  id,
  name,
  locked,
  className,
  size = 56,
}: IconProps & { id: string; name: string; locked: boolean }) {
  const kind = emblemKind(id, name);
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 56 56"
      aria-hidden="true"
      focusable="false"
      data-emblem={kind}
      data-locked={locked}
    >
      <EmblemArt kind={kind} c={locked ? SILHOUETTE : EMBLEM_COLORS[kind]} />
    </svg>
  );
}

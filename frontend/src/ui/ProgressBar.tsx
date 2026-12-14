import styles from "./ProgressBar.module.css";

interface ProgressBarProps {
  /** Progress from 0 to 100. Values outside the range are clamped. */
  value: number;
  label: string;
  tone?: "red" | "money" | "mint";
}

export function ProgressBar({ value, label, tone = "red" }: ProgressBarProps) {
  const clamped = Math.min(100, Math.max(0, value));
  return (
    <div
      className={styles.track}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={clamped}
    >
      <div className={styles.fill} data-tone={tone} style={{ width: `${clamped}%` }} />
    </div>
  );
}

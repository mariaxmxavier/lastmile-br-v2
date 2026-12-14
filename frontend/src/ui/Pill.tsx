import type { ReactNode } from "react";
import styles from "./Pill.module.css";

interface PillProps {
  children: ReactNode;
  tone?: "money" | "red" | "ink" | "neutral";
}

export function Pill({ children, tone = "neutral" }: PillProps) {
  return <span className={styles.pill} data-tone={tone}>{children}</span>;
}

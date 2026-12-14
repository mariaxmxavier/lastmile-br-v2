import styles from "./SimulatedLabel.module.css";

/** Marks mock numbers so they are never presented as real data. */
export function SimulatedLabel() {
  return <span className={styles.label}>simulado</span>;
}

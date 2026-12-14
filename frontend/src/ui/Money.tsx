import { formatBRL } from "./formatMoney";
import styles from "./Money.module.css";

interface MoneyProps {
  value: number;
  tone?: "money" | "ink";
}

export function Money({ value, tone = "ink" }: MoneyProps) {
  return <span className={styles.money} data-tone={tone}>{formatBRL(value)}</span>;
}

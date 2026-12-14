import Link from "next/link";
import styles from "./routes.module.css";

interface ScreenHeaderProps {
  title: string;
  subtitle?: string;
  backHref?: string;
}

/** Centered uppercase header, as in the courier app ("ROTAS DISPONÍVEIS"). */
export function ScreenHeader({ title, subtitle, backHref }: ScreenHeaderProps) {
  return (
    <header className={styles.header}>
      {backHref ? (
        <Link href={backHref} className={styles.back} aria-label="Voltar">
          <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path
              d="M15 5l-7 7 7 7"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.25"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </Link>
      ) : null}
      <p className={styles.headerTitle}>{title}</p>
      {subtitle ? <p className={styles.headerSubtitle}>{subtitle}</p> : null}
    </header>
  );
}

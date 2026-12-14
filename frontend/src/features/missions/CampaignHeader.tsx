import { FlagIcon, StarIcon, MotorbikeIcon } from "./icons";
import styles from "./missions.module.css";

const JUMPS = [
  { href: "#missoes", label: "Missões", Icon: FlagIcon },
  { href: "#badges", label: "Badges", Icon: StarIcon },
  { href: "#ranking", label: "Ranking", Icon: MotorbikeIcon },
];

export function CampaignHeader() {
  return (
    <header className={styles.hero}>
      <div className={styles.heroRow}>
        <h1 className={styles.heroTitle}>
          <span className={styles.thin}>Missões</span>
          <span className={styles.heavy}>da semana</span>
        </h1>
        <svg className={styles.heroTrail} viewBox="0 0 180 150" fill="none" aria-hidden="true">
          <circle cx="118" cy="55" r="44" fill="var(--red-50)" />
          <path d="M5 98C40 102 31 62 64 62s40 66 100 57" stroke="currentColor" strokeWidth="2" strokeDasharray="4 6" />
        </svg>
        <img className={styles.heroArt} src="/illustrations/courier-flag.svg" alt="" width={168} height={152} />
      </div>
      <nav aria-label="Seções de Missões">
        <ul className={styles.jumps}>
          {JUMPS.map((jump) => (
            <li key={jump.href}>
              <a className={styles.jump} href={jump.href}>
                <jump.Icon size={18} />{jump.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </header>
  );
}

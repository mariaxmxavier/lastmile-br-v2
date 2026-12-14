"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import styles from "./BottomNav.module.css";

/*
 * Authored 24px icons, one 1.75 stroke. Each icon has a `shape` (outlined at rest,
 * filled when the tab is active) and optional `detail` marks that flip from ink to
 * the surface colour so they stay legible on the filled shape. The swap lives in CSS.
 */
const ICONS = {
  home: (
    <path
      className={styles.shape}
      d="M4 10.4 12 4l8 6.4V19a1 1 0 0 1-1 1h-4.25v-5.25h-5.5V20H5a1 1 0 0 1-1-1z"
    />
  ),
  earnings: (
    <>
      <path className={styles.line} d="M6.5 6.5 15.6 4a1 1 0 0 1 1.27.96V6.5" />
      <rect className={styles.shape} x="3.5" y="6.5" width="17" height="13" rx="2.5" />
      <circle className={styles.detail} cx="16.25" cy="13" r="1.4" />
    </>
  ),
  missions: (
    <>
      <path className={styles.line} d="M6 21V4" />
      <path className={styles.shape} d="M6 4.75h12l-2.75 4.25L18 13.25H6z" />
    </>
  ),
  assistant: (
    <>
      <path
        className={styles.shape}
        d="M5.5 4.75h13a2 2 0 0 1 2 2v8.5a2 2 0 0 1-2 2H11l-4.5 3.5v-3.5h-1a2 2 0 0 1-2-2v-8.5a2 2 0 0 1 2-2z"
      />
      <circle className={styles.detail} cx="8.5" cy="11" r="1.15" />
      <circle className={styles.detail} cx="12" cy="11" r="1.15" />
      <circle className={styles.detail} cx="15.5" cy="11" r="1.15" />
    </>
  ),
  profile: (
    <>
      <circle className={styles.shape} cx="12" cy="8.25" r="3.75" />
      <path className={styles.shape} d="M4.75 20a7.25 7.25 0 0 1 14.5 0z" />
    </>
  ),
} satisfies Record<string, ReactNode>;

export const NAV_ITEMS = [
  { href: "/", label: "Início", icon: "home" },
  { href: "/ganhos", label: "Ganhos", icon: "earnings" },
  { href: "/missoes", label: "Missões", icon: "missions" },
  { href: "/assistente", label: "Assistente", icon: "assistant" },
  { href: "/perfil", label: "Perfil", icon: "profile" },
] as const;

function NavIcon({ name }: { name: keyof typeof ICONS }) {
  return (
    <svg className={styles.icon} viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false">
      {ICONS[name]}
    </svg>
  );
}

export function BottomNav() {
  const pathname = usePathname();
  return (
    <nav className={styles.nav} aria-label="Principal">
      <ul className={styles.list}>
        {NAV_ITEMS.map((item) => {
          const active = pathname === item.href;
          return (
            <li key={item.href} className={styles.item}>
              <Link
                href={item.href}
                className={styles.link}
                aria-current={active ? "page" : undefined}
                data-active={active}
              >
                <NavIcon name={item.icon} />
                <span className={styles.label}>{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

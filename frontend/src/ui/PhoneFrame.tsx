"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import styles from "./PhoneFrame.module.css";

export function PhoneFrame({ children }: { children: ReactNode }) {
  const viewport = useRef<HTMLDivElement>(null);
  const gesture = useRef<{ id: number; y: number; top: number } | null>(null);
  const dragged = useRef(false);
  const pathname = usePathname();

  useEffect(() => {
    if (viewport.current) viewport.current.scrollTop = 0;
  }, [pathname]);

  return (
    <div className={styles.frame}>
      <div className={styles.glass}>
        <div className={styles.viewport} ref={viewport}
          onPointerDown={(event) => {
            dragged.current = false;
            if (event.pointerType !== "mouse" || event.button !== 0 ||
                (event.target as Element).closest("input, textarea, select, [contenteditable=true], [role=dialog]")) return;
            gesture.current = { id: event.pointerId, y: event.clientY, top: event.currentTarget.scrollTop };
          }}
          onPointerMove={(event) => {
            const start = gesture.current;
            if (!start || start.id !== event.pointerId || event.buttons !== 1) return;
            const distance = start.y - event.clientY;
            if (!dragged.current && Math.abs(distance) < 6) return;
            dragged.current = true;
            event.currentTarget.setPointerCapture(event.pointerId);
            event.currentTarget.scrollTop = start.top + distance;
          }}
          onDragStart={(event) => { if (gesture.current) event.preventDefault(); }}
          onPointerUp={() => { gesture.current = null; }}
          onPointerCancel={() => { gesture.current = null; }}
          onPointerLeave={() => { if (!dragged.current) gesture.current = null; }}
          onClickCapture={(event) => {
            if (dragged.current && event.detail > 0) {
              event.preventDefault();
              event.stopPropagation();
              dragged.current = false;
            }
          }}
        >{children}</div>
      </div>
    </div>
  );
}

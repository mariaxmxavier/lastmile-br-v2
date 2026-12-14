import type { Stop } from "./model";
import styles from "./routes.module.css";

interface StopTimelineProps {
  stops: Stop[];
  /** "list": before accepting, destinations show only the district. */
  detail?: boolean;
  /** Stop kind the current step is about; its dots turn red. */
  active?: Stop["kind"];
}

export function StopTimeline({ stops, detail = false, active }: StopTimelineProps) {
  return (
    <ol className={styles.timeline} data-detail={detail} aria-label="Paradas da rota">
      {stops.map((stop, index) => {
        const isActive = active !== undefined && stop.kind === active;
        const showName = detail || stop.kind === "STORE";
        return (
          <li
            key={`${stop.kind}-${stop.name}-${index}`}
            className={styles.stop}
            data-kind={stop.kind}
            data-active={isActive}
            aria-current={isActive ? "step" : undefined}
          >
            <span className={styles.stopKind}>{stop.kind === "STORE" ? "Retirada" : "Entrega"}</span>
            {showName ? (
              <>
                <span className={styles.stopName}>{stop.name}</span>
                <span className={styles.stopDistrict}>{stop.district}</span>
              </>
            ) : (
              <span className={styles.stopName}>{stop.district}</span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

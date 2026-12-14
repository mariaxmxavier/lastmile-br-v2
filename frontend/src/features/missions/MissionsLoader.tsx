"use client";

import { useEffect, useState } from "react";
import { loadMissionsScreen, type MissionsScreenData } from "./load";
import styles from "./missions.module.css";
import { MissionsScreen } from "./MissionsScreen";

/**
 * Loads in the browser: the demo proxy base URL is relative, and the runtime mode, scenario
 * overrides and request panel only exist on the client.
 */
export function MissionsLoader() {
  const [data, setData] = useState<MissionsScreenData | null>(null);

  useEffect(() => {
    let active = true;
    void loadMissionsScreen().then((loaded) => {
      if (active) setData(loaded);
    });
    return () => {
      active = false;
    };
  }, []);

  if (data) return <MissionsScreen data={data} />;
  return (
    <div className={styles.screen} aria-busy="true">
      <p className={styles.sectionLead} role="status">
        Carregando suas missões…
      </p>
    </div>
  );
}

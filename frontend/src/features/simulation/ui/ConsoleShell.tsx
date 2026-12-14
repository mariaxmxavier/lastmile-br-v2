"use client";

import { Fragment, useState, type ReactNode } from "react";
import { ExplainerView } from "../../rag-explainer/ui/ExplainerView";
import { useSimulation } from "../useSimulation";
import { DataflowPanel } from "./DataflowPanel";
import { ModeToggle } from "./ModeToggle";
import { ScenarioPanel } from "./ScenarioPanel";
import styles from "./ConsoleShell.module.css";

/**
 * Three columns side by side: scenario controls, the phone frame (children), and the request
 * dataflow panel. The phone mounts only when the ready gate is open, so no screen request
 * can run before the live demo data is reseeded.
 */
export function ConsoleShell({ children }: { children: ReactNode }) {
  const sim = useSimulation();
  const resetting = sim.gate === "resetting";
  const [view, setView] = useState<"app" | "rag">("app");
  // The explainer mounts on first use and then stays mounted, so its run survives a trip back to the app.
  const [ragOpened, setRagOpened] = useState(false);

  function selectView(next: "app" | "rag") {
    if (next === "rag") setRagOpened(true);
    setView(next);
  }

  return (
    <div className={styles.shell} data-view={view}>
      <div className={styles.side}>
        <div className={styles.viewSwitch} role="group" aria-label="Visão do palco">
          {(["app", "rag"] as const).map((option) => (
            <button
              key={option}
              type="button"
              className={styles.viewOption}
              aria-pressed={view === option}
              onClick={() => selectView(option)}
            >
              {option === "app" ? "App" : "RAG"}
            </button>
          ))}
        </div>
        <ModeToggle mode={sim.mode} busy={resetting} notice={sim.notice} onSelect={(mode) => void sim.selectMode(mode)} />
        <ScenarioPanel
          scenarios={sim.scenarios}
          runner={sim.runner}
          gate={sim.gate}
          onSelect={(id) => void sim.selectScenario(id)}
          onNext={() => void sim.next()}
          onClear={sim.clearScenario}
          onReset={() => void sim.reset()}
        />
      </div>

      <div className={styles.stage}>
        {ragOpened ? (
          <div className={styles.explainerHost} hidden={view !== "rag"}>
            <ExplainerView mode={sim.mode} />
          </div>
        ) : null}
        {sim.gate === "ready" ? (
          <div className={styles.phoneHost} hidden={view === "rag"}>
            <Fragment key={sim.mode}>{children}</Fragment>
          </div>
        ) : sim.gate === "failed" ? (
          <p className={styles.gate} role="alert">
            {sim.gateError}
          </p>
        ) : (
          <p className={styles.gate} role="status">
            Restaurando dados da demonstração
          </p>
        )}
      </div>

      <div className={styles.side}>
        <DataflowPanel entries={sim.entries} onClear={sim.clearRequests} />
      </div>
    </div>
  );
}

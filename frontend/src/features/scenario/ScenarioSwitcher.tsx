"use client";

import { FEATURE_LABELS, SCENARIO_OPTIONS, enabledFeatureKeys } from "./model";
import { useScenario } from "./ScenarioContext";
import styles from "./Scenario.module.css";

/**
 * Demo controls: pick S01 or S05, see which LastMile capabilities are on, and reset the
 * database to the seeded facts. Mounted once, above the phone frame.
 */
export function ScenarioSwitcher() {
  const { status, scenario, features, error, lastReset, busy, select, reset } = useScenario();
  const active = scenario?.scenario_id ?? null;
  const enabled = enabledFeatureKeys(features);
  const controlsDisabled = busy || status === "loading" || status === "idle";

  return (
    <section className={styles.bar} aria-label="Cenário da demonstração">
      <div className={styles.row}>
        <span className={styles.title}>Demonstração</span>
        <div className={styles.options} role="group" aria-label="Escolher cenário">
          {SCENARIO_OPTIONS.map((option) => (
            <button
              key={option.id}
              type="button"
              className={styles.option}
              aria-pressed={active === option.id}
              disabled={controlsDisabled}
              onClick={() => void select(option.id)}
            >
              <span className={styles.optionId}>{option.label}</span>
              <span className={styles.optionText}>{option.description}</span>
            </button>
          ))}
        </div>
        <button type="button" className={styles.reset} disabled={controlsDisabled} onClick={() => void reset()}>
          {busy ? "Atualizando…" : "Reiniciar dados"}
        </button>
      </div>

      {status === "ready" && scenario && (
        <p className={styles.summary} aria-live="polite">
          {enabled.length === 0
            ? "Nenhum recurso LastMile neste cenário."
            : `Recursos ativos: ${enabled.map((key) => FEATURE_LABELS[key]).join(", ")}.`}
          {lastReset && (
            <span className={styles.resetNote}>
              {" "}
              Dados reiniciados: {lastReset.counts.couriers} entregadores, {lastReset.counts.deliveries} entregas.
            </span>
          )}
        </p>
      )}

      {status === "loading" && !scenario && <p className={styles.summary}>Carregando cenário…</p>}

      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
    </section>
  );
}

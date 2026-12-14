"use client";

import { useId } from "react";
import { Button } from "../../../ui/Button";
import type { GateStatus, ScenarioView } from "../useSimulation";
import type { RunnerState } from "../domain/types";
import styles from "./ScenarioPanel.module.css";

interface ScenarioPanelProps {
  scenarios: readonly ScenarioView[];
  runner: RunnerState;
  gate: GateStatus;
  onSelect: (id: string) => void;
  onNext: () => void;
  onClear: () => void;
  onReset: () => void;
}

/** Caption for the step Next will run, or the step that is running, or the outcome. */
function captionFor(views: readonly ScenarioView[], runner: RunnerState): string {
  const selected = views.find((view) => view.selected);
  if (!selected || runner.scenarioId === null) return "Escolha um cenário guiado ou use o app livremente.";
  const steps = selected.scenario.steps;
  if (runner.status === "complete") return "Cenário concluído. Use o app livremente ou escolha outro cenário.";
  const step = steps[runner.stepIndex];
  return step ? step.caption : "Cenário concluído.";
}

export function ScenarioPanel({ scenarios, runner, gate, onSelect, onNext, onClear, onReset }: ScenarioPanelProps) {
  const headingId = useId();
  const selected = scenarios.find((view) => view.selected);
  const total = selected?.scenario.steps.length ?? 0;
  const ready = gate === "ready";
  const running = runner.status === "running";
  const canNext = ready && selected !== undefined && (runner.status === "ready" || runner.status === "failed");
  const resetting = gate === "resetting";

  return (
    <section aria-labelledby={headingId} className={styles.panel}>
      <h2 id={headingId} className={styles.heading}>
        Cenários
      </h2>

      <div className={styles.guide}>
        <p className={styles.progress} aria-live="polite">
          {selected ? `Passo ${Math.min(runner.stepIndex + 1, total)} de ${total}` : "Nenhum cenário selecionado"}
        </p>
        <p className={styles.caption} aria-live="polite">
          {running ? "Em execução: " : ""}
          {captionFor(scenarios, runner)}
        </p>
        {runner.status === "failed" && runner.error ? (
          <p className={styles.failure} role="alert">
            {`${runner.error}. Toque em Avançar para tentar novamente.`}
          </p>
        ) : null}
        <div className={styles.actions}>
          <Button variant="primary" fullWidth disabled={!canNext} onClick={onNext}>
            Avançar
          </Button>
          <Button variant="outline" fullWidth disabled={resetting} onClick={onReset}>
            Restaurar dados
          </Button>
        </div>
        {selected ? (
          <button type="button" className={styles.clear} disabled={resetting} onClick={onClear}>
            Limpar cenário
          </button>
        ) : null}
      </div>

      <ul aria-label="Cenários" className={styles.list}>
        {scenarios.map((view) => {
          const { scenario } = view;
          const disabled = !view.enabled || !ready;
          return (
            <li key={scenario.id}>
              <button
                type="button"
                className={styles.item}
                aria-pressed={view.selected}
                disabled={disabled}
                onClick={() => onSelect(scenario.id)}
              >
                <span className={styles.itemTitle}>{scenario.title}</span>
                <span className={styles.itemDescription}>{scenario.description}</span>
                <span className={styles.itemMeta}>{`${scenario.steps.length} passos`}</span>
                {view.reason ? <span className={styles.reason}>{view.reason}</span> : null}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

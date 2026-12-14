"use client";

import { useId, useState, type KeyboardEvent } from "react";
import type { ConsoleMode } from "../domain/types";
import styles from "./ModeToggle.module.css";

interface ModeFacts {
  label: string;
  complexity: "low" | "medium";
  summary: string;
  pros: readonly string[];
  cons: readonly string[];
}

export const MODE_FACTS: Record<ConsoleMode, ModeFacts> = {
  fixture: {
    label: "Exemplos",
    complexity: "low",
    summary: "Exemplos do contrato da API.",
    pros: ["Funciona sem configuração", "Os dados são iguais a cada execução"],
    cons: ["As respostas são exemplos fixos", "Sem restauração de dados ou recuperação de gravação"],
  },
  live: {
    label: "Ao vivo",
    complexity: "medium",
    summary: "Requisições HTTP à API simulada.",
    pros: ["Testa validações, alterações de estado e o identificador da requisição", "Mostra as respostas da API"],
    cons: ["Precisa da API simulada em execução", "Os dados mudam durante o uso"],
  },
};

interface ModeToggleProps {
  mode: ConsoleMode;
  /** Disabled while the demo data reseeds, so a switch cannot race the reset. */
  busy: boolean;
  notice?: string;
  onSelect: (mode: ConsoleMode) => void;
}

export function ModeToggle({ mode, busy, notice, onSelect }: ModeToggleProps) {
  const [open, setOpen] = useState(false);
  const explainerId = useId();

  function closeOnEscape(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") setOpen(false);
  }

  return (
    <div className={styles.root} onKeyDown={closeOnEscape}>
      <div className={styles.row}>
        <div className={styles.toggle} role="group" aria-label="Modo dos dados">
          {(["fixture", "live"] as const).map((option) => (
            <button
              key={option}
              type="button"
              className={styles.option}
              aria-pressed={mode === option}
              disabled={busy}
              onClick={() => onSelect(option)}
            >
              {MODE_FACTS[option].label}
            </button>
          ))}
        </div>
        <button
          type="button"
          className={styles.explainerToggle}
          aria-expanded={open}
          aria-controls={explainerId}
          onClick={() => setOpen((current) => !current)}
        >
          Sobre os modos
        </button>
      </div>

      {notice ? (
        <p className={styles.notice} role="status">
          {notice}
        </p>
      ) : null}

      {open ? (
        <section id={explainerId} aria-label="Sobre os modos" className={styles.explainer}>
          {(["fixture", "live"] as const).map((option) => {
            const facts = MODE_FACTS[option];
            return (
              <div key={option} className={styles.mode}>
                <p className={styles.modeName}>{facts.label}</p>
                <p className={styles.summary}>{facts.summary}</p>
                <p className={styles.complexity}>{`Complexidade: ${facts.complexity === "low" ? "baixa" : "média"}`}</p>
                <h3 className={styles.subhead}>Vantagens</h3>
                <ul className={styles.points}>
                  {facts.pros.map((pro) => (
                    <li key={pro}>{pro}</li>
                  ))}
                </ul>
                <h3 className={styles.subhead}>Limitações</h3>
                <ul className={styles.points}>
                  {facts.cons.map((con) => (
                    <li key={con}>{con}</li>
                  ))}
                </ul>
              </div>
            );
          })}
          <p className={styles.why}>
            O modo Exemplos usa respostas fixas. O modo Ao vivo executa os mesmos fluxos
            com a API simulada.
          </p>
        </section>
      ) : null}
    </div>
  );
}

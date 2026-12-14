"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { RequestEvent, RequestOutcome } from "../../../api/requestEvents";
import { Button } from "../../../ui/Button";
import styles from "./DataflowPanel.module.css";

type Tone = RequestOutcome | "pending";

interface Outcome {
  tone: Tone;
  label: string;
}

function outcomeOf(event: RequestEvent): Outcome {
  if (event.phase === "started") return { tone: "pending", label: "Pendente" };
  switch (event.outcome) {
    case "success":
      return { tone: "success", label: "Sucesso" };
    case "client_error": {
      const code = codeOf(event.responseBody);
      return { tone: "client_error", label: code ? `Erro do cliente · ${code}` : "Erro do cliente" };
    }
    case "server_error":
      return { tone: "server_error", label: "Erro do servidor" };
    case "network_error":
      return { tone: "network_error", label: "Erro de rede" };
    default:
      return { tone: "pending", label: "Pendente" };
  }
}

function codeOf(body: unknown): string | undefined {
  if (typeof body !== "object" || body === null) return undefined;
  const code = (body as { code?: unknown }).code;
  return typeof code === "string" ? code : undefined;
}

function serviceLabel(service: string): string {
  const names: Record<string, string> = {
    assistant: "Assistente",
    delivery: "Entregas",
    gamification: "Missões",
    users: "Perfil",
  };
  return names[service] ?? service;
}

function pad(value: number, width = 2): string {
  return String(value).padStart(width, "0");
}

function clockOf(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "--:--:--.---";
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}.${pad(date.getMilliseconds(), 3)}`;
}

function durationOf(event: RequestEvent): string {
  if (event.phase === "started" || !event.endedAt) return "";
  const ms = Date.parse(event.endedAt) - Date.parse(event.startedAt);
  return Number.isNaN(ms) ? "" : `${Math.max(0, ms)} ms`;
}

function jsonOf(value: unknown): string {
  return JSON.stringify(value, null, 2) ?? "indefinido";
}

function EntryDetails({ event }: { event: RequestEvent }) {
  const headers = Object.entries(event.requestHeaders).map(([name, value]) => `${name}: ${value}`).join("\n");
  return (
    <div className={styles.details}>
      <dl className={styles.facts}>
        <dt>Modo</dt>
        <dd>{event.mode === "live" ? "Ao vivo" : "Exemplos"}</dd>
        <dt>Origem</dt>
        <dd>{event.source === "step" ? "Passo guiado" : "Tela"}</dd>
        {event.requestId ? (
          <>
            <dt>X-Request-ID</dt>
            <dd className={styles.mono}>{event.requestId}</dd>
          </>
        ) : null}
      </dl>

      <h4 className={styles.subhead}>Cabeçalhos da requisição</h4>
      <pre className={styles.code}>{headers}</pre>

      <h4 className={styles.subhead}>Corpo da requisição</h4>
      {event.requestBody === undefined ? (
        <p className={styles.none}>Sem corpo</p>
      ) : (
        <pre className={styles.code}>{jsonOf(event.requestBody)}</pre>
      )}

      <h4 className={styles.subhead}>Corpo da resposta</h4>
      {event.phase === "started" ? (
        <p className={styles.none}>Aguardando resposta</p>
      ) : event.responseBody === undefined ? (
        <p className={styles.none}>Sem corpo</p>
      ) : (
        <pre className={styles.code}>{jsonOf(event.responseBody)}</pre>
      )}
    </div>
  );
}

function EntryRow({ event }: { event: RequestEvent }) {
  const [open, setOpen] = useState(false);
  const outcome = outcomeOf(event);
  const pending = event.phase === "started";
  return (
    <li className={styles.entry}>
      <button
        type="button"
        className={styles.summary}
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        <span className={styles.line}>
          <span className={styles.time}>{clockOf(event.startedAt)}</span>
          <span className={styles.flow}>{`App → ${serviceLabel(event.service)}`}</span>
          <span className={styles.source}>{event.source === "step" ? "passo" : "tela"}</span>
        </span>
        <span className={styles.line}>
          <span className={styles.method}>{event.method}</span>
          <span className={styles.path}>{event.path}</span>
        </span>
        <span className={styles.line}>
          <span className={styles.status}>{pending ? "…" : (event.status ?? "—")}</span>
          <span className={styles.duration}>{durationOf(event)}</span>
          <span className={styles.pill} data-outcome={outcome.tone}>
            {outcome.label}
          </span>
        </span>
      </button>
      {open ? <EntryDetails event={event} /> : null}
    </li>
  );
}

export function DataflowPanel({
  entries,
  onClear,
}: {
  entries: readonly RequestEvent[];
  onClear: () => void;
}) {
  const headingId = useId();
  const listRef = useRef<HTMLOListElement>(null);
  const latestId = entries[entries.length - 1]?.id;

  // New entries land at the bottom, like a log. The side column is the scroll container, so the
  // newest entry is scrolled into view rather than the list's own scrollTop.
  useEffect(() => {
    const last = listRef.current?.lastElementChild as HTMLElement | null | undefined;
    last?.scrollIntoView?.({ block: "nearest" });
  }, [latestId]);

  return (
    <section aria-labelledby={headingId} className={styles.panel}>
      <div className={styles.header}>
        <h2 id={headingId} className={styles.heading}>Requisições</h2>
        <Button variant="outline" onClick={onClear} disabled={entries.length === 0}>
          Limpar requisições
        </Button>
      </div>
      <p className={styles.count}>
        {entries.length === 0
          ? "Nenhuma requisição ainda."
          : `${entries.length} ${entries.length === 1 ? "requisição" : "requisições"}, na ordem em que começaram.`}
      </p>
      {entries.length === 0 ? (
        <p className={styles.empty}>Avance em um cenário ou abra uma tela para ver as chamadas à API.</p>
      ) : null}
      <ol aria-label="Requisições" className={styles.list} ref={listRef}>
        {entries.map((event) => (
          <EntryRow key={event.id} event={event} />
        ))}
      </ol>
    </section>
  );
}

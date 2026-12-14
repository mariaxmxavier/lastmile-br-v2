"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, getClientMode } from "../../api/client";
import { Button } from "../../ui/Button";
import { Card } from "../../ui/Card";
import { formatBRL } from "../../ui/formatMoney";
import { SimulatedLabel } from "../../ui/SimulatedLabel";
import { ScreenHeader } from "./ScreenHeader";
import { StopTimeline } from "./StopTimeline";
import { clearCurrentRoute, readCurrentRoute, saveCurrentRoute } from "./handoff";
import { TOTAL_STEPS, applyStatus, breakdownOf, stepFor, stepsDone, type CurrentRoute } from "./model";
import styles from "./routes.module.css";

type LoadState = { kind: "loading" } | { kind: "none" } | { kind: "error" } | { kind: "ready"; route: CurrentRoute };

function connectedMode(): boolean {
  return getClientMode() === "live";
}

export function RouteInProgress() {
  const router = useRouter();
  const [state, setState] = useState<LoadState>({ kind: "loading" });
  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let alive = true;
    if (!connectedMode()) {
      const handed = readCurrentRoute();
      if (handed) {
        setState({ kind: "ready", route: handed });
        return;
      }
    }
    setState({ kind: "loading" });
    api
      .getCurrentRoute()
      .then((route) => {
        if (alive) setState(route ? { kind: "ready", route } : { kind: "none" });
      })
      .catch(() => {
        if (alive) setState({ kind: "error" });
      });
    return () => {
      alive = false;
    };
  }, [reload]);

  if (state.kind === "loading") {
    return (
      <div className={styles.page} aria-busy="true">
        <ScreenHeader title="Rota em andamento" />
        <div className={styles.skeleton} />
      </div>
    );
  }

  if (state.kind === "none") {
    return (
      <div className={styles.page}>
        <ScreenHeader title="Rota em andamento" backHref="/" />
        <div className={styles.empty}>
          <p className={styles.emptyTitle}>Você não tem rota em andamento</p>
          <p className={styles.emptyDetail}>Escolha uma rota disponível para começar seu corre.</p>
          <Button fullWidth onClick={() => router.push("/rotas")}>
            Ver rotas disponíveis
          </Button>
        </div>
      </div>
    );
  }

  if (state.kind === "error") {
    return (
      <div className={styles.page}>
        <ScreenHeader title="Rota em andamento" backHref="/" />
        <div className={styles.empty}>
          <p className={styles.emptyTitle}>Não deu para carregar sua rota</p>
          <p className={styles.emptyDetail} role="alert">Confira sua conexão e tente de novo.</p>
          <Button variant="outline" fullWidth onClick={() => setReload((current) => current + 1)}>
            Tentar de novo
          </Button>
        </div>
      </div>
    );
  }

  const route = state.route;
  const step = stepFor(route.status);

  function goHome() {
    clearCurrentRoute();
    router.push("/");
  }

  async function advance() {
    if (!step) return;
    setSending(true);
    setFailed(false);
    try {
      const response = await api.updateCurrentRouteStatus({ status: step.next });
      const updated = applyStatus(route, step.next, response);
      saveCurrentRoute(updated);
      setState({ kind: "ready", route: updated });
    } catch {
      setFailed(true);
    } finally {
      setSending(false);
    }
  }

  if (!step) {
    const breakdown = route.breakdown ?? breakdownOf(route);
    return (
      <div className={styles.page}>
        <ScreenHeader title="Rota concluída" />
        <Stepper done={TOTAL_STEPS} />
        <div className={styles.intro}>
          <h1 className={styles.title}>Entrega feita!</h1>
          <p className={styles.lede}>Esse valor entra no seu próximo repasse.</p>
        </div>
        <Card>
          <dl className={styles.breakdown} aria-label="Ganhos da rota">
            <div className={styles.breakdownRow}>
              <dt>Entrega</dt>
              <dd>{formatBRL(breakdown.base)}</dd>
            </div>
            <div className={styles.breakdownRow}>
              <dt>Promo</dt>
              <dd data-zero={breakdown.promo === 0}>{breakdown.promo > 0 ? `+${formatBRL(breakdown.promo)}` : formatBRL(0)}</dd>
            </div>
            <div className={styles.breakdownRow}>
              <dt>Fidelidade</dt>
              <dd data-zero={breakdown.loyalty === 0}>
                {breakdown.loyalty > 0 ? `+${formatBRL(breakdown.loyalty)}` : formatBRL(0)}
              </dd>
            </div>
            <div className={styles.breakdownTotal}>
              <dt>
                Total <SimulatedLabel />
              </dt>
              <dd>{formatBRL(breakdown.total)}</dd>
            </div>
          </dl>
        </Card>
        <div className={styles.actionBar}>
          <Button fullWidth onClick={goHome}>
            Voltar ao início
          </Button>
        </div>
      </div>
    );
  }

  const focusStop = route.stops.find((stop) => stop.kind === step.focus);

  return (
    <div className={styles.page}>
      <ScreenHeader title="Rota em andamento" subtitle={`Passo ${step.number} de ${TOTAL_STEPS}`} />
      <Stepper done={stepsDone(route.status)} />

      <div className={styles.intro}>
        <h1 className={styles.title}>{step.instruction}</h1>
        {focusStop ? (
          <p className={styles.lede}>
            {focusStop.name} · {focusStop.district}
          </p>
        ) : null}
      </div>

      <Card>
        <StopTimeline stops={route.stops} detail active={step.focus} />
      </Card>

      <div className={styles.actionBar}>
        {failed ? (
          <p className={styles.inlineError} role="alert">
            Não deu para confirmar. Toque de novo.
          </p>
        ) : null}
        <Button fullWidth onClick={() => void advance()} disabled={sending} aria-busy={sending}>
          {step.action}
        </Button>
        <Button
          variant="outline"
          fullWidth
          onClick={() => router.push(`/assistente?routeId=${encodeURIComponent(route.id)}`)}
        >
          Perguntar sobre esta rota
        </Button>
      </div>
    </div>
  );
}

function Stepper({ done }: { done: number }) {
  return (
    <ol className={styles.stepper} aria-label={`${done} de ${TOTAL_STEPS} passos concluídos`}>
      {Array.from({ length: TOTAL_STEPS }, (_, index) => (
        <li key={index} className={styles.segment} data-done={index < done} data-current={index === done} />
      ))}
    </ol>
  );
}

"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ApiError, api } from "../../api/client";
import { Button } from "../../ui/Button";
import { SimulatedLabel } from "../../ui/SimulatedLabel";
import { RouteCard } from "./RouteCard";
import { ScreenHeader } from "./ScreenHeader";
import { saveCurrentRoute } from "./handoff";
import type { Route } from "./model";
import styles from "./routes.module.css";

export const ROUTE_TAKEN_MESSAGE = "Essa rota já foi pega";

type ListState =
  | { kind: "loading" }
  | { kind: "ready"; routes: Route[] }
  | { kind: "error" };

interface Notice {
  title: string;
  detail: string;
}

export function AvailableRoutes() {
  const router = useRouter();
  const [list, setList] = useState<ListState>({ kind: "loading" });
  const [refreshing, setRefreshing] = useState(false);
  const [acceptingId, setAcceptingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);

  const load = useCallback(async () => {
    setRefreshing(true);
    try {
      const response = await api.listAvailableRoutes();
      setList({ kind: "ready", routes: response.routes });
    } catch {
      setList((current) => (current.kind === "ready" ? current : { kind: "error" }));
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function accept(route: Route) {
    setAcceptingId(route.id);
    setNotice(null);
    try {
      const accepted = await api.acceptRoute(route.id);
      saveCurrentRoute(accepted);
      router.push("/rota");
    } catch (error) {
      setAcceptingId(null);
      if (error instanceof ApiError && error.status === 409 && error.code === "ROUTE_IN_PROGRESS") {
        router.push("/rota");
        return;
      }
      if (error instanceof ApiError && error.status === 409 && error.code === "ROUTE_TAKEN") {
        setNotice({ title: ROUTE_TAKEN_MESSAGE, detail: "Atualizamos a lista com as rotas que ainda estão livres." });
        await load();
        return;
      }
      setNotice({ title: "Não deu para gerar a rota", detail: "Confira sua conexão e toque em Gerar rota de novo." });
    }
  }

  return (
    <div className={styles.page}>
      <ScreenHeader title="Rotas disponíveis" backHref="/" />

      <div className={styles.intro}>
        <h1 className={styles.title}>Escolha a melhor rota pra você</h1>
        <p className={styles.lede}>Ao tocar em gerar você garante que a rota seja só sua!</p>
        <p className={styles.sampleNote}>
          <SimulatedLabel /> Rotas e valores de exemplo
        </p>
      </div>

      <div aria-live="assertive" className={styles.noticeSlot}>
        {notice ? (
          <div className={styles.notice} role="alert">
            <p className={styles.noticeTitle}>{notice.title}</p>
            <p className={styles.noticeDetail}>{notice.detail}</p>
          </div>
        ) : null}
      </div>

      {list.kind === "loading" ? (
        <div className={styles.skeletonList} aria-busy="true" aria-label="Carregando rotas">
          <div className={styles.skeleton} />
          <div className={styles.skeleton} />
        </div>
      ) : null}

      {list.kind === "error" ? (
        <div className={styles.empty}>
          <p className={styles.emptyTitle}>Não deu para carregar as rotas</p>
          <p className={styles.emptyDetail}>Confira sua conexão e tente de novo.</p>
          <Button variant="outline" fullWidth onClick={() => void load()} disabled={refreshing}>
            Tentar de novo
          </Button>
        </div>
      ) : null}

      {list.kind === "ready" && list.routes.length === 0 ? (
        <div className={styles.empty}>
          <p className={styles.emptyTitle}>Nenhuma rota por aqui agora</p>
          <p className={styles.emptyDetail}>Fique Disponível no Início. Novas rotas aparecem nesta lista.</p>
          <Button variant="outline" fullWidth onClick={() => void load()} disabled={refreshing}>
            Atualizar lista
          </Button>
        </div>
      ) : null}

      {list.kind === "ready" && list.routes.length > 0 ? (
        <ul className={styles.routeList} aria-busy={refreshing}>
          {list.routes.map((route) => (
            <li key={route.id}>
              <RouteCard
                route={route}
                pending={acceptingId === route.id}
                disabled={acceptingId !== null}
                onAccept={(picked) => void accept(picked)}
              />
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

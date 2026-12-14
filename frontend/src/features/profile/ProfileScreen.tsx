"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "../../api/client";
import { Button } from "../../ui/Button";
import type { BadgeList, Courier, Loyalty } from "./format";
import { ProfileView } from "./ProfileView";
import styles from "./Profile.module.css";

type State =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; courier: Courier; loyalty: Loyalty; badges: BadgeList };

export function ProfileScreen() {
  const [state, setState] = useState<State>({ status: "loading" });

  const load = useCallback(async (isActive: () => boolean = () => true) => {
    setState({ status: "loading" });
    try {
      const [courier, loyalty, badges] = await Promise.all([api.getMe(), api.getLoyalty(), api.listBadges()]);
      if (isActive()) setState({ status: "ready", courier, loyalty, badges });
    } catch {
      if (isActive()) setState({ status: "error" });
    }
  }, []);

  useEffect(() => {
    let active = true;
    void load(() => active);
    return () => {
      active = false;
    };
  }, [load]);

  if (state.status === "ready") {
    return <ProfileView courier={state.courier} loyalty={state.loyalty} badges={state.badges} />;
  }

  return (
    <div className={styles.screen} aria-busy={state.status === "loading"}>
      <h1 className={styles.screenTitle}>Perfil</h1>
      {state.status === "loading" ? (
        <p className={styles.status} role="status">
          Carregando seu perfil…
        </p>
      ) : (
        <div className={styles.status} role="alert">
          <p>Não deu para carregar seu perfil. Confira sua conexão e tente de novo.</p>
          <Button variant="outline" fullWidth onClick={() => void load()}>
            Tentar de novo
          </Button>
        </div>
      )}
    </div>
  );
}

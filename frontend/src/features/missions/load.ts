import { api } from "../../api/client";
import { currentMonth } from "./format";
import type { Badge, Loaded, Mission, Ranking } from "./types";

export interface MissionsScreenData {
  missions: Loaded<Mission[]>;
  badges: Loaded<Badge[]>;
  ranking: Loaded<Ranking>;
  /** Courier name from the users contract, or null when getMe failed. The ranking's `me` carries no name. */
  courierName: string | null;
}

type LoaderApi = Pick<typeof api, "getMe" | "listMissions" | "listBadges" | "getRanking">;

function settle<T, R>(result: PromiseSettledResult<T>, pick: (value: T) => R): Loaded<R> {
  return result.status === "fulfilled" ? { ok: true, data: pick(result.value) } : { ok: false };
}

/** Loads every section independently so one failing contract does not blank the screen. */
export async function loadMissionsScreen(client: LoaderApi = api, now: Date = new Date()): Promise<MissionsScreenData> {
  const mePromise = client.getMe();
  const rankingPromise = mePromise.then((me) => client.getRanking({ city: me.city, month: currentMonth(now) }));

  const [missions, badges, ranking, me] = await Promise.allSettled([
    client.listMissions(),
    client.listBadges(),
    rankingPromise,
    mePromise,
  ]);

  return {
    missions: settle(missions, (v) => v.missions),
    badges: settle(badges, (v) => v.badges),
    ranking: settle(ranking, (v) => v),
    courierName: me.status === "fulfilled" && me.value.name ? me.value.name : null,
  };
}

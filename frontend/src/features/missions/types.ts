import type { components } from "../../api/generated/gamification";

type Schemas = components["schemas"];

export type Mission = Schemas["Mission"];
export type MissionPeriod = Schemas["MissionPeriod"];
export type Reward = Schemas["Reward"];
export type Badge = Schemas["Badge"];
export type Ranking = Schemas["Ranking"];
export type RankingEntry = Schemas["RankingEntry"];
export type RankingPrize = Schemas["RankingPrize"];
export type ClaimResult = Schemas["ClaimResult"];

/** The single API operation the claim flow needs; injectable for tests. */
export type ClaimMission = (missionId: string) => Promise<ClaimResult>;

/** A section's data, or the reason it could not load. */
export type Loaded<T> = { ok: true; data: T } | { ok: false };

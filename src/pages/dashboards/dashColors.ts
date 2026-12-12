import { FEEDER_COLORS, MAP_COLORS } from "@/pages/map/mapModel";
import type { PointCat } from "./dashModel";

// Colours of the dashboards map (phase 29), kept apart from the map itself so the map library loads only with the map.
export const CAT_COLOR: Record<PointCat, string> = { inst: MAP_COLORS.link, acc: MAP_COLORS.ok, reg: MAP_COLORS.reg, comm: MAP_COLORS.wait, issue: MAP_COLORS.back };
export const teamColor = (i: number) => FEEDER_COLORS[i % FEEDER_COLORS.length];
export type Show = { points: boolean; squares: boolean; trs: boolean };

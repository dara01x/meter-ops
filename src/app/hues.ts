// The calm colour of each page (card wash, icon tile, phase pill). Theme values live here, not in screens.
export const HUES = {
  blue: { color: "#2563a8", tint: "#e7f0fa" },
  teal: { color: "#0f8077", tint: "#e2f4f1" },
  gold: { color: "#b07a1e", tint: "#fbf1de" },
  violet: { color: "#5a52b5", tint: "#eeedfb" },
  green: { color: "#2c8650", tint: "#e5f3ea" },
  coral: { color: "#c0533c", tint: "#fbe9e3" },
  slate: { color: "#41566e", tint: "#eaeff5" },
} as const;
export type Hue = keyof typeof HUES;

/** Mix two #rrggbb colours (w = 0 gives a, 1 gives b). */
export function mixHex(a: string, b: string, w: number): string {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const x = p(a), y = p(b);
  return "#" + x.map((v, i) => Math.round(v + (y[i] - v) * w).toString(16).padStart(2, "0")).join("");
}

/** Each role's chip colour (users list, edit panel, My account). */
export const ROLE_HUE = { planner: "blue", supervisor: "gold", reviewer: "green", control: "teal", engineer: "coral", manager: "violet", payments: "gold", viewer: "teal", collector: "coral", admin: "slate" } as const;

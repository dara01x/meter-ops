import { iraqHour } from "@/lib/dates";
import type { StringKey } from "@/i18n/strings";

/** "Good morning" before noon in Iraq, "Good evening" after. */
export const greetingKey = (): StringKey => (iraqHour() < 12 ? "morning" : "evening");
export const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? name;

import type { Lang } from "./strings";

// Counts written the way people say them: "شخصان", "3 أشخاص", "11 شخصاً"; "1 person", "3 people".
type Forms = { ar: [string, string, string, string, string]; en: [string, string, string] };
const FORMS = {
  people: { ar: ["لا أحد بعد", "شخص واحد", "شخصان", "أشخاص", "شخصاً"], en: ["Nobody yet", "1 person", "people"] },
  installs: { ar: ["لا تركيبات", "تركيب واحد", "تركيبان", "تركيبات", "تركيباً"], en: ["No installations", "1 installation", "installations"] },
  trs: { ar: ["لا محولات", "محولة واحدة", "محولتان", "محولات", "محولة"], en: ["No transformers", "1 transformer", "transformers"] },
  tasks: { ar: ["لا مهام", "مهمة واحدة", "مهمتان", "مهام", "مهمة"], en: ["No tasks", "1 task", "tasks"] },
  meters: { ar: ["لا عدادات", "عداد واحد", "عدادان", "عدادات", "عداداً"], en: ["No meters", "1 meter", "meters"] },
} satisfies Record<string, Forms>;

export function countText(lang: Lang, n: number, what: keyof typeof FORMS): string {
  const f = FORMS[what];
  if (lang === "en") return n === 0 ? f.en[0] : n === 1 ? f.en[1] : `${n} ${f.en[2]}`;
  if (n === 0) return f.ar[0];
  if (n === 1) return f.ar[1];
  if (n === 2) return f.ar[2];
  return `${n} ${n <= 10 ? f.ar[3] : f.ar[4]}`;
}

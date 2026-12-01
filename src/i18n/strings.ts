// Every word on screen, in Arabic and English. Keys must exist in both (a test checks).
export type Lang = "ar" | "en";

export const strings = {
  ar: {
    appName: "نظام العدادات الذكية",
    company: "نوافذ الإعمار",
    switchLang: "English",
    signOut: "خروج",
    more: "المزيد",
    hello: "مرحباً",
    builtIn: "تُبنى في المرحلة",
    previewTitle: "معاينة",
    previewText: "تسجيل الدخول يأتي في المرحلة 2. اختر دوراً لترى قائمته:",
    previewUser: "مستخدم المعاينة",
    signOutLater: "تسجيل الخروج يعمل من المرحلة 2",
  },
  en: {
    appName: "Smart Meter Operations",
    company: "Nawafith Al-Emaar",
    switchLang: "عربي",
    signOut: "Sign out",
    more: "More",
    hello: "Hello",
    builtIn: "Built in phase",
    previewTitle: "Preview",
    previewText: "Sign-in comes in phase 2. Pick a role to see its menu:",
    previewUser: "Preview user",
    signOutLater: "Sign out works from phase 2",
  },
} as const;

export type StringKey = keyof (typeof strings)["ar"];

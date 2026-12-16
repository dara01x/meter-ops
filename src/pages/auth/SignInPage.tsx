import { useState, type FormEvent } from "react";
import { Icon } from "@/components/ui/Icon";
import { useLanguage } from "@/i18n/LanguageContext";
import type { StringKey } from "@/i18n/strings";
import { signIn, type AuthError } from "@/data/auth";
import { Field } from "./Field";
import type { Notice } from "@/app/session";

const ERR: Record<AuthError, StringKey> = {
  wrong: "errWrong", many: "errMany", network: "errNetwork", switchedOff: "errSwitchedOff", unknown: "errUnknown",
};

// Computer: navy brand panel beside a white form. Phone: navy top with the logo, and a white sheet with one rounded corner.
// Sign-in only: the administrator adds people in Users (2026-12-16); the mini form keeps its own sign-up until the switch.
export function SignInPage({ notice }: { notice?: Notice }) {
  const { t, toggle } = useLanguage();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<StringKey | null>(notice === "noAccess" ? "errNoAccess" : notice === "switchedOff" ? "errSwitchedOff" : null);
  const [badField, setBadField] = useState(false);
  const [f, setF] = useState({ email: "", password: "" });
  const set = (k: keyof typeof f) => (v: string) => { setF((x) => ({ ...x, [k]: v })); setBadField(false); };

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError(null);
    if (!f.email.trim() || !f.password) return setError("errFill");
    setBusy(true);
    const res = await signIn(f.email, f.password);
    setBusy(false);
    if (res) {
      setError(ERR[res]);
      setBadField(res === "wrong");
    }
    // On success the session listener opens the app.
  }

  // One form for every screen size (its classes change at md), so the page never has two email boxes.
  return (
    <div className="min-h-full bg-navy md:grid md:min-h-screen md:grid-cols-2 md:bg-paper">
      {/* computer: brand panel */}
      <section className="relative hidden flex-col overflow-hidden bg-gradient-to-br from-navy-800 via-navy to-navy-900 px-11 py-10 text-white md:flex">
        <span aria-hidden className="absolute inset-0 bg-[radial-gradient(60%_50%_at_85%_15%,rgba(212,152,54,.18),transparent_70%),radial-gradient(50%_45%_at_10%_95%,rgba(37,99,168,.35),transparent_70%)]" />
        <span aria-hidden className="absolute inset-0 opacity-[.07] [background-image:linear-gradient(rgba(255,255,255,.9)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.9)_1px,transparent_1px)] [background-size:44px_44px] [mask-image:radial-gradient(70%_60%_at_50%_40%,#000,transparent)]" />
        <div className="relative text-[12.5px] font-semibold text-navy-200">{t("tagline")}</div>
        <h1 className="relative mb-3 mt-auto max-w-[16ch] text-[34px] font-bold leading-tight">
          {t("heroLineA")}<span className="text-gold">{t("heroLineB")}</span>{t("heroLineC")}<span className="text-gold">{t("heroLineD")}</span>.
        </h1>
        <p className="relative mb-8 max-w-[42ch] text-[#c9d6e4]">{t("heroText")}</p>
        <div className="relative flex items-center gap-3.5 border-t border-white/[.12] pt-5">
          <span className="grid h-[52px] w-[52px] place-items-center rounded-tile border border-white/[.12] bg-white/[.07]">
            <img src="/brand/logo-mark-light.svg" alt="" className="w-8" />
          </span>
          <div><b className="block text-[14.5px]">{t("companyFull")}</b><small className="text-[12.5px] text-navy-200">{t("place")}</small></div>
        </div>
      </section>

      <div className="relative md:flex md:flex-col md:justify-center md:px-14 md:py-10">
        {/* phone: navy top */}
        <div className="relative h-[250px] overflow-hidden bg-gradient-to-br from-navy-800 via-navy to-navy-900 px-5 text-white md:hidden" style={{ paddingTop: "max(18px, env(safe-area-inset-top))" }}>
          <span aria-hidden className="absolute inset-0 bg-[radial-gradient(70%_60%_at_90%_10%,rgba(212,152,54,.22),transparent_70%),radial-gradient(60%_60%_at_0%_100%,rgba(37,99,168,.35),transparent_70%)]" />
          <div className="relative flex items-center justify-between">
            <span className="grid h-12 w-12 place-items-center rounded-tile bg-paper shadow-[0_10px_22px_-12px_rgba(0,0,0,.6)]">
              <img src="/brand/logo-mark.svg" alt="" className="w-8" />
            </span>
            <button onClick={toggle} className="rounded-full border border-white/[.22] bg-white/10 px-3 py-1 text-[12.5px]">{t("switchLang")}</button>
          </div>
          <p className="relative mb-0.5 mt-[26px] text-[22px] font-bold leading-snug">{t("appName")}</p>
          <p className="relative m-0 text-[13px] text-[#c9d6e4]">{t("place")}</p>
        </div>
        {/* computer: language switch */}
        <button onClick={toggle} className="transition-soft absolute top-[22px] hidden items-center gap-[7px] rounded-full border border-line bg-paper px-3.5 py-1.5 text-[13px] hover:border-navy-200 md:inline-flex [inset-inline-end:24px]">
          <Icon name="globe" className="h-[15px] w-[15px]" />{t("switchLang")}
        </button>

        <div className="relative -mt-[30px] min-h-[calc(100vh-220px)] bg-paper px-5 pb-8 pt-6 [border-start-start-radius:34px] md:mt-0 md:min-h-0 md:p-0 md:[border-start-start-radius:0]">
          <form onSubmit={submit} noValidate className="mx-auto w-full max-w-[380px]">
            <h2 className="m-0 mb-1 text-center text-[22px] font-bold leading-snug md:text-start md:text-[26px]">{t("welcome")}</h2>
            <p className="m-0 mb-5 text-center text-sm text-muted md:text-start">{t("welcomeSub")}</p>
            {error && (
              <div role="alert" className="mb-3.5 flex items-start gap-2.5 rounded-ctl border border-[#f3c7c2] bg-[#fdecea] px-3 py-2.5 text-[13.5px] text-bad">
                <span className="mt-0.5"><Icon name="alert" /></span><span>{t(error)}</span>
              </div>
            )}
            <Field id="email" label={t("email")} icon="mail" type="email" value={f.email} onChange={set("email")} autoComplete="username" ltr error={badField} />
            <Field id="password" label={t("password")} icon="lock" type="password" value={f.password} onChange={set("password")}
              autoComplete="current-password" error={badField} />
            <button type="submit" disabled={busy}
              className="transition-soft mt-1 flex w-full items-center justify-center gap-2 rounded-ctl bg-navy py-3 text-[15px] font-semibold text-white shadow-[0_10px_22px_-12px_rgba(5,30,57,.7)] hover:bg-navy-700 disabled:opacity-80">
              {busy && <span className="h-[17px] w-[17px] animate-spin rounded-full border-2 border-white/35 border-t-white" />}
              {busy ? t("signingIn") : t("signInBtn")}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

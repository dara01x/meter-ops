import { useEffect, useState, type FormEvent } from "react";
import { Icon } from "@/components/ui/Icon";
import { useLanguage } from "@/i18n/LanguageContext";
import type { StringKey } from "@/i18n/strings";
import { listTeams, signIn, signUp, type AuthError } from "@/data/auth";
import { Field } from "./Field";
import type { Notice } from "@/app/session";

const ERR: Record<AuthError, StringKey> = {
  wrong: "errWrong", many: "errMany", network: "errNetwork", emailUsed: "errEmailUsed", teamCode: "errTeamCode", switchedOff: "errSwitchedOff", unknown: "errUnknown",
};

// Computer: navy brand panel beside a white form. Phone: navy top with the logo, and a white sheet with one rounded corner.
export function SignInPage({ notice }: { notice?: Notice }) {
  const { t, toggle } = useLanguage();
  const [tab, setTab] = useState<"in" | "up">("in");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<StringKey | null>(notice === "noAccess" ? "errNoAccess" : notice === "switchedOff" ? "errSwitchedOff" : null);
  const [badField, setBadField] = useState<"login" | "code" | null>(null);
  const [teams, setTeams] = useState<string[]>([]);
  const [f, setF] = useState({ email: "", password: "", name: "", team: "", code: "" });
  const set = (k: keyof typeof f) => (v: string) => { setF((x) => ({ ...x, [k]: v })); setBadField(null); };
  const up = tab === "up";

  useEffect(() => { if (up && teams.length === 0) listTeams().then(setTeams); }, [up, teams.length]);
  const switchTab = (next: "in" | "up") => { setTab(next); setError(null); setBadField(null); };

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError(null);
    if (!f.email.trim() || !f.password || (up && (!f.name.trim() || !f.team || !f.code.trim()))) return setError("errFill");
    if (up && f.password.length < 8) return setError("errPassShort");
    setBusy(true);
    const res = up ? await signUp({ name: f.name, email: f.email, password: f.password, team: f.team, code: f.code }) : await signIn(f.email, f.password);
    setBusy(false);
    if (res) {
      setError(ERR[res]);
      setBadField(res === "wrong" ? "login" : res === "teamCode" ? "code" : null);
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
            <h2 className="m-0 mb-1 text-center text-[22px] font-bold leading-snug md:text-start md:text-[26px]">{up ? t("createTitle") : t("welcome")}</h2>
            <p className="m-0 mb-5 text-center text-sm text-muted md:text-start">{up ? t("createSub") : t("welcomeSub")}</p>
            <div className="mb-[18px] grid grid-cols-2 gap-1 rounded-tile border border-line bg-paper-2 p-1" role="tablist">
              {(["in", "up"] as const).map((k) => (
                <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => switchTab(k)}
                  className={`rounded-[10px] py-2 text-sm transition-soft ${tab === k ? "bg-paper font-semibold text-navy shadow-[0_1px_3px_rgba(5,30,57,.12)]" : "text-muted"}`}>
                  {k === "in" ? t("tabSignIn") : t("tabNew")}
                </button>
              ))}
            </div>
            {error && (
              <div role="alert" className="mb-3.5 flex items-start gap-2.5 rounded-ctl border border-[#f3c7c2] bg-[#fdecea] px-3 py-2.5 text-[13.5px] text-bad">
                <span className="mt-0.5"><Icon name="alert" /></span><span>{t(error)}</span>
              </div>
            )}
            {up && <Field id="name" label={t("fullName")} icon="user" value={f.name} onChange={set("name")} autoComplete="name" />}
            <Field id="email" label={t("email")} icon="mail" type="email" value={f.email} onChange={set("email")} autoComplete="username" ltr error={badField === "login"} />
            <Field id="password" label={t("password")} icon="lock" type="password" value={f.password} onChange={set("password")}
              autoComplete={up ? "new-password" : "current-password"} error={badField === "login"} hint={up ? t("passHint") : undefined} />
            {up && (
              <div className="grid grid-cols-2 gap-2.5">
                <Field id="team" label={t("team")} icon="teams">
                  <select id="team" value={f.team} onChange={(e) => set("team")(e.target.value)}
                    className="min-w-0 flex-1 bg-transparent px-2 py-[11px] text-[14.5px] outline-none focus:outline-none">
                    <option value="">{t("choose")}</option>
                    {teams.map((x) => <option key={x} value={x}>{x}</option>)}
                  </select>
                </Field>
                <Field id="code" label={t("teamCode")} icon="key" value={f.code} onChange={set("code")} autoComplete="off" ltr error={badField === "code"} />
              </div>
            )}
            <button type="submit" disabled={busy}
              className="transition-soft mt-1 flex w-full items-center justify-center gap-2 rounded-ctl bg-navy py-3 text-[15px] font-semibold text-white shadow-[0_10px_22px_-12px_rgba(5,30,57,.7)] hover:bg-navy-700 disabled:opacity-80">
              {busy && <span className="h-[17px] w-[17px] animate-spin rounded-full border-2 border-white/35 border-t-white" />}
              {busy ? t(up ? "creating" : "signingIn") : t(up ? "createBtn" : "signInBtn")}
            </button>
            {!up && <p className="mt-4 text-center text-[13px] text-muted">{t("forgot")} <b className="text-navy">{t("askAdmin")}</b></p>}
          </form>
        </div>
      </div>
    </div>
  );
}

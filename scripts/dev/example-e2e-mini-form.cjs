const { chromium, devices } = require("playwright"); const S = __dirname, P = "/tmp/claude-0/-home-user/474c46ef-2d5a-53f5-aa56-bbc912a6b45d/scratchpad/p14";
const U = "http://localhost:8766/";
async function login(p, who) { await p.goto(U); await p.fill("#em", `tmp-enc-${who}@example.com`); await p.fill("#pw", process.env.TEST_PASSWORD); await p.locator("#lb").click(); await p.waitForSelector(".hd", { timeout: 20000 }); }
(async () => {
  const b = await chromium.launch(); const errs = [];
  // ---- supervisor on a phone
  const ctx = await b.newContext({ ...devices["Pixel 7"], geolocation: { latitude: 33.7292, longitude: 44.6563, accuracy: 10 }, permissions: ["geolocation"] });
  const p = await ctx.newPage(); p.on("pageerror", (e) => errs.push(e.message));
  await p.goto(U); console.log(await p.locator("form input").evaluateAll((l) => l.map((x) => x.id)));
  await login(p, "sup");
  await p.fill("#technician", "فني تجربة"); console.log("hidden before:", await p.locator("#encPay").isHidden(), await p.locator("#encPhone").isHidden());
  await p.locator(".swr").click(); await p.waitForTimeout(200); console.log("visible after:", await p.locator("#encPay").isVisible(), await p.locator("#encPhone").isVisible());
  await p.fill("#cname", "زبون تجربة"); await p.fill("#phone", "0770 412 8831"); await p.fill("#area", "حي تجربة"); await p.fill("#feeder", "F-TEST"); await p.fill("#transformer", "T-TEST");
  await p.locator("input[name=mtype]").first().check({ force: true }); await p.fill("#new_serial", "99900011122");
  await p.locator("input[name=plan][value='2']").check({ force: true }); await p.waitForTimeout(200);
  await p.screenshot({ path: S + "/f-form.png", fullPage: true });
  await p.locator("#gpsb").click(); await p.waitForTimeout(1500);
  for (const [k, f] of [["new", "new"], ["final", "final"], ["seal_top", "st"], ["seal_bottom", "sb"], ["coupon", "cp"]]) { await p.locator(`input[data-ph=${k}]`).setInputFiles(`${P}/${f}.jpg`); await p.waitForTimeout(250); }
  console.log("left bar:", await p.locator("#left").innerText());
  await p.locator("#sub").click(); await p.waitForTimeout(1500); console.log("err without confirm:", await p.locator("#ferr").innerText());
  await p.locator(".ck").click(); await p.fill("#receipt", "٤٤٧١");
  console.log("left bar after:", await p.locator("#left").innerText());
  await p.locator("#sub").click(); await p.waitForTimeout(5000);
  console.log("msg:", (await p.locator(".msg").first().innerText().catch(() => "none")));
  await p.locator(".tabs button").nth(1).click(); await p.waitForTimeout(2000);
  console.log("mine enc cards:", await p.locator(".rc.enc").count(), (await p.locator(".rc.enc").first().innerText().catch(() => "")).replace(/\n/g, " | "));
  await p.screenshot({ path: S + "/f-mine.png" });
  // ---- payments officer on a computer
  const c2 = await b.newContext({ viewport: { width: 1280, height: 800 } }); const q = await c2.newPage(); q.on("pageerror", (e) => errs.push(e.message));
  await login(q, "pay"); await q.waitForTimeout(2500);
  console.log("pay tabs:", await q.locator(".tabs button").count(), "rows:", await q.locator("tr.click").count());
  await q.locator(".kp button").first().click(); await q.waitForTimeout(300); await q.locator("tr.click").first().click(); await q.waitForTimeout(2500);
  await q.screenshot({ path: S + "/f-pay.png" });
  await q.locator("#rec").click(); await q.waitForTimeout(300); await q.screenshot({ path: S + "/f-rec.png" });
  await q.locator("#ps").click(); await q.waitForTimeout(2500);
  console.log("after record:", (await q.locator(".dh .chip").first().innerText()));
  await q.locator("#cnl").click(); await q.fill("#pn", "اختبار إلغاء"); await q.locator("#ps").click(); await q.waitForTimeout(2500);
  console.log("after cancel:", (await q.locator(".dh .chip").first().innerText()));
  await q.screenshot({ path: S + "/f-pay2.png" });
  // ---- admin: lists plans, no records of encroachment
  const c3 = await b.newContext({ viewport: { width: 1280, height: 800 } }); const a = await c3.newPage(); a.on("pageerror", (e) => errs.push(e.message));
  await login(a, "adm"); const tabs = await a.locator(".tabs button").allInnerTexts(); console.log("admin tabs:", tabs.join(" / "));
  await a.locator(".tabs button", { hasText: /القوائم/ }).click(); await a.waitForTimeout(800); console.log("plan inputs:", await a.locator("#pl1, #pl2, #pl3").count());
  await a.locator(".tabs button", { hasText: /السجلات/ }).click(); await a.waitForTimeout(2500);
  console.log("records with TEST serial:", await a.getByText("99900011122").count());
  console.log("errors", errs); await b.close();
})();

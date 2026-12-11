const { chromium } = require("playwright");
(async () => { const b = await chromium.launch(); const errs = [];
  for (const [n, w] of [["d", 1300], ["p", 400]]) { const p = await (await b.newContext({ viewport: { width: w, height: 1000 } })).newPage();
    p.on("pageerror", (e) => errs.push(e.message)); await p.goto("file://" + __dirname + "/meter-ops-offline.html"); await p.waitForTimeout(500);
    for (const s of ["today", "form", "out", "send", "bad", "start"]) { await p.click(`[data-screen=${s}]`); await p.waitForTimeout(250); if (n === "d") await (await p.$(".stage")).screenshot({ path: `${__dirname}/${n}-${s}.png` }); }
    console.log(n, "overflow", await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)); }
  console.log("ERR", JSON.stringify(errs)); await b.close(); })();

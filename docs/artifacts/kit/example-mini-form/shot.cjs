const { chromium } = require("playwright");
(async () => { const b = await chromium.launch(); const errs = [];
  for (const [n, w] of [["d", 1300], ["p", 400]]) { const p = await (await b.newContext({ viewport: { width: w, height: 1000 } })).newPage();
    p.on("pageerror", (e) => errs.push(e.message)); await p.goto("file://" + __dirname + "/enc-payments.html"); await p.waitForTimeout(700);
    for (const s of ["form","sent","pay","rec","mob"]) { await p.click(`[data-screen=${s}]`); await p.waitForTimeout(300); await p.screenshot({ path: `${__dirname}/${n}-${s}.png`, fullPage: false }); }
    const sw = await p.evaluate(() => document.documentElement.scrollWidth); console.log(n, "scrollWidth", sw);
  }
  console.log("errors", errs); await b.close(); })();

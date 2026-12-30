import assert from "node:assert/strict";
import { once } from "node:events";
import { after, before } from "node:test";
import { chromium } from "playwright";
import { serve } from "../scripts/serve.mjs";

let browser, server, url;
before(async () => {
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  server = serve();
  await once(server, "listening");
  url = "http://127.0.0.1:" + server.address().port;
});
after(async () => {
  server?.close();
  await browser?.close();
});

export async function open(t) {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.setDefaultTimeout(5000);
  t.after(async () => {
    await page.close();
    assert.deepEqual(errors, []);
  });
  await page.goto(url);
  await page.locator("#open").waitFor();
  return page;
}

export async function audit(page) {
  if (!await page.evaluate(() => "axe" in window)) {
    await page.addScriptTag({ path: "node_modules/axe-core/axe.min.js" });
  }
  const violations = await page.evaluate(async () => {
    const report = await window.axe.run();
    return report.violations.map(v => [v.id, v.nodes.map(n => n.target)]);
  });
  assert.deepEqual(violations, []);
}

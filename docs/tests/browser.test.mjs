import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFileSync, readdirSync } from "node:fs";
import { extname } from "node:path";
import { after, before, test } from "node:test";
import axe from "axe-core";
import { chromium } from "playwright";

process.chdir(new URL("..", import.meta.url).pathname);
const base = process.env.SHIKI_BASE || "/";
const types = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".json": "application/json", ".wasm": "application/wasm" };
let server, browser, origin;

before(async () => {
  server = createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url, "http://x").pathname).slice(base.length);
    const file = "dist/" + path + (path === "" || path.endsWith("/") ? "index.html" : "");
    try {
      const body = readFileSync(file);
      res.writeHead(200, { "Content-Type": (types[extname(file)] ?? "application/octet-stream") + "; charset=utf-8" }).end(body);
    } catch {
      res.writeHead(404).end();
    }
  }).listen(0, "127.0.0.1");
  await new Promise(resolve => server.on("listening", resolve));
  origin = `http://127.0.0.1:${server.address().port}${base}`;
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
});
after(async () => {
  await browser.close();
  server.close();
});

async function open(path, options) {
  const page = await browser.newPage(options);
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", message => message.text().startsWith("Miyabi:") && errors.push(message.text()));
  page.on("response", response => { if (response.status() >= 400) errors.push(response.url()); });
  await page.goto(origin + path);
  return { page, errors };
}

const paths = readdirSync("dist", { recursive: true }).filter(file => file.endsWith("index.html") && !file.startsWith("catalog"))
  .map(file => file.slice(0, -"index.html".length));

for (const colorScheme of ["light", "dark"]) {
  test(`every page starts its demos and passes axe, ${colorScheme}`, async () => {
    const queue = [...paths];
    const found = [];
    let demos = 0;
    const work = async () => {
      for (let path = queue.pop(); path !== undefined; path = queue.pop()) {
        const { page, errors } = await open(path, { colorScheme, viewport: { width: colorScheme === "light" ? 1280 : 390, height: 900 } });
        for (const root of await page.locator("[data-demo]").all()) {
          await root.scrollIntoViewIfNeeded();
          await page.waitForFunction(el => "ready" in el.dataset, await root.elementHandle());
          assert.equal(await root.getAttribute("data-theme"), colorScheme);
          demos++;
        }
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), path + " scrolls sideways");
        // Expressive Code makes wide code blocks focusable when the browser is idle.
        await page.waitForFunction(() => [...document.querySelectorAll("pre")].every(el => el.scrollWidth <= el.clientWidth || el.tabIndex === 0));
        await page.evaluate(axe.source);
        // Starlight names its search button without the shortcut shown inside it.
        const { violations } = await page.evaluate(() => axe.run({ exclude: ["site-search"] }, { runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] }));
        found.push(...violations.map(v => [path, v.id, v.nodes.map(n => n.target.join(" ")).slice(0, 3)]));
        assert.deepEqual(errors, [], path);
        await page.close();
      }
    };
    await Promise.all([work(), work(), work(), work()]);
    assert.deepEqual(found, []);
    assert.ok(demos > 30);
  });
}

test("demos report values and follow the theme", async () => {
  const { page } = await open("components/combobox/");
  const demo = page.locator(".demo").first();
  await demo.locator("[data-ready]").waitFor();
  await demo.getByRole("combobox").fill("alex");
  await page.keyboard.press("Enter");
  assert.equal(await demo.locator(".demo-log").innerText(), '操作 owner / 値 "alex"');
  assert.equal(await demo.getByRole("combobox").inputValue(), "Alex Chen");
  await page.locator("starlight-theme-select select").first().selectOption("dark");
  assert.equal(await demo.locator(".iroha").getAttribute("data-theme"), "dark");
});

test("the form demo focuses the first invalid field", async () => {
  const { page } = await open("guide/forms/");
  await page.locator("[data-demo=form][data-ready]").waitFor();
  await page.getByRole("button", { name: "予約する" }).click();
  assert.equal(await page.evaluate(() => document.activeElement.id), "form-title");
});

test("demos show without scripts, and the catalog works at the published path", async () => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto(origin + "components/text-field/");
  assert.equal(await page.getByLabel("予約名").isVisible(), true);
  await context.close();
  const catalog = await open("catalog/");
  await catalog.page.locator("#open").click();
  await catalog.page.getByRole("dialog").waitFor();
  assert.deepEqual(catalog.errors, []);
});

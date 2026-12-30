import assert from "node:assert/strict";
import { once } from "node:events";
import { after, before, test } from "node:test";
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

async function open(t) {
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

for (const lang of ["ja", "en"]) {
  test(lang + " keyboard-only validation, submission, editing and Escape", async t => {
    const page = await open(t);
    const en = lang === "en";
    const press = key => page.keyboard.press(key);
    const focus = async selector => {
      assert.equal(await page.evaluate(s => document.activeElement.matches(s), selector), true, selector);
    };
    await press("Tab");
    await press("Tab");
    if (en) await press("Enter");
    await press("Tab");
    if (en) await press("Space");
    assert.equal(await page.locator(".iroha").getAttribute("data-theme"), en ? "dark" : "light");
    await press("Tab");
    await focus("#open");
    await press("Enter");
    const dialog = page.getByRole("dialog", { name: en ? "New booking" : "新規予約" });
    await dialog.waitFor();
    const name = dialog.getByRole("textbox", { name: en ? "Booking name" : "予約名" });
    const room = dialog.getByRole("combobox", { name: en ? "Meeting room" : "会議室" });
    await focus("#booking-name");
    await press("Shift+Tab");
    await focus(".ir-close");
    await press("Shift+Tab");
    await focus("dialog [type=submit]");
    await press("Tab");
    await focus(".ir-close");
    await press("Tab");
    await page.keyboard.insertText("A");
    await press("Enter");
    await focus("#booking-name");
    assert.equal(await name.getAttribute("aria-invalid"), "true");
    assert.equal(await name.getAttribute("aria-describedby"), "booking-name-hint booking-name-error");
    assert.equal(await room.getAttribute("aria-describedby"), "booking-room-error");
    assert.equal(await dialog.getByRole("alert").count(), 2);
    assert.match(await page.locator("#booking-name-error").innerText(), en ? /characters/ : /文字/);
    await press("Control+a");
    const title = en ? "Design sync" : "朝会";
    await page.keyboard.insertText(title);
    assert.equal(await name.getAttribute("aria-describedby"), "booking-name-hint");
    assert.equal(await name.getAttribute("aria-invalid"), null);
    await press("Enter");
    await focus("#booking-room");
    await press("ArrowDown");
    await press("Tab");
    await focus("#booking-reminder");
    await press("Space");
    assert.equal(await dialog.getByRole("checkbox", { name: en ? "Send me a reminder" : "リマインダーを受け取る" }).isChecked(), true);
    await press("Tab");
    await press("Tab");
    await focus("dialog [type=submit]");
    await press("Enter");
    await page.locator('dialog [aria-busy="true"]:disabled').waitFor();
    await dialog.waitFor({ state: "hidden" });
    await focus("#open");
    assert.ok((await page.getByRole("status").innerText()).includes(title));
    await press("Enter");
    await focus("#booking-name");
    assert.equal(await page.inputValue("#booking-name"), title);
    await press("Tab");
    await press("Tab");
    await press("Space");
    await press("Escape");
    await page.locator("dialog").waitFor({ state: "hidden" });
    await focus("#open");
    await press("Enter");
    assert.equal(await page.isChecked("#booking-reminder"), true);
    await press("Escape");
    await focus("#open");
  });
}

test("independent examples, narrow layouts and explicit close", async t => {
  const page = await open(t);
  assert.equal(await page.locator(".card").count(), 4);
  for (const state of ["disabled", "sending"]) {
    assert.equal(await page.locator(".card:has(." + state + ") :is(button, input, select):disabled").count(), 4);
  }
  assert.equal(await page.locator(".card [aria-busy=true]").count(), 1);
  await page.fill("#error-name", "Updated");
  assert.equal(await page.locator("#error-name-error").count(), 0);
  assert.equal(await page.inputValue("#normal-name"), "Design Review");
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 760 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  }
  await page.click("#open");
  await page.click(".ir-close");
  assert.equal(await page.evaluate(() => document.activeElement.id), "open");
  assert.equal(await page.locator("dialog[open]").count(), 0);
});

test("axe checks for both themes and validation in the modal", async t => {
  const page = await open(t);
  await page.addScriptTag({ path: "node_modules/axe-core/axe.min.js" });
  async function audit() {
    const violations = await page.evaluate(async () => {
      const report = await window.axe.run();
      return report.violations.map(v => [v.id, v.nodes.map(n => n.target)]);
    });
    assert.deepEqual(violations, []);
  }
  await audit();
  await page.click(".theme");
  await page.click('[lang="en"]');
  await audit();
  await page.click("#open");
  await page.keyboard.press("Enter");
  await page.locator("#booking-name-error").waitFor();
  await audit();
});

test("server issues retain inputs, announce all messages and focus the first field", async t => {
  const page = await open(t);
  const form = page.locator("#server-form");
  await page.fill("#server-owner", "Li");
  await page.fill("#server-guest", "A");
  await form.getByRole("button").click();
  assert.equal(await page.evaluate(() => document.activeElement.id), "server-owner");
  assert.equal(await form.getByRole("alert").count(), 3);
  assert.equal(await page.getAttribute("#server-guest", "aria-describedby"), "server-guest-error");
  assert.match(await page.innerText("#server-guest-error"), /重複.*2文字/);
  assert.match(await page.innerText("#server-error"), /時間帯/);
  await page.getByRole("button", { name: "EN", exact: true }).click();
  assert.match(await page.innerText("#server-owner-error"), /3 characters/);
  assert.match(await page.innerText("#server-guest-error"), /Duplicate.*2 characters/);
  assert.match(await page.innerText("#server-error"), /unavailable/);
  assert.equal(await page.inputValue("#server-owner"), "Li");
  assert.equal(await page.inputValue("#server-guest"), "A");
  await page.fill("#server-owner", "Lin");
  assert.equal(await form.getByRole("alert").count(), 0);
});

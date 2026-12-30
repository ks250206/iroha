import assert from "node:assert/strict";
import { test } from "node:test";
import { audit, open } from "./support.mjs";

const focused = page => page.evaluate(() => document.activeElement.id);

test("combobox filters, selects by keyboard and pointer, and restores its label", async t => {
  const page = await open(t);
  const input = page.getByRole("combobox", { name: "主催者" });
  const options = page.locator("#g-form .ir-combo").getByRole("option");
  await input.focus();
  await page.keyboard.insertText("ＡＬＥＸ");
  assert.deepEqual(await options.allInnerTexts(), ["Alex Chen"]);
  assert.equal(await input.getAttribute("aria-expanded"), "true");
  assert.equal(await input.getAttribute("aria-activedescendant"), "g-owner-option-3");
  await page.keyboard.press("Enter");
  assert.equal(await input.inputValue(), "Alex Chen");
  assert.equal(await input.getAttribute("aria-expanded"), "false");
  assert.equal(await options.count(), 0);
  await page.keyboard.press("ArrowDown");
  assert.equal(await options.count(), 7);
  assert.equal(await page.locator("#g-form .ir-combo").getByRole("option", { selected: true }).innerText(), "Alex Chen");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  assert.match(await input.inputValue(), /Yui/);
  await input.fill("zzz");
  assert.equal(await page.getByText("該当する人がいません").isVisible(), true);
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  assert.match(await input.inputValue(), /Yui/);
  await input.click();
  await page.getByRole("option", { name: "Mina Park" }).click();
  assert.equal(await input.inputValue(), "Mina Park");
  assert.equal(await focused(page), "g-owner");
  // Choosing the current value again also discards the query.
  await input.fill("mina");
  await page.keyboard.press("Enter");
  assert.equal(await input.inputValue(), "Mina Park");
});

test("choices, slider, number and switch report values and validation", async t => {
  const page = await open(t);
  await page.getByRole("button", { name: "入力を確認" }).click();
  assert.equal(await focused(page), "g-owner");
  assert.equal(await page.getAttribute("#g-layout", "aria-describedby"), "g-layout-error");
  await page.getByRole("combobox", { name: "主催者" }).fill("noah");
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "入力を確認" }).click();
  assert.equal(await focused(page), "g-layout-0");
  await page.keyboard.press("ArrowDown");
  assert.equal(await page.getByRole("radio", { name: "スクール" }).isChecked(), true);
  assert.equal(await page.locator("#g-layout-error").count(), 0);
  await page.getByRole("radio", { name: "60分" }).focus();
  await page.keyboard.press("ArrowRight");
  assert.equal(await page.getByRole("radio", { name: "90分" }).isChecked(), true);
  const people = page.getByRole("slider", { name: "人数" });
  await people.focus();
  await page.keyboard.press("End");
  assert.equal(await people.getAttribute("aria-valuetext"), "120人");
  assert.equal(await people.inputValue(), "120");
  await page.fill("#g-budget", "");
  await page.fill("#g-budget", "7500");
  assert.equal(await page.inputValue("#g-budget"), "7500");
  await page.getByRole("switch", { name: "開始前に通知する" }).press("Space");
  assert.equal(await page.getByRole("switch").isChecked(), false);
  await page.fill("#g-note", "1行目\n2行目");
  assert.equal(await page.inputValue("#g-note"), "1行目\n2行目");
  await page.getByRole("button", { name: "入力を確認" }).click();
  await page.locator(".ir-toast", { hasText: "問題はありません" }).waitFor();
});

test("table sorting, pagination, row menus and drawer", async t => {
  const page = await open(t);
  const cells = n => page.locator(`#g-table tbody td:nth-child(${n})`).allInnerTexts();
  const people = page.getByRole("columnheader", { name: "人数" });
  await people.getByRole("button").click();
  assert.deepEqual(await cells(4), ["3", "4", "5", "6"]);
  assert.equal(await people.getAttribute("aria-sort"), "ascending");
  await people.getByRole("button").click();
  assert.deepEqual(await cells(4), ["20", "12", "9", "8"]);
  assert.equal(await people.getAttribute("aria-sort"), "descending");
  const pages = page.getByRole("navigation", { name: "予約一覧のページ" });
  await pages.getByRole("button", { name: "3" }).click();
  assert.deepEqual(await cells(1), ["採用面接"]);
  assert.equal(await pages.getByRole("button", { name: "次へ" }).isDisabled(), true);

  const trigger = page.locator("#g-menu-b2");
  await trigger.focus();
  await page.keyboard.press("ArrowDown");
  const item = name => page.getByRole("menuitem", { name });
  await item("詳細を見る").waitFor();
  await page.waitForFunction(() => document.activeElement.value === "detail:b2");
  assert.equal(await trigger.getAttribute("aria-expanded"), "true");
  await page.keyboard.press("ArrowUp");
  assert.equal(await page.evaluate(() => document.activeElement.value), "cancel:b2");
  await page.keyboard.press("Escape");
  await item("詳細を見る").waitFor({ state: "hidden" });
  assert.equal(await focused(page), "g-menu-b2");
  await trigger.click();
  await page.waitForFunction(() => document.activeElement.value === "detail:b2");
  await page.keyboard.press("Enter");
  const drawer = page.getByRole("dialog", { name: "採用面接" });
  await drawer.waitFor();
  const owner = drawer.getByRole("combobox", { name: "主催者を変更" });
  await owner.fill("alex");
  await page.keyboard.press("Escape");
  assert.equal(await owner.getAttribute("aria-expanded"), "false");
  assert.equal(await owner.inputValue(), "Mina Park");
  assert.equal(await drawer.isVisible(), true);
  await owner.fill("alex");
  await drawer.getByRole("option", { name: "Alex Chen" }).click();
  assert.match((await cells(2))[0], /Alex Chen/);
  await page.keyboard.press("Escape");
  await drawer.waitFor({ state: "hidden" });
  assert.equal(await focused(page), "g-menu-b2");

  await trigger.click();
  await item("確定する").click();
  assert.match((await cells(5))[0], /確定/);
  await trigger.click();
  assert.equal(await item("確定する").isDisabled(), true);
  await item("予約を取り消す").click();
  // The last page became empty, so the previous one is shown.
  assert.equal((await cells(1)).length, 4);
  assert.equal(await focused(page), "g-table");
  for (let left = 8; left > 0; left--) {
    await page.locator("#g-table .ir-menu-button").first().click();
    await item("予約を取り消す").click();
  }
  await page.getByRole("button", { name: "見本を元に戻す" }).click();
  assert.equal((await cells(1)).length, 4);
});

test("tabs, accordion and steps", async t => {
  const page = await open(t);
  const tab = name => page.getByRole("tab", { name });
  await tab("概要").focus();
  await page.keyboard.press("ArrowLeft");
  assert.equal(await tab("場所").getAttribute("aria-selected"), "true");
  assert.equal(await focused(page), "g-tabs-tab-access");
  assert.match(await page.getByRole("tabpanel").innerText(), /3階/);
  await page.keyboard.press("Home");
  assert.equal(await page.getByRole("tabpanel", { name: "概要" }).isVisible(), true);
  await page.keyboard.press("Tab");
  assert.equal(await focused(page), "g-tabs-panel-overview");
  await page.getByText("延長できますか？").click();
  assert.equal(await page.locator(".ir-accordion details[open]").count(), 1);
  // An unrelated update keeps the section chosen by the user.
  await page.getByRole("button", { name: "進む" }).click();
  assert.equal(await page.getByText("30分ずつ").isVisible(), true);
  assert.equal(await page.locator(".ir-steps [aria-current=step]").innerText(), "確認");
});

test("toasts expire unless in use, and Escape hides a tooltip", async t => {
  const page = await open(t);
  await page.clock.install();
  const toast = page.locator(".ir-toast");
  await page.getByRole("button", { name: "失敗トースト" }).click();
  await page.getByRole("button", { name: "成功トースト" }).click();
  assert.equal(await toast.count(), 2);
  await toast.nth(1).hover();
  await page.clock.runFor(6000);
  assert.equal(await toast.count(), 2);
  await page.mouse.move(0, 0);
  await page.clock.runFor(2000);
  assert.deepEqual(await toast.allInnerTexts(), ["保存できませんでした"]);
  await toast.getByRole("button", { name: "通知を閉じる" }).click();
  assert.equal(await toast.count(), 0);

  const tip = page.locator("#g-tip");
  await page.getByRole("button", { name: "取り消し期限" }).hover();
  assert.equal(await tip.isVisible(), true);
  await page.keyboard.press("Escape");
  assert.equal(await tip.isVisible(), false);
  await page.mouse.move(0, 0);
  await page.getByRole("button", { name: "取り消し期限" }).focus();
  assert.equal(await tip.isVisible(), true);
});

for (const dark of [false, true]) {
  test("axe checks for open panels, " + (dark ? "dark" : "light"), async t => {
    const page = await open(t);
    if (dark) await page.click(".theme");
    await page.getByRole("button", { name: "入力を確認" }).click();
    await page.getByRole("button", { name: "失敗トースト" }).click();
    await page.fill("#g-owner", "a");
    await audit(page);
    await page.fill("#g-owner", "zzz");
    await audit(page);
    await page.click("#g-menu-b2");
    await page.waitForFunction(() => document.activeElement.value === "detail:b2");
    await audit(page);
    await page.keyboard.press("Enter");
    await page.getByRole("dialog").waitFor();
    await audit(page);
  });
}

test("server HTML agrees with the mounted catalog", async t => {
  const { initial, server_view, update } = await import("../dist/catalog.mjs");
  const act = (model, action, value) => update(model, action, value, "");
  const start = initial();
  const filled = [["g:note", "\n1行目\n</textarea><b>&"], ["g:owner", "alex"], ["g:row", "detail:b2"], ["g:toast", "failed"], ["g:check", ""]]
    .reduce((model, [action, value]) => act(model, action, value), start);
  const states = [start, act(filled, "language", "en"), act(start, "g:page", "3")];
  const page = await open(t);
  for (const model of states) {
    const html = server_view(model);
    assert.equal(html.tag, "Ok", html.error);
    const [server, mounted] = await page.evaluate(async ({ model, html }) => {
      const { mount } = await import("./host/dom.mjs");
      const { signal } = await import("./host/state.mjs");
      const { view } = await import("./catalog.mjs");
      const root = document.createElement("div");
      const destroy = mount(root, signal(view(model)), () => {});
      const parsed = document.createElement("div");
      parsed.innerHTML = html;
      function snapshot(node) {
        if (node.nodeType === 3) return node.data;
        // HTML shows a selected option by attribute and a textarea value by content,
        // and it cannot express empty text nodes.
        const area = node.localName === "textarea";
        const attrs = Array.from(node.attributes, a => [a.name, a.value])
          .filter(([name]) => name !== "selected" && !(area && name === "value"));
        return [node.localName, attrs, node.value, area ? [] : Array.from(node.childNodes, snapshot).filter(child => child !== "")];
      }
      const pair = [snapshot(parsed), snapshot(root)];
      destroy();
      return pair;
    }, { model, html: html.value });
    assert.deepEqual(server, mounted);
  }
});

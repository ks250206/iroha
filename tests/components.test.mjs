import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { audit, open } from "./support.mjs";

const focused = page => page.evaluate(() => document.activeElement.id);

test("combobox filters, selects by keyboard and pointer, and restores its label", async t => {
  const page = await open(t);
  const input = page.getByRole("combobox", { name: "主催者" });
  const options = page.locator(".ir-combo:has(#g-owner)").getByRole("option");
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
  assert.equal(await page.locator(".ir-combo:has(#g-owner)").getByRole("option", { selected: true }).innerText(), "Alex Chen");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  assert.match(await input.inputValue(), /Yui/);
  await input.fill("zzz");
  assert.equal(await page.locator(".ir-combo:has(#g-owner)").getByText("該当する人がいません").isVisible(), true);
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
  const cells = n => page.locator(`#g-table tbody td:nth-child(${n + 1})`).allInnerTexts();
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
  // The page behind the modal is inert, so the message is repeated inside it.
  assert.equal(await drawer.locator(".ir-announcer").innerText(), "主催者を変更しました");
  // The backdrop would tint the toast if it covered it.
  const toast = page.locator(".ir-toast");
  await toast.evaluate(el => Promise.all(el.getAnimations().map(animation => animation.finished)));
  const frame = await toast.boundingBox();
  const inside = { x: frame.x + 12, y: frame.y + 12, width: frame.width - 24, height: frame.height - 24 };
  const above = await page.screenshot({ clip: inside });
  await page.keyboard.press("Escape");
  await drawer.waitFor({ state: "hidden" });
  assert.ok(above.equals(await page.screenshot({ clip: inside })));
  assert.equal(await focused(page), "g-menu-b2");

  await trigger.click();
  await item("確定する").click();
  assert.match((await cells(5))[0], /確定/);
  await trigger.click();
  assert.equal(await item("確定する").isDisabled(), true);
  await item("予約を取り消す").click();
  const question = page.getByRole("alertdialog", { name: "予約を取り消しますか？" });
  await question.waitFor();
  assert.equal(await focused(page), "g-remove-cancel");
  await page.keyboard.press("Escape");
  await question.waitFor({ state: "hidden" });
  assert.equal(await focused(page), "g-menu-b2");
  await trigger.click();
  await item("予約を取り消す").click();
  await question.getByRole("button", { name: "取り消す" }).click();
  // The last page became empty, so the previous one is shown.
  assert.equal((await cells(1)).length, 4);
  assert.equal(await focused(page), "g-table");
  const all = page.getByRole("checkbox", { name: "このページの予約をすべて選択" });
  for (let left = 8; left > 0; left -= 4) {
    await all.check();
    await page.getByRole("button", { name: "4件を取り消す" }).click();
    await question.getByRole("button", { name: "取り消す" }).click();
  }
  await page.getByRole("button", { name: "見本を元に戻す" }).click();
  assert.equal((await cells(1)).length, 4);
});

test("multiple choices, tags, equipment and files", async t => {
  const page = await open(t);
  const input = page.getByRole("combobox", { name: "参加者" });
  const tags = page.locator("#g-guests").locator("xpath=ancestor::div[contains(@class,'ir-field')]").locator(".ir-tags li");
  assert.deepEqual(await tags.allInnerTexts(), ["高橋 蓮 (Ren Takahashi)", "Mina Park"]);
  await input.fill("alex");
  await page.keyboard.press("Enter");
  assert.equal(await tags.count(), 3);
  // The list stays open with the query cleared, and the same key removes the choice.
  assert.equal(await input.inputValue(), "");
  assert.equal(await input.getAttribute("aria-expanded"), "true");
  assert.equal(await page.locator("#g-guests-list [aria-selected=true]").count(), 3);
  await page.keyboard.press("Enter");
  assert.equal(await tags.count(), 2);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Backspace");
  assert.deepEqual(await tags.allInnerTexts(), ["高橋 蓮 (Ren Takahashi)"]);
  await page.locator("#g-note").focus();
  await page.getByRole("button", { name: "外す： 高橋 蓮" }).press("Enter");
  assert.equal(await tags.count(), 0);
  assert.equal(await focused(page), "g-guests");

  await page.getByRole("checkbox", { name: "マイク" }).check();
  await page.getByRole("checkbox", { name: "モニター" }).uncheck();
  assert.deepEqual(await page.locator("#g-equipment input").evaluateAll(all => all.map(el => el.checked)), [false, false, true]);

  const file = name => ({ name, mimeType: "text/csv", buffer: Buffer.from("a") });
  const files = page.locator(".ir-files li");
  assert.equal(await page.getAttribute("#g-files", "accept"), ".pdf,.csv,image/*");
  await page.setInputFiles("#g-files", [file("a.csv"), file("b.csv")]);
  assert.deepEqual(await files.allInnerTexts(), ["a.csv", "b.csv"]);
  await page.getByRole("button", { name: "外す： b.csv" }).click();
  assert.deepEqual(await files.allInnerTexts(), ["a.csv"]);
  assert.equal(await focused(page), "g-files");
  // A real drag from outside the browser. The native input receives the file.
  const box = await page.locator(".ir-drop").boundingBox();
  const cdp = await page.context().newCDPSession(page);
  const data = { items: [], files: [fileURLToPath(new URL("../package.json", import.meta.url))], dragOperationsMask: 1 };
  for (const type of ["dragEnter", "dragOver", "drop"]) {
    await cdp.send("Input.dispatchDragEvent", { type, x: box.x + 20, y: box.y + 20, data });
  }
  await files.nth(1).waitFor();
  assert.deepEqual(await files.allInnerTexts(), ["a.csv", "package.json"]);
});

test("calendar keyboard, unavailable days, ranges and filters", async t => {
  const page = await open(t);
  const day = () => page.evaluate(() => document.activeElement.value);
  const press = key => page.keyboard.press(key);
  const date = page.getByRole("combobox", { name: "利用日" });
  await date.focus();
  await press("Enter");
  const panel = page.getByRole("dialog", { name: "利用日" });
  await panel.waitFor();
  await page.waitForFunction(() => document.activeElement.value === "2026-04-08");
  assert.equal(await date.getAttribute("aria-expanded"), "true");
  for (const [key, expected] of [["ArrowRight", "09"], ["ArrowDown", "16"], ["Home", "12"], ["End", "18"]]) {
    await press(key);
    assert.equal(await day(), "2026-04-" + expected);
  }
  // Unavailable days take focus but no choice.
  assert.equal(await page.evaluate(() => document.activeElement.getAttribute("aria-label")), "2026年4月18日 選択できません");
  await press("Enter");
  assert.equal(await panel.isVisible(), true);
  await press("PageDown");
  assert.equal(await day(), "2026-05-18");
  assert.equal(await panel.locator(".ir-month").innerText(), "2026年5月");
  assert.equal(await panel.locator("tbody button[tabindex='0']").count(), 1);
  for (let i = 0; i < 3; i++) await press("ArrowDown");
  assert.equal(await day(), "2026-06-08");
  // July is after the maximum.
  await press("PageDown");
  assert.equal(await day(), "2026-06-08");
  await press("Enter");
  await panel.waitFor({ state: "hidden" });
  assert.equal(await focused(page), "g-date");
  assert.equal(await date.innerText(), "2026年6月8日");
  await press("Enter");
  await page.waitForFunction(() => document.activeElement.value === "2026-06-08");
  await panel.getByRole("button", { name: "クリア" }).click();
  assert.equal(await date.innerText(), "日付を選択");
  await press("Escape");

  const period = page.getByRole("combobox", { name: "期間" });
  const names = page.locator("#g-table tbody td:nth-child(4)");
  await period.click();
  const range = page.getByRole("dialog", { name: "期間" });
  const pick = d => range.locator(`button[value="2026-04-${d}"]`).click();
  // Choose the later day first.
  await pick("09");
  assert.equal(await range.isVisible(), true);
  await pick("06");
  await range.waitFor({ state: "hidden" });
  assert.equal(await period.innerText(), "2026年4月6日 – 2026年4月9日");
  assert.deepEqual(await names.allInnerTexts(), ["2026-04-06", "2026-04-07", "2026-04-08", "2026-04-09"]);

  await page.getByRole("button", { name: "状態で絞り込む" }).click();
  const filter = page.getByRole("dialog", { name: "状態で絞り込む" });
  await page.waitForFunction(() => document.activeElement.id === "g-statuses-0");
  await filter.getByRole("checkbox", { name: "承認待ち" }).check();
  assert.deepEqual(await names.allInnerTexts(), ["2026-04-08"]);
  await filter.getByRole("button", { name: "閉じる" }).click();
  await filter.waitFor({ state: "hidden" });
  assert.equal(await focused(page), "g-filter");
  await period.click();
  await pick("02");
  await pick("02");
  await page.getByRole("button", { name: "絞り込みを解除" }).click();
  assert.equal(await names.count(), 4);
});

test("row selection and menu typeahead", async t => {
  const page = await open(t);
  const all = page.getByRole("checkbox", { name: "このページの予約をすべて選択" });
  const state = () => all.evaluate(el => [el.checked, el.indeterminate]);
  assert.equal(await page.getByRole("checkbox", { name: "採用面接" }).count(), 1);
  await page.getByRole("checkbox", { name: "採用面接" }).check();
  assert.deepEqual(await state(), [false, true]);
  await all.click();
  assert.deepEqual(await state(), [true, false]);
  assert.equal(await page.locator("#g-table .ir-selected").count(), 4);
  // Sorting moves the rows and keeps the selection.
  await page.getByRole("columnheader", { name: "人数" }).getByRole("button").click();
  assert.equal(await page.locator("#g-ask").innerText(), "4件を取り消す");
  assert.deepEqual(await state(), [false, true]);
  await page.getByRole("button", { name: "EN", exact: true }).click();
  await page.locator("#g-menu-b2").click();
  const value = () => page.evaluate(() => document.activeElement.value);
  await page.waitForFunction(() => document.activeElement.value === "detail:b2");
  await page.keyboard.type("ca");
  assert.equal(await value(), "cancel:b2");
  await page.waitForTimeout(550);
  await page.keyboard.press("v");
  assert.equal(await value(), "detail:b2");
  assert.equal(await page.locator("#g-menu-b2-menu").getByRole("separator").count(), 1);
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
    await page.locator("#g-detail").waitFor();
    await audit(page);
    await page.keyboard.press("Escape");
    await page.setInputFiles("#g-files", { name: "a.pdf", mimeType: "application/pdf", buffer: Buffer.from("a") });
    await page.locator("#g-table tbody [type=checkbox]").first().check();
    await page.click("#g-date");
    await audit(page);
    await page.click("#g-period");
    await page.click('#g-period-calendar [value="2026-04-01"]');
    await page.click('#g-period-calendar [value="2026-04-09"]');
    await page.click("#g-period");
    await audit(page);
    await page.click("#g-filter");
    await audit(page);
    await page.locator("#g-table tbody [type=checkbox]").first().check();
    await page.click("#g-ask");
    await audit(page);
  });
}

test("server HTML agrees with the mounted catalog", async t => {
  const { initial, server_view, update } = await import("../dist/catalog.mjs");
  const act = (model, action, value) => update(model, action, value, "");
  const start = initial();
  const filled = [["g:note", "\n1行目\n</textarea><b>&"], ["g:owner", "alex"], ["g:row", "detail:b2"], ["g:toast", "failed"], ["g:date", "2026-04-15"], ["g:period", "2026-04-03"], ["g:period", "2026-04-10"], ["g:select", "b3"], ["g:files", "a.csv"], ["g:check", ""]]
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
        // HTML shows a selected option and a checked box by attribute, and a textarea
        // value by content. It cannot express empty text nodes.
        const area = node.localName === "textarea";
        const attrs = Array.from(node.attributes, a => [a.name, a.value])
          .filter(([name]) => name !== "selected" && name !== "checked" && !(area && name === "value"));
        return [node.localName, attrs, node.value, node.checked, area ? [] : Array.from(node.childNodes, snapshot).filter(child => child !== "")];
      }
      const pair = [snapshot(parsed), snapshot(root)];
      destroy();
      return pair;
    }, { model, html: html.value });
    assert.deepEqual(server, mounted);
  }
});

test("hydrate takes over the server HTML and keeps earlier input", async t => {
  const { initial, server_view, update } = await import("../dist/catalog.mjs");
  const start = initial();
  const picked = update(update(start, "g:select", "b3", ""), "g:toast", "failed", "");
  const page = await open(t);
  const warnings = [];
  page.on("console", message => message.type() === "warning" && warnings.push(message.text()));
  let html;
  await page.route("**/server.html", route => route.fulfill({
    contentType: "text/html; charset=utf-8",
    body: `<!doctype html><html lang="ja"><link rel="stylesheet" href="./iroha.css"><main id="app" class="iroha">${html}</main></html>`,
  }));
  async function takeOver(model, prepare) {
    html = server_view(model).value;
    await page.goto(new URL("server.html", page.url()).href);
    await prepare?.();
    return page.evaluate(async model => {
      const { hydrate } = await import("./host/iroha.mjs");
      const { signal, derived } = await import("./host/state.mjs");
      const { update, view } = await import("./catalog.mjs");
      const root = document.querySelector("#app");
      const before = [...root.querySelectorAll("*")];
      window.model = signal(model);
      window.actions = [];
      hydrate(root, derived([window.model], view), (action, value, key) => {
        actions.push([action, value]);
        window.model.set(update(window.model.get(), action, value, key));
      });
      const after = [...root.querySelectorAll("*")];
      return before.length > 100 && before.length === after.length && before.every((node, i) => node === after[i]);
    }, model);
  }
  assert.equal(await takeOver(picked), true);
  assert.equal(await page.locator("input[data-ir-mixed]").evaluate(el => el.indeterminate), true);
  assert.equal(await page.locator(".ir-toasts").evaluate(el => el.matches(":popover-open")), true);
  await page.locator("#open").click();
  assert.equal(await page.locator("dialog[open]").count(), 1);

  const owner = page.locator("#g-owner");
  const note = page.locator("#g-note");
  assert.equal(await takeOver(start, async () => {
    await note.fill("先に書いたメモ");
    await owner.fill("a");
  }), true);
  await page.locator(".ir-combo .ir-panel:popover-open").waitFor();
  assert.equal(await note.inputValue(), "先に書いたメモ");
  assert.deepEqual(await page.evaluate(() => actions), [["g:note", "先に書いたメモ"]]);
  // Without focus, a query left in the field is not a choice.
  await takeOver(start, async () => {
    await owner.fill("a");
    await owner.blur();
  });
  await page.waitForFunction(() => document.querySelector("#g-owner").value === document.querySelector("#g-owner").getAttribute("value"));
  assert.equal(await page.locator(".ir-combo .ir-panel:popover-open").count(), 0);
  assert.deepEqual(warnings, []);
});

test("the Miyabi application host drives the components", async t => {
  const page = await open(t);
  await page.evaluate(async () => {
    const [catalog, { start }, { mount, focusInvalid }] = await Promise.all(
      ["/catalog.mjs", "/host/app.mjs", "/host/iroha.mjs"].map(path => import(path)));
    const command = (kind, name, wait, action) => ({
      kind, name, url: "", body: "", headers: [], wait, replies: action ? [["done", action]] : [], key: "booking", slot: "",
    });
    const root = document.querySelector("#app").cloneNode();
    document.querySelector("#app").replaceWith(root);
    start(root, {
      initial: () => [catalog.initial(), [command("delay", "", 10n, "open")]],
      view: catalog.view,
      update(model, action, value, key) {
        const commands = action === "submit" ? [command("call", "focus_invalid", 0n)] : [];
        return [catalog.update(model, action, value, key), commands];
      },
    }, { mount, ports: { focus_invalid: (_, { root }) => focusInvalid(root.querySelector("dialog[open]")) } });
  });
  const dialog = page.locator("dialog[open]");
  await dialog.waitFor();
  await dialog.locator("form button[type=submit]").focus();
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => document.activeElement.getAttribute("aria-invalid") === "true");
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
});

test("dialogs stay centered in a page that resets margins", async t => {
  const page = await open(t);
  // Many sites start with this rule, and it also removes the browser's own dialog margins.
  await page.addStyleTag({ content: "* { margin: 0 }" });
  await page.locator("#open").click();
  const gaps = () => page.locator("dialog[open]").evaluate(el => {
    const box = el.getBoundingClientRect();
    return [box.left - (document.documentElement.clientWidth - box.right), box.top - (innerHeight - box.bottom)].map(Math.abs);
  });
  for (const gap of await gaps()) assert.ok(gap < 2, "off center by " + gap);
});

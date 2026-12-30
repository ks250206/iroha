import { mount as mountView, hydrate as hydrateView } from "./dom.mjs";

const active = new WeakMap();

const stops = scope => [...scope.querySelectorAll("button, input, select, textarea, a[href], [tabindex]")]
  .filter(el => el.tabIndex >= 0 && !el.matches(":disabled") && el.getClientRects().length);

// Native modal dialogs supply inert background content and Escape (cancel).
// Keep Tab inside the page as well, including browsers that visit browser chrome.
function containTab(event) {
  if (event.key !== "Tab" || event.defaultPrevented) return;
  const dialog = event.target.closest("dialog[data-ir-open][open]");
  if (!dialog) return;
  const items = stops(dialog);
  const first = items[0], last = items.at(-1);
  if (!first || !items.includes(document.activeElement) ||
      document.activeElement === (event.shiftKey ? first : last)) {
    event.preventDefault();
    (event.shiftKey ? last : first)?.focus();
  }
}

// Keep a panel next to its anchor. Popovers sit in the top layer, so neither a
// dialog nor a scrolling table clips them.
function place(panel, anchor) {
  const box = anchor.getBoundingClientRect();
  if (!panel.matches(".ir-popover")) panel.style.minWidth = box.width + "px";
  const { width, height } = panel.getBoundingClientRect();
  const above = innerHeight - box.bottom < height + 8 && box.top > innerHeight - box.bottom;
  panel.style.top = Math.max(4, above ? box.top - height - 4 : box.bottom + 4) + "px";
  panel.style.left = Math.max(4, Math.min(box.left, document.documentElement.clientWidth - width - 4)) + "px";
  panel.dataset.irPlaced = "";
}

// Returns the item to move to, wrapping at both ends.
function step(items, current, key, previous, next) {
  const i = items.indexOf(current);
  if (key === next) return items[(i + 1) % items.length];
  if (key === previous) return items.at(i < 0 ? -1 : i - 1);
  if (key === "Home") return items[0];
  if (key === "End") return items.at(-1);
}

function moveTab(event) {
  const tab = event.target.closest('.ir-tablist [role="tab"]');
  if (!tab) return;
  const next = step([...tab.parentElement.children], tab, event.key, "ArrowLeft", "ArrowRight");
  if (!next) return;
  event.preventDefault();
  next.focus();
  next.click();
}

const enabledItems = panel => [...panel.querySelectorAll('[role="menuitem"]:enabled')];
const fold = text => text.normalize("NFKC").toLowerCase().trim();

// Find the next item that starts with the letters typed within half a second.
let typed = "", typedAt = 0;
function typeahead(items, event) {
  if (event.key.length !== 1 || event.key === " " || event.ctrlKey || event.metaKey || event.altKey) return;
  typed = event.timeStamp - typedAt < 500 ? typed + fold(event.key) : fold(event.key);
  typedAt = event.timeStamp;
  const i = items.indexOf(event.target);
  // Another letter may refine the current item. A first letter moves on from it.
  const from = typed.length > 1 ? i : i + 1;
  return [...items.slice(from), ...items.slice(0, from)].find(item => fold(item.textContent).startsWith(typed));
}

function moveMenu(event) {
  const trigger = event.target.closest(".ir-menu-button");
  if (trigger && event.key === "ArrowDown") {
    event.preventDefault();
    trigger.click();
    return;
  }
  const panel = event.target.closest('.ir-panel[role="menu"]');
  if (!panel) return;
  // Closing returns focus to the trigger, and Tab then continues from there.
  if (event.key === "Tab") return panel.hidePopover();
  const items = enabledItems(panel);
  const next = step(items, event.target, event.key, "ArrowUp", "ArrowDown") ?? typeahead(items, event);
  if (!next) return;
  event.preventDefault();
  next.focus();
}

function togglePanel(event) {
  const panel = event.target;
  if (!panel.matches('.ir-panel[popover="auto"]')) return;
  const trigger = panel.previousElementSibling;
  const open = event.newState === "open";
  trigger.setAttribute("aria-expanded", String(open));
  if (!open) return delete panel.dataset.irPlaced;
  place(panel, trigger);
  const target = panel.matches('[role="menu"]') ? enabledItems(panel)[0]
    : panel.querySelector(".ir-calendar tbody button[tabindex='0']") ?? stops(panel)[0];
  target?.focus();
}

// Only one day of a calendar takes part in the Tab order.
function rove(calendar) {
  const days = [...calendar.querySelectorAll("tbody button")];
  const day = days.find(day => day === document.activeElement) ?? days.find(day => "irCurrent" in day.dataset);
  for (const el of days) el.tabIndex = el === day ? 0 : -1;
}

const iso = date => date.toISOString().slice(0, 10);

function shiftDate(value, key) {
  const date = new Date(value + "T00:00:00Z");
  const days = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7, Home: -date.getUTCDay(), End: 6 - date.getUTCDay() }[key];
  if (days !== undefined) {
    date.setUTCDate(date.getUTCDate() + days);
  } else if (key === "PageUp" || key === "PageDown") {
    const day = date.getUTCDate();
    date.setUTCDate(1);
    date.setUTCMonth(date.getUTCMonth() + (key === "PageUp" ? -1 : 1));
    // Use the last day of a shorter month.
    const length = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
    date.setUTCDate(Math.min(day, length));
  } else {
    return;
  }
  return iso(date);
}

function moveDay(event) {
  const day = event.target.closest(".ir-calendar tbody button");
  const target = day && shiftDate(day.value, event.key);
  if (!target) return;
  event.preventDefault();
  const calendar = day.closest(".ir-calendar");
  if (target.slice(0, 7) !== day.value.slice(0, 7)) {
    // The application renders the other month before click() returns.
    const turn = calendar.querySelector(target < day.value ? ".ir-previous" : ".ir-next");
    if (turn.disabled) return;
    turn.click();
  }
  calendar.querySelector(`tbody button[value="${target}"]`)?.focus();
  rove(calendar);
}

const comboParts = input => {
  const panel = input.nextElementSibling;
  return { panel, options: [...panel.querySelectorAll('[role="option"]')], none: panel.querySelector(".ir-none") };
};

function activate(input, option) {
  for (const el of comboParts(input).options) el.toggleAttribute("data-ir-active", el === option);
  if (option) input.setAttribute("aria-activedescendant", option.id);
  else input.removeAttribute("aria-activedescendant");
  option?.scrollIntoView({ block: "nearest" });
}

function openCombo(input, query) {
  if (input.disabled) return;
  const { panel, options, none } = comboParts(input);
  const words = fold(query);
  for (const option of options) option.hidden = !fold(option.textContent).includes(words);
  none.hidden = options.some(option => !option.hidden);
  if (!panel.matches(":popover-open")) panel.showPopover();
  input.setAttribute("aria-expanded", "true");
  place(panel, input);
  activate(input, words ? options.find(option => !option.hidden)
    : options.find(option => option.getAttribute("aria-selected") === "true"));
}

// Discard the query and show the label of the value held by the application.
function closeCombo(input) {
  const { panel } = comboParts(input);
  if (panel.matches(":popover-open")) panel.hidePopover();
  delete panel.dataset.irPlaced;
  input.setAttribute("aria-expanded", "false");
  activate(input, undefined);
  input.value = input.getAttribute("value");
}

function moveCombo(event) {
  const input = event.target;
  // Enter, Backspace and the arrow keys belong to the IME during composition.
  if (!input.matches('input[role="combobox"]') || event.isComposing) return;
  const { panel, options } = comboParts(input);
  const open = panel.matches(":popover-open");
  const active = options.find(option => option.hasAttribute("data-ir-active"));
  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    event.preventDefault();
    if (!open) return openCombo(input, "");
    const shown = options.filter(option => !option.hidden);
    if (shown.length) activate(input, step(shown, active, event.key, "ArrowUp", "ArrowDown"));
  } else if (event.key === "Backspace" && !input.value) {
    // Remove the last tag of a multi_combobox.
    input.closest(".ir-many")?.parentElement.querySelector(".ir-tags > li:last-child .ir-close")?.click();
  } else if (open && event.key === "Enter") {
    event.preventDefault();
    active?.click();
  } else if (open && event.key === "Escape") {
    // Close the list without closing a surrounding dialog.
    event.preventDefault();
    closeCombo(input);
  }
}

// Focus the first invalid control, or else the first error message.
export function focusInvalid(scope) {
  const target = scope.querySelector('[aria-invalid="true"]') ?? scope.querySelector('[role="alert"]');
  const radios = target?.matches("fieldset") && target.querySelector("input:checked, input");
  (radios || target)?.focus();
}

// Show the view in place of the current content.
export function mount(root, view, dispatch, plugins) {
  return start(mountView, root, view, dispatch, plugins);
}

// Take over HTML that render_html made from the same view.
export function hydrate(root, view, dispatch, plugins) {
  return start(hydrateView, root, view, dispatch, plugins);
}

function start(show, root, view, dispatch, plugins) {
  active.get(root)?.();
  const triggers = new Map();
  const timers = new Map();
  const announced = new WeakSet();
  const listeners = new AbortController();
  const listen = (target, type, fn, capture = false) =>
    target.addEventListener(type, fn, { capture, signal: listeners.signal });
  function expire(toast) {
    // Do not remove a message that someone is reading or operating.
    if (toast.matches(":hover, :focus-within")) {
      timers.set(toast, setTimeout(expire, 1000, toast));
    } else {
      toast.querySelector(".ir-close").click();
    }
  }
  // Popovers and dialogs stack in the order in which they open.
  function raiseToasts() {
    for (const region of root.querySelectorAll(".ir-toasts")) {
      if (region.matches(":popover-open")) region.hidePopover();
      if (region.isConnected) region.showPopover();
    }
  }
  // Content behind a modal dialog is inert, so repeat new messages inside the dialog.
  function announce() {
    const dialog = [...triggers.keys()].at(-1);
    const fresh = [...root.querySelectorAll(".ir-toast")].filter(toast => !announced.has(toast));
    for (const toast of fresh) announced.add(toast);
    if (!dialog || !fresh.length) return;
    let region = dialog.querySelector(":scope > .ir-announcer");
    if (!region) {
      region = document.createElement("div");
      region.className = "ir-announcer";
      region.setAttribute("role", "status");
      // Miyabi places its own nodes from the end, so an extra first child stays put.
      dialog.prepend(region);
    }
    region.textContent = fresh.map(toast => toast.querySelector("p").textContent).join(" ");
  }
  function close(dialog, trigger) {
    if (dialog.open) dialog.close();
    triggers.delete(dialog);
    if (trigger?.isConnected) trigger.focus();
  }
  function sync() {
    for (const input of root.querySelectorAll("input[data-ir-mixed]")) {
      input.indeterminate = input.dataset.irMixed === "true";
    }
    for (const input of root.querySelectorAll("input[data-ir-accept]")) {
      input.accept = input.dataset.irAccept;
      input.multiple = input.dataset.irMultiple === "true";
    }
    for (const calendar of root.querySelectorAll(".ir-calendar")) rove(calendar);
    let raise = false;
    for (const [dialog, trigger] of triggers) {
      if (!root.contains(dialog) || dialog.dataset.irOpen !== "true") close(dialog, trigger);
    }
    for (const dialog of root.querySelectorAll('dialog[data-ir-open="true"]')) {
      if (dialog.open) continue;
      triggers.set(dialog, document.activeElement);
      const initial = document.getElementById(dialog.dataset.irFocus);
      if (dialog.contains(initial)) initial.autofocus = true;
      dialog.showModal();
      if (dialog.contains(initial)) initial.autofocus = false;
      raise = true;
    }
    if (raise || root.querySelector(".ir-toasts:not(:popover-open)")) raiseToasts();
    announce();
    for (const [toast, timer] of timers) {
      if (root.contains(toast)) continue;
      clearTimeout(timer);
      timers.delete(toast);
    }
    for (const toast of root.querySelectorAll("[data-ir-timeout]")) {
      if (!timers.has(toast)) timers.set(toast, setTimeout(expire, Number(toast.dataset.irTimeout), toast));
    }
  }
  const unmount = show(root, view, (action, value, key, event) => {
    // Plugins send actions without an event.
    if (!event) return dispatch(action, value, key);
    const target = event.currentTarget;
    const data = target.dataset.irValue !== undefined ? target.dataset.irValue
      : target.type === "checkbox" ? String(target.checked)
      : target.type === "file" ? [...target.files].map(file => file.name).join("\n")
      : value;
    dispatch(action, data, key, event);
  }, plugins);
  // Miyabi subscribes first, so effects run after reconciliation.
  const stop = view.subscribe(sync);
  listen(root, "keydown", event => {
    moveTab(event);
    moveMenu(event);
    moveDay(event);
    moveCombo(event);
    containTab(event);
  });
  listen(root, "toggle", togglePanel, true);
  // Close before the action runs, so that a dialog it opens returns focus to the trigger.
  listen(root, "click", event => {
    event.target.closest('[role="menuitem"]')?.closest(".ir-panel").hidePopover();
    // The button of a removed tag or file disappears, so move focus to its field first.
    event.target.closest(".ir-close")?.closest(".ir-tags, .ir-files")?.closest(".ir-field").querySelector("input").focus();
    // Choosing the same file again reports it again.
    if (event.target.matches('input[data-ir-accept]')) event.target.value = "";
  }, true);
  // Miyabi has already delivered the choice when the click reaches the root.
  listen(root, "click", event => {
    if (event.target.matches('input[role="combobox"]')) return openCombo(event.target, "");
    const option = event.target.closest('[role="option"]');
    const combo = option?.closest(".ir-combo");
    if (combo?.matches(".ir-many")) {
      // Stay open for the next choice.
      combo.firstElementChild.value = "";
      openCombo(combo.firstElementChild, "");
      activate(combo.firstElementChild, option);
    } else if (combo) {
      closeCombo(combo.firstElementChild);
    }
    const picker = event.target.closest(".ir-calendar tbody button:not([aria-disabled])")?.closest(".ir-panel");
    if (picker?.dataset.irComplete === "true") picker.hidePopover();
  });
  // Keep focus in the input while the pointer uses the list.
  listen(root, "mousedown", event => {
    if (event.target.closest(".ir-combo .ir-panel")) event.preventDefault();
  });
  listen(root, "input", event => {
    if (!event.target.matches('input[role="combobox"]')) return;
    // hydrate also reports a query from before the scripts ran. Nobody may be typing now.
    if (event.target === document.activeElement) openCombo(event.target, event.target.value);
    else closeCombo(event.target);
  });
  listen(root, "focusout", event => {
    if (event.target.matches('input[role="combobox"]')) closeCombo(event.target);
  });
  function follow() {
    for (const panel of root.querySelectorAll(".ir-panel:popover-open")) place(panel, panel.previousElementSibling);
  }
  listen(window, "resize", follow);
  listen(document, "scroll", follow, true);
  // Escape hides a tooltip until the pointer or focus leaves its target.
  listen(document, "keydown", event => {
    if (event.key !== "Escape") return;
    for (const tip of root.querySelectorAll(".ir-tip:is(:hover, :focus-within)")) tip.dataset.irDismissed = "";
  });
  for (const type of ["pointerout", "focusout"]) {
    listen(root, type, event => {
      const tip = event.target.closest(".ir-tip");
      if (tip && !tip.contains(event.relatedTarget)) delete tip.dataset.irDismissed;
    });
  }
  sync();
  function destroy() {
    if (active.get(root) !== destroy) return;
    active.delete(root);
    stop();
    listeners.abort();
    for (const timer of timers.values()) clearTimeout(timer);
    for (const [dialog, trigger] of triggers) close(dialog, trigger);
    unmount();
  }
  active.set(root, destroy);
  return destroy;
}

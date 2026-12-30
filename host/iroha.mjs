import { mount as mountMiyabi } from "./dom.mjs";

const active = new WeakMap();

// Native modal dialogs supply inert background content and Escape (cancel).
// Keep Tab inside the page as well, including browsers that visit browser chrome.
function containTab(event) {
  if (event.key !== "Tab") return;
  const dialog = event.target.closest("dialog[data-ir-open][open]");
  if (!dialog) return;
  const stops = [...dialog.querySelectorAll("button, input, select, textarea, a[href], [tabindex]")]
    .filter(el => el.tabIndex >= 0 && !el.matches(":disabled") && el.getClientRects().length);
  const first = stops[0], last = stops.at(-1);
  if (!first || !stops.includes(document.activeElement) ||
      document.activeElement === (event.shiftKey ? first : last)) {
    event.preventDefault();
    (event.shiftKey ? last : first)?.focus();
  }
}

// Keep a panel next to its anchor. Popovers sit in the top layer, so neither a
// dialog nor a scrolling table clips them.
function place(panel, anchor) {
  const box = anchor.getBoundingClientRect();
  panel.style.minWidth = box.width + "px";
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
  const next = step(enabledItems(panel), event.target, event.key, "ArrowUp", "ArrowDown");
  if (!next) return;
  event.preventDefault();
  next.focus();
}

function toggleMenu(event) {
  const panel = event.target;
  if (!panel.matches('.ir-panel[role="menu"]')) return;
  const trigger = panel.previousElementSibling;
  const open = event.newState === "open";
  trigger.setAttribute("aria-expanded", String(open));
  if (!open) return delete panel.dataset.irPlaced;
  place(panel, trigger);
  enabledItems(panel)[0]?.focus();
}

const comboParts = input => {
  const panel = input.nextElementSibling;
  return { panel, options: [...panel.querySelectorAll('[role="option"]')], none: panel.querySelector(".ir-none") };
};
const fold = text => text.normalize("NFKC").toLowerCase().trim();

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
  // Enter and the arrow keys belong to the IME during composition.
  if (!input.matches('[role="combobox"]') || event.isComposing) return;
  const { panel, options } = comboParts(input);
  const open = panel.matches(":popover-open");
  const active = options.find(option => option.hasAttribute("data-ir-active"));
  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    event.preventDefault();
    if (!open) return openCombo(input, "");
    const shown = options.filter(option => !option.hidden);
    if (shown.length) activate(input, step(shown, active, event.key, "ArrowUp", "ArrowDown"));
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

export function mount(root, view, dispatch) {
  active.get(root)?.();
  const triggers = new Map();
  const timers = new Map();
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
  function close(dialog, trigger) {
    if (dialog.open) dialog.close();
    triggers.delete(dialog);
    if (trigger?.isConnected) trigger.focus();
  }
  function sync() {
    // The checked attribute alone cannot reset a checkbox after user input.
    for (const input of root.querySelectorAll("input[data-ir-checked]")) {
      input.checked = input.dataset.irChecked === "true";
    }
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
    }
    for (const [toast, timer] of timers) {
      if (root.contains(toast)) continue;
      clearTimeout(timer);
      timers.delete(toast);
    }
    for (const toast of root.querySelectorAll("[data-ir-timeout]")) {
      if (!timers.has(toast)) timers.set(toast, setTimeout(expire, Number(toast.dataset.irTimeout), toast));
    }
  }
  const unmount = mountMiyabi(root, view, (action, value, key, event) => {
    const target = event.currentTarget;
    const data = target.type === "checkbox" ? String(target.checked) : value;
    dispatch(action, data, key, event);
  });
  // Miyabi subscribes first, so effects run after reconciliation.
  const stop = view.subscribe(sync);
  listen(root, "keydown", event => {
    moveTab(event);
    moveMenu(event);
    moveCombo(event);
    containTab(event);
  });
  listen(root, "toggle", toggleMenu, true);
  // Close before the action runs, so that a dialog it opens returns focus to the trigger.
  listen(root, "click", event => {
    event.target.closest('[role="menuitem"]')?.closest(".ir-panel").hidePopover();
  }, true);
  // Miyabi has already delivered the choice when the click reaches the root.
  listen(root, "click", event => {
    if (event.target.matches('[role="combobox"]')) return openCombo(event.target, "");
    const combo = event.target.closest('[role="option"]')?.closest(".ir-combo");
    if (combo) closeCombo(combo.firstElementChild);
  });
  // Keep focus in the input while the pointer uses the list.
  listen(root, "mousedown", event => {
    if (event.target.closest(".ir-combo .ir-panel")) event.preventDefault();
  });
  listen(root, "input", event => {
    if (event.target.matches('[role="combobox"]')) openCombo(event.target, event.target.value);
  });
  listen(root, "focusout", event => {
    if (event.target.matches('[role="combobox"]')) closeCombo(event.target);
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

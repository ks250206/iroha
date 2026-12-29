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

export function mount(root, view, dispatch) {
  active.get(root)?.();
  const triggers = new Map();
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
  }
  const unmount = mountMiyabi(root, view, (action, value, key, event) => {
    const target = event.currentTarget;
    const data = target.type === "checkbox" ? String(target.checked) : value;
    dispatch(action, data, key, event);
  });
  // Miyabi subscribes first, so effects run after reconciliation.
  const stop = view.subscribe(sync);
  root.addEventListener("keydown", containTab);
  sync();
  function destroy() {
    if (active.get(root) !== destroy) return;
    active.delete(root);
    stop();
    root.removeEventListener("keydown", containTab);
    for (const [dialog, trigger] of triggers) close(dialog, trigger);
    unmount();
  }
  active.set(root, destroy);
  return destroy;
}

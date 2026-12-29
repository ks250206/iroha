import { initial, update, view } from "./catalog.mjs";
import { signal, derived } from "./host/state.mjs";
import { mount } from "./host/iroha.mjs";

const model = signal(initial());
const timers = new Map();
const screen = derived([model], view);

function dispatch(action, value, key, event) {
  const next = update(model.get(), action, value, key);
  model.set(next);
  if (action === "language") document.documentElement.lang = value;
  if (action === "close") {
    clearTimeout(timers.get("booking"));
    timers.delete("booking");
  }
  if (action !== "submit") return;
  const form = event.currentTarget;
  const current = key === "booking" ? next.draft : next.forms.find(f => f.id === key);
  if (!current?.busy) {
    // Miyabi batches event handlers. Wait for the new error associations.
    queueMicrotask(() => form.querySelector('[aria-invalid="true"]')?.focus());
  } else if (!timers.has(key)) {
    timers.set(key, setTimeout(() => {
      timers.delete(key);
      model.set(update(model.get(), "complete", "", key));
    }, 850));
  }
}

mount(document.querySelector("#app"), screen, dispatch);

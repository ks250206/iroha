import { initial, update, view, receive } from "./catalog.mjs";
import { signal, derived } from "./host/state.mjs";
import { mount, focusInvalid } from "./host/iroha.mjs";

const model = signal(initial());
const timers = new Map();
const screen = derived([model], view);

function dispatch(action, value, key, event) {
  if (action === "simulate") {
    // The application can supply the same array from an HTTP response.
    const form = event.currentTarget;
    const issues = [
      { path: "/organizer/name", code: "min_length", args: ["3"] },
      { path: "/guests/0/name", code: "duplicate", args: [] },
      { path: "/guests/0/name", code: "min_length", args: ["2"] },
      { path: "", code: "unavailable", args: [] },
    ];
    model.set(receive(model.get(), issues));
    queueMicrotask(() => focusInvalid(form));
    return;
  }
  const next = update(model.get(), action, value, key);
  model.set(next);
  if (action === "g:check") {
    const form = event.currentTarget;
    queueMicrotask(() => focusInvalid(form));
  }
  // The row and its menu button are gone, so move focus to what remains.
  if (action === "g:row" && value.startsWith("cancel:")) {
    queueMicrotask(() => document.querySelector("#g-table, .ir-empty button")?.focus());
  }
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
    queueMicrotask(() => focusInvalid(form));
  } else if (!timers.has(key)) {
    timers.set(key, setTimeout(() => {
      timers.delete(key);
      model.set(update(model.get(), "complete", "", key));
    }, 850));
  }
}

mount(document.querySelector("#app"), screen, dispatch);

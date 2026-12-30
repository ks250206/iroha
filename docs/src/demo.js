import { signal, derived } from './generated/host/state.mjs'
import { hydrate, focusInvalid } from './generated/host/iroha.mjs'

async function start(root) {
  const demos = await import('./generated/demos.mjs')
  const name = root.dataset.demo
  const log = root.parentElement.querySelector('.demo-log')
  const model = signal(demos[name + '_initial']())
  hydrate(root, derived([model], demos[name + '_view']), (action, value, _key, event) => {
    log.textContent = `操作 ${action} / 値 ${JSON.stringify(value)}`
    model.set(demos[name + '_update'](model.get(), action, value))
    // Rendering finishes after this callback returns.
    const form = event.currentTarget
    if (event.type === 'submit') queueMicrotask(() => focusInvalid(form))
  })
  root.dataset.ready = ''
}

const near = new IntersectionObserver(entries => {
  for (const { isIntersecting, target } of entries) {
    if (!isIntersecting) continue
    near.unobserve(target)
    start(target)
  }
}, { rootMargin: '600px' })
const roots = document.querySelectorAll('[data-demo]')
for (const root of roots) near.observe(root)

new MutationObserver(() => {
  for (const root of roots) root.dataset.theme = document.documentElement.dataset.theme
}).observe(document.documentElement, { attributeFilter: ['data-theme'] })

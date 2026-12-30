import api from './generated/api.json'

// Every name that lib.shiki exports, in source order.
export const exports = api.reexports.map(item => ({
  name: item.name.split('.').at(-1),
  // The pages explain each field in Japanese, so omit the comments from the source.
  signature: item.signature.replace(/^\s*\/\/\/.*\n/gm, ''),
  module: item.from,
}))

export function find(name) {
  const item = exports.find(item => item.name === name)
  if (!item) throw new Error('Unknown API: ' + name)
  return item.signature
}

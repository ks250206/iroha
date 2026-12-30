import { defineConfig } from 'astro/config'
import starlight from '@astrojs/starlight'
import shiki from './src/grammar.mjs'

const components = names => names.map(name => 'components/' + name)

export default defineConfig({
  site: 'https://ks250206.github.io',
  base: process.env.SHIKI_BASE || '/',
  trailingSlash: 'always',
  integrations: [
    starlight({
      title: 'Iroha',
      description: 'Shiki と Miyabi で使う UI 部品集 Iroha の公式ガイド',
      locales: { root: { label: '日本語', lang: 'ja' } },
      favicon: '/mark.svg',
      logo: { src: './public/mark.svg', alt: '' },
      social: [{ icon: 'github', label: 'GitHub', href: 'https://github.com/ks250206/iroha' }],
      customCss: ['../styles/iroha.css', './src/styles/theme.css'],
      expressiveCode: { shiki: { langs: [shiki] } },
      sidebar: [
        { label: 'はじめに', items: ['guide/start', 'guide/values', 'guide/forms', 'guide/theme', 'guide/accessibility', 'guide/ssr'] },
        { label: '入力', items: components(['button', 'text-field', 'select', 'combobox', 'checkbox', 'radio', 'slider', 'date-picker', 'file-field']) },
        { label: 'データ表示', items: components(['card', 'badge', 'table', 'progress', 'empty-state']) },
        { label: 'ナビゲーション', items: components(['tabs', 'accordion', 'breadcrumb', 'pagination', 'steps']) },
        { label: '通知と重ね表示', items: components(['alert', 'toasts', 'dialog', 'confirm', 'menu', 'popover', 'tooltip']) },
        { label: 'リファレンス', items: ['reference/api', { label: 'カタログ', link: '/catalog/' }] },
      ],
    }),
  ],
})

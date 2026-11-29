// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: true },
  css: ['~/assets/css/main.css'],
  modules: ['@nuxtjs/i18n'],
  i18n: {
    defaultLocale: 'en',
    strategy: 'no_prefix',
    langDir: '../app/locales',
    lazy: true,
    locales: [
      { code: 'en', language: 'en-US', file: 'en.ts' },
      { code: 'uk', language: 'uk-UA', file: 'uk.ts' }
    ]
  },
  app: {
    head: {
      title: 'Family Tree',
      link: [{ rel: 'icon', type: 'image/svg+xml', href: '/tree-logo.svg' }],
      meta: [{ name: 'theme-color', content: '#000000' }]
    }
  }
})

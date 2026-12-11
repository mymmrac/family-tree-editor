// https://nuxt.com/docs/api/configuration/nuxt-config
const appBaseURL = process.env.NUXT_APP_BASE_URL || '/'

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
    // Locale detection and persistence are handled in the app via localStorage.
    detectBrowserLanguage: false,
    locales: [
      { code: 'en', language: 'en-US', file: 'en.ts' },
      { code: 'uk', language: 'uk-UA', file: 'uk.ts' }
    ]
  },
  app: {
    baseURL: appBaseURL,
    head: {
      title: 'Family Tree',
      link: [{ rel: 'icon', type: 'image/svg+xml', href: `${appBaseURL}tree-logo.svg` }],
      meta: [{ name: 'theme-color', content: '#000000' }],
      // Applies the saved theme before first paint so the theme never flashes;
      // on the first visit it falls back to the system color scheme.
      script: [{ innerHTML: `try{var t=localStorage.getItem('family-tree-theme');if(t==='light'||(!t&&matchMedia('(prefers-color-scheme: light)').matches))document.documentElement.dataset.theme='light'}catch(e){}` }]
    }
  }
})

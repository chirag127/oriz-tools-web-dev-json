// @ts-check
import { defineConfig } from 'astro/config'
import react from '@astrojs/react'
import sitemap from '@astrojs/sitemap'
import { AstroPWAIntegration as AstroPWA } from '@vite-pwa/astro'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  site: 'https://oriz.in',
  base: '/apps/json/',
  trailingSlash: 'always',
  output: 'static',
  integrations: [
    react(),
    sitemap(),
    AstroPWA({
      registerType: 'autoUpdate',
      injectRegister: null,
      includeAssets: ['favicon.svg', 'robots.txt', 'icons/apple-touch-icon.png', 'icons/icon.svg'],
      manifest: {
        name: 'oriz JSON',
        short_name: 'JSON',
        id: '/apps/json/',
        start_url: '/apps/json/',
        scope: '/apps/json/',
        display: 'standalone',
        orientation: 'any',
        lang: 'en',
        dir: 'ltr',
        categories: ['tools'],
        description: 'Format, validate, query, diff, and convert JSON entirely in your browser. No upload, no signup.',
        background_color: '#ffffff',
        theme_color: '#ffffff',
        icons: [
          { src: '/apps/json/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/apps/json/icons/icon-256.png', sizes: '256x256', type: 'image/png', purpose: 'any' },
          { src: '/apps/json/icons/icon-384.png', sizes: '384x384', type: 'image/png', purpose: 'any' },
          { src: '/apps/json/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/apps/json/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          { src: '/apps/json/icons/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
        ],
        screenshots: [
          { src: '/apps/json/screenshots/desktop.png', sizes: '1280x800', type: 'image/png', form_factor: 'wide', label: 'oriz JSON studio on desktop' },
          { src: '/apps/json/screenshots/mobile.png', sizes: '390x844', type: 'image/png', form_factor: 'narrow', label: 'oriz JSON studio on mobile' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff,woff2,json,txt,webmanifest}'],
        navigateFallback: '/apps/json/',
        navigateFallbackDenylist: [/^\/(?!apps\/json\/)/, /\/[^/?]+\.[^/?]+(?:\?|$)/],
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.origin !== self.location.origin,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'oriz-json-ai',
              networkTimeoutSeconds: 20,
              expiration: { maxEntries: 50, maxAgeSeconds: 60 * 60 * 24 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
      devOptions: { enabled: false },
    }),
  ],
  vite: {
    plugins: [tailwindcss()],
  },
})



import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig(({ mode, command }) => {
  if (command === 'build' && mode !== 'emulator') {
    const env = loadEnv(mode, process.cwd())
    for (const name of ['VITE_FIREBASE_PROJECT_ID', 'VITE_FIREBASE_API_KEY']) {
      if (!env[name]) throw new Error(`${name} is not set. A release needs the Firebase project it belongs to.`)
    }
  }

  return {
    // Kept apart so that a build for the emulators can never be deployed.
    build: { outDir: mode === 'emulator' ? 'dist-emulator' : 'dist' },
    plugins: [
      react(),
      VitePWA({
        registerType: 'autoUpdate',
        workbox: {
          globPatterns: ['**/*.{js,css,html,woff2,png}'],
          navigateFallback: '/index.html',
          // Firebase Hosting serves the sign-in helper pages here.
          navigateFallbackDenylist: [/^\/__\//],
        },
        manifest: {
          id: '/',
          name: 'Pusat Servis Badan Azro',
          short_name: 'Azro',
          description: 'Aplikasi pengurusan Pusat Servis Badan Azro',
          lang: 'ms',
          start_url: '/',
          scope: '/',
          display: 'standalone',
          background_color: '#ffffff',
          theme_color: '#f5f6f6',
          icons: [
            { src: '/ikon/ikon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
            { src: '/ikon/ikon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
            { src: '/ikon/ikon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
        },
      }),
    ],
  }
})

import { defineConfig, loadEnv } from 'vite'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { cabeceras } from './cabeceras.ts'

export default defineConfig(({ mode }) => {
  const envDir = fileURLToPath(new URL('..', import.meta.url))
  const env = loadEnv(mode, envDir, 'VITE_')
  const key = env.VITE_SUPABASE_ANON_KEY || ''
  if (Boolean(env.VITE_SUPABASE_URL?.trim()) !== Boolean(key.trim())) throw new Error('Complete ambas variables públicas de Supabase o deje ambas vacías para publicar la copia local.')
  let role = ''
  try { role = JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString('utf8')).role } catch { /* Las publishable keys no son JWT. */ }
  if (key.startsWith('sb_secret_') || role === 'service_role') {
    throw new Error('Se bloqueó la compilación: VITE_SUPABASE_ANON_KEY debe contener una clave pública, nunca service_role ni una clave secreta.')
  }
  return {
  plugins: [react(), tailwindcss(), {
    name: 'cabeceras-pages',
    apply: 'build',
    generateBundle() { this.emitFile({ type: 'asset', fileName: '_headers', source: cabeceras(env.VITE_SUPABASE_URL?.trim()) }) },
  }, VitePWA({
    registerType: 'prompt',
    includeAssets: ['favicon.svg', 'icon-192.png', 'icon-512.png'],
    manifest: {
      name: 'Mapa UAGRM — Direcciones de carrera', short_name: 'Mapa UAGRM', lang: 'es-BO',
      description: 'Sedes, direcciones de carrera y recorridos universitarios.',
      theme_color: '#123b35', background_color: '#f7f8f5', display: 'standalone', start_url: '/', scope: '/',
      shortcuts: [{ name: 'Capturar ubicación de oficina', short_name: 'Capturar GPS', url: '/#campo', icons: [{ src: '/icon-192.png', sizes: '192x192' }] }],
      icons: [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' }, { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' }],
    },
    // Solo recursos públicos propios. Nunca Auth, escrituras, GPS, RPC ni mosaicos OSM.
    workbox: { globPatterns: ['**/*.{js,css,html,svg,png,json,woff2}'], cleanupOutdatedCaches: true, navigateFallback: 'index.html', navigateFallbackDenylist: [/^\/auth\//, /^\/rest\//, /^\/storage\//] },
  })],
  // Vite solo expone VITE_*; DATABASE_URL permanece fuera del cliente.
  envDir,
  // Mantiene el núcleo de React en un recurso cacheable separado del código SIG.
  build: { rolldownOptions: { output: { codeSplitting: { groups: [
    { name: 'react-vendor', test: /node_modules[\\/](?:react|react-dom|scheduler)[\\/]/, priority: 20 },
  ] } } } },
  }
})

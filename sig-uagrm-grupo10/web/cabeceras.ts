/** Cabeceras del build estático de Pages; no se usan en el servidor de desarrollo. */
export function cabeceras(supabaseUrl = ''): string {
  const endpoint = supabaseUrl ? new URL(supabaseUrl) : null
  if (endpoint?.username || endpoint?.password) throw new Error('La URL pública de Supabase no debe contener credenciales.')
  const origen = endpoint?.origin || ''
  if (origen && (!origen.startsWith('https://') || /[\s;]/.test(origen))) throw new Error('Supabase debe usar una URL HTTPS válida para publicar.')
  const fuentesImagen = ["'self'", 'data:', 'blob:', 'https://tile.openstreetmap.org', origen].filter(Boolean).join(' ')
  const conexiones = ["'self'", origen].filter(Boolean).join(' ')
  const csp = [`default-src 'self'`, `script-src 'self'`, `style-src 'self' 'unsafe-inline'`, `img-src ${fuentesImagen}`, `connect-src ${conexiones}`, `font-src 'self'`, `manifest-src 'self'`, `worker-src 'self'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, `frame-ancestors 'none'`].join('; ')
  return `/*
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: geolocation=(self), accelerometer=(self), gyroscope=(self), magnetometer=(self), camera=(), microphone=()
  Content-Security-Policy: ${csp}

/sw.js
  Cache-Control: no-cache, no-store, must-revalidate
  Service-Worker-Allowed: /

/manifest.webmanifest
  Cache-Control: no-cache

/datos/*
  Cache-Control: no-cache
`
}

// Cada publicación genera archivos con nombres nuevos y Cloudflare deja de servir los
// anteriores. Una pestaña abierta desde antes intenta cargar una sección con el nombre
// viejo y falla: sin esto, el clic en el menú "no hace nada".

const RELOAD_KEY = 'dispal_stale_reload'

export function isChunkLoadError(err) {
  const msg = String((err && err.message) || err || '')
  return /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Unable to preload CSS|Loading chunk .* failed/i.test(msg)
}

// Recarga la página en `path` para traer la versión nueva. Devuelve false si ya se
// intentó hace poco con el mismo destino (evita bucles si el problema es otro).
export function reloadInto(path) {
  try {
    const last = JSON.parse(sessionStorage.getItem(RELOAD_KEY) || 'null')
    if (last && last.path === path && Date.now() - last.t < 10000) return false
    sessionStorage.setItem(RELOAD_KEY, JSON.stringify({ path, t: Date.now() }))
  } catch (e) { /* sin sessionStorage: se recarga igual */ }
  window.location.assign(path)
  return true
}

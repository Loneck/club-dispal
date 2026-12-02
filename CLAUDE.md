# CLAUDE.md — Dispal (sitio web)

Contexto técnico para agentes. Documentación funcional: @README.md

## Qué es

Sitio estático del club de básquetbol Dispal + dashboard de administración, **sin base de datos**.
El contenido vive en `public/data/club.json` (versionado). El dashboard edita ese JSON y al
publicar hace commit vía la API de GitHub; el hosting (Cloudflare Pages / Netlify) redeploya.

## Stack y arquitectura

- **Vue 3 + Vite**, SPA con **Vue Router** (`createWebHistory`).
- **Pinia** (`src/stores/club.js`) es la única fuente de estado en runtime.
- **Design system propio**, sin frameworks CSS. Tokens en `src/styles/tokens.css`
  (variables `--accent`, `--fg-*`, `--bg-*`, etc.), componentes en `src/styles/platform.css`
  (clases `gv-*`: `gv-btn`, `gv-table`, `gv-modal`, `gv-navitem`…). Íconos Font Awesome (CDN en
  `index.html`). Fuente Nunito servida desde `public/fonts/`.
- El diseño original salió de un handoff de Claude Design; el look debe mantenerse fiel.

## Flujo de datos

1. `store.load()` (en `App.vue onMounted`) hace `fetch` de `public/data/club.json` → `baseline`.
2. Si hay copia de trabajo en `localStorage` (`dispal_working_v1`), esa es el `db` activo y se
   marca `dirty`.
3. Las mutaciones CRUD del store llaman `persist()` (guarda en localStorage + recalcula `dirty`).
4. **Publicar** (`AdminLayout.vue`) → `publish.js` `publish()` hace `POST /api/publish` (función
   serverless) → `store.markPublished()` limpia la copia de trabajo y reasigna `baseline`.
5. **Descartar** vuelve `db` a `baseline`.

`localStorage` es solo copia de trabajo del administrador; NO es el mecanismo de compartición.
El contenido público se comparte únicamente vía el `club.json` commiteado.

## Convenciones

- Un solo plantel (adulto): sin categorías ni entrenamientos. Jugadores y campeonatos no llevan `category`.
- Tabla de posiciones: `pts = pg * pointsWin + pp * pointsLoss` (`store.rankedStandings`), orden
  por `pts`, luego `pg`, luego menor `pp`. Cada campeonato define su puntaje en
  `pointsWin`/`pointsLoss` (editables en "Editar torneo"); si faltan se asume 2 y 0, que era la
  regla fija anterior. La leyenda se arma con el getter `store.pointsRule(ch)`.
- IDs generados con `uid(prefijo)`.
- El modal de formularios es genérico: `EntityModal.vue` guiado por un arreglo `fields`
  (`{ key, label, type: 'text'|'number'|'select', options?, placeholder? }`).

## Publicación y seguridad

Autenticación por **contraseña con sesión de cookie HttpOnly** (sin Cloudflare Access).

- **Cliente** (`src/services/publish.js`): `login(pw)` → `POST /api/login`; `checkSession()` →
  `GET /api/login`; `logout()` → `POST /api/logout`; `publish()` → `POST /api/publish` (la cookie
  viaja sola, `credentials:'same-origin'`). NO hay token ni contraseña persistida en el navegador.
  En dev local las funciones no existen (Vite devuelve HTML) → los helpers detectan content-type
  no-JSON y avisan; `AdminLayout` hace bypass de login en `import.meta.env.DEV`.
- **Gate del UI**: `AdminLayout.vue` llama `checkSession()` al montar; si no hay sesión renderiza
  `AdminLogin.vue` (pantalla de contraseña) en vez del panel. No hay guard de router.
- **Servidor** (`functions/api/`): `login.js` valida contra `ADMIN_PASSWORD` (compara hashes,
  timing-safe) y setea cookie `dispal_auth` = SHA-256 derivado de la clave (HttpOnly, Secure,
  SameSite=Strict, 12h); exporta `isAuthed()`. `publish.js` importa `isAuthed`, y solo si hay
  sesión hace GET sha + PUT a la Contents API (base64 UTF-8) con `GITHUB_TOKEN`. `logout.js` borra
  la cookie. `upload.js` (POST, requiere sesión) commitea una imagen a `public/assets/gallery/` y
  devuelve su ruta; el cliente redimensiona la foto en el navegador (canvas, máx 1600px, JPEG)
  antes de enviarla (`uploadImage` en el servicio). Tras subir hay que **Publicar** para que la
  entrada de galería (club.json) se guarde.
- **Guarda contra sobrescritura**: el panel consulta `GET /api/publish` (devuelve el `sha` del
  archivo en el repo) al abrir y lo guarda como `baselineSha`. Cuando nace una copia de trabajo,
  `persist()` la marca con ese sha en `localStorage` (`dispal_working_base_v1`). Al publicar, el
  cliente manda ese `baseSha`; si ya no coincide con el del repo, el servidor responde **409
  STALE_BASE** sin escribir nada, y el panel pide confirmación explícita antes de reintentar con
  `force`. Una copia sin marca (anterior a esta protección) da **409 UNKNOWN_BASE**, que también
  exige confirmación. Además, si `store.isWorkingStale`, el panel muestra un banner al entrar.
  Motivo: el 2026-09-07 un navegador con una copia de trabajo vieja en `localStorage` apretó
  Publicar y revirtió el sitio a los datos de demo (18 jugadores, sede y campeonatos reales
  perdidos); se recuperó desde el historial de git.
- **Env vars** (Pages, Production): `ADMIN_PASSWORD` (secret), `GITHUB_TOKEN` (secret),
  `GITHUB_OWNER`, `GITHUB_REPO`, `GITHUB_BRANCH`, `FILE_PATH`. Ver README.

## Comandos

```bash
npm run dev      # 5173
npm run build    # dist/
npm run preview
```

## Pendientes / ideas

- Subida de imágenes de galería a `public/assets/` (hoy se referencia por URL/ruta).
- Opcional: función serverless para ocultar el PAT en publicación multi-usuario.

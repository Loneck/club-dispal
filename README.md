# Club Dispal — Sitio web

Sitio web del club de básquetbol **Dispal**: un **sitio estático** con un **dashboard de
administración** para gestionar el contenido, **sin base de datos**.

Todo el contenido vive en un único archivo JSON versionado en Git (`public/data/club.json`).
El dashboard edita ese contenido y, al **Publicar**, hace un commit del JSON al repositorio;
el redeploy automático del hosting regenera el sitio. Git es, en la práctica, la base de datos.

## Qué incluye

**Sitio público**
- Inicio: hero (3 estilos: dividido / centrado / con estadísticas), próximo partido (carrusel),
  campeonatos en juego, plantel, CTA.
- Plantel: el equipo adulto (único plantel del club).
- Campeonatos: tabla de posiciones (puntos = PG × 2) + partidos.
- Galería.

**Dashboard** (`/admin`)
- Portada: textos del hero, estilo del hero e Instagram del equipo (ícono en el encabezado y enlace en el pie; acepta @usuario o el enlace completo; vacío = no se muestra).
- Jugadores, Campeonatos (tabla + partidos), Galería — todos con alta/edición/baja.
- Botón **Publicar** que sube los cambios a Git.
- **Excel**: descarga los datos actuales (o una plantilla vacía) y sube el archivo editado.
  Muestra una vista previa con lo que se agrega, cambia o elimina y las filas con error antes
  de aplicar. Hojas: Jugadores, Campeonatos, Tabla, Partidos, Estadísticas. Cada hoja incluida
  reemplaza esos datos completos; una hoja ausente no se toca. Los jugadores se reconocen por
  dorsal y los campeonatos por nombre (así se conservan estadísticas y cruces de playoff). Las
  reglas están en `src/services/excelPlan.js` (sin dependencias); la lectura/escritura usa
  SheetJS desde su CDN oficial (`xlsx-0.20.3`, la versión de npm está desactualizada) y se
  carga solo en esa sección.

## Stack

- **Vue 3 + Vite** (SPA con Vue Router).
- **Pinia** para el estado.
- **Design system propio** (sin Bootstrap/Tailwind): `src/styles/tokens.css` (variables) +
  `src/styles/platform.css` (clases `gv-*`). Íconos: Font Awesome (CDN). Tipografía: Nunito (local).

## Desarrollo

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # genera dist/
npm run preview  # sirve dist/ localmente
```

- Sitio público: `/`
- Dashboard: `/admin`

## Modelo de datos (`public/data/club.json`)

```jsonc
{
  "settings": { "heroVariant": "split", "instagram": "@usuario o enlace" },
  "cover": { "badge", "title", "subtitle" },
  "players":     [{ "id", "name", "number", "position" }],
  "championships":[{ "id", "name", "status", "day": "Lunes..Domingo",
                     "format": "liga|liga_playoff", "playoffTeams": 2|4|8, "pointsWin", "pointsLoss",
                     "playoff":     { "r0m0": { "date", "hs", "as", "status", "home", "away" } },
                     "playerStats": { "<playerId>": { "pj", "pts", "reb", "ast", "stl", "blk", "tpm" } },
                     "standings": [{ "id", "team", "pj", "pg", "pp" }],
                     "results":   [{ "id", "date", "home", "away", "hs", "as", "status" }] }],
  "gallery":     [{ "id", "src", "caption" }]
}
```

El club tiene un solo plantel (adulto): no hay categorías ni entrenamientos. Cada campeonato se juega un día de la semana (por defecto Sábado) y es "Torneo largo" (solo fase regular) o "Torneo largo + playoff": la llave se arma desde la tabla (1° vs último clasificado; 1° y 2° solo se cruzan en la final), cada cruce es a un partido y no admite empate, y un cruce finalizado guarda sus equipos para no moverse si cambia la tabla. Las estadísticas de jugadores son totales por campeonato; los promedios se calculan. Los puntos de la tabla se calculan
(no se guardan): `pts = pg * 2`.

### Cómo edita el dashboard

Mientras editas, los cambios se guardan en el navegador (`localStorage`) como copia de trabajo
y el topbar muestra "Cambios sin publicar". **Descartar** vuelve al último estado publicado;
**Publicar** hace el commit a Git.

## Publicación y despliegue (sin base de datos)

Hosting: **Cloudflare Pages** (gratis). Build command `npm run build`, salida `dist`.
La carpeta `functions/` se despliega automáticamente como Cloudflare Pages Functions.

Al **Publicar**, el dashboard llama a `POST /api/publish` (la función serverless), que hace
commit de `public/data/club.json` con el token de GitHub y dispara el redeploy (~1 min).

### Seguridad del dashboard

En un sitio estático, esconder el `/admin` en JS no basta; la protección real es de servidor:

1. **El token de GitHub nunca está en el navegador** — vive como secreto de servidor en la
   función (variable `GITHUB_TOKEN`). Editar en `/admin` solo cambia una copia local; sin pasar
   por la función no se publica nada.
2. **Sesión por contraseña** — `/admin` muestra una pantalla de login. La función `/api/login`
   valida la clave contra el secreto `ADMIN_PASSWORD` y crea una **cookie de sesión HttpOnly**
   (la clave nunca se guarda en el navegador). Tanto ver el panel como publicar requieren esa
   sesión; `/api/publish` la vuelve a verificar antes de commitear.

### Setup en Cloudflare (una vez)

1. **GitHub**: crea el repo y súbelo. Genera un *fine-grained PAT* con **Contents: Read and write**
   restringido a este repo.
2. **Pages**: crea un proyecto conectado al repo. Build `npm run build`, salida `dist`.
   La carpeta `functions/` se despliega sola como Pages Functions.
3. **Variables de entorno del proyecto Pages** (Settings → Variables and secrets, entorno
   Production):
   - `ADMIN_PASSWORD` (**Secret**) → la contraseña del panel.
   - `GITHUB_TOKEN` (**Secret**), `GITHUB_OWNER`, `GITHUB_REPO`, `GITHUB_BRANCH` (`main`),
     `FILE_PATH` (`public/data/club.json`).
   - Tras guardarlas, haz un **Retry deployment** para que la función las tome.

No requiere Cloudflare Access ni tarjeta. El botón **Descargar JSON** (ícono ⬇ en el dashboard)
baja un respaldo del contenido para subirlo a mano al repo si hiciera falta.

> Para probar la función localmente: `npx wrangler pages dev -- npm run dev` (o `wrangler pages dev dist`).
> En `npm run dev` a secas, publicar avisa que solo funciona en el sitio desplegado.

### SEO / compartir

Tras el despliegue, reemplaza `https://TU-DOMINIO` por tu dominio real en `public/sitemap.xml`
y `public/robots.txt`, y pon la **URL absoluta** del logo en las etiquetas Open Graph
(`og:image`, `twitter:image`) e `og:url` de `index.html` — las previews de WhatsApp/redes
necesitan URLs absolutas para mostrar la imagen.


## Estructura

```
functions/
  api/publish.js        # Cloudflare Pages Function: commit a GitHub (token server-side) + Access JWT
public/
  data/club.json        # contenido (fuente de verdad, versionado)
  assets/logo.png
  fonts/Nunito-*.ttf
src/
  styles/               # tokens.css + platform.css (design system)
  stores/club.js        # estado Pinia + CRUD + cálculo de tablas
  services/publish.js   # cliente: llama a /api/publish, identidad Access, descarga respaldo
  router/index.js
  components/            # EntityModal, Toast
  views/public/          # sitio público
  views/admin/           # dashboard
```

import { defineStore } from 'pinia'

const WORKING_KEY = 'dispal_working_v1'
// Versión publicada sobre la que se hicieron los cambios de la copia de trabajo. Se
// compara al publicar para no pisar lo que otra sesión haya publicado en el intermedio.
const WORKING_BASE_KEY = 'dispal_working_base_v1'

const POSITIONS = ['Base', 'Escolta', 'Alero', 'Ala-Pívot', 'Pívot']

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

// Días en que se puede jugar un torneo (por defecto, Sábado).
const DAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo']

// Modalidad del torneo: solo fase regular (torneo largo) o fase regular + playoff.
const FORMATS = [
  { value: 'liga', label: 'Torneo largo' },
  { value: 'liga_playoff', label: 'Torneo largo + playoff' },
]

// Cuántos equipos de la tabla clasifican al playoff.
const PLAYOFF_SIZES = [
  { value: 2, label: '2 equipos (final directa)' },
  { value: 4, label: '4 equipos (semifinales)' },
  { value: 8, label: '8 equipos (cuartos de final)' },
]

// Orden de la llave por posición en la tabla: 1° y 2° solo pueden cruzarse en la final.
const SEED_ORDER = { 2: [1, 2], 4: [1, 4, 2, 3], 8: [1, 8, 4, 5, 2, 7, 3, 6] }

// Estadísticas que se registran por jugador en cada campeonato (acumulados del torneo).
const STAT_FIELDS = [
  { key: 'pj', label: 'Partidos jugados', short: 'PJ' },
  { key: 'pts', label: 'Puntos', short: 'PTS' },
  { key: 'reb', label: 'Rebotes', short: 'REB' },
  { key: 'ast', label: 'Asistencias', short: 'AST' },
  { key: 'stl', label: 'Robos', short: 'ROB' },
  { key: 'blk', label: 'Tapones', short: 'TAP' },
  { key: 'tpm', label: 'Triples', short: '3PT' },
]

// Totales + promedios por partido (con 1 decimal) de una fila de estadísticas.
function withAverages(stats) {
  const s = {}
  STAT_FIELDS.forEach((f) => { s[f.key] = num(stats && stats[f.key], 0) })
  const per = (v) => (s.pj > 0 ? Math.round((v / s.pj) * 10) / 10 : 0)
  return { ...s, ppg: per(s.pts), rpg: per(s.reb), apg: per(s.ast) }
}

// "@dispal", "dispal" o "https://www.instagram.com/dispal/?hl=es" → "dispal".
// Devuelve '' si no es un usuario válido de Instagram (letras, números, punto y guion bajo).
export function instagramHandle(value) {
  let s = String(value || '').trim()
  const m = s.match(/^(?:https?:\/\/)?(?:www\.)?instagram\.com\/([^/?#]+)/i)
  if (m) s = m[1]
  s = s.replace(/^@/, '')
  return /^[A-Za-z0-9._]{1,30}$/.test(s) ? s : ''
}

function roundName(teamsInRound) {
  if (teamsInRound === 2) return 'Final'
  if (teamsInRound === 4) return 'Semifinales'
  if (teamsInRound === 8) return 'Cuartos de final'
  return `Ronda de ${teamsInRound}`
}

function playoffSize(ch) {
  const n = num(ch && ch.playoffTeams, 4)
  return SEED_ORDER[n] ? n : 4
}

function hasPlayoff(ch) {
  return !!ch && ch.format === 'liga_playoff'
}

function uid(pfx) {
  return (pfx || 'x') + Math.random().toString(36).slice(2, 9)
}

// Convierte a número; si el valor es inválido o vacío devuelve el fallback.
function num(value, fallback) {
  if (value === '' || value === null || value === undefined) return fallback
  const n = Number(value)
  return Number.isFinite(n) ? n : fallback
}

function emptyDb() {
  return {
    settings: { heroVariant: 'split' },
    cover: { badge: '', title: '', subtitle: '' },
    players: [],
    championships: [],
    albums: [],
    gallery: [],
  }
}

export const useClubStore = defineStore('club', {
  state: () => ({
    db: emptyDb(),
    baseline: null, // último JSON publicado conocido (para detectar cambios sin publicar)
    baselineSha: null, // sha de la versión publicada en el repo (lo entrega /api/publish)
    workingBaseSha: null, // sha sobre el que nació la copia de trabajo; null = desconocido
    loaded: false,
    dirty: false, // hay cambios locales sin publicar
    toast: null,
    _toastT: null,
  }),

  getters: {
    positions: () => POSITIONS,
    // Fecha ISO (YYYY-MM-DD) → "12 jul". Formato libre/antiguo se muestra tal cual.
    formatDate: () => (iso) => {
      if (!iso) return 'Por confirmar'
      const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
      if (!m) return iso
      return `${parseInt(m[3], 10)} ${MONTHS[parseInt(m[2], 10) - 1]}`
    },
    // Fecha ISO (YYYY-MM-DD) → "12 jul 2026". Vacía devuelve ''.
    formatDateLong: () => (iso) => {
      const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '')
      if (!m) return iso || ''
      return `${parseInt(m[3], 10)} ${MONTHS[parseInt(m[2], 10) - 1]} ${m[1]}`
    },

    // La copia de trabajo local nació de una versión que ya no es la publicada:
    // alguien más publicó después. Publicar sin revisar borraría ese trabajo.
    isWorkingStale: (s) => !!(s.dirty && s.baselineSha && s.workingBaseSha && s.workingBaseSha !== s.baselineSha),

    // Leyenda del puntaje de un campeonato: "2 pts por victoria · 0 por derrota".
    pointsRule: () => (ch) => {
      const pw = num(ch && ch.pointsWin, 2)
      const pl = num(ch && ch.pointsLoss, 0)
      return `${pw} ${pw === 1 ? 'pt' : 'pts'} por victoria · ${pl} por derrota`
    },

    statFields: () => STAT_FIELDS,
    days: () => DAYS,
    formatOptions: () => FORMATS,
    playoffSizeOptions: () => PLAYOFF_SIZES,
    hasPlayoff: () => (ch) => hasPlayoff(ch),
    // "Torneo largo" / "Torneo largo + playoff (semifinales)".
    formatLabel: () => (ch) => {
      if (!hasPlayoff(ch)) return 'Torneo largo'
      return `Torneo largo + playoff (${roundName(playoffSize(ch)).toLowerCase()})`
    },

    // ——— Álbumes de galería ———
    albumList: (s) => s.db.albums || [],
    // Más recientes primero; los sin fecha van al final, ordenados por nombre.
    sortedAlbums() {
      return [...this.albumList].sort((a, b) => {
        const dateA = a.date || ''
        const dateB = b.date || ''
        if (dateA && dateB && dateA !== dateB) return dateB.localeCompare(dateA)
        if (dateA && !dateB) return -1
        if (!dateA && dateB) return 1
        return (a.name || '').localeCompare(b.name || '')
      })
    },
    albumOptions() {
      return this.sortedAlbums.map((a) => ({ value: a.id, label: a.name }))
    },
    albumName: (s) => (id) => {
      const a = (s.db.albums || []).find((x) => x.id === id)
      return a ? a.name : ''
    },
    // Galería agrupada para el sitio público: un grupo por álbum con fotos, y al final
    // las fotos sin álbum (o cuyo álbum ya no existe) bajo "Otras fotos".
    galleryAlbums() {
      const images = this.db.gallery || []
      const groups = this.sortedAlbums
        .map((a) => ({ id: a.id, name: a.name, date: a.date || '', images: images.filter((i) => i.album === a.id) }))
        .filter((g) => g.images.length)
      const known = new Set(this.albumList.map((a) => a.id))
      const loose = images.filter((i) => !i.album || !known.has(i.album))
      if (loose.length) groups.push({ id: '', name: 'Otras fotos', date: '', images: loose })
      return groups
    },
    heroVariant: (s) => s.db.settings?.heroVariant || 'split',
    // Instagram del equipo: se guarda tal como se escribió; aquí se normaliza.
    instagramRaw: (s) => s.db.settings?.instagram || '',
    instagramHandle() { return instagramHandle(this.instagramRaw) },
    instagramUrl() { return this.instagramHandle ? `https://www.instagram.com/${this.instagramHandle}/` : '' },
  },

  actions: {
    async load() {
      // Baseline = JSON publicado en el repo
      let baseline
      try {
        const res = await fetch(import.meta.env.BASE_URL + 'data/club.json', { cache: 'no-store' })
        baseline = await res.json()
      } catch (e) {
        baseline = emptyDb()
      }
      this.baseline = baseline

      // Working copy local (cambios del admin sin publicar)
      let working = null
      try {
        const raw = localStorage.getItem(WORKING_KEY)
        if (raw) working = JSON.parse(raw)
        this.workingBaseSha = localStorage.getItem(WORKING_BASE_KEY) || null
      } catch (e) {
        working = null
      }

      this.db = working || JSON.parse(JSON.stringify(baseline))

      // Migración: datos anteriores a los álbumes de galería.
      if (!this.db.albums) this.db.albums = []

      this.dirty = !!working && JSON.stringify(working) !== JSON.stringify(baseline)
      this.loaded = true
    },

    persist() {
      try {
        localStorage.setItem(WORKING_KEY, JSON.stringify(this.db))
        // La copia de trabajo queda marcada con la versión de la que partió.
        if (!this.workingBaseSha && this.baselineSha) {
          this.workingBaseSha = this.baselineSha
          localStorage.setItem(WORKING_BASE_KEY, this.baselineSha)
        }
      } catch (e) { /* almacenamiento lleno / no disponible */ }
      this.dirty = JSON.stringify(this.db) !== JSON.stringify(this.baseline)
    },

    // sha de la versión publicada, consultado al abrir el panel. No marca copias de
    // trabajo previas: si vienen sin marca, publicar pedirá confirmación explícita.
    setBaselineSha(sha) {
      this.baselineSha = sha || null
    },

    clearWorkingBase() {
      this.workingBaseSha = null
      try { localStorage.removeItem(WORKING_BASE_KEY) } catch (e) { /* noop */ }
    },

    discardChanges() {
      this.db = JSON.parse(JSON.stringify(this.baseline))
      try { localStorage.removeItem(WORKING_KEY) } catch (e) { /* noop */ }
      this.clearWorkingBase()
      this.dirty = false
      this.showToast('Cambios descartados')
    },

    markPublished(sha) {
      // Tras publicar, el baseline pasa a ser el estado actual
      this.baseline = JSON.parse(JSON.stringify(this.db))
      try { localStorage.removeItem(WORKING_KEY) } catch (e) { /* noop */ }
      this.clearWorkingBase()
      if (sha) this.baselineSha = sha
      this.dirty = false
    },

    showToast(msg) {
      this.toast = msg
      if (this._toastT) clearTimeout(this._toastT)
      this._toastT = setTimeout(() => { this.toast = null }, 3500)
    },
    closeToast() {
      this.toast = null
    },

    // ——— Portada / ajustes ———
    setCover(field, val) {
      this.db.cover[field] = val
      this.persist()
    },
    setHeroVariant(v) {
      if (!this.db.settings) this.db.settings = {}
      this.db.settings.heroVariant = v
      this.persist()
    },
    setInstagram(v) {
      if (!this.db.settings) this.db.settings = {}
      this.db.settings.instagram = String(v || '').trim()
      this.persist()
    },

    // ——— Jugadores ———
    savePlayer(item) {
      const clean = {
        name: item.name,
        number: +item.number || 0,
        position: item.position,
      }
      if (item.id) {
        const i = this.db.players.findIndex((x) => x.id === item.id)
        if (i >= 0) this.db.players[i] = { id: item.id, ...clean }
      } else {
        this.db.players.push({ id: uid('p'), ...clean })
      }
      this.persist()
      this.showToast('Jugador guardado')
    },
    deletePlayer(id) {
      this.db.players = this.db.players.filter((x) => x.id !== id)
      // Sus estadísticas no tienen sentido sin el jugador.
      this.db.championships.forEach((ch) => { if (ch.playerStats) delete ch.playerStats[id] })
      this.persist()
      this.showToast('Jugador eliminado')
    },

    // ——— Campeonatos ———
    saveChampionship(item) {
      const pointsWin = num(item.pointsWin, 2)
      const pointsLoss = num(item.pointsLoss, 0)
      const config = {
        day: DAYS.includes(item.day) ? item.day : 'Sábado',
        format: item.format === 'liga_playoff' ? 'liga_playoff' : 'liga',
        playoffTeams: SEED_ORDER[num(item.playoffTeams, 4)] ? num(item.playoffTeams, 4) : 4,
      }
      if (item.id) {
        const ch = this.db.championships.find((x) => x.id === item.id)
        if (ch) {
          // Cambiar el tamaño de la llave invalida los cruces ya cargados.
          if (ch.playoffTeams !== config.playoffTeams) ch.playoff = {}
          Object.assign(ch, { name: item.name, status: item.status || 'En curso', pointsWin, pointsLoss, ...config })
          if (!ch.playoff) ch.playoff = {}
        }
      } else {
        this.db.championships.push({
          id: uid('c'), name: item.name,
          status: item.status || 'En curso', pointsWin, pointsLoss, ...config,
          standings: [], results: [], playoff: {},
        })
      }
      this.persist()
      this.showToast('Campeonato guardado')
    },
    deleteChampionship(id) {
      this.db.championships = this.db.championships.filter((x) => x.id !== id)
      this.persist()
      this.showToast('Campeonato eliminado')
    },

    saveStanding(champId, item) {
      const ch = this.db.championships.find((x) => x.id === champId)
      if (!ch) return
      const row = { team: item.team, pj: +item.pj || 0, pg: +item.pg || 0, pp: +item.pp || 0 }
      if (item.id) {
        const i = ch.standings.findIndex((x) => x.id === item.id)
        if (i >= 0) ch.standings[i] = { id: item.id, ...row }
      } else {
        ch.standings.push({ id: uid('s'), ...row })
      }
      this.persist()
      this.showToast('Tabla actualizada')
    },
    deleteStanding(champId, id) {
      const ch = this.db.championships.find((x) => x.id === champId)
      if (ch) ch.standings = ch.standings.filter((x) => x.id !== id)
      this.persist()
      this.showToast('Equipo eliminado')
    },

    saveResult(champId, item) {
      const ch = this.db.championships.find((x) => x.id === champId)
      if (!ch) return
      const row = {
        id: item.id || uid('r'), date: item.date, home: item.home, away: item.away,
        hs: +item.hs || 0, as: +item.as || 0, status: item.status,
      }
      if (item.id) {
        const i = ch.results.findIndex((x) => x.id === item.id)
        if (i >= 0) ch.results[i] = row
      } else {
        ch.results.push(row)
      }
      this.persist()
      this.showToast('Partido guardado')
    },
    deleteResult(champId, id) {
      const ch = this.db.championships.find((x) => x.id === champId)
      if (ch) ch.results = ch.results.filter((x) => x.id !== id)
      this.persist()
      this.showToast('Partido eliminado')
    },

    // ——— Álbumes de galería ———
    albumUsage(id) {
      return { images: (this.db.gallery || []).filter((g) => g.album === id).length }
    },
    saveAlbum(item) {
      if (!this.db.albums) this.db.albums = []
      const clean = {
        name: (item.name || '').trim(),
        date: (item.date || '').trim(),
      }
      if (!clean.name) { this.showToast('El nombre del álbum es obligatorio'); return false }
      if (item.id) {
        const i = this.db.albums.findIndex((a) => a.id === item.id)
        if (i >= 0) this.db.albums[i] = { id: item.id, ...clean }
      } else {
        this.db.albums.push({ id: uid('a'), ...clean })
      }
      this.persist()
      this.showToast('Álbum guardado')
      return true
    },
    // Eliminar un álbum no borra sus fotos: quedan sin álbum ("Otras fotos" en el sitio).
    deleteAlbum(id) {
      this.db.albums = (this.db.albums || []).filter((a) => a.id !== id)
      const images = this.db.gallery || []
      images.forEach((g) => {
        if (g.album === id) g.album = ''
      })
      this.persist()
      this.showToast('Álbum eliminado')
    },

    // ——— Galería ———
    saveGalleryImage(item) {
      if (!this.db.gallery) this.db.gallery = []
      const clean = { src: item.src, caption: item.caption || '', album: item.album || '' }
      if (item.id) {
        const i = this.db.gallery.findIndex((x) => x.id === item.id)
        if (i >= 0) this.db.gallery[i] = { id: item.id, ...clean }
      } else {
        this.db.gallery.push({ id: uid('g'), ...clean })
      }
      this.persist()
      this.showToast('Imagen guardada')
    },
    deleteGalleryImage(id) {
      this.db.gallery = (this.db.gallery || []).filter((x) => x.id !== id)
      this.persist()
      this.showToast('Imagen eliminada')
    },

    // ——— Utilidades de cálculo ———
    rankedStandings(ch) {
      const pw = num(ch.pointsWin, 2)
      const pl = num(ch.pointsLoss, 0)
      const rows = (ch.standings || []).map((s) => ({ ...s, pts: s.pg * pw + s.pp * pl }))
      rows.sort((a, b) => b.pts - a.pts || b.pg - a.pg || a.pp - b.pp)
      return rows.map((r, i) => ({ ...r, rank: i + 1 }))
    },

    // Llave del playoff armada desde la tabla. Cada cruce es un partido único: el ganador
    // pasa a la ronda siguiente. Los equipos de la primera ronda salen de la posición en la
    // tabla, así que se reacomodan solos mientras no se haya jugado el cruce.
    // Devuelve [{ name, matches: [{ key, home, away, homeSeed, awaySeed, hs, as, date, status, winner }] }].
    playoffBracket(ch) {
      if (!hasPlayoff(ch)) return []
      const size = playoffSize(ch)
      const ranked = this.rankedStandings(ch)
      const games = ch.playoff || {}
      const seeded = SEED_ORDER[size].map((seed) => ({ team: ranked[seed - 1] ? ranked[seed - 1].team : '', seed }))
      const rounds = []
      let entrants = seeded
      for (let r = 0; entrants.length >= 2; r++) {
        const matches = []
        for (let m = 0; m < entrants.length / 2; m++) {
          const key = `r${r}m${m}`
          const g = games[key] || {}
          // Un cruce ya jugado conserva sus equipos aunque después cambie la tabla.
          const locked = g.status === 'finalizado' && g.home && g.away
          const home = locked ? { team: g.home, seed: g.homeSeed ?? entrants[2 * m].seed } : entrants[2 * m]
          const away = locked ? { team: g.away, seed: g.awaySeed ?? entrants[2 * m + 1].seed } : entrants[2 * m + 1]
          const played = g.status === 'finalizado' && home.team && away.team && num(g.hs, 0) !== num(g.as, 0)
          const winner = played ? (num(g.hs, 0) > num(g.as, 0) ? home : away) : { team: '', seed: null }
          matches.push({
            key, home: home.team, away: away.team, homeSeed: home.seed, awaySeed: away.seed,
            hs: num(g.hs, 0), as: num(g.as, 0), date: g.date || '', status: g.status || 'programado',
            winner: winner.team, winnerSeed: winner.seed,
          })
        }
        rounds.push({ name: roundName(entrants.length), matches })
        entrants = matches.map((x) => ({ team: x.winner, seed: x.winnerSeed }))
      }
      return rounds
    },

    // Campeón del playoff (o '' si la final no se ha jugado).
    playoffChampion(ch) {
      const rounds = this.playoffBracket(ch)
      return rounds.length ? rounds[rounds.length - 1].matches[0].winner : ''
    },

    savePlayoffGame(champId, key, item) {
      const ch = this.db.championships.find((x) => x.id === champId)
      if (!ch) return false
      const row = { date: item.date || '', hs: num(item.hs, 0), as: num(item.as, 0), status: item.status === 'finalizado' ? 'finalizado' : 'programado' }
      if (row.status === 'finalizado') {
        if (!item.home || !item.away) {
          this.showToast('Faltan equipos en este cruce: todavía no está definido')
          return false
        }
        if (row.hs === row.as) {
          this.showToast('Un cruce de playoff no puede terminar empatado')
          return false
        }
        Object.assign(row, { home: item.home, away: item.away, homeSeed: item.homeSeed ?? null, awaySeed: item.awaySeed ?? null })
      }
      if (!ch.playoff) ch.playoff = {}
      ch.playoff[key] = row
      this.persist()
      this.showToast('Cruce guardado')
      return true
    },

    // ——— Estadísticas de jugadores (por campeonato) ———
    savePlayerStats(champId, playerId, item) {
      const ch = this.db.championships.find((x) => x.id === champId)
      if (!ch) return
      const row = {}
      STAT_FIELDS.forEach((f) => { row[f.key] = Math.max(0, num(item[f.key], 0)) })
      if (!ch.playerStats) ch.playerStats = {}
      ch.playerStats[playerId] = row
      this.persist()
      this.showToast('Estadísticas guardadas')
    },
    deletePlayerStats(champId, playerId) {
      const ch = this.db.championships.find((x) => x.id === champId)
      if (ch && ch.playerStats) delete ch.playerStats[playerId]
      this.persist()
      this.showToast('Estadísticas eliminadas')
    },
    // Filas del torneo: solo jugadores del plantel con estadísticas cargadas, por puntos.
    championshipStats(ch) {
      const stats = (ch && ch.playerStats) || {}
      return this.db.players
        .filter((p) => stats[p.id])
        .map((p) => ({ playerId: p.id, name: p.name, number: p.number, ...withAverages(stats[p.id]) }))
        .sort((a, b) => b.pts - a.pts || b.ppg - a.ppg || a.number - b.number)
    },
    // Estadísticas de un jugador en cada campeonato donde tenga datos.
    // Orden: los en curso primero; dentro de cada grupo, el cargado más recientemente arriba.
    playerStatsByChampionship(playerId) {
      return this.db.championships
        .map((ch, i) => ({ ch, i }))
        .filter(({ ch }) => ch.playerStats && ch.playerStats[playerId])
        .sort((a, b) => (a.ch.status === 'En curso' ? 0 : 1) - (b.ch.status === 'En curso' ? 0 : 1) || b.i - a.i)
        .map(({ ch }) => ({
          champId: ch.id, champName: ch.name, day: ch.day || '', status: ch.status || 'En curso',
          ...withAverages(ch.playerStats[playerId]),
        }))
    },
    // Totales de toda la carrera del jugador en el club (suma de todos los campeonatos).
    playerCareer(playerId) {
      const rows = this.playerStatsByChampionship(playerId)
      const sum = {}
      STAT_FIELDS.forEach((f) => { sum[f.key] = rows.reduce((n, r) => n + r[f.key], 0) })
      return { championships: rows.length, ...withAverages(sum) }
    },

    // Partidos por jugar de un torneo: fase regular + cruces de playoff con ambos equipos definidos.
    upcomingGames(ch) {
      const regular = (ch.results || [])
        .filter((r) => r.status === 'programado')
        .map((r) => ({ date: r.date, home: r.home, away: r.away, phase: 'Fase regular' }))
      const playoff = []
      this.playoffBracket(ch).forEach((round) => {
        round.matches.forEach((m) => {
          if (m.status !== 'finalizado' && m.home && m.away) playoff.push({ date: m.date, home: m.home, away: m.away, phase: round.name })
        })
      })
      return [...regular, ...playoff]
    },

    // Aplica un plan de importación desde Excel (ver services/excelPlan.js) a la copia de
    // trabajo. Queda pendiente de "Publicar", igual que cualquier otra edición del panel.
    applyImport(plan) {
      if (plan.players) this.db.players = plan.players
      if (plan.championships) this.db.championships = plan.championships
      this.persist()
      this.showToast('Datos del Excel aplicados. Revisa y presiona Publicar.')
    },

    exportJson() {
      return JSON.stringify(this.db, null, 2)
    },
  },
})

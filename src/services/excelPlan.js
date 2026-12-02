// Reglas de la importación desde Excel, sin depender de la librería de planillas:
// reciben las hojas ya leídas como arreglos de filas y devuelven un plan revisable.
//
// Regla general: cada hoja presente REEMPLAZA esos datos por completo; una hoja ausente
// no toca nada. Los jugadores se reconocen por dorsal y los campeonatos por nombre, para
// conservar sus ids (y con ellos las estadísticas y los cruces de playoff ya cargados).

export const SHEETS = {
  players: 'Jugadores',
  championships: 'Campeonatos',
  standings: 'Tabla',
  results: 'Partidos',
  stats: 'Estadísticas',
}

export const COLUMNS = {
  players: ['Dorsal', 'Nombre', 'Posición'],
  championships: ['Nombre', 'Día', 'Modalidad', 'Clasifican al playoff', 'Puntos por victoria', 'Puntos por derrota', 'Estado'],
  standings: ['Campeonato', 'Equipo', 'PJ', 'PG', 'PP'],
  results: ['Campeonato', 'Fecha', 'Local', 'Visita', 'Puntos local', 'Puntos visita', 'Estado'],
  stats: ['Campeonato', 'Dorsal', 'Jugador', 'PJ', 'PTS', 'REB', 'AST', 'ROB', 'TAP', '3PT'],
}

export const FORMAT_LABELS = { liga: 'Torneo largo', liga_playoff: 'Torneo largo + playoff' }
const STAT_COLS = [['PJ', 'pj'], ['PTS', 'pts'], ['REB', 'reb'], ['AST', 'ast'], ['ROB', 'stl'], ['TAP', 'blk'], ['3PT', 'tpm']]

export function norm(v) {
  return String(v ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase().replace(/\s+/g, ' ')
}

function uid(pfx) {
  return pfx + Math.random().toString(36).slice(2, 9)
}

function isBlank(v) {
  return v === undefined || v === null || String(v).trim() === ''
}

// Entero >= 0; '' → fallback; texto no numérico → null (error).
function toInt(v, fallback) {
  if (isBlank(v)) return fallback
  const n = Number(String(v).trim().replace(',', '.'))
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : null
}

// Fecha → 'YYYY-MM-DD'. Acepta número de serie de Excel, ISO y dd-mm-aaaa / dd/mm/aa.
export function toIsoDate(v, serialToYmd) {
  if (isBlank(v)) return ''
  if (typeof v === 'number' && serialToYmd) {
    const d = serialToYmd(v)
    return d ? `${d.y}-${String(d.m).padStart(2, '0')}-${String(d.d).padStart(2, '0')}` : null
  }
  const s = String(v).trim()
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)
  if (m) return valid(+m[1], +m[2], +m[3])
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})$/)
  if (m) return valid(m[3].length === 2 ? 2000 + +m[3] : +m[3], +m[2], +m[1])
  return null
  function valid(y, mo, d) {
    const dt = new Date(Date.UTC(y, mo - 1, d))
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null
    return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`
  }
}

// Convierte filas (arreglos) en objetos por nombre de columna, tolerando mayúsculas,
// tildes y columnas en otro orden. Devuelve { rows: [{ row, values }], missing }.
function readTable(aoa, columns) {
  const header = (aoa[0] || []).map(norm)
  const index = {}
  const missing = []
  columns.forEach((c) => {
    const i = header.indexOf(norm(c))
    if (i >= 0) index[c] = i
    else missing.push(c)
  })
  const rows = []
  for (let r = 1; r < aoa.length; r++) {
    const line = aoa[r] || []
    if (line.every(isBlank)) continue
    const values = {}
    columns.forEach((c) => { values[c] = index[c] !== undefined ? line[index[c]] : undefined })
    rows.push({ row: r + 1, values })
  }
  return { rows, missing }
}

/**
 * Arma el plan de importación.
 * @param sheets  { [nombreHoja]: filas[][] } tal como vienen del archivo
 * @param db      contenido actual del sitio
 * @param opts    { days, positions, serialToYmd }
 * @returns { players, championships, touched, issues, summary } — players/championships
 *          son las listas finales (undefined = no se tocan).
 */
export function planImport(sheets, db, opts) {
  const issues = [] // { sheet, row, message, level: 'error' | 'warning' }
  const err = (sheet, row, message) => issues.push({ sheet, row, message, level: 'error' })
  const warn = (sheet, row, message) => issues.push({ sheet, row, message, level: 'warning' })
  const byNormName = (list) => new Map(list.map((x) => [norm(x.name), x]))
  const sheetByNorm = new Map(Object.keys(sheets).map((n) => [norm(n), n]))
  const get = (key) => {
    const name = sheetByNorm.get(norm(SHEETS[key]))
    return name ? sheets[name] : undefined
  }
  const read = (key) => {
    const aoa = get(key)
    if (!aoa) return null
    const t = readTable(aoa, COLUMNS[key])
    const required = { players: ['Dorsal', 'Nombre'], championships: ['Nombre'], standings: ['Campeonato', 'Equipo'], results: ['Campeonato', 'Local', 'Visita'], stats: ['Campeonato', 'Dorsal'] }[key]
    const lacking = t.missing.filter((c) => required.includes(c))
    if (lacking.length) {
      err(SHEETS[key], 1, `Faltan las columnas: ${lacking.join(', ')}. Esta hoja no se importó.`)
      return null
    }
    return t
  }

  const days = opts.days
  const dayByNorm = new Map(days.map((d) => [norm(d), d]))
  const posByNorm = new Map(opts.positions.map((p) => [norm(p).replace(/[-\s]/g, ''), p]))
  const touched = {}

  // ——— Jugadores ———
  let players
  const tPlayers = read('players')
  if (tPlayers) {
    touched.players = true
    const oldByNumber = new Map(db.players.map((p) => [Number(p.number), p]))
    const seen = new Set()
    players = []
    tPlayers.rows.forEach(({ row, values: v }) => {
      const number = toInt(v['Dorsal'], null)
      const name = String(v['Nombre'] ?? '').trim()
      if (number === null || isBlank(v['Dorsal'])) return err(SHEETS.players, row, 'Dorsal vacío o no numérico.')
      if (!name) return err(SHEETS.players, row, `El dorsal ${number} no tiene nombre.`)
      if (seen.has(number)) return err(SHEETS.players, row, `El dorsal ${number} está repetido; se usó la primera fila.`)
      seen.add(number)
      let position = 'Alero'
      if (!isBlank(v['Posición'])) {
        const p = posByNorm.get(norm(v['Posición']).replace(/[-\s]/g, ''))
        if (p) position = p
        else warn(SHEETS.players, row, `Posición "${v['Posición']}" no reconocida; se dejó "Alero". Usa: ${opts.positions.join(', ')}.`)
      }
      const old = oldByNumber.get(number)
      players.push({ id: old ? old.id : uid('p'), name, number, position })
    })
  }
  const finalPlayers = players || db.players
  const playerByNumber = new Map(finalPlayers.map((p) => [Number(p.number), p]))

  // ——— Campeonatos ———
  let championships
  const tChamps = read('championships')
  const oldChampByName = byNormName(db.championships)
  if (tChamps) {
    touched.championships = true
    const seen = new Set()
    championships = []
    tChamps.rows.forEach(({ row, values: v }) => {
      const name = String(v['Nombre'] ?? '').trim()
      if (!name) return err(SHEETS.championships, row, 'Campeonato sin nombre.')
      if (seen.has(norm(name))) return err(SHEETS.championships, row, `"${name}" está repetido; se usó la primera fila.`)
      seen.add(norm(name))
      const old = oldChampByName.get(norm(name))
      let day = old ? old.day || 'Sábado' : 'Sábado'
      if (!isBlank(v['Día'])) {
        const d = dayByNorm.get(norm(v['Día']))
        if (d) day = d
        else warn(SHEETS.championships, row, `Día "${v['Día']}" no reconocido; se dejó "${day}".`)
      }
      const format = isBlank(v['Modalidad']) ? (old ? old.format || 'liga' : 'liga') : (norm(v['Modalidad']).includes('playoff') ? 'liga_playoff' : 'liga')
      let playoffTeams = old ? old.playoffTeams || 4 : 4
      if (!isBlank(v['Clasifican al playoff'])) {
        const n = toInt(v['Clasifican al playoff'], null)
        if ([2, 4, 8].includes(n)) playoffTeams = n
        else warn(SHEETS.championships, row, `"Clasifican al playoff" debe ser 2, 4 u 8; se dejó ${playoffTeams}.`)
      }
      const pointsWin = toInt(v['Puntos por victoria'], old ? old.pointsWin ?? 2 : 2)
      const pointsLoss = toInt(v['Puntos por derrota'], old ? old.pointsLoss ?? 0 : 0)
      if (pointsWin === null || pointsLoss === null) return err(SHEETS.championships, row, 'Los puntos por victoria/derrota deben ser números.')
      const status = isBlank(v['Estado']) ? (old ? old.status : 'En curso') : (norm(v['Estado']).startsWith('final') ? 'Finalizado' : 'En curso')
      let playoff = old ? old.playoff || {} : {}
      if (old && format === 'liga_playoff' && (old.playoffTeams || 4) !== playoffTeams && Object.keys(playoff).length) {
        warn(SHEETS.championships, row, `"${name}" cambió de ${old.playoffTeams || 4} a ${playoffTeams} clasificados: se borran los cruces de playoff cargados.`)
        playoff = {}
      }
      championships.push({
        ...(old || {}),
        id: old ? old.id : uid('c'), name, day, format, playoffTeams, pointsWin, pointsLoss, status,
        standings: old ? old.standings || [] : [],
        results: old ? old.results || [] : [],
        playoff,
        playerStats: old ? old.playerStats || {} : {},
      })
    })
  } else {
    championships = db.championships.map((ch) => ({ ...ch }))
  }
  const champByName = byNormName(championships)
  const findChamp = (sheet, row, value) => {
    const ch = champByName.get(norm(value))
    if (!ch) err(sheet, row, isBlank(value) ? 'Falta el campeonato.' : `No existe el campeonato "${value}".`)
    return ch
  }

  // ——— Tabla ———
  const tStand = read('standings')
  if (tStand) {
    touched.standings = true
    const next = new Map(championships.map((ch) => [ch.id, []]))
    tStand.rows.forEach(({ row, values: v }) => {
      const ch = findChamp(SHEETS.standings, row, v['Campeonato'])
      if (!ch) return
      const team = String(v['Equipo'] ?? '').trim()
      if (!team) return err(SHEETS.standings, row, 'Falta el equipo.')
      const pg = toInt(v['PG'], 0)
      const pp = toInt(v['PP'], 0)
      const pj = toInt(v['PJ'], (pg ?? 0) + (pp ?? 0))
      if (pg === null || pp === null || pj === null) return err(SHEETS.standings, row, 'PJ, PG y PP deben ser números.')
      const list = next.get(ch.id)
      if (list.some((s) => norm(s.team) === norm(team))) return err(SHEETS.standings, row, `"${team}" está repetido en "${ch.name}".`)
      const old = (ch.standings || []).find((s) => norm(s.team) === norm(team))
      list.push({ id: old ? old.id : uid('s'), team, pj, pg, pp })
    })
    championships.forEach((ch) => { ch.standings = next.get(ch.id) })
  }

  // ——— Partidos ———
  const tRes = read('results')
  if (tRes) {
    touched.results = true
    const next = new Map(championships.map((ch) => [ch.id, []]))
    tRes.rows.forEach(({ row, values: v }) => {
      const ch = findChamp(SHEETS.results, row, v['Campeonato'])
      if (!ch) return
      const home = String(v['Local'] ?? '').trim()
      const away = String(v['Visita'] ?? '').trim()
      if (!home || !away) return err(SHEETS.results, row, 'Faltan el local o la visita.')
      const date = toIsoDate(v['Fecha'], opts.serialToYmd)
      if (date === null) return err(SHEETS.results, row, `Fecha "${v['Fecha']}" no válida (usa dd-mm-aaaa).`)
      const hs = toInt(v['Puntos local'], 0)
      const as = toInt(v['Puntos visita'], 0)
      if (hs === null || as === null) return err(SHEETS.results, row, 'Los puntos deben ser números.')
      const scored = !isBlank(v['Puntos local']) || !isBlank(v['Puntos visita'])
      const status = isBlank(v['Estado'])
        ? (scored ? 'finalizado' : 'programado')
        : (norm(v['Estado']).startsWith('final') ? 'finalizado' : 'programado')
      next.get(ch.id).push({ id: uid('r'), date, home, away, hs, as, status })
    })
    championships.forEach((ch) => { ch.results = next.get(ch.id) })
  }

  // ——— Estadísticas ———
  const tStats = read('stats')
  if (tStats) {
    touched.stats = true
    const next = new Map(championships.map((ch) => [ch.id, {}]))
    tStats.rows.forEach(({ row, values: v }) => {
      const ch = findChamp(SHEETS.stats, row, v['Campeonato'])
      if (!ch) return
      const number = toInt(v['Dorsal'], null)
      const player = number === null ? null : playerByNumber.get(number)
      if (!player) return err(SHEETS.stats, row, `No hay jugador con dorsal ${v['Dorsal'] ?? '(vacío)'}.`)
      const stats = {}
      for (const [col, key] of STAT_COLS) {
        const n = toInt(v[col], 0)
        if (n === null) return err(SHEETS.stats, row, `"${col}" debe ser un número.`)
        stats[key] = n
      }
      const bucket = next.get(ch.id)
      if (bucket[player.id]) return err(SHEETS.stats, row, `${player.name} ya tiene estadísticas en "${ch.name}"; se usó la primera fila.`)
      bucket[player.id] = stats
    })
    championships.forEach((ch) => { ch.playerStats = next.get(ch.id) })
  }

  // Sin jugadores eliminados colgando en las estadísticas.
  if (players) {
    const ids = new Set(players.map((p) => p.id))
    championships.forEach((ch) => {
      ch.playerStats = Object.fromEntries(Object.entries(ch.playerStats || {}).filter(([id]) => ids.has(id)))
    })
  }

  const changed = touched.championships || touched.standings || touched.results || touched.stats || touched.players
  return {
    players,
    championships: changed ? championships : undefined,
    touched,
    issues,
    summary: summarize(db, players, changed ? championships : undefined, touched),
  }
}

function summarize(db, players, championships, touched) {
  const out = []
  if (players) {
    const oldIds = new Set(db.players.map((p) => p.id))
    const newIds = new Set(players.map((p) => p.id))
    const added = players.filter((p) => !oldIds.has(p.id))
    const removed = db.players.filter((p) => !newIds.has(p.id))
    const updated = players.filter((p) => {
      const o = db.players.find((x) => x.id === p.id)
      return o && (o.name !== p.name || o.position !== p.position)
    })
    out.push({
      label: 'Jugadores', total: players.length,
      added: added.map((p) => `#${p.number} ${p.name}`),
      updated: updated.map((p) => `#${p.number} ${p.name}`),
      removed: removed.map((p) => `#${p.number} ${p.name}`),
    })
  }
  if (championships) {
    const oldById = new Map(db.championships.map((c) => [c.id, c]))
    const newIds = new Set(championships.map((c) => c.id))
    const CONFIG = ['name', 'day', 'format', 'playoffTeams', 'pointsWin', 'pointsLoss', 'status']
    out.push({
      label: 'Campeonatos', total: championships.length,
      added: championships.filter((c) => !oldById.has(c.id)).map((c) => c.name),
      updated: touched.championships
        ? championships.filter((c) => {
          const o = oldById.get(c.id)
          return o && CONFIG.some((k) => (o[k] ?? null) !== (c[k] ?? null))
        }).map((c) => c.name)
        : [],
      removed: db.championships.filter((c) => !newIds.has(c.id)).map((c) => c.name),
    })
    // Por sección: qué campeonatos cambian y cuántos registros quedan en cada uno.
    const section = (label, unit, get, comparable) => {
      const changed = championships.filter((c) => {
        const o = oldById.get(c.id)
        return !o || JSON.stringify(comparable(get(o) || [])) !== JSON.stringify(comparable(get(c) || []))
      })
      const count = (c) => (Array.isArray(get(c)) ? get(c).length : Object.keys(get(c) || {}).length)
      out.push({
        label,
        total: championships.reduce((n, c) => n + count(c), 0),
        unchanged: changed.length === 0,
        detail: changed.map((c) => `${c.name}: ${count(c)} ${unit}`),
      })
    }
    const noIds = (list) => list.map(({ id, ...rest }) => rest)
    if (touched.standings) section('Tabla', 'equipos', (c) => c.standings, noIds)
    if (touched.results) section('Partidos', 'partidos', (c) => c.results, noIds)
    if (touched.stats) section('Estadísticas', 'jugadores', (c) => c.playerStats, (s) => s)
  }
  return out
}

// ——— Exportación: filas de cada hoja a partir del contenido actual ———
export function exportRows(db, { dateCell } = {}) {
  const champName = (ch) => ch.name
  const byId = new Map(db.players.map((p) => [p.id, p]))
  const isoToCell = (iso) => (iso && dateCell ? dateCell(iso) : iso || '')
  return {
    players: db.players.slice().sort((a, b) => a.number - b.number).map((p) => [p.number, p.name, p.position]),
    championships: db.championships.map((ch) => [
      ch.name, ch.day || 'Sábado', FORMAT_LABELS[ch.format] || FORMAT_LABELS.liga,
      ch.format === 'liga_playoff' ? ch.playoffTeams || 4 : '', ch.pointsWin ?? 2, ch.pointsLoss ?? 0, ch.status || 'En curso',
    ]),
    standings: db.championships.flatMap((ch) => (ch.standings || []).map((s) => [champName(ch), s.team, s.pj, s.pg, s.pp])),
    results: db.championships.flatMap((ch) => (ch.results || []).map((g) => [
      champName(ch), isoToCell(g.date), g.home, g.away,
      g.status === 'finalizado' ? g.hs : '', g.status === 'finalizado' ? g.as : '',
      g.status === 'finalizado' ? 'Finalizado' : 'Programado',
    ])),
    stats: db.championships.flatMap((ch) => Object.entries(ch.playerStats || {})
      .filter(([id]) => byId.has(id))
      .sort(([a], [b]) => byId.get(a).number - byId.get(b).number)
      .map(([id, s]) => [champName(ch), byId.get(id).number, byId.get(id).name, s.pj, s.pts, s.reb, s.ast, s.stl, s.blk, s.tpm])),
  }
}

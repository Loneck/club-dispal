// Lectura y escritura de Excel. SheetJS se carga solo al usar esta sección del panel.
import { SHEETS, COLUMNS, exportRows, planImport } from './excelPlan'

const lib = () => import('xlsx')

const INSTRUCTIONS = [
  ['Cómo usar este archivo'],
  [''],
  ['1. Edita las hojas Jugadores, Campeonatos, Tabla, Partidos y Estadísticas.'],
  ['2. Súbelo en el panel (sección Excel), revisa la vista previa y aplica los cambios.'],
  ['3. Presiona "Publicar" en el panel para que se vean en el sitio.'],
  [''],
  ['Reglas'],
  ['• Cada hoja que incluyas REEMPLAZA esos datos completos. Si borras una hoja del archivo, esos datos no se tocan.'],
  ['• No cambies los títulos de la primera fila de cada hoja.'],
  ['• Los jugadores se reconocen por su dorsal; los campeonatos por su nombre (debe escribirse igual en todas las hojas).'],
  ['• Fechas: dd-mm-aaaa (por ejemplo 06-12-2026).'],
  ['• Un partido con puntos queda Finalizado; sin puntos, Programado (o indícalo en la columna Estado).'],
  [''],
  ['Valores permitidos'],
  ['Día', 'Lunes, Martes, Miércoles, Jueves, Viernes, Sábado, Domingo'],
  ['Modalidad', 'Torneo largo  |  Torneo largo + playoff'],
  ['Clasifican al playoff', '2, 4 u 8 (solo si la modalidad tiene playoff)'],
  ['Estado (campeonato)', 'En curso  |  Finalizado'],
  ['Estado (partido)', 'Programado  |  Finalizado'],
  ['Posición', 'Base, Escolta, Alero, Ala-Pívot, Pívot'],
  ['Estadísticas', 'Totales del jugador en el campeonato: PJ partidos jugados, PTS puntos, REB rebotes, AST asistencias, ROB robos, TAP tapones, 3PT triples'],
  [''],
  ['Los cruces del playoff no van en este archivo: se arman solos desde la tabla y sus resultados se cargan en el panel.'],
]

const WIDTHS = {
  players: [8, 28, 14],
  championships: [30, 12, 24, 20, 18, 18, 12],
  standings: [30, 24, 6, 6, 6],
  results: [30, 12, 22, 22, 12, 12, 12],
  stats: [30, 8, 24, 6, 6, 6, 6, 6, 6, 6],
}

// 'YYYY-MM-DD' → celda de fecha de Excel (número de serie, sin desfases de zona horaria).
function dateCell(iso) {
  const [y, m, d] = iso.split('-').map(Number)
  const serial = (Date.UTC(y, m - 1, d) - Date.UTC(1899, 11, 30)) / 86400000
  return { t: 'n', v: serial, z: 'dd-mm-yyyy' }
}

/** Descarga un .xlsx con los datos actuales (o vacío, como plantilla). */
export async function downloadWorkbook(db, { empty = false } = {}) {
  const XLSX = await lib()
  const wb = XLSX.utils.book_new()
  const info = XLSX.utils.aoa_to_sheet(INSTRUCTIONS)
  info['!cols'] = [{ wch: 24 }, { wch: 90 }]
  XLSX.utils.book_append_sheet(wb, info, 'Instrucciones')

  const rows = empty ? { players: [], championships: [], standings: [], results: [], stats: [] } : exportRows(db, { dateCell })
  for (const key of Object.keys(SHEETS)) {
    const ws = XLSX.utils.aoa_to_sheet([COLUMNS[key], ...rows[key]])
    ws['!cols'] = WIDTHS[key].map((wch) => ({ wch }))
    XLSX.utils.book_append_sheet(wb, ws, SHEETS[key])
  }
  const stamp = new Date().toISOString().slice(0, 10)
  XLSX.writeFile(wb, empty ? 'dispal-plantilla.xlsx' : `dispal-datos-${stamp}.xlsx`)
}

/** Lee un archivo .xlsx/.xls/.csv y arma el plan de importación (sin aplicar nada). */
export async function readWorkbook(file, db, opts) {
  const XLSX = await lib()
  const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' })
  const sheets = {}
  wb.SheetNames.forEach((name) => {
    sheets[name] = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true, defval: '', blankrows: false })
  })
  const serialToYmd = (n) => {
    const d = XLSX.SSF.parse_date_code(n)
    return d && d.y ? { y: d.y, m: d.m, d: d.d } : null
  }
  return planImport(sheets, db, { ...opts, serialToYmd })
}

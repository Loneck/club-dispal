<script setup>
import { ref, reactive, computed, watch } from 'vue'
import { useClubStore } from '@/stores/club'
import EntityModal from '@/components/EntityModal.vue'

const store = useClubStore()

const activeId = ref(store.db.championships[0]?.id || null)

const champList = computed(() =>
  store.db.championships.map((ch) => ({
    id: ch.id,
    name: ch.name,
    meta: `${ch.day || 'Sábado'} · ${store.formatLabel(ch)} · ${ch.status}`,
    active: ch.id === activeId.value,
  }))
)

const activeChamp = computed(() => store.db.championships.find((x) => x.id === activeId.value) || null)

const rankedRows = computed(() => (activeChamp.value ? store.rankedStandings(activeChamp.value) : []))
const results = computed(() =>
  activeChamp.value
    ? activeChamp.value.results.map((g) => ({
        ...g,
        scoreLabel: g.status === 'finalizado' ? `${g.hs} – ${g.as}` : 'Programado',
        scoreColor: g.status === 'finalizado' ? 'var(--fg-1)' : 'var(--fg-3)',
      }))
    : []
)
const bracket = computed(() => (activeChamp.value ? store.playoffBracket(activeChamp.value) : []))
const champion = computed(() => (activeChamp.value ? store.playoffChampion(activeChamp.value) : ''))

// Estadísticas: todo el plantel, con o sin datos en este torneo.
const statRows = computed(() => {
  if (!activeChamp.value) return []
  const loaded = new Map(store.championshipStats(activeChamp.value).map((r) => [r.playerId, r]))
  return store.db.players
    .slice()
    .sort((a, b) => a.number - b.number)
    .map((p) => ({ playerId: p.id, name: p.name, number: p.number, stats: loaded.get(p.id) || null }))
})
const statCols = 'grid-template-columns:44px 1.4fr repeat(7, 52px) 56px 76px'

// Asegura que siempre haya un campeonato activo válido
watch(
  () => store.db.championships.map((c) => c.id).join(','),
  () => {
    if (!store.db.championships.find((c) => c.id === activeId.value)) {
      activeId.value = store.db.championships[0] ? store.db.championships[0].id : null
    }
  }
)

// ——— Modal ———
const modalOpen = ref(false)
const modalKind = ref('champ') // champ | standing | result | playoff | stats
const editingId = ref(null)
const editingGame = ref(null) // cruce de playoff en edición
const editingPlayer = ref(null) // jugador cuyas estadísticas se editan
const draft = reactive({})

const modalTitle = computed(() => {
  const add = !editingId.value
  if (modalKind.value === 'playoff') {
    const g = editingGame.value
    return `${g.round}: ${g.home || 'Por definir'} vs ${g.away || 'Por definir'}`
  }
  if (modalKind.value === 'stats') return `Estadísticas — #${editingPlayer.value.number} ${editingPlayer.value.name}`
  return {
    champ: add ? 'Nuevo campeonato' : 'Editar campeonato',
    standing: add ? 'Agregar equipo' : 'Editar equipo',
    result: add ? 'Nuevo partido' : 'Editar partido',
  }[modalKind.value]
})

const statusOptions = [
  { value: 'programado', label: 'Programado' },
  { value: 'finalizado', label: 'Finalizado' },
]

const fields = computed(() => {
  if (modalKind.value === 'champ') {
    return [
      { key: 'name', label: 'Nombre del campeonato', type: 'text' },
      { key: 'day', label: 'Día de juego', type: 'select', options: store.days.map((d) => ({ value: d, label: d })) },
      { key: 'format', label: 'Modalidad', type: 'select', options: store.formatOptions },
      ...(draft.format === 'liga_playoff'
        ? [{ key: 'playoffTeams', label: 'Clasifican al playoff', type: 'select', options: store.playoffSizeOptions }]
        : []),
      { key: 'status', label: 'Estado', type: 'select', options: [
        { value: 'En curso', label: 'En curso' },
        { value: 'Finalizado', label: 'Finalizado' },
      ] },
      { key: 'pointsWin', label: 'Puntos por partido ganado', type: 'number' },
      { key: 'pointsLoss', label: 'Puntos por partido perdido', type: 'number' },
    ]
  }
  if (modalKind.value === 'standing') {
    return [
      { key: 'team', label: 'Equipo', type: 'text' },
      { key: 'pj', label: 'Partidos jugados', type: 'number' },
      { key: 'pg', label: 'Ganados', type: 'number' },
      { key: 'pp', label: 'Perdidos', type: 'number' },
    ]
  }
  if (modalKind.value === 'playoff') {
    return [
      { key: 'date', label: 'Fecha', type: 'date' },
      { key: 'hs', label: `Puntos ${editingGame.value?.home || 'local'}`, type: 'number' },
      { key: 'as', label: `Puntos ${editingGame.value?.away || 'visita'}`, type: 'number' },
      { key: 'status', label: 'Estado', type: 'select', options: statusOptions },
    ]
  }
  if (modalKind.value === 'stats') {
    return store.statFields.map((f) => ({ key: f.key, label: `${f.label} (total del torneo)`, type: 'number' }))
  }
  return [
    { key: 'date', label: 'Fecha', type: 'date' },
    { key: 'home', label: 'Local', type: 'text' },
    { key: 'away', label: 'Visita', type: 'text' },
    { key: 'hs', label: 'Puntos local', type: 'number' },
    { key: 'as', label: 'Puntos visita', type: 'number' },
    { key: 'status', label: 'Estado', type: 'select', options: statusOptions },
  ]
})

function reset(obj) {
  Object.keys(draft).forEach((k) => delete draft[k])
  Object.assign(draft, obj)
}
function open(kind, item) {
  modalKind.value = kind
  editingId.value = item ? item.id : null
  if (kind === 'champ') {
    reset(item
      ? { ...item, pointsWin: item.pointsWin ?? 2, pointsLoss: item.pointsLoss ?? 0, day: item.day || 'Sábado', format: item.format || 'liga', playoffTeams: item.playoffTeams ?? 4 }
      : { name: '', status: 'En curso', pointsWin: 2, pointsLoss: 0, day: 'Sábado', format: 'liga', playoffTeams: 4 })
  }
  if (kind === 'standing') reset(item ? { ...item } : { team: '', pj: 0, pg: 0, pp: 0 })
  if (kind === 'result') reset(item ? { ...item } : { date: new Date().toISOString().slice(0, 10), home: 'Dispal', away: '', hs: 0, as: 0, status: 'programado' })
  modalOpen.value = true
}
function openGame(round, m) {
  modalKind.value = 'playoff'
  editingId.value = m.key
  editingGame.value = { ...m, round: round.name }
  reset({ date: m.date || new Date().toISOString().slice(0, 10), hs: m.hs, as: m.as, status: m.status })
  modalOpen.value = true
}
function openStats(row) {
  modalKind.value = 'stats'
  editingId.value = row.playerId
  editingPlayer.value = row
  const base = {}
  store.statFields.forEach((f) => { base[f.key] = row.stats ? row.stats[f.key] : 0 })
  reset(base)
  modalOpen.value = true
}
function save() {
  const payload = { ...draft, id: editingId.value || undefined }
  if (modalKind.value === 'playoff') {
    const m = editingGame.value
    const ok = store.savePlayoffGame(activeId.value, m.key, { ...draft, home: m.home, away: m.away, homeSeed: m.homeSeed, awaySeed: m.awaySeed })
    if (ok) modalOpen.value = false
    return
  }
  if (modalKind.value === 'stats') {
    store.savePlayerStats(activeId.value, editingPlayer.value.playerId, draft)
  } else if (modalKind.value === 'champ') {
    store.saveChampionship(payload)
    if (!editingId.value) {
      // seleccionar el recién creado
      const last = store.db.championships[store.db.championships.length - 1]
      if (last) activeId.value = last.id
    }
  } else if (modalKind.value === 'standing') {
    store.saveStanding(activeId.value, payload)
  } else {
    store.saveResult(activeId.value, payload)
  }
  modalOpen.value = false
}
function updateDraft(v) {
  Object.assign(draft, v)
}
function removeChamp() {
  if (activeChamp.value && window.confirm(`¿Eliminar el campeonato "${activeChamp.value.name}"? Se borran su tabla, partidos, playoff y estadísticas.`)) {
    store.deleteChampionship(activeChamp.value.id)
  }
}
function removeStanding(id) {
  if (window.confirm('¿Eliminar este equipo de la tabla?')) store.deleteStanding(activeId.value, id)
}
function removeResult(id) {
  if (window.confirm('¿Eliminar este partido?')) store.deleteResult(activeId.value, id)
}
function removeStats(row) {
  if (window.confirm(`¿Borrar las estadísticas de ${row.name} en este campeonato?`)) store.deletePlayerStats(activeId.value, row.playerId)
}
</script>

<template>
  <div>
    <div style="display:flex;justify-content:flex-end;margin-bottom:16px">
      <button class="gv-btn gv-btn--pill gv-btn--primary" @click="open('champ')"><i class="fa-solid fa-plus" style="margin-right:6px;font-size:12px"></i>Nuevo campeonato</button>
    </div>

    <div class="champ-grid" style="display:grid;grid-template-columns:260px 1fr;gap:20px;align-items:start">
      <div style="display:flex;flex-direction:column;gap:8px">
        <button
          v-for="cl in champList"
          :key="cl.id"
          @click="activeId = cl.id"
          style="text-align:left;padding:12px;border:1px solid var(--stroke-1);border-radius:6px;cursor:pointer;font-family:var(--font-family)"
          :style="{ background: cl.active ? 'var(--accent-subtle)' : '#fff' }"
        >
          <div style="font-weight:700;font-size:14px" :style="{ color: cl.active ? 'var(--accent)' : 'var(--fg-1)' }">{{ cl.name }}</div>
          <div style="font-weight:600;font-size:12px;color:var(--fg-3);margin-top:3px">{{ cl.meta }}</div>
        </button>
        <div v-if="!champList.length" style="font-family:var(--font-family);color:var(--fg-3);padding:8px">Sin campeonatos.</div>
      </div>

      <div v-if="activeChamp" style="min-width:0">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;gap:10px;flex-wrap:wrap">
          <div>
            <div style="font-family:var(--font-family);font-weight:700;font-size:18px;color:var(--fg-1)">{{ activeChamp.name }}</div>
            <div style="display:flex;gap:6px;margin-top:6px;flex-wrap:wrap">
              <span class="gv-badge" style="border-color:var(--accent);color:var(--accent)"><i class="fa-solid fa-calendar-day" style="margin-right:5px;font-size:10px"></i>{{ activeChamp.day || 'Sábado' }}</span>
              <span class="gv-badge" style="border-color:var(--stroke-1);color:var(--fg-2)">{{ store.formatLabel(activeChamp) }}</span>
            </div>
          </div>
          <div style="display:flex;gap:8px">
            <button class="gv-btn gv-btn--pill gv-btn--secondary" style="height:32px" @click="open('champ', activeChamp)">Editar torneo</button>
            <button class="gv-btn gv-btn--pill gv-btn--destructive-secondary" style="height:32px" @click="removeChamp">Eliminar</button>
          </div>
        </div>

        <!-- Tabla -->
        <div class="section-title">
          <span>{{ store.hasPlayoff(activeChamp) ? 'Fase regular — tabla' : 'Tabla de posiciones' }} <span style="font-weight:600;color:var(--fg-3)">— {{ store.pointsRule(activeChamp) }}</span></span>
          <button class="gv-btn gv-btn--pill gv-btn--tertiary" style="height:30px" @click="open('standing')"><i class="fa-solid fa-plus" style="margin-right:5px;font-size:11px"></i>Agregar equipo</button>
        </div>
        <div class="table-scroll">
        <div class="gv-table">
          <div class="gv-table__hdr" style="grid-template-columns:1.6fr 60px 60px 60px 64px 90px">
            <div class="gv-table__hcell">Equipo</div><div class="gv-table__hcell">PJ</div><div class="gv-table__hcell">PG</div><div class="gv-table__hcell">PP</div><div class="gv-table__hcell">Pts</div><div class="gv-table__hcell">Acciones</div>
          </div>
          <div v-for="r in rankedRows" :key="r.id" class="gv-table__row" style="grid-template-columns:1.6fr 60px 60px 60px 64px 90px">
            <div class="gv-table__cell" style="font-weight:700;color:var(--fg-1)">{{ r.team }}</div>
            <div class="gv-table__cell">{{ r.pj }}</div>
            <div class="gv-table__cell">{{ r.pg }}</div>
            <div class="gv-table__cell">{{ r.pp }}</div>
            <div class="gv-table__cell" style="font-weight:700;color:var(--accent)">{{ r.pts }}</div>
            <div class="gv-table__cell" style="gap:6px">
              <button class="gv-iconbtn" @click="open('standing', r)"><i class="fa-solid fa-pen" style="font-size:13px;color:var(--accent)"></i></button>
              <button class="gv-iconbtn" @click="removeStanding(r.id)"><i class="fa-solid fa-trash" style="font-size:13px;color:var(--danger)"></i></button>
            </div>
          </div>
          <div v-if="!rankedRows.length" style="padding:16px;font-family:var(--font-family);color:var(--fg-3)">Sin equipos en la tabla.</div>
        </div>
        </div>

        <!-- Partidos -->
        <div class="section-title" style="margin-top:22px">
          {{ store.hasPlayoff(activeChamp) ? 'Partidos de fase regular' : 'Partidos' }}
          <button class="gv-btn gv-btn--pill gv-btn--tertiary" style="height:30px" @click="open('result')"><i class="fa-solid fa-plus" style="margin-right:5px;font-size:11px"></i>Agregar partido</button>
        </div>
        <div style="display:flex;flex-direction:column;gap:8px">
          <div v-for="g in results" :key="g.id" style="display:grid;grid-template-columns:80px 1fr auto auto;gap:12px;align-items:center;padding:10px 12px;border:1px solid var(--stroke-1);border-radius:6px;background:#fff">
            <span style="font-family:var(--font-family);font-weight:600;font-size:12px;color:var(--fg-3)">{{ store.formatDate(g.date) }}</span>
            <span style="font-family:var(--font-family);font-weight:600;font-size:14px;color:var(--fg-1);min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">{{ g.home }} vs {{ g.away }}</span>
            <span style="font-family:var(--font-family);font-weight:700;font-size:14px" :style="{ color: g.scoreColor }">{{ g.scoreLabel }}</span>
            <span style="display:flex;gap:4px">
              <button class="gv-iconbtn" @click="open('result', g)"><i class="fa-solid fa-pen" style="font-size:12px;color:var(--accent)"></i></button>
              <button class="gv-iconbtn" @click="removeResult(g.id)"><i class="fa-solid fa-trash" style="font-size:12px;color:var(--danger)"></i></button>
            </span>
          </div>
          <div v-if="!results.length" style="font-family:var(--font-family);color:var(--fg-3);padding:4px 0">Sin partidos cargados.</div>
        </div>

        <!-- Playoff -->
        <template v-if="bracket.length">
          <div class="section-title" style="margin-top:22px;margin-bottom:4px">Playoff</div>
          <div style="font-family:var(--font-family);font-size:12px;color:var(--fg-3);margin-bottom:10px">Los cruces se arman con la tabla de la fase regular. Cada cruce es a un partido y el ganador avanza solo.</div>
          <div class="table-scroll">
            <div style="display:grid;gap:12px;min-width:520px" :style="{ gridTemplateColumns: `repeat(${bracket.length}, minmax(190px, 1fr))` }">
              <div v-for="round in bracket" :key="round.name" style="display:flex;flex-direction:column;gap:8px;justify-content:space-around">
                <div style="font-family:var(--font-family);font-weight:700;font-size:12px;color:var(--accent);text-transform:uppercase;letter-spacing:.04em">{{ round.name }}</div>
                <div v-for="m in round.matches" :key="m.key" style="border:1px solid var(--stroke-1);border-radius:6px;background:#fff;padding:8px 10px;font-family:var(--font-family)">
                  <div v-for="(side, si) in [{ t: m.home, s: m.homeSeed, p: m.hs }, { t: m.away, s: m.awaySeed, p: m.as }]" :key="si" style="display:flex;align-items:center;gap:8px;height:26px">
                    <span style="width:18px;font-weight:700;font-size:11px;color:var(--fg-3)">{{ side.t && side.s ? side.s : '' }}</span>
                    <span style="flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:13px" :style="{ fontWeight: m.winner && m.winner === side.t ? 700 : 600, color: side.t ? 'var(--fg-1)' : 'var(--fg-3)' }">{{ side.t || 'Por definir' }}</span>
                    <span v-if="m.status === 'finalizado'" style="font-weight:700;font-size:13px" :style="{ color: m.winner === side.t ? 'var(--accent)' : 'var(--fg-3)' }">{{ side.p }}</span>
                  </div>
                  <div style="display:flex;align-items:center;justify-content:space-between;margin-top:4px;border-top:1px solid var(--stroke-1);padding-top:6px">
                    <span style="font-size:11px;font-weight:600;color:var(--fg-3)">{{ m.status === 'finalizado' ? 'Finalizado' : (m.date ? store.formatDate(m.date) : 'Sin fecha') }}</span>
                    <button class="gv-iconbtn" title="Editar cruce" @click="openGame(round, m)"><i class="fa-solid fa-pen" style="font-size:12px;color:var(--accent)"></i></button>
                  </div>
                </div>
              </div>
            </div>
          </div>
          <div v-if="champion" style="margin-top:12px;font-family:var(--font-family);font-weight:700;font-size:14px;color:var(--fg-1)"><i class="fa-solid fa-trophy" style="color:#E0A800;margin-right:6px"></i>Campeón: {{ champion }}</div>
        </template>

        <!-- Estadísticas -->
        <div class="section-title" style="margin-top:26px;margin-bottom:4px">Estadísticas de jugadores</div>
        <div style="font-family:var(--font-family);font-size:12px;color:var(--fg-3);margin-bottom:10px">Totales de cada jugador en este campeonato. Los promedios por partido se calculan solos.</div>
        <div class="table-scroll">
        <div class="gv-table" style="min-width:760px">
          <div class="gv-table__hdr" :style="statCols">
            <div class="gv-table__hcell">#</div><div class="gv-table__hcell">Jugador</div>
            <div v-for="f in store.statFields" :key="f.key" class="gv-table__hcell">{{ f.short }}</div>
            <div class="gv-table__hcell">PPP</div><div class="gv-table__hcell">Acciones</div>
          </div>
          <div v-for="r in statRows" :key="r.playerId" class="gv-table__row" :style="statCols">
            <div class="gv-table__cell" style="font-weight:700;color:var(--accent)">{{ r.number }}</div>
            <div class="gv-table__cell" style="font-weight:700;color:var(--fg-1)">{{ r.name }}</div>
            <template v-if="r.stats">
              <div v-for="f in store.statFields" :key="f.key" class="gv-table__cell">{{ r.stats[f.key] }}</div>
              <div class="gv-table__cell" style="font-weight:700;color:var(--accent)">{{ r.stats.ppg }}</div>
            </template>
            <div v-else class="gv-table__cell" style="grid-column:span 8;color:var(--fg-3)">Sin datos en este campeonato</div>
            <div class="gv-table__cell" style="gap:6px">
              <button class="gv-iconbtn" title="Editar estadísticas" @click="openStats(r)"><i class="fa-solid fa-pen" style="font-size:13px;color:var(--accent)"></i></button>
              <button v-if="r.stats" class="gv-iconbtn" title="Borrar estadísticas" @click="removeStats(r)"><i class="fa-solid fa-trash" style="font-size:13px;color:var(--danger)"></i></button>
            </div>
          </div>
          <div v-if="!statRows.length" style="padding:16px;font-family:var(--font-family);color:var(--fg-3)">Primero agrega jugadores en la sección Jugadores.</div>
        </div>
        </div>
      </div>
      <div v-else style="font-family:var(--font-family);color:var(--fg-3);padding:20px 0">Selecciona o crea un campeonato para editar su tabla.</div>
    </div>

    <EntityModal
      :open="modalOpen"
      :title="modalTitle"
      :fields="fields"
      :model-value="draft"
      @update:model-value="updateDraft"
      @save="save"
      @close="modalOpen = false"
    />
  </div>
</template>

<style scoped>
.section-title {
  font-family: var(--font-family); font-weight: 600; font-size: 13px; color: var(--fg-2);
  margin: 16px 0 8px; display: flex; justify-content: space-between; align-items: center; gap: 10px;
}
@media (max-width: 760px) { .champ-grid { grid-template-columns: 1fr !important; } }
</style>

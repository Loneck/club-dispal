<script setup>
import { computed, reactive } from 'vue'
import { useClubStore } from '@/stores/club'

const store = useClubStore()

const DAY_ORDER = Object.fromEntries(store.days.map((d, i) => [d, i]))
const CLUB = 'Dispal'

function isoOrLast(s) {
  return /^\d{4}-\d{2}-\d{2}$/.test(s || '') ? s : '9999-99-99'
}
function todayIso() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

// Próximo partido del torneo (fase regular o playoff), el más cercano desde hoy.
function nextGame(ch) {
  const up = store.upcomingGames(ch).slice().sort((a, b) => isoOrLast(a.date).localeCompare(isoOrLast(b.date)))
  if (!up.length) return null
  const today = todayIso()
  return up.find((g) => isoOrLast(g.date) >= today) || up[0]
}

// Línea de resumen que se ve con el campeonato compacto.
function summaryOf(ch, ranked, champion) {
  const parts = []
  if (champion) {
    parts.push(champion === CLUB ? 'Dispal campeón' : `Campeón: ${champion}`)
  } else if (ch.status !== 'En curso') {
    parts.push('Finalizado')
  } else {
    const inPlayoff = store.hasPlayoff(ch) && Object.values(ch.playoff || {}).some((g) => g.status === 'finalizado' || g.date)
    if (store.hasPlayoff(ch)) parts.push(inPlayoff ? 'Fase playoff' : 'Fase regular')
  }
  const club = ranked.find((r) => r.team === CLUB)
  if (club) parts.push(`Dispal ${club.rank}° · ${club.pg}-${club.pp}`)
  const g = nextGame(ch)
  if (g && !champion) {
    const rival = g.home === CLUB ? g.away : g.away === CLUB ? g.home : `${g.home} vs ${g.away}`
    const when = store.formatDate(g.date)
    const phase = g.phase !== 'Fase regular' ? `${g.phase} ` : 'Próximo: '
    parts.push(`${phase}${when} vs ${rival}`)
  }
  return parts.join(' · ')
}

const champsView = computed(() =>
  store.db.championships
    .slice()
    .sort((a, b) => (a.status === 'En curso' ? 0 : 1) - (b.status === 'En curso' ? 0 : 1) || (DAY_ORDER[a.day] ?? 9) - (DAY_ORDER[b.day] ?? 9))
    .map((ch) => {
      const ranked = store.rankedStandings(ch)
      const playoff = store.playoffBracket(ch)
      const champion = store.playoffChampion(ch)
      const cutoff = store.hasPlayoff(ch) ? Math.min(ch.playoffTeams || 4, ranked.length) : 0
      const rows = ranked.map((r) => ({
        rank: r.rank, team: r.team, pj: r.pj, pg: r.pg, pp: r.pp, pts: r.pts,
        rankColor: r.rank <= 3 ? 'var(--accent)' : 'var(--fg-3)',
        weight: r.team === CLUB ? '700' : '600',
        rowBg: r.team === CLUB ? 'var(--accent-subtle)' : '#fff',
        qualifies: r.rank <= cutoff,
        lastQualified: cutoff > 0 && r.rank === cutoff && cutoff < ranked.length,
      }))
      const results = ch.results.map((g) => ({
        date: store.formatDate(g.date), home: g.home, away: g.away,
        scoreLabel: g.status === 'finalizado' ? `${g.hs} – ${g.as}` : 'Programado',
        scoreColor: g.status === 'finalizado' ? 'var(--fg-1)' : 'var(--fg-3)',
      }))
      const stats = store.championshipStats(ch)
      const tabs = [
        { key: 'tabla', label: 'Tabla' },
        ...(playoff.length ? [{ key: 'playoff', label: 'Playoff' }] : []),
        ...(results.length ? [{ key: 'partidos', label: 'Partidos' }] : []),
        ...(stats.length ? [{ key: 'stats', label: 'Estadísticas' }] : []),
      ]
      return {
        id: ch.id, name: ch.name, day: ch.day || 'Sábado', formatLabel: store.formatLabel(ch),
        statusLabel: ch.status, finished: ch.status !== 'En curso', pointsRule: store.pointsRule(ch),
        hasPlayoff: store.hasPlayoff(ch), cutoff, rows, results, playoff, champion, stats, tabs,
        summary: summaryOf(ch, ranked, champion),
        // Con playoff en marcha, lo más interesante es la llave.
        defaultTab: playoff.length && (champion || Object.values(ch.playoff || {}).some((g) => g.status === 'finalizado' || g.date)) ? 'playoff' : 'tabla',
      }
    })
)

// Estado de la vista: qué campeonatos están abiertos y qué pestaña muestra cada uno.
const open = reactive({})
const tab = reactive({})
function toggle(id) { open[id] = !open[id] }
function tabOf(ch) { return ch.tabs.some((t) => t.key === tab[ch.id]) ? tab[ch.id] : ch.defaultTab }
const allOpen = computed(() => champsView.value.length > 0 && champsView.value.every((ch) => open[ch.id]))
function toggleAll() {
  const next = !allOpen.value
  champsView.value.forEach((ch) => { open[ch.id] = next })
}
</script>

<template>
  <div class="dispal-up" style="max-width:1180px;margin:0 auto;padding:44px 24px 72px">
    <div class="eyebrow">Competencias</div>
    <h1 style="font-family:var(--font-family);font-weight:700;font-size:32px;color:var(--fg-1);letter-spacing:-.02em;margin:8px 0 6px">Campeonatos</h1>
    <div style="display:flex;align-items:flex-end;justify-content:space-between;gap:12px;flex-wrap:wrap">
      <p style="font-family:var(--font-family);font-size:15px;color:var(--fg-2);max-width:620px;margin:0">Cada torneo se juega en su día de la semana. Toca un campeonato para ver su tabla, playoff, partidos y estadísticas.</p>
      <button v-if="champsView.length" class="gv-btn gv-btn--pill gv-btn--tertiary" style="height:32px" @click="toggleAll">
        <i :class="allOpen ? 'fa-solid fa-compress' : 'fa-solid fa-expand'" style="margin-right:6px;font-size:12px"></i>{{ allOpen ? 'Compactar todos' : 'Expandir todos' }}
      </button>
    </div>

    <div v-if="!champsView.length" class="gv-banner" style="border-color:var(--accent);background:var(--color-info-surface);margin-top:24px"><div class="gv-banner__icon"><i class="fa-solid fa-circle-info" style="color:var(--accent)"></i></div>Aún no hay campeonatos cargados.</div>

    <div style="display:flex;flex-direction:column;gap:14px;margin-top:24px">
      <div v-for="ch in champsView" :key="ch.id" class="champ" :class="{ 'is-open': open[ch.id] }">
        <button class="champ-head" :aria-expanded="!!open[ch.id]" :aria-controls="`champ-${ch.id}`" @click="toggle(ch.id)">
          <div class="trophy"><i class="fa-solid fa-trophy"></i></div>
          <div style="min-width:0;flex:1">
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
              <span class="champ-name">{{ ch.name }}</span>
              <span class="gv-badge" style="border-color:var(--accent);color:var(--accent)"><i class="fa-solid fa-calendar-day" style="margin-right:5px;font-size:10px"></i>{{ ch.day }}</span>
              <span class="gv-badge" style="border-color:var(--stroke-1);color:var(--fg-2)">{{ ch.formatLabel }}</span>
            </div>
            <div v-if="ch.summary" class="champ-summary">{{ ch.summary }}</div>
          </div>
          <span class="gv-badge status-badge" style="flex-shrink:0" :style="ch.finished ? 'border-color:var(--stroke-1);color:var(--fg-3)' : 'border-color:var(--accent);color:var(--accent)'">{{ ch.statusLabel }}</span>
          <i class="fa-solid fa-chevron-down chevron"></i>
        </button>

        <div v-if="open[ch.id]" :id="`champ-${ch.id}`" class="champ-body">
          <div v-if="ch.champion" class="champion">
            <i class="fa-solid fa-trophy" style="color:#FFCA02;font-size:18px"></i>
            <div><div style="font-size:11px;font-weight:600;color:#FFD84D;letter-spacing:.04em;text-transform:uppercase">Campeón</div><div style="font-size:16px;font-weight:700;color:#fff">{{ ch.champion }}</div></div>
          </div>

          <div v-if="ch.tabs.length > 1" class="tabs" role="tablist">
            <button v-for="t in ch.tabs" :key="t.key" role="tab" :aria-selected="tabOf(ch) === t.key" class="tab" :class="{ active: tabOf(ch) === t.key }" @click="tab[ch.id] = t.key">{{ t.label }}</button>
          </div>

          <!-- Tabla -->
          <template v-if="tabOf(ch) === 'tabla'">
            <div class="section-head">
              <div class="section-label">{{ ch.hasPlayoff ? 'Fase regular' : 'Tabla de posiciones' }}</div>
              <div style="font-family:var(--font-family);font-weight:600;font-size:12px;color:var(--fg-3)">{{ ch.pointsRule }}<template v-if="ch.hasPlayoff"> · clasifican los {{ ch.cutoff || '—' }} primeros</template></div>
            </div>
            <div style="border:1px solid var(--stroke-1);border-radius:6px;overflow:auto">
              <div style="min-width:520px">
                <div class="row hdr">
                  <div>#</div><div>Equipo</div><div class="c">PJ</div><div class="c">PG</div><div class="c">PP</div><div class="c">Pts</div>
                </div>
                <div v-for="r in ch.rows" :key="r.rank" class="row" :class="{ cut: r.lastQualified }" :style="{ background: r.rowBg }">
                  <div style="font-weight:700;font-size:13px" :style="{ color: r.rankColor }">{{ r.rank }}</div>
                  <div style="font-size:14px;color:var(--fg-1);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:flex;align-items:center;gap:6px" :style="{ fontWeight: r.weight }">
                    {{ r.team }}<i v-if="r.qualifies" class="fa-solid fa-circle-check" title="Clasifica al playoff" style="color:var(--accent);font-size:11px"></i>
                  </div>
                  <div class="c">{{ r.pj }}</div><div class="c">{{ r.pg }}</div><div class="c">{{ r.pp }}</div>
                  <div class="c" style="font-weight:700;font-size:14px;color:var(--accent)">{{ r.pts }}</div>
                </div>
                <div v-if="!ch.rows.length" style="padding:14px 8px;font-family:var(--font-family);font-size:13px;color:var(--fg-3);border-top:1px solid var(--stroke-1)">Tabla por publicar.</div>
              </div>
            </div>
          </template>

          <!-- Playoff -->
          <template v-else-if="tabOf(ch) === 'playoff'">
            <div style="overflow:auto">
              <div class="bracket" :style="{ gridTemplateColumns: `repeat(${ch.playoff.length}, minmax(180px, 1fr))` }">
                <div v-for="round in ch.playoff" :key="round.name" class="round">
                  <div class="round-name">{{ round.name }}</div>
                  <div class="round-matches">
                    <div v-for="m in round.matches" :key="m.key" class="match">
                      <div v-for="(side, si) in [{ t: m.home, s: m.homeSeed, p: m.hs }, { t: m.away, s: m.awaySeed, p: m.as }]" :key="si" class="side" :class="{ win: m.winner && m.winner === side.t, club: side.t === 'Dispal' }">
                        <span class="seed">{{ side.t && side.s ? side.s : '' }}</span>
                        <span class="team">{{ side.t || 'Por definir' }}</span>
                        <span v-if="m.status === 'finalizado'" class="score">{{ side.p }}</span>
                      </div>
                      <div class="match-foot">{{ m.status === 'finalizado' ? 'Final' : (m.date ? store.formatDate(m.date) : 'Fecha por confirmar') }}</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </template>

          <!-- Partidos -->
          <template v-else-if="tabOf(ch) === 'partidos'">
            <div class="section-head"><div class="section-label">{{ ch.hasPlayoff ? 'Partidos de fase regular' : 'Partidos' }}</div></div>
            <div style="display:flex;flex-direction:column;gap:8px">
              <div v-for="(g, i) in ch.results" :key="i" style="display:grid;grid-template-columns:70px 1fr auto;gap:12px;align-items:center;padding:10px 12px;border:1px solid var(--stroke-1);border-radius:6px">
                <span style="font-family:var(--font-family);font-weight:600;font-size:12px;color:var(--fg-3)">{{ g.date }}</span>
                <span style="font-family:var(--font-family);font-weight:600;font-size:14px;color:var(--fg-1)">{{ g.home }} <span style="color:var(--fg-3);font-weight:400">vs</span> {{ g.away }}</span>
                <span style="font-family:var(--font-family);font-weight:700;font-size:14px" :style="{ color: g.scoreColor }">{{ g.scoreLabel }}</span>
              </div>
            </div>
          </template>

          <!-- Estadísticas -->
          <template v-else-if="tabOf(ch) === 'stats'">
            <div class="section-head">
              <div class="section-label">Estadísticas de Dispal</div>
              <div style="font-family:var(--font-family);font-weight:600;font-size:12px;color:var(--fg-3)">Totales del torneo · PPP = puntos por partido</div>
            </div>
            <div style="border:1px solid var(--stroke-1);border-radius:6px;overflow:auto">
              <div style="min-width:640px">
                <div class="srow hdr">
                  <div>#</div><div>Jugador</div>
                  <div v-for="f in store.statFields" :key="f.key" class="c">{{ f.short }}</div>
                  <div class="c">PPP</div>
                </div>
                <div v-for="(p, i) in ch.stats" :key="p.playerId" class="srow" :style="{ background: i === 0 ? 'var(--accent-subtle)' : '#fff' }">
                  <div style="font-weight:700;font-size:13px;color:var(--accent)">{{ p.number }}</div>
                  <div style="font-weight:700;font-size:14px;color:var(--fg-1);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">{{ p.name }}</div>
                  <div v-for="f in store.statFields" :key="f.key" class="c">{{ p[f.key] }}</div>
                  <div class="c" style="font-weight:700;color:var(--accent)">{{ p.ppg }}</div>
                </div>
              </div>
            </div>
          </template>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.eyebrow { font-family: var(--font-family); font-weight: 600; font-size: 12px; color: var(--accent); letter-spacing: .04em; text-transform: uppercase; }
.section-head { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; flex-wrap: wrap; margin-bottom: 10px; }
.section-label { font-family: var(--font-family); font-weight: 600; font-size: 12px; color: var(--fg-3); text-transform: uppercase; letter-spacing: .04em; }

.champ { background: #fff; border: 1px solid var(--stroke-1); border-radius: 6px; overflow: hidden; transition: box-shadow .15s; }
.champ.is-open { box-shadow: var(--shadow-modal); }
.champ-head { width: 100%; display: flex; align-items: center; gap: 12px; padding: 14px 18px; background: none; border: 0; cursor: pointer; text-align: left; font-family: var(--font-family); }
.champ-head:hover { background: var(--bg-1); }
.champ-head:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
.trophy { width: 38px; height: 38px; border-radius: 6px; background: var(--accent-subtle); display: flex; align-items: center; justify-content: center; flex-shrink: 0; color: var(--accent); }
.champ-name { font-weight: 700; font-size: 17px; color: var(--fg-1); }
.champ-summary { font-weight: 600; font-size: 13px; color: var(--fg-2); margin-top: 5px; }
.chevron { color: var(--fg-3); font-size: 13px; transition: transform .2s; flex-shrink: 0; }
.champ.is-open .chevron { transform: rotate(180deg); }
.champ-body { padding: 4px 18px 18px; border-top: 1px solid var(--stroke-1); }

.tabs { display: flex; gap: 4px; margin: 14px 0 16px; border-bottom: 1px solid var(--stroke-1); overflow-x: auto; }
.tab { background: none; border: 0; border-bottom: 2px solid transparent; padding: 8px 14px; font-family: var(--font-family); font-weight: 600; font-size: 14px; color: var(--fg-2); cursor: pointer; white-space: nowrap; margin-bottom: -1px; }
.tab:hover { color: var(--accent); }
.tab.active { color: var(--accent); border-bottom-color: var(--accent); }

.row, .srow { display: grid; align-items: center; border-top: 1px solid var(--stroke-1); font-family: var(--font-family); font-size: 13px; color: var(--fg-2); }
.row { grid-template-columns: 40px 1fr 48px 48px 48px 56px; height: 44px; }
.srow { grid-template-columns: 40px 1.6fr repeat(7, 52px) 56px; height: 42px; }
.row > div, .srow > div { padding: 0 8px; }
.row.hdr, .srow.hdr { background: var(--bg-3); height: 36px; border-top: 0; font-weight: 600; font-size: 12px; color: var(--fg-2); }
.row.cut { border-bottom: 2px dashed var(--accent); }
.c { text-align: center; }

.champion { display: flex; align-items: center; gap: 12px; background: linear-gradient(135deg, #1E0638, #2B064C); border-radius: 6px; padding: 12px 16px; margin-top: 14px; font-family: var(--font-family); }

.bracket { display: grid; gap: 14px; min-width: 520px; }
.round { display: flex; flex-direction: column; }
.round-name { font-family: var(--font-family); font-weight: 700; font-size: 12px; color: var(--accent); text-transform: uppercase; letter-spacing: .04em; margin-bottom: 8px; }
.round-matches { display: flex; flex-direction: column; justify-content: space-around; gap: 10px; flex: 1; }
.match { border: 1px solid var(--stroke-1); border-radius: 6px; overflow: hidden; font-family: var(--font-family); }
.side { display: flex; align-items: center; gap: 8px; height: 32px; padding: 0 10px; border-bottom: 1px solid var(--stroke-1); }
.side .seed { width: 16px; font-weight: 700; font-size: 11px; color: var(--fg-3); }
.side .team { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-weight: 600; font-size: 13px; color: var(--fg-1); }
.side .score { font-weight: 700; font-size: 13px; color: var(--fg-3); }
.side.win .team, .side.win .score { font-weight: 800; color: var(--accent); }
.side.club { background: var(--accent-subtle); }
.match-foot { font-size: 11px; font-weight: 600; color: var(--fg-3); padding: 5px 10px; background: var(--bg-1); }

@media (max-width: 640px) {
  .champ-head { padding: 12px 14px; gap: 10px; }
  .trophy, .status-badge { display: none; }
  .champ-body { padding: 4px 14px 14px; }
}
</style>

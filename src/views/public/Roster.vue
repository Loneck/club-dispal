<script setup>
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useClubStore } from '@/stores/club'

const store = useClubStore()
const router = useRouter()

const roster = computed(() =>
  store.db.players
    .slice()
    .sort((a, b) => a.number - b.number)
    .map((p) => {
      const career = store.playerCareer(p.id)
      return { ...p, hasStats: career.championships > 0, ppg: career.ppg }
    })
)

const selectedId = ref(null)
const selected = computed(() => {
  const p = store.db.players.find((x) => x.id === selectedId.value)
  if (!p) return null
  return { ...p, rows: store.playerStatsByChampionship(p.id), career: store.playerCareer(p.id) }
})
const totalsLine = computed(() => {
  if (!selected.value) return ''
  const c = selected.value.career
  return store.statFields.filter((f) => f.key !== 'pj').map((f) => `${c[f.key]} ${f.label.toLowerCase()}`).join(' · ')
})
</script>

<template>
  <div class="dispal-up">
    <section style="background:linear-gradient(180deg,#1E0638,#150428);color:#fff">
      <div style="max-width:1180px;margin:0 auto;padding:44px 24px 40px">
        <button @click="router.push({ name: 'home' })" style="background:none;border:0;color:#FFD84D;font-family:var(--font-family);font-weight:600;font-size:13px;cursor:pointer;padding:0;display:inline-flex;align-items:center;gap:6px"><i class="fa-solid fa-arrow-left-long" style="font-size:11px"></i>Inicio</button>
        <div style="display:flex;align-items:center;gap:8px;margin-top:16px"><i class="fa-solid fa-basketball" style="color:#FFD84D;font-size:15px"></i><span style="font-family:var(--font-family);font-weight:600;font-size:12px;color:#FFD84D;letter-spacing:.04em;text-transform:uppercase">Equipo adulto</span></div>
        <h1 style="font-family:var(--font-family);font-weight:700;font-size:36px;letter-spacing:-.02em;margin:8px 0 0;color:#fff">Plantel</h1>
        <div style="margin-top:24px">
          <div style="font-family:var(--font-family);font-weight:700;font-size:24px;color:#fff">{{ roster.length }}</div>
          <div style="font-family:var(--font-family);font-weight:600;font-size:12px;color:rgba(255,255,255,.55)">Jugadores</div>
        </div>
      </div>
    </section>
    <section style="max-width:1180px;margin:0 auto;padding:40px 24px 72px">
      <div class="grid-4" style="display:grid;grid-template-columns:repeat(4,1fr);gap:16px">
        <button v-for="p in roster" :key="p.id" class="player-card" @click="selectedId = p.id">
          <div style="width:56px;height:56px;margin:0 auto;border-radius:999px;background:#1E0638;color:#FFD84D;display:flex;align-items:center;justify-content:center;font-family:var(--font-family);font-weight:700;font-size:18px">{{ p.number }}</div>
          <div style="font-family:var(--font-family);font-weight:700;font-size:15px;color:var(--fg-1);margin-top:12px">{{ p.name }}</div>
          <div style="font-family:var(--font-family);font-weight:600;font-size:12px;color:var(--accent);margin-top:3px">{{ p.position }}</div>
          <div style="font-family:var(--font-family);font-weight:600;font-size:12px;color:var(--fg-3);margin-top:10px;padding-top:10px;border-top:1px solid var(--stroke-1)">
            <template v-if="p.hasStats"><strong style="color:var(--fg-1)">{{ p.ppg }}</strong> pts por partido</template>
            <template v-else>Sin estadísticas aún</template>
          </div>
        </button>
      </div>
      <div v-if="!roster.length" class="gv-banner" style="border-color:var(--accent);background:var(--color-info-surface);margin-top:8px"><div class="gv-banner__icon"><i class="fa-solid fa-circle-info" style="color:var(--accent)"></i></div>Aún no hay jugadores cargados.</div>
    </section>

    <!-- Ficha del jugador. Va a <body>: la animación de entrada de la página (.dispal-up)
         haría que el fondo "fijo" se ubique respecto del contenido y no de la pantalla. -->
    <Teleport to="body">
    <div v-if="selected" class="gv-modal-overlay" @click="selectedId = null">
      <div class="gv-modal" style="width:min(640px, calc(100vw - 32px))" role="dialog" :aria-label="`Estadísticas de ${selected.name}`" @click.stop>
        <div class="gv-modal__header" style="background:#1E0638">
          <div style="display:flex;align-items:center;gap:12px">
            <div style="width:40px;height:40px;border-radius:999px;background:#FFCA02;color:#1E0638;display:flex;align-items:center;justify-content:center;font-family:var(--font-family);font-weight:800">{{ selected.number }}</div>
            <div>
              <div class="gv-modal__title" style="color:#fff">{{ selected.name }}</div>
              <div style="font-family:var(--font-family);font-weight:600;font-size:12px;color:#FFD84D">{{ selected.position }}</div>
            </div>
          </div>
          <div class="gv-modal__close" style="color:#fff" @click="selectedId = null"><i class="fa-solid fa-xmark"></i></div>
        </div>
        <div class="gv-modal__body">
          <div v-if="!selected.rows.length" style="font-family:var(--font-family);color:var(--fg-3);font-size:14px">Todavía no hay estadísticas cargadas para este jugador.</div>
          <template v-else>
            <!-- Resumen de la carrera -->
            <div class="label">Carrera en Dispal</div>
            <div class="stat-grid">
              <div class="stat"><div class="v">{{ selected.career.championships }}</div><div class="l">{{ selected.career.championships === 1 ? 'Torneo' : 'Torneos' }}</div></div>
              <div class="stat"><div class="v">{{ selected.career.pj }}</div><div class="l">Partidos</div></div>
              <div class="stat hl"><div class="v">{{ selected.career.ppg }}</div><div class="l">Pts / partido</div></div>
              <div class="stat hl"><div class="v">{{ selected.career.rpg }}</div><div class="l">Reb / partido</div></div>
              <div class="stat hl"><div class="v">{{ selected.career.apg }}</div><div class="l">Ast / partido</div></div>
            </div>
            <div class="totals">Totales: {{ totalsLine }}</div>

            <!-- Por campeonato: una fila por torneo -->
            <div class="label" style="margin-top:18px">Por campeonato <span style="color:var(--fg-3);font-weight:600;text-transform:none;letter-spacing:0">· {{ selected.rows.length }}</span></div>
            <div class="by-champ" role="region" aria-label="Estadísticas por campeonato" tabindex="0">
              <table>
                <thead>
                  <tr>
                    <th class="first">Campeonato</th>
                    <th v-for="f in store.statFields" :key="f.key" :title="f.label">{{ f.short }}</th>
                    <th title="Puntos por partido">PPP</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="r in selected.rows" :key="r.champId">
                    <td class="first">
                      <div class="champ-name">{{ r.champName }}</div>
                      <div class="champ-meta">{{ r.day }}<template v-if="r.status !== 'En curso'"> · Finalizado</template><span v-else class="live"> · En curso</span></div>
                    </td>
                    <td v-for="f in store.statFields" :key="f.key">{{ r[f.key] }}</td>
                    <td class="ppp">{{ r.ppg }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </template>
        </div>
      </div>
    </div>
    </Teleport>
  </div>
</template>

<style scoped>
.player-card { background: #fff; border: 1px solid var(--stroke-1); border-radius: 6px; padding: 16px; text-align: center; cursor: pointer; transition: box-shadow .15s, transform .15s; }
.player-card:hover { box-shadow: var(--shadow-btn-primary-hover); transform: translateY(-2px); }
.stat-grid { display: grid; grid-template-columns: repeat(5, 1fr); gap: 8px; margin-top: 10px; }
.stat { border: 1px solid var(--stroke-1); border-radius: 6px; padding: 8px; text-align: center; font-family: var(--font-family); }
.stat .v { font-weight: 800; font-size: 18px; color: var(--fg-1); }
.stat .l { font-weight: 600; font-size: 11px; color: var(--fg-3); margin-top: 2px; }
.stat.hl { background: var(--accent-subtle); border-color: transparent; }
.stat.hl .v { color: var(--accent); }
.label { font-family: var(--font-family); font-weight: 700; font-size: 11px; color: var(--accent); letter-spacing: .05em; text-transform: uppercase; margin-bottom: 8px; }
.stat-grid { margin-top: 0; }
.totals { font-family: var(--font-family); font-size: 12px; color: var(--fg-3); margin-top: 8px; line-height: 1.5; }

/* Tabla por campeonato: crece en filas; con muchos torneos se desplaza dentro de la ficha. */
.by-champ { max-height: min(46vh, 360px); overflow: auto; border: 1px solid var(--stroke-1); border-radius: 6px; }
.by-champ:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.by-champ table { width: 100%; min-width: 560px; border-collapse: collapse; font-family: var(--font-family); font-size: 13px; }
.by-champ th { position: sticky; top: 0; z-index: 2; background: var(--bg-3); color: var(--fg-2); font-weight: 600; font-size: 12px; padding: 9px 6px; text-align: center; white-space: nowrap; }
.by-champ td { padding: 9px 6px; text-align: center; color: var(--fg-2); border-top: 1px solid var(--stroke-1); background: #fff; }
.by-champ .first { position: sticky; left: 0; z-index: 1; text-align: left; padding-left: 12px; min-width: 150px; max-width: 190px; box-shadow: 1px 0 0 var(--stroke-1); }
.by-champ th.first { z-index: 3; }
.champ-name { font-weight: 700; color: var(--fg-1); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.champ-meta { font-size: 11px; font-weight: 600; color: var(--fg-3); margin-top: 2px; }
.champ-meta .live { color: var(--accent); }
.by-champ .ppp { font-weight: 800; color: var(--accent); }
@media (max-width: 860px) { .grid-4 { grid-template-columns: repeat(2, 1fr) !important; } }
@media (max-width: 560px) { .stat-grid { grid-template-columns: repeat(3, 1fr); } }
</style>

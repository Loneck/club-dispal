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
      const byChamp = store.playerStatsByChampionship(p.id)
      const pj = byChamp.reduce((n, s) => n + s.pj, 0)
      const pts = byChamp.reduce((n, s) => n + s.pts, 0)
      return { ...p, hasStats: byChamp.length > 0, ppg: pj > 0 ? Math.round((pts / pj) * 10) / 10 : 0 }
    })
)

const selectedId = ref(null)
const selected = computed(() => {
  const p = store.db.players.find((x) => x.id === selectedId.value)
  if (!p) return null
  return { ...p, rows: store.playerStatsByChampionship(p.id) }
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

    <!-- Ficha del jugador -->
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
          <div v-for="r in selected.rows" :key="r.champId" style="margin-bottom:16px">
            <div style="display:flex;align-items:baseline;justify-content:space-between;gap:8px;flex-wrap:wrap">
              <div style="font-family:var(--font-family);font-weight:700;font-size:14px;color:var(--fg-1)">{{ r.champName }}</div>
              <span v-if="r.day" class="gv-badge" style="border-color:var(--accent);color:var(--accent)">{{ r.day }}</span>
            </div>
            <div class="stat-grid">
              <div class="stat hl"><div class="v">{{ r.ppg }}</div><div class="l">Pts / partido</div></div>
              <div class="stat hl"><div class="v">{{ r.rpg }}</div><div class="l">Reb / partido</div></div>
              <div class="stat hl"><div class="v">{{ r.apg }}</div><div class="l">Ast / partido</div></div>
              <div v-for="f in store.statFields" :key="f.key" class="stat"><div class="v">{{ r[f.key] }}</div><div class="l">{{ f.label }}</div></div>
            </div>
          </div>
        </div>
      </div>
    </div>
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
@media (max-width: 860px) { .grid-4 { grid-template-columns: repeat(2, 1fr) !important; } }
@media (max-width: 560px) { .stat-grid { grid-template-columns: repeat(3, 1fr); } }
</style>

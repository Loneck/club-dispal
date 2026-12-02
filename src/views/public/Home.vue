<script setup>
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useClubStore } from '@/stores/club'

const store = useClubStore()
const router = useRouter()

const cover = computed(() => store.db.cover)
const heroVariant = computed(() => store.heroVariant)

const heroStats = computed(() => [
  { value: String(store.db.players.length), label: 'Jugadores' },
  { value: String(store.db.championships.filter((c) => c.status === 'En curso').length), label: 'Campeonatos en curso' },
  {
    value: String(store.db.championships.reduce((n, c) =>
      n + c.results.filter((r) => r.status !== 'programado').length
        + Object.values(c.playoff || {}).filter((g) => g.status === 'finalizado').length, 0)),
    label: 'Partidos jugados',
  },
])

// ——— Campeonatos destacados ———
const champsView = computed(() =>
  store.db.championships.filter((ch) => ch.status === 'En curso').map((ch) => {
    const ranked = store.rankedStandings(ch)
    const rows = ranked.map((r) => ({
      rank: r.rank, team: r.team, pj: r.pj, pts: r.pts,
      rankColor: r.rank <= 3 ? 'var(--accent)' : 'var(--fg-3)',
      weight: r.team === 'Dispal' ? '700' : '600',
      rowBg: r.team === 'Dispal' ? 'var(--accent-subtle)' : '#fff',
    }))
    return { id: ch.id, name: ch.name, day: ch.day || 'Sábado', formatLabel: store.formatLabel(ch), champion: store.playoffChampion(ch), mini: rows.slice(0, 4) }
  })
)

// ——— Carrusel: próximo partido POR campeonato ———
// Un slide por campeonato que tenga partidos programados; muestra el más cercano por fecha
// (prefiere de hoy en adelante; si todos pasaron, cae al más próximo disponible).
function todayIso() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
function isoOrLast(s) {
  return /^\d{4}-\d{2}-\d{2}$/.test(s || '') ? s : '9999-99-99'
}
function nextGame(ch) {
  // Fase regular + cruces de playoff ya definidos.
  const up = store.upcomingGames(ch)
    .sort((a, b) => isoOrLast(a.date).localeCompare(isoOrLast(b.date)))
  if (!up.length) return null
  const today = todayIso()
  return up.find((g) => isoOrLast(g.date) >= today) || up[0]
}

const matches = computed(() => {
  const list = []
  store.db.championships.forEach((ch) => {
    if (ch.status !== 'En curso') return
    const g = nextGame(ch)
    if (!g) return
    list.push({
      champName: ch.name,
      tag: `${ch.day || 'Sábado'} · ${g.phase}`,
      home: g.home,
      away: g.away,
      homeIsClub: g.home === 'Dispal',
      homeInit: (g.home || '').slice(0, 3).toUpperCase(),
      awayInit: (g.away || '').slice(0, 3).toUpperCase(),
      date: store.formatDate(g.date),
      iso: isoOrLast(g.date),
    })
  })
  // El partido más cercano primero, sin importar el orden de los campeonatos.
  return list.sort((a, b) => a.iso.localeCompare(b.iso))
})

const matchIdx = ref(0)
const safeIdx = computed(() => (matches.value.length ? matchIdx.value % matches.value.length : 0))
const currentMatch = computed(() => (matches.value.length ? matches.value[safeIdx.value] : null))
function matchNav(d) {
  const n = matches.value.length
  if (!n) return
  matchIdx.value = (matchIdx.value + d + n) % n
}
</script>

<template>
  <div class="dispal-up">
    <!-- HERO: split -->
    <section v-if="heroVariant === 'split'"
      style="background:radial-gradient(1200px 500px at 78% 30%, rgba(107, 47, 179, .28), transparent 60%), linear-gradient(180deg,#1E0638,#150428);color:#fff">
      <div class="hero-split" style="max-width:1180px;margin:0 auto;padding:clamp(44px,8vw,72px) 20px clamp(52px,9vw,80px);display:grid;grid-template-columns:1.05fr .95fr;gap:48px;align-items:center">
        <div>
          <div style="display:inline-flex;align-items:center;gap:8px;padding:5px 12px;border:1px solid rgba(255,202,2,.35);border-radius:999px;font-family:var(--font-family);font-weight:600;font-size:12px;color:#FFD84D">
            <i class="fa-solid fa-basketball" style="font-size:11px"></i>{{ cover.badge }}
          </div>
          <h1 style="font-family:var(--font-family);font-weight:700;font-size:clamp(30px,6.5vw,46px);line-height:1.05;letter-spacing:-.02em;margin:20px 0 0;color:#fff">{{ cover.title }}</h1>
          <p style="font-family:var(--font-family);font-size:17px;line-height:1.55;color:rgba(255,255,255,.72);max-width:460px;margin:18px 0 0">{{ cover.subtitle }}</p>
          <div style="display:flex;gap:12px;margin-top:32px;flex-wrap:wrap">
            <button @click="router.push({ name: 'campeonatos' })" class="gv-btn gv-btn--pill gv-btn--primary" style="height:44px;padding:0 22px;font-size:15px">Ver campeonatos</button>
            <button @click="router.push({ name: 'plantel' })" style="height:44px;padding:0 22px;font-family:var(--font-family);font-weight:600;font-size:15px;border-radius:999px;background:transparent;color:#fff;border:1px solid rgba(255,255,255,.28);cursor:pointer">Ver plantel</button>
          </div>
        </div>
        <div style="display:flex;align-items:center;justify-content:center;position:relative">
          <div class="hero-glow" style="position:absolute;width:min(340px,78vw);height:min(340px,78vw);border-radius:999px;background:radial-gradient(circle,rgba(138,79,224,.45),transparent 65%);animation:dispalGlow 5s ease-in-out infinite"></div>
          <img src="/assets/logo.png" alt="Escudo Club Dispal" class="hero-logo" style="position:relative;width:min(340px,78vw);height:auto;object-fit:contain;filter:drop-shadow(0 16px 40px rgba(0,0,0,.55))" />
        </div>
      </div>
    </section>

    <!-- HERO: centered -->
    <section v-else-if="heroVariant === 'centered'"
      style="background:radial-gradient(900px 480px at 50% 8%, rgba(107, 47, 179, .32), transparent 62%), linear-gradient(180deg,#1E0638,#150428);color:#fff">
      <div style="max-width:820px;margin:0 auto;padding:clamp(44px,8vw,70px) 20px clamp(48px,9vw,76px);text-align:center;display:flex;flex-direction:column;align-items:center">
        <div style="position:relative;margin-bottom:26px">
          <div style="position:absolute;inset:-24px;border-radius:999px;background:radial-gradient(circle,rgba(138,79,224,.5),transparent 65%);animation:dispalGlow 5s ease-in-out infinite"></div>
          <img src="/assets/logo.png" alt="Escudo Club Dispal" style="position:relative;width:min(184px,52vw);height:auto;object-fit:contain;filter:drop-shadow(0 12px 30px rgba(0,0,0,.5))" />
        </div>
        <div style="display:inline-flex;align-items:center;gap:8px;padding:5px 12px;border:1px solid rgba(255,202,2,.35);border-radius:999px;font-family:var(--font-family);font-weight:600;font-size:12px;color:#FFD84D">{{ cover.badge }}</div>
        <h1 style="font-family:var(--font-family);font-weight:700;font-size:clamp(30px,7vw,48px);line-height:1.05;letter-spacing:-.02em;margin:18px 0 0;color:#fff">{{ cover.title }}</h1>
        <p style="font-family:var(--font-family);font-size:17px;line-height:1.55;color:rgba(255,255,255,.72);max-width:520px;margin:16px auto 0">{{ cover.subtitle }}</p>
        <div style="display:flex;gap:12px;margin-top:30px;justify-content:center;flex-wrap:wrap">
          <button @click="router.push({ name: 'campeonatos' })" class="gv-btn gv-btn--pill gv-btn--primary" style="height:44px;padding:0 22px;font-size:15px">Ver campeonatos</button>
          <button @click="router.push({ name: 'plantel' })" style="height:44px;padding:0 22px;font-family:var(--font-family);font-weight:600;font-size:15px;border-radius:999px;background:transparent;color:#fff;border:1px solid rgba(255,255,255,.28);cursor:pointer">Ver plantel</button>
        </div>
      </div>
    </section>

    <!-- HERO: stat -->
    <section v-else
      style="background:radial-gradient(1000px 460px at 20% 20%, rgba(107, 47, 179, .26), transparent 60%), linear-gradient(180deg,#1E0638,#150428);color:#fff">
      <div style="max-width:1180px;margin:0 auto;padding:66px 24px 0;display:flex;align-items:center;gap:20px">
        <img src="/assets/logo.png" alt="Escudo" style="height:96px;width:auto;object-fit:contain" />
        <div>
          <div style="font-family:var(--font-family);font-weight:600;font-size:12px;color:#FFD84D">{{ cover.badge }}</div>
          <h1 style="font-family:var(--font-family);font-weight:700;font-size:clamp(28px,6vw,42px);line-height:1.05;letter-spacing:-.02em;margin:8px 0 0;color:#fff">{{ cover.title }}</h1>
        </div>
      </div>
      <div style="max-width:1180px;margin:0 auto;padding:22px 24px 66px">
        <p style="font-family:var(--font-family);font-size:16px;line-height:1.55;color:rgba(255,255,255,.72);max-width:560px">{{ cover.subtitle }}</p>
        <div class="hero-stats" style="display:grid;grid-template-columns:repeat(3,1fr);gap:16px;margin-top:34px">
          <div v-for="s in heroStats" :key="s.label" style="padding:18px 20px;border:1px solid rgba(255,255,255,.12);border-radius:6px;background:rgba(255,255,255,.03)">
            <div style="font-family:var(--font-family);font-weight:700;font-size:32px;color:#fff;letter-spacing:-.02em">{{ s.value }}</div>
            <div style="font-family:var(--font-family);font-weight:600;font-size:13px;color:rgba(255,255,255,.6);margin-top:4px">{{ s.label }}</div>
          </div>
        </div>
      </div>
    </section>

    <!-- Próximo partido (carrusel) -->
    <section style="max-width:1180px;margin:0 auto;padding:56px 24px 0">
      <div style="background:#1E0638;border-radius:8px;padding:18px 22px;color:#fff;position:relative;overflow:hidden">
        <div style="position:absolute;right:-60px;top:-40px;width:200px;height:200px;border-radius:999px;background:radial-gradient(circle,rgba(107, 47, 179, .28),transparent 65%)"></div>
        <div v-if="currentMatch" class="match-row" style="position:relative;display:flex;align-items:center;gap:28px;flex-wrap:wrap">
          <div style="min-width:172px">
            <div style="display:flex;align-items:center;gap:8px;font-family:var(--font-family);font-weight:600;font-size:11px;color:#FFD84D;letter-spacing:.04em;text-transform:uppercase"><i class="fa-solid fa-calendar-check" style="font-size:11px"></i>Próximo partido</div>
            <div style="display:inline-flex;margin-top:10px;padding:3px 10px;border:1px solid rgba(255,202,2,.35);border-radius:999px;font-family:var(--font-family);font-weight:600;font-size:11px;color:#FFD84D">{{ currentMatch.tag }}</div>
            <div style="font-family:var(--font-family);font-weight:600;font-size:12px;color:rgba(255,255,255,.5);margin-top:8px">{{ currentMatch.champName }}</div>
          </div>
          <div style="display:flex;align-items:center;gap:16px;margin:0 auto">
            <div style="display:flex;flex-direction:column;align-items:center;gap:7px">
              <img v-if="currentMatch.homeIsClub" src="/assets/logo.png" alt="Dispal" style="height:44px;width:auto;object-fit:contain" />
              <div v-else style="width:44px;height:44px;border-radius:999px;background:rgba(255,255,255,.1);display:flex;align-items:center;justify-content:center;font-family:var(--font-family);font-weight:700;font-size:13px">{{ currentMatch.homeInit }}</div>
              <span style="font-family:var(--font-family);font-weight:700;font-size:12px">{{ currentMatch.home }}</span>
            </div>
            <span style="font-family:var(--font-family);font-weight:800;font-size:15px;color:rgba(255,255,255,.6)">VS</span>
            <div style="display:flex;flex-direction:column;align-items:center;gap:7px">
              <img v-if="currentMatch.away === 'Dispal'" src="/assets/logo.png" alt="Dispal" style="height:44px;width:auto;object-fit:contain" />
              <div v-else style="width:44px;height:44px;border-radius:999px;background:rgba(255,255,255,.1);display:flex;align-items:center;justify-content:center;font-family:var(--font-family);font-weight:700;font-size:13px">{{ currentMatch.awayInit }}</div>
              <span style="font-family:var(--font-family);font-weight:700;font-size:12px">{{ currentMatch.away }}</span>
            </div>
          </div>
          <div style="display:flex;flex-direction:column;align-items:flex-end;gap:12px">
            <div style="font-family:var(--font-family);font-weight:800;font-size:24px;letter-spacing:-.02em">{{ currentMatch.date }}</div>
            <div v-if="matches.length > 1" style="display:flex;align-items:center;gap:10px">
              <div style="display:flex;gap:6px">
                <button v-for="(m, i) in matches" :key="i" @click="matchIdx = i" aria-label="Ir a partido"
                  :style="`width:8px;height:8px;border-radius:999px;border:0;cursor:pointer;padding:0;background:${i === safeIdx ? '#FFD84D' : 'rgba(255,255,255,.25)'}`"></button>
              </div>
              <button @click="matchNav(-1)" aria-label="Anterior" style="width:28px;height:28px;border-radius:999px;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.16);color:#fff;cursor:pointer"><i class="fa-solid fa-chevron-left" style="font-size:11px"></i></button>
              <button @click="matchNav(1)" aria-label="Siguiente" style="width:28px;height:28px;border-radius:999px;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.16);color:#fff;cursor:pointer"><i class="fa-solid fa-chevron-right" style="font-size:11px"></i></button>
            </div>
          </div>
        </div>
        <div v-else style="position:relative;display:flex;align-items:center;gap:12px;color:rgba(255,255,255,.7);font-family:var(--font-family);font-size:14px;font-weight:600">
          <i class="fa-solid fa-calendar-xmark" style="color:#FFD84D"></i>No hay próximos partidos programados.
        </div>
      </div>
    </section>

    <!-- Campeonatos destacados -->
    <section style="max-width:1180px;margin:0 auto;padding:56px 24px 0">
      <div style="display:flex;align-items:flex-end;justify-content:space-between;flex-wrap:wrap;gap:10px">
        <div>
          <div style="font-family:var(--font-family);font-weight:600;font-size:12px;color:var(--accent);letter-spacing:.04em;text-transform:uppercase">Competencias</div>
          <h2 style="font-family:var(--font-family);font-weight:700;font-size:28px;color:var(--fg-1);letter-spacing:-.02em;margin:8px 0 0">Campeonatos en juego</h2>
        </div>
        <button @click="router.push({ name: 'campeonatos' })" class="gv-btn gv-btn--pill gv-btn--tertiary" style="height:34px">Ver todos los campeonatos</button>
      </div>
      <div class="grid-3" style="display:grid;grid-template-columns:repeat(3,1fr);gap:20px;margin-top:24px">
        <div v-for="ch in champsView" :key="ch.id" style="background:#fff;border:1px solid var(--stroke-1);border-radius:6px;overflow:hidden">
          <div style="padding:14px 16px;border-bottom:1px solid var(--stroke-1)">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
              <span class="gv-badge" style="border-color:var(--accent);color:var(--accent)"><i class="fa-solid fa-calendar-day" style="margin-right:5px;font-size:10px"></i>{{ ch.day }}</span>
              <i class="fa-solid fa-trophy" style="color:var(--accent);font-size:13px"></i>
            </div>
            <div style="font-family:var(--font-family);font-weight:700;font-size:14px;color:var(--fg-1);margin-top:10px;line-height:1.3">{{ ch.name }}</div>
            <div style="font-family:var(--font-family);font-weight:600;font-size:12px;color:var(--fg-3);margin-top:3px">{{ ch.formatLabel }}</div>
            <div v-if="ch.champion" style="font-family:var(--font-family);font-weight:700;font-size:12px;color:var(--accent);margin-top:6px"><i class="fa-solid fa-trophy" style="color:#E0A800;margin-right:5px"></i>Campeón: {{ ch.champion }}</div>
          </div>
          <div style="padding:6px 0 8px">
            <div style="display:grid;grid-template-columns:26px 1fr 36px 42px;padding:6px 14px;font-family:var(--font-family);font-weight:600;font-size:11px;color:var(--fg-3)">
              <div>#</div><div>Equipo</div><div style="text-align:center">PJ</div><div style="text-align:center">Pts</div>
            </div>
            <div v-for="r in ch.mini" :key="r.rank" style="display:grid;grid-template-columns:26px 1fr 36px 42px;padding:7px 14px;align-items:center" :style="{ background: r.rowBg }">
              <div style="font-family:var(--font-family);font-weight:700;font-size:12px" :style="{ color: r.rankColor }">{{ r.rank }}</div>
              <div style="font-family:var(--font-family);font-size:13px;color:var(--fg-1);white-space:nowrap;overflow:hidden;text-overflow:ellipsis" :style="{ fontWeight: r.weight }">{{ r.team }}</div>
              <div style="font-family:var(--font-family);font-size:12px;color:var(--fg-2);text-align:center">{{ r.pj }}</div>
              <div style="font-family:var(--font-family);font-weight:700;font-size:13px;color:var(--accent);text-align:center">{{ r.pts }}</div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- Plantel -->
    <section style="max-width:1180px;margin:0 auto;padding:64px 24px 56px">
      <div class="grid-2" style="display:grid;grid-template-columns:1fr;gap:24px;align-items:stretch">
        <div style="background:#fff;border:1px solid var(--stroke-1);border-radius:8px;padding:28px;display:flex;flex-direction:column">
          <div style="font-family:var(--font-family);font-weight:600;font-size:12px;color:var(--accent);letter-spacing:.04em;text-transform:uppercase">Equipo adulto</div>
          <h2 style="font-family:var(--font-family);font-weight:700;font-size:28px;color:var(--fg-1);letter-spacing:-.02em;margin:8px 0 0">Nuestro plantel</h2>
          <p style="font-family:var(--font-family);font-size:15px;color:var(--fg-2);line-height:1.55;margin:12px 0 0;max-width:520px">Conoce a los jugadores que defienden la camiseta de Dispal en cada campeonato.</p>
          <div style="display:flex;align-items:center;gap:14px;margin-top:auto;padding-top:24px">
            <div style="width:56px;height:56px;border-radius:999px;background:#1E0638;color:#FFD84D;display:flex;align-items:center;justify-content:center;font-family:var(--font-family);font-weight:700;font-size:20px">{{ store.db.players.length }}</div>
            <div style="font-family:var(--font-family);font-weight:600;font-size:14px;color:var(--fg-2);flex:1">jugadores</div>
            <button @click="router.push({ name: 'plantel' })" class="gv-btn gv-btn--pill gv-btn--secondary" style="height:40px;padding:0 20px">Ver plantel</button>
          </div>
        </div>
      </div>
    </section>

  </div>
</template>

<style scoped>
@media (max-width: 640px) {
  .match-row { flex-direction: column; align-items: center; gap: 18px; text-align: center; }
  .match-row > * { margin: 0 !important; align-items: center !important; min-width: 0 !important; }
}
@media (max-width: 860px) {
  .grid-3 { grid-template-columns: 1fr !important; }
  .grid-2 { grid-template-columns: 1fr !important; }
  .hero-split { grid-template-columns: 1fr !important; gap: 24px !important; }
  .hero-stats { grid-template-columns: repeat(2, 1fr) !important; }
  .hero-logo { width: min(340px, 52vw) !important; }
  .hero-glow { width: min(340px, 52vw) !important; height: min(340px, 52vw) !important; }
}
</style>

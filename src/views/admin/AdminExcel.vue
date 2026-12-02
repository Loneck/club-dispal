<script setup>
import { ref, computed } from 'vue'
import { useClubStore } from '@/stores/club'
import { downloadWorkbook, readWorkbook } from '@/services/excel'
import { isChunkLoadError } from '@/services/staleBuild'

const STALE = 'Hay una versión nueva del panel. Recarga la página (F5) e inténtalo de nuevo; tus cambios sin publicar se mantienen.'

const store = useClubStore()

const busy = ref('') // 'datos' | 'plantilla' | 'leyendo'
const fileName = ref('')
const plan = ref(null)
const readError = ref('')
const fileInput = ref(null)

const errors = computed(() => (plan.value ? plan.value.issues.filter((i) => i.level === 'error') : []))
const warnings = computed(() => (plan.value ? plan.value.issues.filter((i) => i.level === 'warning') : []))
const hasChanges = computed(() => !!plan.value && (!!plan.value.players || !!plan.value.championships))
function isUnchanged(s) {
  if (s.detail) return s.unchanged
  return !(s.added || []).length && !(s.updated || []).length && !(s.removed || []).length
}
const nothingNew = computed(() => !!plan.value && plan.value.summary.every(isUnchanged))

async function download(empty) {
  busy.value = empty ? 'plantilla' : 'datos'
  try {
    await downloadWorkbook(store.db, { empty })
  } catch (e) {
    store.showToast(isChunkLoadError(e) ? STALE : 'No se pudo generar el Excel: ' + e.message)
  } finally {
    busy.value = ''
  }
}

async function onFile(e) {
  const file = e.target.files && e.target.files[0]
  e.target.value = '' // permite volver a elegir el mismo archivo
  if (!file) return
  fileName.value = file.name
  plan.value = null
  readError.value = ''
  busy.value = 'leyendo'
  try {
    plan.value = await readWorkbook(file, store.db, { days: store.days, positions: store.positions })
    if (!hasChanges.value && !errors.value.length) {
      readError.value = 'El archivo no tiene ninguna de las hojas esperadas (Jugadores, Campeonatos, Tabla, Partidos, Estadísticas).'
      plan.value = null
    }
  } catch (err) {
    readError.value = isChunkLoadError(err) ? STALE : 'No se pudo leer el archivo. ¿Es un Excel (.xlsx) válido? Detalle: ' + err.message
  } finally {
    busy.value = ''
  }
}

function apply() {
  if (!hasChanges.value) return
  const removed = plan.value.summary.flatMap((s) => (s.removed || []).length ? [`${s.label}: ${s.removed.length}`] : [])
  if (removed.length && !window.confirm(`Esto elimina datos que no están en el Excel (${removed.join(', ')}). ¿Continuar?`)) return
  store.applyImport(plan.value)
  plan.value = null
  fileName.value = ''
}
function cancel() {
  plan.value = null
  fileName.value = ''
  readError.value = ''
}
</script>

<template>
  <div style="max-width:860px;display:flex;flex-direction:column;gap:20px">
    <!-- Descargas -->
    <div class="gv-card">
      <div class="gv-card__header"><div class="gv-card__title">1. Descarga el Excel</div></div>
      <div class="gv-card__body">
        <p class="txt">Descarga los datos actuales del sitio, edítalos en Excel o Google Sheets y vuelve a subirlos. La hoja <strong>Instrucciones</strong> explica cada columna.</p>
        <div style="display:flex;gap:10px;flex-wrap:wrap">
          <button class="gv-btn gv-btn--pill gv-btn--primary" :disabled="!!busy" @click="download(false)">
            <i class="fa-solid fa-file-excel" style="margin-right:6px"></i>{{ busy === 'datos' ? 'Generando…' : 'Excel con los datos actuales' }}
          </button>
          <button class="gv-btn gv-btn--pill gv-btn--secondary" :disabled="!!busy" @click="download(true)">
            <i class="fa-solid fa-file-arrow-down" style="margin-right:6px"></i>{{ busy === 'plantilla' ? 'Generando…' : 'Plantilla vacía' }}
          </button>
        </div>
      </div>
    </div>

    <!-- Subida -->
    <div class="gv-card">
      <div class="gv-card__header"><div class="gv-card__title">2. Sube el archivo editado</div></div>
      <div class="gv-card__body">
        <p class="txt">Cada hoja que incluyas <strong>reemplaza</strong> esos datos completos; si borras una hoja del archivo, esos datos no se tocan. Nada cambia hasta que apliques la vista previa.</p>
        <input ref="fileInput" type="file" accept=".xlsx,.xls,.ods,.csv" style="display:none" @change="onFile" />
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
          <button class="gv-btn gv-btn--pill gv-btn--secondary" :disabled="!!busy" @click="fileInput.click()">
            <i class="fa-solid fa-upload" style="margin-right:6px"></i>{{ busy === 'leyendo' ? 'Leyendo…' : 'Elegir archivo' }}
          </button>
          <span v-if="fileName" style="font-family:var(--font-family);font-size:13px;color:var(--fg-2)"><i class="fa-solid fa-file-excel" style="margin-right:5px;color:#1D6F42"></i>{{ fileName }}</span>
        </div>
        <div v-if="readError" class="gv-banner" style="border-color:var(--color-error-banner-stroke);background:var(--color-error-banner-surface);margin-top:14px">
          <div class="gv-banner__icon"><i class="fa-solid fa-circle-xmark" style="color:var(--danger)"></i></div>{{ readError }}
        </div>
      </div>
    </div>

    <!-- Vista previa -->
    <div v-if="plan" class="gv-card" data-testid="import-preview">
      <div class="gv-card__header"><div class="gv-card__title">3. Revisa los cambios</div></div>
      <div class="gv-card__body">
        <div v-for="s in plan.summary" :key="s.label" class="sum">
          <div class="sum-head"><strong>{{ s.label }}</strong><span>{{ s.total }} en total</span></div>
          <div v-if="s.added && s.added.length" class="chg add"><i class="fa-solid fa-plus"></i>Nuevos ({{ s.added.length }}): {{ s.added.join(', ') }}</div>
          <div v-if="s.updated && s.updated.length" class="chg upd"><i class="fa-solid fa-pen"></i>Actualizados ({{ s.updated.length }}): {{ s.updated.join(', ') }}</div>
          <div v-if="s.removed && s.removed.length" class="chg del"><i class="fa-solid fa-trash"></i>Se eliminan ({{ s.removed.length }}): {{ s.removed.join(', ') }}</div>
          <div v-if="s.detail && s.detail.length" class="chg upd"><i class="fa-solid fa-pen"></i>Cambian: {{ s.detail.join(' · ') }}</div>
          <div v-if="isUnchanged(s)" class="chg same"><i class="fa-solid fa-check"></i>Sin cambios</div>
        </div>

        <div v-if="errors.length" class="issues err" data-testid="import-errors">
          <div class="issues-title"><i class="fa-solid fa-circle-xmark"></i>{{ errors.length }} {{ errors.length === 1 ? 'fila con error' : 'filas con error' }} (no se importan)</div>
          <div v-for="(i, k) in errors" :key="'e' + k">Hoja <strong>{{ i.sheet }}</strong>, fila {{ i.row }}: {{ i.message }}</div>
        </div>
        <div v-if="warnings.length" class="issues warn">
          <div class="issues-title"><i class="fa-solid fa-triangle-exclamation"></i>{{ warnings.length }} {{ warnings.length === 1 ? 'aviso' : 'avisos' }}</div>
          <div v-for="(i, k) in warnings" :key="'w' + k">Hoja <strong>{{ i.sheet }}</strong>, fila {{ i.row }}: {{ i.message }}</div>
        </div>

        <div style="display:flex;gap:10px;margin-top:16px;flex-wrap:wrap">
          <button class="gv-btn gv-btn--pill gv-btn--primary" :disabled="!hasChanges || nothingNew" @click="apply">Aplicar cambios</button>
          <button class="gv-btn gv-btn--pill gv-btn--tertiary" @click="cancel">Cancelar</button>
        </div>
        <p v-if="nothingNew" class="txt" style="margin:12px 0 0">El archivo es igual a los datos actuales: no hay nada que aplicar.</p>
        <p v-else class="txt" style="margin:12px 0 0">Después de aplicar, revisa las secciones del panel y presiona <strong>Publicar</strong> (arriba a la derecha).</p>
      </div>
    </div>
  </div>
</template>

<style scoped>
.txt { font-family: var(--font-family); font-size: 14px; color: var(--fg-2); line-height: 1.5; margin: 0 0 14px; }
.sum { border: 1px solid var(--stroke-1); border-radius: 6px; padding: 10px 12px; margin-bottom: 10px; font-family: var(--font-family); }
.sum-head { display: flex; justify-content: space-between; gap: 10px; font-size: 14px; color: var(--fg-1); }
.sum-head span { font-size: 12px; font-weight: 600; color: var(--fg-3); }
.chg { font-size: 13px; color: var(--fg-2); margin-top: 6px; line-height: 1.45; }
.chg i { width: 16px; margin-right: 6px; font-size: 11px; }
.chg.add i { color: var(--color-success-main); }
.chg.upd i { color: var(--accent); }
.chg.del { color: var(--color-error-main); }
.chg.same { color: var(--fg-3); }
.chg.same i { color: var(--color-success-main); }
.issues { border-radius: 6px; padding: 10px 12px; margin-top: 12px; font-family: var(--font-family); font-size: 13px; line-height: 1.5; max-height: 220px; overflow: auto; }
.issues.err { background: var(--color-error-banner-surface); border: 1px solid var(--color-error-banner-stroke); color: var(--fg-1); }
.issues.warn { background: var(--color-warning-banner-surface); border: 1px solid var(--color-warning-banner-stroke); color: var(--fg-1); }
.issues-title { font-weight: 700; margin-bottom: 4px; }
.issues-title i { margin-right: 6px; }
.issues.err .issues-title i { color: var(--danger); }
.issues.warn .issues-title i { color: #B27400; }
</style>

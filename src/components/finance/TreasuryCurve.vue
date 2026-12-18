<script setup>
  import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { formatCents } from '@/modules/financeCompare'
  import { daysBetween } from '@/modules/financeRegistryReading'

  /*
    Courbe de la trésorerie du Registre financier : SVG dessiné ici, sans bibliothèque (le site n'en a pas). Une seule série : pas de
    légende. Mesurée à sa vraie largeur (ResizeObserver) : le texte garde sa taille au lieu de grossir avec la page. Trait de 2 px ; les
    points ne se dessinent que si la série est courte (au-delà, ils se collent : Greg, 18/12) ; le jour montré dans le registre porte
    toujours un anneau. Survol : un repère vertical suit la souris et donne le jour et le montant ; clic : le jour s'ouvre (`select`).
    Clavier : flèches gauche et droite d'un jour inscrit à l'autre, Entrée l'ouvre. Un tableau caché donne les valeurs aux lecteurs
    d'écran. Texte en encre de texte, jamais la couleur de la série (skill dataviz).
  */
  const props = defineProps({
    series: { type: Array, required: true }, // [{ day, cents }], du plus ancien au plus récent
    dayLabel: { type: Function, required: true }, // jour → « 17/12 »
    height: { type: Number, default: 170 },
    selected: { type: String, default: null }, // jour montré dans le registre
  })
  const emit = defineEmits(['select'])
  const { t, locale } = useI18n()

  const DENSE = 20
  const box = ref(null)
  const W = ref(400)
  let observer = null
  onMounted(() => {
    if (typeof ResizeObserver === 'undefined' || !box.value) return
    observer = new ResizeObserver(([entry]) => { if (entry.contentRect.width) W.value = Math.round(entry.contentRect.width) })
    observer.observe(box.value)
  })
  onBeforeUnmount(() => observer?.disconnect())

  const H = computed(() => props.height)
  const PAD = { left: 52, right: 12, top: 12, bottom: 24 }
  const innerW = computed(() => Math.max(40, W.value - PAD.left - PAD.right))
  const innerH = computed(() => H.value - PAD.top - PAD.bottom)

  const money = cents => formatCents(cents, locale.value)
  const range = computed(() => {
    const values = props.series.map(p => p.cents)
    let min = Math.min(...values)
    let max = Math.max(...values)
    if (min === max) { min -= 100; max += 100 }
    const margin = (max - min) * 0.08
    return { min: min - margin, max: max + margin }
  })
  const span = computed(() => Math.max(1, daysBetween(props.series[0].day, props.series[props.series.length - 1].day)))
  const x = day => PAD.left + (props.series.length === 1 ? innerW.value / 2 : (daysBetween(props.series[0].day, day) / span.value) * innerW.value)
  const y = cents => PAD.top + innerH.value - ((cents - range.value.min) / (range.value.max - range.value.min)) * innerH.value

  const points = computed(() => props.series.map(p => ({ ...p, x: x(p.day), y: y(p.cents) })))
  const dense = computed(() => props.series.length > DENSE)
  /** Segments de jours qui se suivent : un trou d'un jour coupe la ligne. */
  const paths = computed(() => {
    const out = []
    let current = []
    points.value.forEach((p, i) => {
      if (i && daysBetween(points.value[i - 1].day, p.day) > 1) { out.push(current); current = [] }
      current.push(p)
    })
    if (current.length) out.push(current)
    return out.map(s => (s.length > 1 ? s.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ') : null)).filter(Boolean)
  })
  /** Au-dessus des jours sans inscription : un trait gris plein (couleur posée sur l'élément, pas en CSS) relie les deux jours inscrits qui les bordent (Greg, 18/12). */
  const bridges = computed(() => points.value.slice(1)
    .map((p, i) => ({ from: points.value[i], to: p }))
    .filter(({ from, to }) => daysBetween(from.day, to.day) > 1))
  const bridgeEnds = computed(() => (dense.value ? [...new Set(bridges.value.flatMap(b => [b.from.day, b.to.day]))] : []))
  /** Un jour isolé (sans voisin inscrit) n'a pas de trait : il garde un point, même dans une série dense. */
  const isolated = computed(() => new Set(points.value.filter((p, i, all) =>
    (!i || daysBetween(all[i - 1].day, p.day) > 1) && (i === all.length - 1 || daysBetween(p.day, all[i + 1].day) > 1)).map(p => p.day)))
  const ticks = computed(() => [0, 0.5, 1].map(f => range.value.min + f * (range.value.max - range.value.min)))
  const axisDays = computed(() => {
    const s = points.value
    if (s.length < 2) return s
    // Une étiquette de jour par 160 px environ, jamais deux qui se touchent.
    const count = Math.max(2, Math.min(6, Math.floor(innerW.value / 160) + 1))
    const picked = Array.from({ length: count }, (_, i) => s[Math.round((i * (s.length - 1)) / (count - 1))])
    return picked.filter((p, i) => picked.findIndex(q => q.day === p.day) === i)
  })
  const anchor = (p, i, all) => (all.length === 1 ? 'middle' : i === 0 ? 'start' : i === all.length - 1 ? 'end' : 'middle')

  const hovered = ref(null)
  const shownPoint = computed(() => points.value.find(p => p.day === props.selected) ?? null)
  function nearest(clientX) {
    const rect = box.value?.getBoundingClientRect()
    const px = rect && rect.width ? ((clientX - rect.left) / rect.width) * W.value : 0
    return points.value.reduce((best, p) => (Math.abs(p.x - px) < Math.abs(best.x - px) ? p : best), points.value[0])
  }
  const onMove = e => { hovered.value = nearest(e.clientX) }
  const onClick = e => { const p = nearest(e.clientX); if (p) emit('select', p.day) }
  function onKey(e) {
    const i = points.value.findIndex(p => p.day === (hovered.value ?? shownPoint.value ?? points.value[points.value.length - 1]).day)
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault()
      const next = points.value[Math.min(points.value.length - 1, Math.max(0, i + (e.key === 'ArrowLeft' ? -1 : 1)))]
      hovered.value = next
    } else if (e.key === 'Enter' && hovered.value) {
      e.preventDefault()
      emit('select', hovered.value.day)
    }
  }
  const tipLeft = computed(() => (hovered.value ? Math.min(Math.max(hovered.value.x, 70), W.value - 70) : 0))
</script>

<template>
  <div ref="box" class="treasury relative" data-testid="treasury-curve">
    <svg :width="W" :height="H" :viewBox="`0 0 ${W} ${H}`" class="block" role="group" :aria-label="t('EconomyFinanceRegistry.TreasuryCaption')">
      <g class="gridlines">
        <line v-for="(v, i) in ticks" :key="`g${i}`" :x1="PAD.left" :x2="W - PAD.right" :y1="y(v)" :y2="y(v)" />
      </g>
      <g class="axis" aria-hidden="true">
        <text v-for="(v, i) in ticks" :key="`t${i}`" :x="PAD.left - 8" :y="y(v) + 4" text-anchor="end">{{ money(Math.round(v / 100) * 100).replace(/[,.]00$/, '') }}</text>
        <text v-for="(p, i) in axisDays" :key="`d${p.day}`" :x="p.x" :y="H - 6" :text-anchor="anchor(p, i, axisDays)">{{ dayLabel(p.day) }}</text>
      </g>
      <line v-if="shownPoint" :x1="shownPoint.x" :x2="shownPoint.x" :y1="PAD.top" :y2="H - PAD.bottom" class="shown-rule" aria-hidden="true" />
      <line v-for="b in bridges" :key="`b${b.from.day}`" :x1="b.from.x" :y1="b.from.y" :x2="b.to.x" :y2="b.to.y"
            stroke="#94a3b8" stroke-width="2" stroke-linecap="round" aria-hidden="true" />
      <path v-for="(d, i) in paths" :key="`p${i}`" :d="d" class="line" />
      <circle v-for="p in points" :key="p.day" :cx="p.x" :cy="p.y" :r="!dense || isolated.has(p.day) ? 3.5 : 0" class="dot"
              :data-testid="`treasury-point-${p.day}`" aria-hidden="true" />
      <!-- Une petite bulle dorée à chaque bout d'un trait gris : le dernier jour inscrit avant le trou, le premier après (Greg, 18/12). -->
      <circle v-for="day in bridgeEnds" :key="`e${day}`" :cx="x(day)" :cy="y(points.find(p => p.day === day).cents)" r="3" class="dot dot--end" aria-hidden="true" />
      <circle v-if="shownPoint" :cx="shownPoint.x" :cy="shownPoint.y" r="5" class="dot dot--shown" aria-hidden="true" />
      <g v-if="hovered" aria-hidden="true">
        <line :x1="hovered.x" :x2="hovered.x" :y1="PAD.top" :y2="H - PAD.bottom" class="crosshair" />
        <circle :cx="hovered.x" :cy="hovered.y" r="5" class="dot dot--on" />
      </g>
      <!-- Zone de survol et de clic, plus grande que la courbe ; seule à recevoir le focus. -->
      <rect :x="PAD.left - 6" :y="PAD.top" :width="innerW + 12" :height="innerH" class="hit" tabindex="0"
            :aria-label="t('EconomyFinanceRegistry.TreasuryKeys')" data-testid="treasury-hit"
            @mousemove="onMove" @mouseleave="hovered = null" @click="onClick" @keydown="onKey" @blur="hovered = null" />
    </svg>
    <p v-if="hovered" class="tip !m-0 pointer-events-none absolute rounded px-2 py-1 text-xs shadow"
       :style="{ left: `${tipLeft}px`, top: `${PAD.top}px` }" role="status" data-testid="treasury-tip">
      <span class="font-bold">{{ dayLabel(hovered.day) }}</span> · {{ money(hovered.cents) }}
    </p>
    <table class="sr-only">
      <caption>{{ t('EconomyFinanceRegistry.TreasuryCaption') }}</caption>
      <thead><tr><th scope="col">{{ t('EconomyFinanceRegistry.TreasuryDay') }}</th><th scope="col">{{ t('EconomyFinanceRegistry.TreasuryAmount') }}</th></tr></thead>
      <tbody><tr v-for="p in series" :key="p.day"><td>{{ dayLabel(p.day) }}</td><td>{{ money(p.cents) }}</td></tr></tbody>
    </table>
  </div>
</template>

<style scoped>
  /* Fond blanc dans les deux thèmes (la page reste claire) ; série en or de la charte (yellow-700), texte en ardoise. */
  .treasury { background: #ffffff; border: 1px solid #e2e8f0; border-radius: 0.5rem; overflow: hidden; }
  /* Pas « .grid » : la page pose la classe Tailwind `grid` sur un parent, et la règle repeignait tous les traits de la courbe. */
  .gridlines line { stroke: #e2e8f0; stroke-width: 1; }
  .axis text { fill: #475569; font-size: 11px; }
  .line { fill: none; stroke: #a16207; stroke-width: 2; stroke-linejoin: round; stroke-linecap: round; }
  .dot { fill: #a16207; stroke: #ffffff; stroke-width: 2; }
  .dot--end { stroke-width: 1; }
  .dot--shown { fill: #ffffff; stroke: #713f12; stroke-width: 2; }
  .dot--on { fill: #713f12; }
  .shown-rule { stroke: #cbd5e1; stroke-width: 1; stroke-dasharray: 3 3; }
  .crosshair { stroke: #475569; stroke-width: 1; }
  .hit { fill: transparent; cursor: pointer; }
  .hit:focus-visible { outline: none; stroke: #1e293b; stroke-width: 2; }
  .tip { transform: translate(-50%, 0); background: #1e293b; color: #f8fafc; white-space: nowrap; }
</style>

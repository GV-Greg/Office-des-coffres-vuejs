<script setup>
  import { ref, watch, onBeforeUnmount } from 'vue'
  import { useI18n } from 'vue-i18n'

  /*
    Le règlement en clair. La phrase qui vient de changer est surlignée une fois, environ 1,5 s (rien si le mouvement réduit est
    demandé) ; le changement est annoncé par une ligne courte, sans relire tout le texte. Les phrases arrivent déjà écrites.
  */
  const props = defineProps({
    lines: { type: Array, required: true }, // [{ id, text, label }]
  })
  const { t, locale } = useI18n()

  const HIGHLIGHT_MS = 1500
  const highlighted = ref([])
  const announced = ref('')
  let timer = null
  let language = locale.value

  watch(() => props.lines, (now, before) => {
    // Changer de langue réécrit tout : rien à signaler.
    if (language !== locale.value) {
      language = locale.value
      return
    }
    const changed = now.filter(line => before.find(old => old.id === line.id)?.text !== line.text)
    const gone = before.filter(old => !now.some(line => line.id === old.id))
    const first = changed[0] ?? gone[0]
    if (!first) return
    announced.value = t('Carrousel.Options.RulesUpdated', { setting: first.label })
    clearTimeout(timer)
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    highlighted.value = changed.map(line => line.id)
    timer = setTimeout(() => { highlighted.value = [] }, HIGHLIGHT_MS)
  })
  onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <div>
    <span role="status" class="sr-only" data-testid="carrousel-rules-status">{{ announced }}</span>
    <ul class="!m-0 !p-0 list-none space-y-1" data-testid="carrousel-rules">
      <li v-for="line in lines" :key="line.id" class="whitespace-pre-line break-words rounded px-1 transition-colors motion-reduce:transition-none" :class="highlighted.includes(line.id) ? 'bg-yellow-200' : ''" :data-testid="`carrousel-rule-${line.id}`">{{ line.text }}</li>
    </ul>
  </div>
</template>

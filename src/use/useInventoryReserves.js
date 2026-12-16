import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { push } from 'notivue'
import { apiMessage } from '@/stores/mandateStore'
import { useInventoryStore } from '@/stores/inventoryStore'
import { isComplete, reservedTotals, shortages, withReserve } from '@/modules/inventoryReserves'

/*
  Les réserves que montre le Bilan des stocks. Deux vues, jamais mêlées :
   - le jour même : les réserves ACTUELLES du niveau, tenues par le serveur (créées, modifiées, désactivées, jamais supprimées) ;
   - une date passée choisie pour le Registre (ville, province) : les réserves de CE JOUR-LÀ, notées dans la page seulement. Elles restent
     attachées à leur niveau et à leur date tant que la page est ouverte, et ne partent qu'avec l'inscription. Recharger ou quitter les efface.

  ⚠️ « Pas plus que le stock » se contrôle ICI : le serveur ne connaît pas le stock et ne reçoit aucun inventaire (décision de Greg, 16/12/2026).
  Le stock est celui de l'inventaire affiché, objets masqués compris. Sans inventaire lisible, la page ne montre le bloc qu'au dirigeant, qui ne
  fait que lire ; aucune alerte alors (dire « non couvert » serait faux).

  Paramètres, tous réactifs : `level`, `items` (l'inventaire lu et fusionné), `pickedDate` (date passée choisie, ou null), `canWrite`.
*/
export default function useInventoryReserves({ level, items, pickedDate, canWrite }) {
  const { t, locale } = useI18n()
  const store = useInventoryStore()

  const enabled = computed(() => store.reservesEnabled)
  const dated = computed(() => enabled.value && !!pickedDate.value)

  // ─── Les réserves actuelles ──────────────────────────────────────────────────
  const entry = computed(() => store.reservesOf(level.value))
  const current = computed(() => entry.value?.list ?? [])

  // ─── Les réserves d'une date passée ──────────────────────────────────────────
  const drafts = reactive(new Map()) // « niveau|date » → réserves notées dans la page
  let lastDraftId = 0
  const draftKey = (lv, date) => `${lv}|${date}`
  const draft = computed(() => (dated.value ? drafts.get(draftKey(level.value, pickedDate.value)) ?? null : null))
  const registry = computed(() => store.registryOf(level.value))
  const recorded = computed(() => (dated.value ? registry.value?.snapshots?.find(s => s.taken_on === pickedDate.value) ?? null : null))
  /** L'inscription en place date d'avant la prise de fonction : le serveur ne la remplace jamais, ses réserves non plus. */
  const locked = computed(() => {
    const since = registry.value?.mandate?.in_office_from
    return !!recorded.value && !!since && recorded.value.taken_on < since
  })
  const fromEntry = computed(() => (recorded.value?.reserves ?? []).map((reserve, index) => ({ id: `entry-${index}`, name: reserve.name, items: reserve.items })))
  /** Les réserves affichées viennent telles quelles de l'inscription déjà faite à cette date. */
  const restored = computed(() => dated.value && !locked.value && !draft.value && fromEntry.value.length > 0)

  // ─── Ce que la page affiche ──────────────────────────────────────────────────
  const active = computed(() => {
    if (!enabled.value) return []
    if (dated.value) return (locked.value ? null : draft.value) ?? fromEntry.value
    return current.value.filter(reserve => reserve.active)
  })
  const inactive = computed(() => (enabled.value && !dated.value ? current.value.filter(reserve => !reserve.active) : []))
  const canEdit = computed(() => canWrite.value && (dated.value ? !locked.value : entry.value?.canWrite === true))
  const totals = computed(() => reservedTotals(active.value))
  const uncovered = computed(() => (items.value.length ? shortages(active.value, items.value) : []))
  const failed = computed(() => !dated.value && entry.value?.status === 'error')
  /** Les réserves de la vue sont-elles connues ? Sinon, ni « Aucune réserve » ni bouton : on ne sait pas encore. */
  const known = computed(() => dated.value || !!entry.value?.list)

  const detail = list => list.map(line => t('EconomyReserves.ItemDetail', line)).join(', ')
  const alert = computed(() => {
    if (!uncovered.value.length) return ''
    return t(dated.value ? 'EconomyReserves.Dated.NotCovered' : 'EconomyReserves.Alert', { items: detail(uncovered.value) })
  })
  /** Le refus de l'inscription, tant que les réserves affichées dépassent l'inventaire affiché. */
  const recordRefusal = computed(() => {
    if (!uncovered.value.length) return ''
    return t(dated.value ? 'EconomyReserves.Dated.NotCovered' : 'EconomyReserves.RecordRefused', { items: detail(uncovered.value) })
  })

  // ─── Le contrôle du stock, avant tout envoi ──────────────────────────────────
  /** Le message de refus d'une réserve qui doit compter dans le stock, ou '' si elle tient. */
  function refusal(reserve) {
    const over = shortages(withReserve(active.value, reserve), items.value, reserve.items)
    if (!over.length) return ''
    return t(dated.value ? 'EconomyReserves.Dated.Refused' : 'EconomyReserves.Refused', { items: detail(over) })
  }

  // ─── Les gestes ──────────────────────────────────────────────────────────────
  const busy = ref(false)
  const message = ref('') // refus d'un geste fait dans le bloc
  const form = ref(null) // { reserve } : fenêtre ouverte ; `reserve` null = nouvelle
  const formError = ref('')

  const counts = reserve => dated.value || !reserve || reserve.active
  /** Ouvre la fenêtre. */
  function open(reserve = null) {
    message.value = ''
    formError.value = ''
    // Une copie : la version est celle LUE à l'ouverture. Un autre appareil a écrit entre-temps → 409, rien n'est écrasé.
    form.value = { reserve: reserve ? { ...reserve } : null }
  }
  const closeForm = () => { form.value = null }

  function setDraft(reserves) {
    drafts.set(draftKey(level.value, pickedDate.value), reserves)
  }

  async function write(payload, reserve, done) {
    busy.value = true
    try {
      await store.saveReserve(level.value, payload, reserve)
      push.success(t(done, { name: payload.name }))
      return ''
    } catch (error) {
      return apiMessage(error, locale.value, t('EconomyInventory.SaveError'))
    } finally {
      busy.value = false
    }
  }

  async function submit({ name, items: wanted }) {
    if (busy.value || !form.value) return
    const { reserve } = form.value
    const payload = { name: name.trim(), items: wanted }
    if (!isComplete(payload)) {
      formError.value = t('EconomyReserves.Malformed')
      return
    }
    formError.value = counts(reserve) ? refusal({ id: reserve?.id ?? null, ...payload }) : ''
    if (formError.value) return

    if (dated.value) {
      const id = reserve?.id ?? `draft-${++lastDraftId}`
      setDraft(reserve ? active.value.map(other => (other.id === id ? { id, ...payload } : other)) : [...active.value, { id, ...payload }])
      closeForm()
      return
    }
    const error = await write(reserve ? { ...payload, active: reserve.active } : payload, reserve, 'EconomyReserves.Saved')
    if (error) formError.value = error
    else closeForm()
  }

  /** Date passée : la réserve quitte la page, rien n'était enregistré. */
  function remove(reserve) {
    message.value = ''
    setDraft(active.value.filter(other => other.id !== reserve.id))
  }

  /** Désactive (toujours possible) ou réactive (si le stock affiché la couvre). */
  async function toggle(reserve) {
    if (busy.value) return
    message.value = reserve.active ? '' : refusal(reserve)
    if (message.value) return
    const payload = { name: reserve.name, items: reserve.items, active: !reserve.active }
    message.value = await write(payload, reserve, reserve.active ? 'EconomyReserves.Deactivated' : 'EconomyReserves.Reactivated')
  }

  watch([level, pickedDate, items], () => { message.value = '' })
  watch([level, pickedDate], closeForm)
  watch(() => store.characterId, () => {
    closeForm()
    drafts.clear()
  })

  // ─── L'inscription au Registre ───────────────────────────────────────────────
  /**
   * À appeler juste avant d'inscrire. `ok` faux : rien ne doit partir. `reserves` : à joindre à une date passée (liste vide comprise) ;
   * absent le jour même, où le serveur copie lui-même les réserves actives. Elles sont donc RELUES ici : un autre appareil a pu en ajouter.
   */
  async function beforeRecord() {
    if (!enabled.value || locked.value) return { ok: true }
    if (!dated.value && !(await store.loadReserves(level.value))) {
      push.error(t('EconomyReserves.LoadError'))
      return { ok: false }
    }
    if (uncovered.value.length) return { ok: false, refused: true }
    return dated.value ? { ok: true, reserves: active.value.map(({ name, items: reserved }) => ({ name, items: reserved })) } : { ok: true }
  }

  /** L'inscription est faite : ses réserves se relisent désormais dans le Registre. */
  const forgetDraft = (lv, date) => { drafts.delete(draftKey(lv, date)) }

  return {
    enabled, dated, locked, restored, known, failed, active, inactive, canEdit, totals, alert, recordRefusal,
    busy, message, form, formError, open, closeForm, submit, remove, toggle, beforeRecord, forgetDraft,
  }
}

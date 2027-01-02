<script setup>
  import { computed } from 'vue'
  import { useI18n } from 'vue-i18n'
  import InfoTip from '@/components/InfoTip.vue'

  /*
    Un réglage d'une épreuve, sur une ligne : le libellé à gauche, le champ selon sa nature à droite (un choix = une liste déroulante).
    Sous le champ : l'erreur, et, si le réglage est interdit, la raison écrite hors du grisé et liée au champ. Ses textes se lisent dans
    `Carrousel.Options.<type>.<clé>`. Aucune règle ici.
  */
  const props = defineProps({
    type: { type: String, required: true },
    name: { type: String, required: true },
    setting: { type: Object, required: true },
    modelValue: { type: [String, Number, Object], required: true },
    reason: { type: String, default: null }, // code de la raison qui grise
    error: { type: Object, default: null }, // { code, min, max }
    required: { type: Boolean, default: false }, // à remplir avant le lancement
  })
  const emit = defineEmits(['update:modelValue'])
  const { t, te } = useI18n()

  const base = computed(() => `Carrousel.Options.${props.type}.${props.name}`)
  const id = computed(() => `carrousel-opt-${props.name}`)
  const optionLabel = value => t(`${base.value}.Options.${value || 'unset'}`)
  const described = computed(() => [props.reason && `${id.value}-reason`, props.error && `${id.value}-error`].filter(Boolean).join(' ') || undefined)
  const groupRole = computed(() => (props.setting.kind === 'range' ? 'group' : undefined))
  const set = value => emit('update:modelValue', value)
  // 44 px sous 1024 px (charte §9) ; compact sur ordinateur.
  const FIELD = 'form-field !py-1 text-sm min-h-[44px] laptop:min-h-0'
</script>

<template>
  <div class="grid items-center gap-x-3 gap-y-1 py-1.5 tablet:grid-cols-[11rem_1fr]" :data-testid="`carrousel-setting-${name}`">
    <!-- L'infobulle est à côté du libellé, jamais dedans : un bouton dans un `label` prendrait le clic à la place du champ. -->
    <div class="flex items-center gap-1">
      <component :is="groupRole ? 'span' : 'label'" :id="`${id}-label`" :for="groupRole ? undefined : id" class="block text-sm font-bold leading-tight text-slate-700 dark:text-slate-700">{{ t(`${base}.Label`) }}<span v-if="required" class="text-red-700 dark:text-red-700" aria-hidden="true"> *</span></component>
      <InfoTip v-if="te(`${base}.Help`)" class="flex-none" :label="t('Carrousel.Options.HelpLabel', { setting: t(`${base}.Label`) })" :text="t(`${base}.Help`)" :testid="`carrousel-help-${name}`" />
    </div>

    <div class="min-w-0" :class="reason ? 'opacity-50' : ''" :role="groupRole" :aria-labelledby="groupRole ? `${id}-label` : undefined" :aria-describedby="groupRole ? described : undefined" :aria-disabled="groupRole && reason ? 'true' : undefined">
      <div v-if="setting.kind === 'number'" class="flex items-center gap-2">
        <input :id="id" type="number" inputmode="numeric" step="1" :min="setting.min" :max="setting.max" :class="[FIELD, 'w-20']" :value="modelValue" :disabled="!!reason" :aria-required="required ? 'true' : undefined" :aria-describedby="described" :aria-invalid="error ? 'true' : undefined" @input="set($event.target.value)">
        <span v-if="te(`${base}.Unit`)" class="text-sm text-slate-700 dark:text-slate-700">{{ t(`${base}.Unit`) }}</span>
      </div>

      <select v-else-if="setting.kind === 'choice' || setting.kind === 'select'" :id="id" :class="[FIELD, 'max-w-full']" :value="modelValue" :disabled="!!reason" :aria-required="required ? 'true' : undefined" :aria-describedby="described" @change="set($event.target.value)">
        <option v-for="option in setting.options" :key="option" :value="option">{{ optionLabel(option) }}</option>
      </select>

      <div v-else-if="setting.kind === 'range'" class="flex flex-wrap items-center gap-3">
        <label v-for="(bound, index) in ['min', 'max']" :key="bound" class="flex items-center gap-2 text-sm">
          <span>{{ t(`${base}.${bound === 'min' ? 'Min' : 'Max'}`) }}</span>
          <input :id="index === 0 ? id : undefined" type="number" inputmode="numeric" step="1" :min="setting.min" :max="setting.max" :class="[FIELD, 'w-20']" :data-testid="`carrousel-opt-${name}-${bound}`" :value="modelValue[bound]" :aria-invalid="error ? 'true' : undefined" @input="set({ ...modelValue, [bound]: $event.target.value })">
        </label>
      </div>

      <textarea v-else :id="id" rows="2" :maxlength="setting.max" class="form-field !py-1 block w-full text-sm" :value="modelValue" :disabled="!!reason" :aria-describedby="described" @input="set($event.target.value)"></textarea>
    </div>

    <span v-if="reason" :id="`${id}-reason`" class="block text-xs text-slate-700 dark:text-slate-700 tablet:col-start-2" data-testid="carrousel-setting-reason">{{ t(`Carrousel.Options.${type}.Reasons.${reason}`) }}</span>
    <span v-if="error" :id="`${id}-error`" class="block text-xs font-bold text-red-700 dark:text-red-700 tablet:col-start-2" data-testid="carrousel-setting-error">{{ t(`Carrousel.Options.Errors.${error.code}`, { min: error.min, max: error.max }) }}</span>
  </div>
</template>

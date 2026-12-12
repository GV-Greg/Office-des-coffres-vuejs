<script setup>
  import { useI18n } from 'vue-i18n'
  import AnimCreateForm from '@/components/anim/AnimCreateForm.vue'
  import RewardsGridPreview from '@/components/anim/RewardsGridPreview.vue'

  /*
    Création d'une Grille des lots (mode PRIVÉ ou SANS COMPTE) : le formulaire et son écran de confirmation sont ceux d'`AnimCreateForm`, commun à
    toutes les activités d'Animation. Cette enveloppe n'ajoute que ce qui est PROPRE à la grille : les dimensions (largeur × hauteur), leur ligne
    du récapitulatif et la validité de forme. Hors bornes, la phrase d'alerte du serveur s'affiche sous le champ fautif dès la saisie et « Continuer »
    reste grisé. ⚠️ Les bornes sont COPIÉES du serveur (`AnimRewardsGrid::MIN_SIDE` et `MAX_SIDE`), seul juge : s'il les change, les changer ici.
  */
  defineProps({
    mode: { type: String, required: true, validator: v => ['private', 'anonymous'].includes(v) },
    errors: { type: Object, default: () => ({}) },
    submitting: { type: Boolean, default: false },
    slugDelay: { type: Number, default: 300 },
  })
  const emit = defineEmits(['confirm'])
  const { t } = useI18n()

  const defaults = { width: 5, height: 5 }
  const SIDE = { min: 3, max: 20 }
  const sideOk = side => Number.isInteger(side) && side >= SIDE.min && side <= SIDE.max
  const valid = extra => sideOk(extra.width) && sideOk(extra.height)
  // Sous chaque champ : l'alerte suit la saisie ; à défaut, le refus du serveur pour ce champ.
  const sideAlert = (side, refusal) => (sideOk(side) ? refusal : t('Animation.Rewards.Create.DimensionsRange', SIDE))
  const recap = extra => [{
    key: 'dimensions',
    text: t('Animation.Rewards.Recap.Dimensions', { width: extra.width, height: extra.height, count: extra.width * extra.height }),
  }]
</script>

<template>
  <AnimCreateForm
    kind="rewards"
    wide
    :mode="mode"
    :errors="errors"
    :submitting="submitting"
    :slug-delay="slugDelay"
    :extra-defaults="defaults"
    :extra-valid="valid"
    :extra-recap="recap"
    @confirm="emit('confirm', $event)"
  >
    <!-- Les dimensions, dans la colonne de la grille (à gauche, sous le lieu). -->
    <template #extra="{ extra, errors: formErrors }">
      <fieldset data-testid="create-dimensions">
        <!-- Le titre du groupe, à la couleur du module, se distingue des libellés de champ ; chacun des deux champs porte son étoile. -->
        <legend class="mb-1 text-base font-bold text-teal-800 dark:text-teal-800">{{ t('Animation.Rewards.Create.Dimensions') }}</legend>
        <div class="grid grid-cols-2 gap-4">
          <div>
            <label for="create-width" class="block text-sm font-bold">{{ t('Animation.Grid.Width') }}<span class="text-red-700 dark:text-red-700" aria-hidden="true"> *</span></label>
            <input id="create-width" v-model.number="extra.width" type="number" inputmode="numeric" required class="form-field w-full" data-testid="create-width" />
            <p v-if="sideAlert(extra.width, formErrors.width)" role="alert" class="text-sm text-red-700 dark:text-red-700" data-testid="create-error-width">{{ sideAlert(extra.width, formErrors.width) }}</p>
          </div>
          <div>
            <label for="create-height" class="block text-sm font-bold">{{ t('Animation.Grid.Height') }}<span class="text-red-700 dark:text-red-700" aria-hidden="true"> *</span></label>
            <input id="create-height" v-model.number="extra.height" type="number" inputmode="numeric" required class="form-field w-full" data-testid="create-height" />
            <p v-if="sideAlert(extra.height, formErrors.height)" role="alert" class="text-sm text-red-700 dark:text-red-700" data-testid="create-error-height">{{ sideAlert(extra.height, formErrors.height) }}</p>
          </div>
        </div>
        <!-- Le refus du serveur qui porte sur la grille entière. -->
        <p v-if="formErrors.dimensions" role="alert" class="text-sm text-red-700 dark:text-red-700" data-testid="create-error-dimensions">{{ formErrors.dimensions }}</p>
      </fieldset>
    </template>

    <!-- À droite : l'aperçu vivant, qui se redessine avec les dimensions saisies. -->
    <template #aside="{ extra }">
      <!-- Un champ vidé vaut '' : l'aperçu attend un nombre. -->
      <RewardsGridPreview class="laptop:sticky laptop:top-4" :width="Number(extra.width) || 0" :height="Number(extra.height) || 0" />
    </template>
  </AnimCreateForm>
</template>

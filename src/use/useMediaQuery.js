import { onBeforeUnmount, ref } from 'vue'

/*
  Une requête CSS lue en JavaScript, suivie tant que le composant est monté. Sert quand deux largeurs d'écran demandent deux
  structures différentes, et pas seulement deux habillages (la barre du haut). `fallback` : la valeur quand `matchMedia` n'existe
  pas (jsdom).
*/
export default function useMediaQuery(query, fallback = false) {
  const list = typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia(query) : null
  const matches = ref(list ? list.matches : fallback)
  const update = (event) => { matches.value = event.matches }

  list?.addEventListener?.('change', update)
  onBeforeUnmount(() => list?.removeEventListener?.('change', update))

  return matches
}

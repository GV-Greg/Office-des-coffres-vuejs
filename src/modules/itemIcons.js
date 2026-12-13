// Icônes d'items pour l'export BBCode de la Gestion des stocks. Logique pure, sans dépendance Vue.
//
// L'Office ne stocke, ne copie et ne proxifie AUCUNE image : les icônes sont la propriété de Celsius Online. Le serveur
// ne connaît que la référence de l'icône d'un item (`GET item-icons`) ; le site en tire une URL du CDN public du jeu, qui ne
// sert qu'à écrire un `[img]` dans le BBCode collé ensuite sur le forum, comme un joueur le ferait à la main.
// 🔴 Décision de Greg (13/11/2026) : JAMAIS d'icône chargée dans l'interface (ni tableau, ni aperçu) — le navigateur du joueur
// transmettrait son adresse IP au CDN de Celsius, ce que `/legal/privacy` §6 exclut. Ce module ne construit que du texte.
//
// Référence d'une icône (13/12/2026) : ce qui reste de l'adresse une fois la partie commune retirée. Trois formes : un numéro
// (`1089`), un numéro et sa variante (`1089_2`), un code qui commence par une lettre (`PainDEpice`). Le serveur envoie les
// numéros seuls en entiers dans `icons`, tout le reste en texte dans `icon_refs`.

/** ⚠️ JUMEAU de `ItemIcon::CDN_URL_PATTERN` (backend) ; « %s » = la référence. Si le CDN change d'adresse, les deux se corrigent ensemble. */
export const ITEM_ICON_URL_PATTERN = 'https://lesroyaumes.cdn.oxv.fr/images/items/item%s.png'

/**
 * ⚠️ JUMEAU de `ItemIcon::ICON_REF_REGEX` et `ItemIcon::ICON_REF_MAX` (backend) : un numéro sans zéro en tête, avec variante
 * éventuelle, OU un code qui commence par une lettre (lettres sans accent, chiffres, tiret bas). La même table de cas est
 * jouée des deux côtés (`ItemIconRefTwinTest.php`, `itemIconRefTwin.unit.test.js`).
 */
export const ITEM_ICON_REF_REGEX = /^(?:[1-9][0-9]*(?:_[1-9][0-9]*)?|[A-Za-z][A-Za-z0-9_]*)$/
export const ITEM_ICON_REF_MAX = 40

/** Le serveur refuse plus de 200 noms par requête. */
export const MAX_NAMES_PER_REQUEST = 200

/**
 * Les noms voyagent dans l'URL : un serveur coupe volontiers au-delà de ~8 Ko (Apache : 8 190 octets de ligne de requête).
 * 200 noms accentués pouvaient s'en approcher ; on s'arrête bien avant.
 */
export const MAX_QUERY_CHARS = 6000

const PARAM_OVERHEAD = encodeURIComponent('names[]=').length + 1 // « names%5B%5D= » et le « & »

/** Vrai si la valeur est une référence admise : un texte, de la forme et de la longueur attendues. */
export function isIconRef(ref) {
  return typeof ref === 'string' && ref.length <= ITEM_ICON_REF_MAX && ITEM_ICON_REF_REGEX.test(ref)
}

/**
 * L'URL publique de l'icône d'un item, depuis sa référence : un entier positif (clé `icons`) ou un texte (clé `icon_refs`).
 * 🔴 La référence est REVÉRIFIÉE ici, juste avant d'écrire l'adresse : elle finit dans un `[img]` du BBCode, rien d'autre
 * qu'une forme admise ne doit y entrer, d'où qu'elle vienne. `null` sinon.
 */
export function itemIconUrl(ref) {
  const text = Number.isInteger(ref) && ref > 0 ? String(ref) : ref
  return isIconRef(text) ? ITEM_ICON_URL_PATTERN.replace('%s', () => text) : null
}

/** Les noms distincts, non vides, dans l'ordre de première apparition. */
export function uniqueNames(names) {
  return [...new Set(names.filter((name) => typeof name === 'string' && name.trim() !== ''))]
}

/** Découpe en lots : jamais plus de `maxNames` noms, ni plus de `maxChars` caractères d'URL (un nom seul passe toujours). */
export function batchNames(names, { maxNames = MAX_NAMES_PER_REQUEST, maxChars = MAX_QUERY_CHARS } = {}) {
  const batches = []
  let current = []
  let size = 0
  for (const name of uniqueNames(names)) {
    const cost = encodeURIComponent(name).length + PARAM_OVERHEAD
    if (current.length > 0 && (current.length >= maxNames || size + cost > maxChars)) {
      batches.push(current)
      current = []
      size = 0
    }
    current.push(name)
    size += cost
  }
  if (current.length > 0) batches.push(current)
  return batches
}

const entriesOf = (raw) => (raw && typeof raw === 'object' && !Array.isArray(raw) ? Object.entries(raw) : [])

/**
 * Ne garde de la réponse du serveur que des couples « nom → référence » sûrs : la référence sert à écrire une URL, elle ne
 * passe pas telle quelle. `rawIcons` (clé `icons`) : entiers positifs seulement. `rawRefs` (clé `icon_refs`) : textes de
 * forme admise seulement. Le serveur ne met jamais un nom dans les deux ; si cela arrivait, l'entier de `icons` est gardé.
 */
export function cleanIcons(rawIcons, rawRefs) {
  const out = {}
  for (const [name, id] of entriesOf(rawIcons)) {
    if (Number.isInteger(id) && id > 0) out[name] = id
  }
  for (const [name, ref] of entriesOf(rawRefs)) {
    if (!Object.hasOwn(out, name) && isIconRef(ref)) out[name] = ref
  }
  return out
}

/*
  Le Bilan financier : lecture des « Statistiques financières » d'un jour (bureau du bailli) et de la page du cheptel, en français
  ou en anglais. Logique pure, sans dépendance Vue. 🔴 Tout se lit dans le navigateur : rien de ce module n'envoie quoi que ce soit.

  Forme du collage (fil module-finances, échantillons de Greg) :
  - un en-tête « Statistiques financières / du / <jour> / au / <jour> » (« Financial statistics / From … to … ») ; un collage
    copié depuis le forum peut être entouré de [quote]…[/quote] ;
  - trois sections (Produits, Charges, Variation des comptes financiers), chacune en deux blocs : des lignes de synthèse sans
    numéro (que l'on ignore : elles répètent les comptes, avec des pourcentages), puis les comptes NUMÉROTÉS et la ligne TOTAL ;
  - colonnes séparées par des tabulations (français) ou par plusieurs espaces (anglais) ;
  - puis les « Derniers événements », par rubrique : ils sont montrés et confiés au scribe, JAMAIS envoyés à l'Office (noms de
    personnages tiers).
  Montants en CENTIMES entiers : aucune somme ne passe par un nombre à virgule.
*/
import { realYear } from './gameCalendar'

/** Version du lecteur, gardée avec chaque bilan inscrit (le serveur l'ignore pour comparer deux bilans). */
export const PARSER_VERSION = 1

export const SECTIONS = Object.freeze(['products', 'expenses', 'fluctuations'])

/** Bornes du serveur (FinanceReportDocument) : un intitulé plus long est coupé, jamais refusé. */
export const MAX_LABEL = 60

/** Écart toléré entre la somme d'une section et son total, et pour « produits − charges = variation » (arrondis du jeu). */
export const TOLERANCE_CENTS = 1

const HEADERS = { fr: /^statistiques financi[eè]res$/i, en: /^financial statistics$/i }

const SECTION_TITLES = {
  products: /^(produits|products)$/i,
  expenses: /^(charges|expenses)$/i,
  fluctuations: /^(variation des comptes financiers|fluctuations in financial accounts)$/i,
}
const EVENTS_TITLE = /^(derniers [ée]v[ée]nements|recent events)$/i

const MONTHS = {
  janvier: 1, fevrier: 2, mars: 3, avril: 4, mai: 5, juin: 6, juillet: 7, aout: 8, septembre: 9, octobre: 10, novembre: 11, decembre: 12,
  january: 1, february: 2, march: 3, april: 4, may: 5, june: 6, july: 7, august: 8, september: 9, october: 10, november: 11, december: 12,
}

// Noms des espèces dans la page du cheptel → clés de l'Office (celles du Livre des naissances).
const LIVESTOCK_NAMES = {
  vache: 'cow', cow: 'cow', chevre: 'goat', goat: 'goat', mouton: 'sheep', sheep: 'sheep',
  brebis: 'ewe', ewe: 'ewe', cochon: 'pig', pig: 'pig', ruche: 'bees', beehive: 'bees',
}

const plain = text => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

const lines = text => String(text ?? '')
  .replace(/\[\/?quote[^\]]*\]/gi, '\n')
  .split(/\r?\n/)
  .map(line => line.replace(/[\u00a0\u202f]/g, ' ').trimEnd())

/**
 * Un montant du jeu en centimes, ou null. « 2872,00 », « 39543.99 », « -112,00 », « +960,00 », « 2,872 », « 8,553.5 » : un
 * séparateur suivi d'un ou deux chiffres en fin de nombre est la virgule décimale ; tout autre séparateur groupe les milliers.
 */
export function toCents(raw) {
  const text = String(raw ?? '').replace(/[\s\u00a0\u202f]/g, '')
  const match = /^([+-]?)(\d[\d.,]*)$/.exec(text)
  if (!match) return null
  const [, sign, body] = match
  const decimal = /[.,](\d{1,2})$/.exec(body)
  const whole = (decimal ? body.slice(0, decimal.index) : body).replace(/[.,]/g, '')
  if (!/^\d+$/.test(whole)) return null
  const cents = Number(whole) * 100 + (decimal ? Number(decimal[1].padEnd(2, '0')) : 0)
  return sign === '-' ? -cents : cents
}

/** « Lundi 2 Novembre 1474 » / « Monday 30 November 1474 » → « 2026-11-02 » (année réelle), ou null. */
export function toRealDay(text) {
  const match = /(\d{1,2})\s+([^\s\d]+)\s+(\d{4})\s*$/.exec(plain(String(text ?? '').trim()))
  if (!match) return null
  const month = MONTHS[match[2]]
  const day = Number(match[1])
  if (!month || day < 1 || day > 31) return null
  const year = realYear(Number(match[3]))
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

// Une ligne de compte : « 701<tab>Ventes sur le marché<tab>2872,00 », « 74    Monetary creation    290.81 », « 7 TOTAL 4066,48 ».
function accountLine(line) {
  const parts = line.split(/\t+| {2,}/).map(part => part.trim()).filter(Boolean)
  let number, label, amount
  if (parts.length >= 3 && /^\d+$/.test(parts[0])) {
    number = parts[0]
    label = parts.slice(1, -1).join(' ')
    amount = parts[parts.length - 1]
  } else {
    const single = /^(\d+)\s+(.+?)\s+([+-]?\d[\d.,]*)$/.exec(line.trim())
    if (!single) return null
    ;[, number, label, amount] = single
  }
  const cents = toCents(amount)
  if (cents === null || !label) return null
  return { number, label: label.slice(0, MAX_LABEL).trim(), cents }
}

/**
 * Lit un collage des statistiques financières.
 * @returns {{
 *   status: 'empty'|'not_recognised'|'several_days'|'ok',
 *   lang?: 'fr'|'en', from?: string, to?: string, day?: string, treasury?: number|null,
 *   sections?: Record<string, { accounts: Array<{number: string, label: string, cents: number}>, total: number|null }>,
 *   events?: Array<{ title: string, lines: string[] }>,
 * }}
 */
export function parseFinanceReport(text) {
  const all = lines(text)
  if (!all.some(line => line.trim())) return { status: 'empty' }

  // Les en-têtes : un seul jour par collage (la semaine viendra plus tard).
  const headers = []
  all.forEach((line, i) => {
    const lang = Object.keys(HEADERS).find(key => HEADERS[key].test(line.trim()))
    if (lang) headers.push({ index: i, lang })
  })
  if (!headers.length) return { status: 'not_recognised' }

  const datesAfter = start => all.slice(start + 1, start + 8).map(toRealDay).filter(Boolean)
  const periods = headers.map(header => datesAfter(header.index))
  if (periods.some(dates => dates.length < 2)) return { status: 'not_recognised' }
  const from = periods[0][0]
  const to = periods[periods.length - 1][1]
  if (headers.length > 1 || from !== to) return { status: 'several_days', from, to }

  const { lang } = headers[0]
  const sections = Object.fromEntries(SECTIONS.map(name => [name, { accounts: [], total: null }]))
  const events = []
  let treasury = null
  let current = null
  const lastFilled = all.reduce((last, line, i) => (line.trim() ? i : last), -1)

  all.forEach((line, i) => {
    const trimmed = line.trim()
    const money = /^(tr[ée]sorerie|treasury)\s*:\s*([+-]?[\d\s.,]+)/i.exec(trimmed)
    if (money) {
      treasury = toCents(money[2])
      return
    }
    const section = SECTIONS.find(name => SECTION_TITLES[name].test(trimmed))
    if (section) {
      current = section
      return
    }
    if (EVENTS_TITLE.test(trimmed)) {
      current = 'events'
      return
    }
    if (current === 'events') {
      if (!trimmed) return
      // Une rubrique : une ligne suivie d'une ligne vide, puis d'autre chose (« Impots », « Ventes »…). Ses événements suivent, tels
      // que collés ; « Pas d'événements. » en fin de collage reste une ligne.
      const isTitle = i < lastFilled && (all[i + 1] ?? '').trim() === '' && !/\d{4}-\d{2}-\d{2}/.test(trimmed)
      if (isTitle || !events.length) events.push({ title: isTitle ? trimmed : '', lines: [] })
      if (!isTitle) events[events.length - 1].lines.push(trimmed)
      return
    }
    if (!current || !trimmed) return
    const account = accountLine(trimmed)
    if (!account) return
    // La ligne TOTAL porte le chiffre de la classe (7, 6, 5) : elle clôt la section.
    if (/^total$/i.test(account.label) && account.number.length === 1) {
      sections[current].total = account.cents
      return
    }
    sections[current].accounts.push(account)
  })

  if (SECTIONS.every(name => sections[name].total === null && !sections[name].accounts.length)) return { status: 'not_recognised' }

  return { status: 'ok', lang, from, to, day: from, treasury, sections, events }
}

/** Les sections dont les comptes ne tombent pas sur leur total (ou sans total) : le collage est sans doute coupé. */
export function sectionMismatches(report) {
  return SECTIONS.filter(name => {
    const { accounts, total } = report.sections[name]
    if (total === null) return true
    return Math.abs(accounts.reduce((sum, a) => sum + a.cents, 0) - total) > TOLERANCE_CENTS
  })
}

/** Résultat du jour : produits − charges, en centimes (null s'il manque un total). */
export function dayResult(report) {
  const { products, expenses } = report.sections
  return products.total === null || expenses.total === null ? null : products.total - expenses.total
}

/** Vrai si « produits − charges » ne donne pas la variation des comptes : une alerte, jamais un refus (Greg, 17/12/2026). */
export function resultMismatch(report) {
  const result = dayResult(report)
  const fluctuation = report.sections.fluctuations.total
  return result !== null && fluctuation !== null && Math.abs(result - fluctuation) > TOLERANCE_CENTS
}

/**
 * La page du cheptel : sa première ligne suffit. « Actuellement, le Comté est prêt à fournir : 16 vache, 21 mouton, 17 cochon,
 * 0 ruche. » / « Currently the county can provide 14 cow, 15 sheep, 17 pig, 0 beehive. »
 * @returns {{ status: 'empty'|'not_recognised'|'ok', heads?: Record<string, number> }}
 */
export function parseLivestock(text) {
  const all = lines(text).map(line => line.trim()).filter(Boolean)
  if (!all.length) return { status: 'empty' }
  const first = all.find(line => /pr[eê]t [aà] fournir|can provide/i.test(line))
  if (!first) return { status: 'not_recognised' }

  const heads = {}
  const list = first.replace(/^.*?(?:fournir\s*:|provide)\s*/i, '')
  for (const match of list.matchAll(/(\d+)\s+([^\s,.\d]+)/g)) {
    const key = LIVESTOCK_NAMES[plain(match[2]).replace(/(s|x)$/, '')] ?? LIVESTOCK_NAMES[plain(match[2])]
    if (key) heads[key] = Number(match[1])
  }
  return Object.keys(heads).length ? { status: 'ok', heads } : { status: 'not_recognised' }
}

/** Ce que l'Office reçoit à l'inscription : l'analyse seule, jamais le texte collé ni les événements. */
export function toRegisterReport(report, livestock) {
  return {
    lang: report.lang,
    sections: Object.fromEntries(SECTIONS.map(name => [name, {
      accounts: report.sections[name].accounts.map(({ number, label, cents }) => ({ number, label, cents })),
      total: report.sections[name].total,
    }])),
    treasury: report.treasury,
    livestock: livestock ?? null,
    parser: PARSER_VERSION,
  }
}

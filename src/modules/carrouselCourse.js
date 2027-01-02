/*
  La course : le seul fichier propre à ce type (le cadre est dans `carrouselOptions.js`). Il décrit les réglages et, pour chaque
  valeur, le code de la phrase du règlement en clair ; les textes sont dans le fichier de langue du Carrousel, sous la course.
  ⚠️ Ce que deux concurrents arrivés au même tour deviennent, et ce qui suit un nombre de tours, ne sont pas encore décidés : les
  phrases décrivent le réglage sans trancher ces cas.
*/
import { isWholeNumber, errorOf } from './carrouselOptions.js'

const settings = {
  length: { kind: 'number', min: 5, max: 500 },
  finish: { kind: 'choice', options: ['', 'lastSquare', 'turns'] },
  turns: { kind: 'number', min: 1, max: 200, under: 'finish', when: v => v.finish === 'turns' },
  die: { kind: 'number', min: 2, max: 100 },
  arrival: { kind: 'choice', options: ['', 'overshoot', 'exact'] },
  overshoot: { kind: 'choice', options: ['', 'stay', 'bounce'], under: 'arrival', when: v => v.arrival === 'exact' },
  tiebreak: { kind: 'select', options: ['', 'shared', 'registration', 'die'] },
  count: { kind: 'range', min: 2, max: 200 },
  condition: { kind: 'text', max: 500 },
  colours: { kind: 'choice', options: ['', 'none', 'optional', 'required'] },
  resolution: { kind: 'choice', options: ['', 'oneByOne', 'allFirst'] },
  turnOrder: {
    kind: 'select',
    options: ['', 'registration', 'leading', 'trailing', 'drawn'],
    disabled: v => (v.resolution === 'allFirst' ? 'NoTurnOrder' : null),
  },
  tie: {
    kind: 'choice',
    options: ['', 'registration', 'die'],
    // Le numéro d'inscription et le tirage ne laissent jamais deux concurrents à égalité.
    disabled: v => {
      if (v.resolution === 'allFirst') return 'NoTurnOrder'
      return ['registration', 'drawn'].includes(v.turnOrder) ? 'NeverTied' : null
    },
  },
}

const cap = value => value.charAt(0).toUpperCase() + value.slice(1)

/** [{ setting, code, params, n }] : une phrase par réglage qui en a une, dans l'ordre de lecture. */
function sentences(v) {
  const list = []
  const add = (setting, code, params = {}, n) => list.push({ setting, code, params, n })
  const number = (setting, code) => {
    const { min, max } = settings[setting]
    if (isWholeNumber(v[setting], min, max)) add(setting, code, { n: Number(v[setting]) }, Number(v[setting]))
    else add(setting, `${code}Missing`)
  }

  number('length', 'Length')
  number('die', 'Die')
  // Une liste restée vide n'écrit aucune phrase : elle figure sous « À compléter ».
  if (v.finish === 'turns') number('turns', 'Turns')
  else if (v.finish) add('finish', 'LastSquare')
  if (v.arrival === 'overshoot') add('arrival', 'Overshoot')
  else if (v.arrival === 'exact' && v.overshoot) add('arrival', `Exact${cap(v.overshoot)}`)

  if (v.resolution) add('resolution', cap(v.resolution))
  if (v.resolution !== 'allFirst') {
    if (v.turnOrder) add('turnOrder', `Order${cap(v.turnOrder)}`)
    if (v.tie && !settings.tie.disabled(v)) add('tie', `Tie${cap(v.tie)}`)
  }

  const { min, max } = v.count
  if (errorOf(settings.count, v.count)) add('count', 'CountMissing')
  else if (min !== '' && max !== '') add('count', 'CountRange', { min: Number(min), max: Number(max) })
  else if (max !== '') add('count', 'CountMax', { max: Number(max) })
  else if (min !== '') add('count', 'CountMin', { min: Number(min) })
  else add('count', 'CountOpen')

  if (v.condition.trim()) add('condition', 'Condition', { text: v.condition.trim() })
  if (v.colours) add('colours', `Colours${cap(v.colours)}`)
  add('tiebreak', v.tiebreak ? `Tiebreak${cap(v.tiebreak)}` : 'TiebreakOpen')
  return list
}

export default {
  type: 'course',
  models: [{
    name: null,
    values: {
      length: 30,
      finish: '',
      turns: 10,
      die: 6,
      arrival: '',
      overshoot: '',
      tiebreak: '',
      count: { min: '', max: '' },
      condition: '',
      colours: '',
      resolution: '',
      turnOrder: '',
      tie: '',
    },
  }],
  essential: ['length', 'finish', 'die', 'arrival', 'tiebreak'],
  themes: [
    { key: 'entrants', settings: ['count', 'condition', 'colours'] },
    { key: 'order', settings: ['resolution', 'turnOrder', 'tie'] },
  ],
  // Aucune liste n'a de choix par défaut : toutes sont à choisir avant le lancement.
  requiredAtLaunch: ['finish', 'arrival', 'overshoot', 'tiebreak', 'colours', 'resolution', 'turnOrder', 'tie'],
  settings,
  sentences,
}

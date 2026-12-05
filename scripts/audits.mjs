// Lit le rapport de `npm audit --json` et décide. Bloque : tout avis « high » ou « critical », et tout avis SANS
// gravité indiquée. Une exception (identifiant, motif, date d'expiration) écarte un avis jusqu'à cette date
// comprise ; une exception expirée fait échouer.
// Fermé en cas de doute : rapport illisible ou exception mal formée = échec, jamais « rien à signaler ».
//
// Usage : node scripts/audits.mjs --exceptions=F --npm=F [--aujourdhui=AAAA-MM-JJ] [--rapport=F]
// Sortie : 0 rien de bloquant ; 1 avis bloquant ou exception expirée ; 2 entrée illisible.
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'

const GRAVITES_ADMISES = ['info', 'low', 'moderate']
const PREAVIS_JOURS = 7

class EntreeIllisible extends Error {}

function lireJson(fichier) {
  try {
    return JSON.parse(readFileSync(fichier, 'utf-8'))
  } catch {
    throw new EntreeIllisible(`rapport absent ou illisible : ${fichier}`)
  }
}

export function avisNpm(rapport) {
  if (rapport?.auditReportVersion !== 2 || typeof rapport.vulnerabilities !== 'object') {
    throw new EntreeIllisible('rapport de npm audit illisible ou en erreur')
  }
  // Chaque avis est porté par le paquet fautif ; les paquets qui en dépendent ne font que le nommer.
  const avis = new Map()
  for (const vulnerabilite of Object.values(rapport.vulnerabilities)) {
    for (const source of vulnerabilite.via ?? []) {
      if (typeof source !== 'object') continue
      const identifiant = String(source.url ?? '').split('/').pop() || `npm-${source.source ?? '?'}`
      avis.set(`${identifiant} ${source.name}`, {
        paquet: source.name ?? '?',
        identifiant,
        gravite: source.severity ?? null,
        titre: source.title ?? '',
        lien: source.url ?? '',
      })
    }
  }
  if (Object.keys(rapport.vulnerabilities).length > 0 && avis.size === 0) {
    throw new EntreeIllisible('npm audit signale des vulnérabilités sans aucun avis lisible')
  }
  return [...avis.values()]
}

const dateValide = (date) => /^\d{4}-\d{2}-\d{2}$/.test(date ?? '')
  && !Number.isNaN(Date.parse(`${date}T00:00:00Z`))
  && new Date(`${date}T00:00:00Z`).toISOString().startsWith(date)

export function verifierExceptions(liste) {
  if (!Array.isArray(liste)) throw new EntreeIllisible('la liste d\'exceptions doit être un tableau')
  for (const exception of liste) {
    if (!exception?.id || !exception.motif || !dateValide(exception.expiration)) {
      throw new EntreeIllisible('exception incomplète : « id », « motif » et « expiration » (AAAA-MM-JJ) sont obligatoires')
    }
  }
  return liste
}

export function decider(avis, exceptions, aujourdhui) {
  const bilan = { bloquants: [], admis: [], exceptes: [], expirees: [], bientot: [] }
  const valides = new Set()
  for (const exception of exceptions) {
    if (exception.expiration < aujourdhui) {
      bilan.expirees.push(exception)
      continue
    }
    valides.add(exception.id.toLowerCase())
    const jours = Math.round((Date.parse(exception.expiration) - Date.parse(aujourdhui)) / 86400000)
    if (jours <= PREAVIS_JOURS) bilan.bientot.push({ ...exception, jours })
  }
  for (const un of avis) {
    if (valides.has(un.identifiant.toLowerCase())) bilan.exceptes.push(un)
    else if (GRAVITES_ADMISES.includes(String(un.gravite).toLowerCase())) bilan.admis.push(un)
    else bilan.bloquants.push(un)
  }
  return bilan
}

const uneLigne = (texte) => texte.replace(/\s+/g, ' ').trim()
const decrire = (un) => uneLigne(`${un.paquet} [${un.gravite || 'gravité non indiquée'}] ${un.identifiant} — ${un.titre} ${un.lien}`)

export function executer(options) {
  try {
    if (!options.exceptions || !options.npm) throw new EntreeIllisible('usage : --exceptions=F --npm=F')
    const avis = avisNpm(lireJson(options.npm))
    const bilan = decider(avis, verifierExceptions(lireJson(options.exceptions)), options.aujourdhui ?? new Date().toISOString().slice(0, 10))
    const lignes = [
      ...bilan.bloquants.map((un) => ['error', `Avis bloquant : ${decrire(un)}`]),
      ...bilan.expirees.map((une) => ['error', uneLigne(`Exception expirée le ${une.expiration} : ${une.id} (${une.motif})`)]),
      ...bilan.bientot.map((une) => ['warning', uneLigne(`Exception qui expire dans ${une.jours} jour(s), le ${une.expiration} : ${une.id} (${une.motif})`)]),
      ...bilan.admis.map((un) => ['notice', `Avis non bloquant : ${decrire(un)}`]),
      ...bilan.exceptes.map((un) => ['notice', `Avis sous exception : ${decrire(un)}`]),
    ]
    const resume = `Audits : ${avis.length} avis, ${bilan.bloquants.length} bloquant(s), ${bilan.admis.length} non bloquant(s), `
      + `${bilan.exceptes.length} sous exception, ${bilan.expirees.length} exception(s) expirée(s), ${bilan.bientot.length} bientôt expirée(s).`
    return { code: bilan.bloquants.length || bilan.expirees.length ? 1 : 0, lignes, resume, bilan }
  } catch (erreur) {
    if (!(erreur instanceof EntreeIllisible)) throw erreur
    return { code: 2, lignes: [['error', `Audits non vérifiés : ${erreur.message}`]], resume: 'Audits non vérifiés.', bilan: null }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const texte = { type: 'string' }
  const { values } = parseArgs({ options: { exceptions: texte, npm: texte, aujourdhui: texte, rapport: texte } })
  const { code, lignes, resume, bilan } = executer(values)
  for (const [niveau, ligne] of lignes) console.log(`::${niveau}::${ligne}`)
  console.log(resume)
  if (process.env.GITHUB_STEP_SUMMARY) {
    const detail = lignes.filter(([niveau]) => niveau !== 'notice').map(([, ligne]) => `- ${ligne}`)
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### ${resume}\n\n${detail.join('\n')}\n`)
  }
  if (values.rapport && bilan) writeFileSync(values.rapport, `${JSON.stringify(bilan, null, 2)}\n`)
  process.exitCode = code
}

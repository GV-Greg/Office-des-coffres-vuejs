/*
  Une horloge qui ne recule jamais. `trigger()` de @vue/test-utils date chaque clic avec `Date.now()`, et Vue ignore un événement plus vieux que
  son écouteur : quand l'horloge de la machine recule (WSL, machine virtuelle remise à l'heure), les clics des tests sont perdus sans un mot et
  un test juste échoue au hasard (constaté le 16/12/2026). Un vrai clic du navigateur n'est pas daté ainsi : le site n'est pas concerné.
*/
export function steadyClock(source) {
  let latest = -Infinity
  return function steadyNow() {
    latest = Math.max(latest, source())
    return latest
  }
}

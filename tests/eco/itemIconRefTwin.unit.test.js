import { describe, it, expect } from 'vitest'
import { ITEM_ICON_URL_PATTERN, ITEM_ICON_REF_MAX, isIconRef, itemIconUrl } from '../../src/modules/itemIcons'

/*
  ⚠️ JUMEAU de `tests/Feature/ItemIcons/ItemIconRefTwinTest.php` (backend). La forme d'une référence d'icône est écrite deux
  fois (`ItemIcon::ICON_REF_REGEX` en PHP, `ITEM_ICON_REF_REGEX` ici) : les deux tests jouent LA MÊME table de cas.
  Un cas ajouté ou retiré d'un côté se reporte de l'autre, à l'identique et dans le même ordre.
*/
const ACCEPTED = [
  '1', '50', '1089', '1089_2', '10_20', 'PainDEpice', 'Pain_2b', 'a', 'A1_b_',
  'A' + 'b'.repeat(39), '1' + '0'.repeat(39),
]

const REFUSED = [
  '', '0', '089', '007', '1089_', '1089_0', '1089_02', '1089_2_3', '_2', '_abc', '12ab',
  'Pain DEpice', 'Pain-DEpice', 'Pain.DEpice', 'Pâin', 'Pain/DEpice', '../x', ' 1089', '1089 ', '1089\n',
  '1089_2][/img]', '50.png?x=1',
  'A' + 'b'.repeat(40), '1' + '0'.repeat(40),
]

describe('jumeau PHP/JS — la forme d\'une référence d\'icône', () => {
  it('le motif d\'adresse et la longueur sont ceux du backend', () => {
    expect(ITEM_ICON_URL_PATTERN).toBe('https://lesroyaumes.cdn.oxv.fr/images/items/item%s.png')
    expect(ITEM_ICON_REF_MAX).toBe(40)
  })

  it.each(ACCEPTED)('admet %j et en écrit l\'adresse entière', (ref) => {
    expect(isIconRef(ref)).toBe(true)
    expect(itemIconUrl(ref)).toBe(`https://lesroyaumes.cdn.oxv.fr/images/items/item${ref}.png`)
  })

  it.each(REFUSED)('refuse %j : aucune adresse n\'est écrite', (ref) => {
    expect(isIconRef(ref)).toBe(false)
    expect(itemIconUrl(ref)).toBeNull()
  })
})

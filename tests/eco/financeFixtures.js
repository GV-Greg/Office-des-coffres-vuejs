/*
  Collages INVENTÉS pour les tests du Bilan financier (décision de Greg, 17/12/2026 : jamais ses collages, même anonymisés). Ils
  reprennent seulement la FORME de l'écran du jeu : en-tête et dates, lignes de synthèse sans numéro (ignorées), comptes numérotés,
  ligne TOTAL de la classe, trésorerie, « Derniers événements » par rubrique. Montants et événements sont fictifs.
  Jour : mardi 3 mars 1474 (2026-03-03). Produits 1 250,00 − charges 1 100,50 = variation 149,50.
*/
export const DAY_FR = `Statistiques financières
du
Mardi 3 Mars 1474
au
Mardi 3 Mars 1474

Trésorerie : 12 345,67 écus

Produits
Ventes\t1 000,00\t80 %
Subventions\t250,00\t20 %
701\tVentes au marché\t1 000,00
74\tSubventions reçues\t250,00
7\tTOTAL\t1 250,00

Charges
Achats\t900,00\t82 %
601\tAchats de grain\t900,00
641\tSalaires\t200,50
6\tTOTAL\t1 100,50

Variation des comptes financiers
53\tCaisse\t-350,50
512\tBanque provinciale\t+500,00
5\tTOTAL\t149,50

Derniers événements
Impôts

2026-03-03 10:00 Le village de Bourg-Fictif a versé 50 écus.
Ventes

2026-03-03 11:00 Un marchand imaginaire a vendu trois sacs.`

export const DAY_EN = `Financial statistics
From
Tuesday 3 March 1474
to
Tuesday 3 March 1474
Treasury : 12,345.67 pounds
Products
701    Market sales    1,000.00
74    Grants received    250.00
7    TOTAL    1,250.00
Expenses
601    Grain purchases    900.00
641    Wages    200.50
6    TOTAL    1,100.50
Fluctuations in financial accounts
53    Cash box    -350.50
512    Provincial bank    500.00
5    TOTAL    149.50
Recent events
No events.`

/** Deux jours dans un même collage : refusé, un seul jour à la fois. */
export const WEEK_FR = DAY_FR.replace('au\nMardi 3 Mars 1474', 'au\nJeudi 5 Mars 1474')

/** Une section coupée : les comptes des charges ne tombent plus sur leur total. */
export const CUT_FR = DAY_FR.replace('641\tSalaires\t200,50\n', '')

/** Produits moins charges ne donnent pas la variation (une simple alerte). */
export const SHIFTED_FR = DAY_FR
  .replace('53\tCaisse\t-350,50', '53\tCaisse\t-340,50')
  .replace('5\tTOTAL\t149,50', '5\tTOTAL\t159,50')

export const LIVESTOCK_FR = 'Actuellement, le Comté est prêt à fournir : 4 vaches, 0 mouton, 2 cochons, 1 ruche.\nAutre ligne ignorée'
export const LIVESTOCK_EN = 'Currently the county can provide 3 cow, 5 sheep, 0 pig, 2 beehive.'

/** La veille inscrite (2026-03-02), telle que le registre la sert : un compte en moins, un compte en plus. */
export const PREVIOUS = {
  day: '2026-03-02',
  report: {
    lang: 'fr',
    sections: {
      products: { accounts: [{ number: '701', label: 'Ventes au marché', cents: 80000 }, { number: '708', label: 'Péages', cents: 5000 }], total: 85000 },
      expenses: { accounts: [{ number: '601', label: 'Achats de grain', cents: 90000 }], total: 90000 },
      fluctuations: { accounts: [{ number: '53', label: 'Caisse', cents: -5000 }], total: -5000 },
    },
    treasury: 1200000,
    livestock: null,
  },
}

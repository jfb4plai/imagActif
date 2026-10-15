import { messageErreur } from './messages.js'

// Erreurs qui rendraient échouer toutes les images suivantes : le lot s'arrête.
export const CODES_ARRET = [
  'quota_user', 'quota_global', 'trial_over', 'no_credits', 'invalid_key', 'key_unreadable',
  'terms', 'email_unconfirmed', 'busy', 'rate_limited', 'source_indisponible', 'invalid_parent',
]

// Exécute les lignes demandées l'une après l'autre (une seule génération « en cours » est permise par utilisateur).
// L'API est injectée pour pouvoir tester sans réseau. Les échecs isolés n'arrêtent pas le lot.
// memeDecor : la première image terminée (ou referenceInitiale, déjà faite) sert de référence aux suivantes.
export async function executerLot({ lignes, indices, construire, generer, attendre, arret, onEtat, memeDecor = false, referenceInitiale = null }) {
  let stop = false
  let codeArret = null
  let reference = memeDecor ? referenceInitiale : null
  for (const i of indices) {
    if (stop || arret()) { onEtat(i, { statut: 'non_lancee' }); continue }
    onEtat(i, { statut: 'cours' })
    try {
      const gabarit = construire(lignes[i])
      const { id } = await (reference ? generer(gabarit, reference) : generer(gabarit))
      const resultat = await attendre(id)
      if (!resultat) { onEtat(i, { statut: 'non_lancee' }); stop = true; continue } // page quittée
      if (memeDecor && !reference) reference = resultat.gen.id
      onEtat(i, { statut: 'fini', url: resultat.url, genId: resultat.gen.id })
    } catch (e) {
      if (CODES_ARRET.includes(e.code)) {
        stop = true
        codeArret = e.code
        onEtat(i, { statut: 'non_lancee', message: messageErreur(e.code, e.message) })
      } else if (e.code === 'timeout') {
        // L'image peut encore aboutir et occuper le serveur (une seule génération en cours à la fois) : on ne la relance pas
        // (double débit) et on n'enchaîne pas, la suivante serait refusée.
        stop = true
        codeArret = 'timeout'
        onEtat(i, { statut: 'a_verifier', message: messageErreur(e.code, e.message) })
      } else {
        onEtat(i, { statut: 'echec', message: messageErreur(e.code, e.message) })
        // Sans image de référence, les suivantes n'auraient pas le même décor : on s'arrête plutôt que d'en créer d'incohérentes.
        if (memeDecor && !reference) { stop = true; codeArret = 'reference_echouee' }
      }
    }
  }
  return { codeArret }
}

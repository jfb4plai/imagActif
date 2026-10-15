# Série « même décor » Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dans une série, une case facultative « Garder le même décor » fait de la première image réussie la référence (`input_image` BFL) des suivantes, pour garder fond, lumière et style identiques.

**Architecture:** `POST /api/generate` accepte un `referenceId` optionnel : le serveur contrôle la référence comme la retouche, appelle `bfl.edit` avec un lien signé de 300 s et un prompt court (sujet de la ligne + consigne de conservation), puis enregistre le JSON de la ligne. Le client choisit la référence (1re ligne terminée), limite les colonnes et arrête le lot si la base échoue.

**Tech Stack:** React 18, Vite 5, Vitest (`renderToStaticMarkup` pour les composants), fonctions Vercel `api/*.js`, JavaScript.

**Spec:** `docs/superpowers/specs/2026-10-13-serie-meme-decor-design.md` (autorité) ; contexte : `docs/superpowers/specs/2026-10-13-mode-serie-design.md`.

## Global Constraints

- Branche `main` ; **aucun `git push` sans l'accord de JF** (chaque push redéploie sur Vercel) ; `npx vitest run` et `npx vite build` doivent passer avant tout push. Commandes depuis `C:\Users\jfbeg\OneDrive\claude-workspace\ImagActif`.
- Aucune migration SQL (colonnes existantes : `parent_id`, `edit_instruction`, `prompt_text`, `json`).
- La case « même décor » est décochée par défaut. Elle n'altère pas le comportement sans `referenceId`.
- Chaque image du lot compte dans le quota, référence comprise ; une génération « en cours » à la fois ; plafond 12 images ; cellule 500 caractères.
- Guidage PLAI de chaque champ : label précis, aide sous le champ sur la portée, exemples FWB. Police min 16 px (classes `plai-*`). Aucun tiret cadratin dans les textes visibles.
- Aucune donnée d'élève envoyée à BFL ; l'image de référence est renvoyée à BFL par lien signé de 300 s (à dire dans les textes).
- **`TERMS_VERSION` ne change qu'avec l'accord explicite de JF** (redemande l'acceptation à tous les comptes).
- Aucune référence scientifique ajoutée (pas de vérification RISS nécessaire).
- Commits en français, terminés par `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
- Essai réel BFL (dépense de crédit) : seulement avec l'accord de JF.

## Review Focus

- Référence d'un autre utilisateur, non terminée, supprimée (sans `image_path`) ou UUID invalide : refus sans débit de quota ni appel BFL (tests Task 2).
- Échec de la première image : le lot s'arrête au lieu de créer des images sans référence ; la relance recrée la base puis les suivantes (tests Task 3).
- Relance après un premier lot : la référence déjà faite est réutilisée, jamais recréée (tests Task 3 et 4).
- Cocher la case avec des colonnes incompatibles déjà choisies : colonnes retirées avec un message, aucune cellule incompatible n'est envoyée (tests Task 4).
- Sujet ou détails se terminant par un point : le prompt ne contient pas « .. » (test Task 1).

---

## File Structure

- Create `src/lib/promptReference.js` (+ `.test.js`) : prompt d'une image « même décor ».
- Modify `api/_lib/handlers/generate.js` (+ `generate.test.js`) : `referenceId`.
- Modify `src/lib/api.js` : paramètre `referenceId`.
- Modify `src/lib/messages.js` : message `reference_echouee`.
- Modify `src/lib/lot.js` (+ `lot.test.js`) : référence et arrêt si la base échoue.
- Modify `src/lib/serie.js` (+ `serie.test.js`) : `memeDecor`, colonnes compatibles, référence de la série.
- Modify `src/components/SerieForm.jsx` (+ `.test.jsx`) : case, aides, colonnes.
- Modify `src/pages/Creer.jsx` : passage de `referenceId`.
- Modify `public/modes-emploi/imagactif.html`, `src/lib/terms.js` (avec accord), `../docs/imagactif-registre-rgpd.md`.

---

### Task 1: Prompt d'une image « même décor »

**Files:**
- Create: `src/lib/promptReference.js`
- Test: `src/lib/promptReference.test.js`

**Interfaces:**
- Produces: `composePromptReference(gabarit, suffixe: string) : string` (utilisé par Task 2 ; `suffixe` = `SUFFIXE_RETOUCHE` de `api/_lib/handlers/retoucher.js`).

- [ ] **Step 1: Écrire les tests (qui échouent)**

`src/lib/promptReference.test.js` :

```js
import { describe, it, expect } from 'vitest'
import { composePromptReference } from './promptReference.js'
import { gabaritVide } from './gabarit.js'

const gab = (description, details = '') => {
  const g = gabaritVide()
  g.sujet = { description, details }
  return g
}

describe('composePromptReference', () => {
  it('demande de garder composition, fond, style et lumière et de ne changer que le sujet', () => {
    const p = composePromptReference(gab('Une trousse ouverte sur un bureau'), 'SUFFIXE.')
    expect(p).toBe(
      'Garde exactement la même composition, le même cadrage, le même fond, le même style et la même lumière. '
      + 'Remplace uniquement le sujet par : Une trousse ouverte sur un bureau. SUFFIXE.',
    )
  })
  it('ajoute les détails du sujet quand ils existent', () => {
    expect(composePromptReference(gab('Un compas', 'pointe en métal'), 'S.')).toContain('Remplace uniquement le sujet par : Un compas. Détails : pointe en métal. S.')
  })
  it('n\'ajoute rien quand les détails sont vides', () => {
    expect(composePromptReference(gab('Un compas', '  '), 'S.')).not.toContain('Détails')
  })
  it('ne double pas la ponctuation finale du sujet ni des détails', () => {
    const p = composePromptReference(gab('Un chat roux.', 'sur un banc !'), 'S.')
    expect(p).not.toContain('..')
    expect(p).not.toContain('!.')
    expect(p).toContain('par : Un chat roux. Détails : sur un banc. S.')
  })
})
```

- [ ] **Step 2: Lancer, vérifier l'échec**

Run: `npx vitest run src/lib/promptReference.test.js`
Expected: FAIL (module introuvable).

- [ ] **Step 3: Implémenter `src/lib/promptReference.js`**

```js
// Prompt d'une image créée à partir d'une image de référence (série « même décor »).
// Formulation validée par l'essai réel du 2026-10-13 : on garde le décor, on remplace seulement le sujet.
const sansPoint = (s) => String(s ?? '').trim().replace(/[.!?…]+$/, '')

export function composePromptReference(g, suffixe) {
  const sujet = sansPoint(g.sujet.description)
  const details = sansPoint(g.sujet.details)
  return 'Garde exactement la même composition, le même cadrage, le même fond, le même style et la même lumière. '
    + `Remplace uniquement le sujet par : ${sujet}${details ? `. Détails : ${details}` : ''}. ${suffixe}`
}
```

- [ ] **Step 4: Lancer, vérifier le succès**

Run: `npx vitest run src/lib/promptReference.test.js`
Expected: PASS (4 tests).

- [ ] **Step 5: Commit**

```bash
git add src/lib/promptReference.js src/lib/promptReference.test.js
git commit -m "feat(meme-decor): prompt d'une image créée depuis une référence

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

---

### Task 2: Serveur : `referenceId` sur `/api/generate`

**Files:**
- Modify: `api/_lib/handlers/generate.js`
- Modify: `src/lib/api.js:23`
- Test: `api/_lib/handlers/generate.test.js`

**Interfaces:**
- Consumes: `composePromptReference` (Task 1) ; `SUFFIXE_RETOUCHE` exporté par `./retoucher.js` ; `repo.getGeneration(id, userId)`, `repo.signedUrl(path, seconds)`, `bfl.edit({ apiKey, prompt, inputImageUrl })` ; helpers de test `fakeRepo`, `fakeBfl`, `ID`, `NOW`.
- Produces: corps de requête `{ gabarit, parentId?, referenceId? }` ; `api.generer(gabarit, parentId, referenceId)` (utilisé par Task 4).

- [ ] **Step 1: Écrire les tests (qui échouent)**

Dans `api/_lib/handlers/generate.test.js`, ajouter après l'import de `TERMS_VERSION` :

```js
import { SUFFIXE_RETOUCHE } from './retoucher.js'

const REF = '22222222-2222-4222-8222-222222222222'
const refGen = (over = {}) => ({ id: REF, user_id: 'u1', status: 'done', image_path: `u1/${REF}.png`, ...over })
const repoAvecRef = (over = {}) => fakeRepo({ getGeneration: vi.fn(async () => refGen(over)) })
```

et ce bloc à la fin du fichier :

```js
describe('POST /api/generate : image de référence (même décor)', () => {
  const corps = (extra = {}) => ({ gabarit: gabarit(), referenceId: REF, ...extra })

  it('crée l\'image par bfl.edit avec un lien signé de 300 s et le prompt « même décor »', async () => {
    const d = deps({ repo: repoAvecRef() })
    const res = makeRes()
    await createGenerateHandler(d)(req(corps()), res)
    expect(res.code).toBe(202)
    expect(d.repo.signedUrl).toHaveBeenCalledWith(`u1/${REF}.png`, 300)
    expect(d.bfl.submit).not.toHaveBeenCalled()
    const ligne = d.repo.insertGeneration.mock.calls[0][0]
    expect(ligne.prompt_text).toMatch(/^Garde exactement la même composition/)
    expect(ligne.prompt_text).toContain('Remplace uniquement le sujet par : Un chat roux.')
    expect(ligne.prompt_text.endsWith(SUFFIXE_RETOUCHE)).toBe(true)
    expect(d.bfl.edit).toHaveBeenCalledWith({ apiKey: 'cle-jf', prompt: ligne.prompt_text, inputImageUrl: 'https://signed.example/x' })
    expect(d.repo.insertJob).toHaveBeenCalledWith(ID, 'https://api.eu.bfl.ai/v1/get_result?id=b2')
  })

  it('enregistre le JSON de la ligne (son propre sujet), le lien parent et aucune consigne de retouche', async () => {
    const d = deps({ repo: repoAvecRef() })
    await createGenerateHandler(d)(req(corps()), makeRes())
    const ligne = d.repo.insertGeneration.mock.calls[0][0]
    expect(ligne.parent_id).toBe(REF)
    expect(ligne.json.sujet.description).toBe('Un chat roux')
    expect(ligne.edit_instruction).toBeUndefined()
    expect(ligne).toMatchObject({ key_mode: 'trial', quota_day: '2026-10-08' })
  })

  it('réserve le quota comme une création normale', async () => {
    const d = deps({ repo: repoAvecRef() })
    await createGenerateHandler(d)(req(corps()), makeRes())
    expect(d.repo.reserveQuota).toHaveBeenCalledWith('u1', '2026-10-08', 10, 100)
  })

  it('refuse sans débit ni appel BFL : UUID invalide, référence inconnue ou d\'un autre utilisateur', async () => {
    for (const [referenceId, repo] of [['pas-un-uuid', repoAvecRef()], [REF, fakeRepo()]]) {
      const d = deps({ repo })
      const res = makeRes()
      await createGenerateHandler(d)(req(corps({ referenceId })), res)
      expect(res.code).toBe(400)
      expect(res.body.code).toBe('invalid_parent')
      expect(d.repo.reserveQuota).not.toHaveBeenCalled()
      expect(d.bfl.edit).not.toHaveBeenCalled()
      expect(d.bfl.submit).not.toHaveBeenCalled()
    }
  })

  it('refuse sans débit une référence non terminée, supprimée ou sans image', async () => {
    for (const over of [{ status: 'pending' }, { status: 'failed' }, { image_path: null }]) {
      const d = deps({ repo: repoAvecRef(over) })
      const res = makeRes()
      await createGenerateHandler(d)(req(corps()), res)
      expect(res.code).toBe(400)
      expect(res.body.code).toBe('source_indisponible')
      expect(d.repo.reserveQuota).not.toHaveBeenCalled()
      expect(d.bfl.edit).not.toHaveBeenCalled()
    }
  })

  it('échec BFL : génération marquée échouée et quota remboursé', async () => {
    const bfl = fakeBfl({ edit: vi.fn(async () => { throw new ProviderError('provider_error', 'x', 500) }) })
    const d = deps({ repo: repoAvecRef(), bfl })
    const res = makeRes()
    await createGenerateHandler(d)(req(corps()), res)
    expect(res.code).toBe(502)
    expect(d.repo.markFailed).toHaveBeenCalledWith(ID, 'failed')
    expect(d.repo.refundQuota).toHaveBeenCalledWith('u1', '2026-10-08')
  })

  it('lien signé impossible : génération marquée échouée et quota remboursé', async () => {
    const repo = fakeRepo({ getGeneration: vi.fn(async () => refGen()), signedUrl: vi.fn(async () => { throw new Error('storage') }) })
    const d = deps({ repo })
    await expect(createGenerateHandler(d)(req(corps()), makeRes())).rejects.toThrow('storage')
    expect(repo.markFailed).toHaveBeenCalledWith(ID, 'failed')
    expect(repo.refundQuota).toHaveBeenCalledWith('u1', '2026-10-08')
  })

  it('sans referenceId, la création reste un appel submit classique', async () => {
    const d = deps({ repo: repoAvecRef() })
    await createGenerateHandler(d)(req(), makeRes())
    expect(d.bfl.submit).toHaveBeenCalled()
    expect(d.bfl.edit).not.toHaveBeenCalled()
    expect(d.repo.signedUrl).not.toHaveBeenCalled()
  })
})
```

- [ ] **Step 2: Lancer, vérifier l'échec**

Run: `npx vitest run api/_lib/handlers/generate.test.js`
Expected: FAIL sur les 6 premiers tests du nouveau bloc (le dernier passe déjà).

- [ ] **Step 3: Implémenter dans `api/_lib/handlers/generate.js`**

Ajouter aux imports :

```js
import { composePromptReference } from '../../../src/lib/promptReference.js'
import { SUFFIXE_RETOUCHE } from './retoucher.js'
```

Ajouter sous `const STATUTS = ...` :

```js
const LIEN_SECONDES = 300
```

Juste après le bloc `let parentId = null ... }` (avant `const maintenant = now()`), ajouter :

```js
    // Série « même décor » : l'image de référence doit être une image terminée de l'utilisateur. Contrôlé avant tout débit.
    let reference = null
    if (req.body?.referenceId) {
      const idRef = String(req.body.referenceId)
      if (!UUID_RE.test(idRef)) return echec(res, 400, 'invalid_parent')
      const source = await repo.getGeneration(idRef, user.id)
      if (!source) return echec(res, 400, 'invalid_parent')
      if (source.status !== 'done' || !source.image_path) return echec(res, 400, 'source_indisponible')
      reference = source
    }
```

Remplacer `const promptText = composePrompt(gabarit)` par :

```js
    const promptText = reference ? composePromptReference(gabarit, SUFFIXE_RETOUCHE) : composePrompt(gabarit)
```

Remplacer `parent_id: parentId,` (dans `insertGeneration`) par :

```js
parent_id: reference ? reference.id : parentId,
```

Remplacer la ligne `const { pollingUrl } = await bfl.submit({ apiKey, prompt: promptText, width, height, seed })` par :

```js
      // Avec une référence, la taille de l'image suit la référence et aucune graine n'est envoyée (comme la retouche).
      const { pollingUrl } = reference
        ? await bfl.edit({ apiKey, prompt: promptText, inputImageUrl: await repo.signedUrl(reference.image_path, LIEN_SECONDES) })
        : await bfl.submit({ apiKey, prompt: promptText, width, height, seed })
```

Dans `src/lib/api.js`, remplacer la ligne 23 par :

```js
  generer: (gabarit, parentId, referenceId) => appeler('/api/generate', { method: 'POST', body: { gabarit, parentId, referenceId } }),
```

- [ ] **Step 4: Lancer, vérifier le succès**

Run: `npx vitest run api/_lib/handlers`
Expected: PASS (tous les handlers, dont les 7 nouveaux tests).

- [ ] **Step 5: Commit**

```bash
git add api/_lib/handlers/generate.js api/_lib/handlers/generate.test.js src/lib/api.js
git commit -m "feat(meme-decor): /api/generate accepte une image de référence

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

---

### Task 3: Lot : référence et arrêt si la base échoue

**Files:**
- Modify: `src/lib/lot.js`
- Modify: `src/lib/messages.js` (ajout d'une clé)
- Test: `src/lib/lot.test.js`

**Interfaces:**
- Consumes: `messageErreur` ; `generer(gabarit, referenceId?)` (Task 2/4).
- Produces: `executerLot({ ..., memeDecor?: boolean, referenceInitiale?: string | null })` ; sans `memeDecor`, `generer` est appelé avec **un seul** argument (comportement actuel) ; avec une référence, `generer(gabarit, referenceId)` ; `codeArret` peut valoir `'reference_echouee'` ; `CODES_ARRET` contient aussi `'source_indisponible'` et `'invalid_parent'`.

- [ ] **Step 1: Écrire les tests (qui échouent)**

Ajouter dans `src/lib/lot.test.js`, avant la dernière `})` du `describe('executerLot', ...)` :

```js
  describe('même décor', () => {
    const idDe = (g) => `g-${g.sujet}`

    it('la première image créée devient la référence des suivantes', async () => {
      const { etats, onEtat } = suivi()
      const generer = vi.fn(async (g) => ({ id: idDe(g) }))
      await executerLot({ lignes, indices: [0, 1, 2], construire, generer, attendre: attendreOk, arret: () => false, onEtat, memeDecor: true })
      expect(generer.mock.calls[0]).toEqual([{ sujet: 'a' }])
      expect(generer.mock.calls[1]).toEqual([{ sujet: 'b' }, 'g-a'])
      expect(generer.mock.calls[2]).toEqual([{ sujet: 'c' }, 'g-a'])
      expect(etats[2].statut).toBe('fini')
    })

    it('utilise la référence déjà faite (relance) sans recréer la base', async () => {
      const { onEtat } = suivi()
      const generer = vi.fn(async (g) => ({ id: idDe(g) }))
      await executerLot({ lignes, indices: [1, 2], construire, generer, attendre: attendreOk, arret: () => false, onEtat, memeDecor: true, referenceInitiale: 'REF' })
      expect(generer.mock.calls).toEqual([[{ sujet: 'b' }, 'REF'], [{ sujet: 'c' }, 'REF']])
    })

    it('s\'arrête si la première image échoue : pas de référence, pas d\'images incohérentes', async () => {
      const { etats, onEtat } = suivi()
      const generer = vi.fn(async () => { throw erreur('moderated') })
      const r = await executerLot({ lignes, indices: [0, 1, 2], construire, generer, attendre: attendreOk, arret: () => false, onEtat, memeDecor: true })
      expect(etats[0].statut).toBe('echec')
      expect(etats[1].statut).toBe('non_lancee')
      expect(etats[2].statut).toBe('non_lancee')
      expect(r.codeArret).toBe('reference_echouee')
      expect(generer).toHaveBeenCalledTimes(1)
    })

    it('un échec isolé après la base n\'arrête pas le lot', async () => {
      const { etats, onEtat } = suivi()
      let n = 0
      const generer = vi.fn(async (g) => { n++; if (n === 2) throw erreur('moderated'); return { id: idDe(g) } })
      const r = await executerLot({ lignes, indices: [0, 1, 2], construire, generer, attendre: attendreOk, arret: () => false, onEtat, memeDecor: true })
      expect(etats[1].statut).toBe('echec')
      expect(etats[2].statut).toBe('fini')
      expect(r.codeArret).toBeNull()
    })

    it('sans « même décor », la première image échouée n\'arrête pas le lot et rien n\'est transmis en référence', async () => {
      const { etats, onEtat } = suivi()
      let n = 0
      const generer = vi.fn(async (g) => { n++; if (n === 1) throw erreur('moderated'); return { id: idDe(g) } })
      await executerLot({ lignes, indices: [0, 1], construire, generer, attendre: attendreOk, arret: () => false, onEtat })
      expect(etats[1].statut).toBe('fini')
      expect(generer.mock.calls[1]).toEqual([{ sujet: 'b' }])
    })
  })
```

Dans le test existant « ne relance que les lignes demandées », aucune modification : `generer` y est toujours appelé avec un seul argument.

Pour la liste `CODES_ARRET` : le test existant « arrête le lot sur toute erreur de compte ou de clé » itère sur `CODES_ARRET` et couvre automatiquement les deux nouveaux codes ; ajouter ce test explicite :

```js
  it('arrête le lot quand l\'image de référence n\'existe plus (supprimée après 30 jours)', async () => {
    const { etats, onEtat } = suivi()
    const generer = vi.fn(async () => { throw erreur('source_indisponible') })
    const r = await executerLot({ lignes, indices: [0, 1], construire, generer, attendre: attendreOk, arret: () => false, onEtat, memeDecor: true, referenceInitiale: 'VIEILLE' })
    expect(r.codeArret).toBe('source_indisponible')
    expect(etats[0].message).toMatch(/plus disponible/)
    expect(etats[1].statut).toBe('non_lancee')
  })
```

- [ ] **Step 2: Lancer, vérifier l'échec**

Run: `npx vitest run src/lib/lot.test.js`
Expected: FAIL sur les nouveaux tests.

- [ ] **Step 3: Implémenter**

`src/lib/messages.js` : ajouter avant la fermeture de `MESSAGES` :

```js
  reference_echouee: "La première image n'a pas abouti : sans elle, les suivantes n'ont pas de référence. Corrigez-la puis créez les images restantes.",
```

`src/lib/lot.js` : remplacer le contenu par :

```js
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
```

- [ ] **Step 4: Lancer, vérifier le succès**

Run: `npx vitest run src/lib/lot.test.js`
Expected: PASS (tous les tests, anciens et nouveaux).

- [ ] **Step 5: Commit**

```bash
git add src/lib/lot.js src/lib/lot.test.js src/lib/messages.js
git commit -m "feat(meme-decor): le lot utilise la première image comme référence et s'arrête si elle échoue

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

---

### Task 4: Interface : case « même décor », colonnes compatibles, câblage

**Files:**
- Modify: `src/lib/serie.js` ; test `src/lib/serie.test.js`
- Modify: `src/components/SerieForm.jsx` ; test `src/components/SerieForm.test.jsx`
- Modify: `src/pages/Creer.jsx`

**Interfaces:**
- Consumes: `executerLot({ memeDecor, referenceInitiale })` (Task 3) ; `api.generer(gabarit, parentId, referenceId)` (Task 2).
- Produces : `serie.memeDecor: boolean` (dans `serieVide()`), `COLONNES_MEME_DECOR`, `colonnesDisponibles(verrous, memeDecor)`, `reglerMemeDecor(serie, actif)`, `referenceDeLaSerie(serie)`.

- [ ] **Step 1: Tests de `serie.js` (qui échouent)**

Dans `src/lib/serie.test.js`, ajouter à l'import : `COLONNES_MEME_DECOR, reglerMemeDecor, referenceDeLaSerie`. Changer l'attendu du test « démarre avec une ligne vide… » en :

```js
    expect(serieVide()).toEqual({ colonnes: [], lignes: [['']], etats: [], memeDecor: false })
```

Dans le test « remplace les lignes selon le nombre de colonnes courant » (`collerTableau`), l'objet attendu devient `{ colonnes: ['lumiere'], lignes: [['chat', 'douce'], ['chien', 'dure']], etats: [] }` (inchangé : l'entrée n'a pas `memeDecor`). Ajouter :

```js
describe('même décor', () => {
  it('ne laisse que « Détails du sujet » comme colonne possible', () => {
    expect(COLONNES_MEME_DECOR).toEqual(['sujet.details'])
    expect(colonnesDisponibles([], true).map((c) => c.chemin)).toEqual(['sujet.details'])
    expect(colonnesDisponibles([], false)).toHaveLength(6)
    expect(colonnesDisponibles(['sujet.details'], true)).toEqual([])
  })
  it('active le mode et retire les colonnes qui contrediraient la référence', () => {
    const s = reglerMemeDecor({ colonnes: ['lumiere', 'sujet.details', 'decor.lieu'], lignes: [['a', 'douce', 'sur un banc', 'gare']], etats: [] }, true)
    expect(s.memeDecor).toBe(true)
    expect(s.colonnes).toEqual(['sujet.details'])
    expect(s.lignes).toEqual([['a', 'sur un banc']])
  })
  it('désactive le mode sans toucher aux colonnes', () => {
    const s = reglerMemeDecor({ colonnes: ['sujet.details'], lignes: [['a', 'b']], memeDecor: true }, false)
    expect(s.memeDecor).toBe(false)
    expect(s.colonnes).toEqual(['sujet.details'])
  })
  it('désigne la première image terminée de la série comme référence', () => {
    const serie = { colonnes: [], lignes: [['a'], ['b'], ['c']], etats: [{ statut: 'echec' }, { statut: 'fini', genId: 'G2' }, { statut: 'fini', genId: 'G3' }] }
    expect(referenceDeLaSerie(serie)).toBe('G2')
  })
  it('ne désigne aucune référence sans image terminée ou sans identifiant', () => {
    expect(referenceDeLaSerie({ colonnes: [], lignes: [['a']], etats: [{ statut: 'fini' }] })).toBeNull()
    expect(referenceDeLaSerie({ colonnes: [], lignes: [['a']] })).toBeNull()
  })
  it('garde le mode et le suivi quand on efface le suivi', () => {
    expect(effacerSuivi({ colonnes: [], lignes: [['a']], etats: [{ statut: 'fini' }], memeDecor: true }).memeDecor).toBe(true)
  })
})
```

Run: `npx vitest run src/lib/serie.test.js`
Expected: FAIL (exports manquants, `serieVide` sans `memeDecor`).

- [ ] **Step 2: Implémenter dans `src/lib/serie.js`**

Remplacer `export const colonnesDisponibles = ...` par :

```js
// Avec « même décor », seul le détail du sujet peut varier : les autres champs contrediraient l'image de référence.
export const COLONNES_MEME_DECOR = ['sujet.details']

export const colonnesDisponibles = (verrous = [], memeDecor = false) => COLONNES_EXTRA
  .filter((c) => !verrous.includes(c.chemin) && (!memeDecor || COLONNES_MEME_DECOR.includes(c.chemin)))
```

Remplacer la ligne `export const serieVide = ...` par :

```js
export const serieVide = () => ({ colonnes: [], lignes: [['']], etats: [], memeDecor: false })
```

Ajouter à la fin du fichier :

```js
export function reglerMemeDecor(serie, actif) {
  let s = { ...serie, memeDecor: actif }
  if (!actif) return s
  for (let i = s.colonnes.findIndex((c) => !COLONNES_MEME_DECOR.includes(c)); i !== -1; i = s.colonnes.findIndex((c) => !COLONNES_MEME_DECOR.includes(c))) {
    s = changerColonne(s, i, '')
  }
  return s
}

// Référence d'une série « même décor » : la première image terminée dans l'ordre du tableau.
export const referenceDeLaSerie = (serie) => serie.etats?.find((e) => e?.statut === 'fini' && e.genId)?.genId ?? null
```

Run: `npx vitest run src/lib/serie.test.js`
Expected: PASS.

- [ ] **Step 3: Tests du composant (qui échouent)**

Dans `src/components/SerieForm.test.jsx`, ajouter avant le dernier test :

```jsx
  it('propose « même décor », décoché par défaut, avec une aide honnête', () => {
    const html = rendre()
    expect(html).toMatch(/<input[^>]*id="serie-meme-decor"[^>]*type="checkbox"/)
    expect(html).not.toMatch(/id="serie-meme-decor"[^>]*checked=""/)
    expect(html).toContain('Garder le même décor')
    expect(html).toContain('Fond, lumière et style restent identiques')
    expect(html).toContain('peuvent changer')
    expect(html).toContain('renvoyée à BFL')
  })

  it('coche la case et ne propose que « Détails du sujet » en colonne quand « même décor » est actif', () => {
    const html = rendre({ serie: { colonnes: [], lignes: [['un cartable']], etats: [], memeDecor: true } })
    expect(html).toMatch(/id="serie-meme-decor"[^>]*checked=""/)
    expect(html).toContain('Détails du sujet')
    expect(html).not.toContain('Arrière-plan')
    expect(html).not.toContain('Couleurs : dominantes')
    expect(html).toContain('contrediraient la référence')
  })
```

Run: `npx vitest run src/components/SerieForm.test.jsx`
Expected: FAIL (2 nouveaux tests).

- [ ] **Step 4: Implémenter `SerieForm.jsx`**

Imports : ajouter à la liste importée de `../lib/serie.js` : `COLONNES_MEME_DECOR, reglerMemeDecor, referenceDeLaSerie`.

Après `const colonnesLibres = colonnesDisponibles(verrous)` : remplacer par

```js
  const memeDecor = !!serie.memeDecor
  const colonnesLibres = colonnesDisponibles(verrous, memeDecor)
```

Dans `lancer`, remplacer l'appel `executerLot({ ... })` en ajoutant les deux propriétés (après `onEtat`) :

```js
      memeDecor,
      referenceInitiale: memeDecor ? referenceDeLaSerie(serie) : null,
```

Ajouter la fonction (à côté de `coller`) :

```js
  function basculerMemeDecor(actif) {
    const retirees = actif ? serie.colonnes.filter((c) => !COLONNES_MEME_DECOR.includes(c)).map((c) => libelleColonne(c).label) : []
    setSerie(reglerMemeDecor(serie, actif))
    setMessage(retirees.length ? `Colonne retirée car elle contredirait la référence : ${retirees.join(', ')}.` : '')
  }
```

Dans le JSX, juste avant le `<div className="img-actions" style={{ marginTop: '0.75rem' }}>` qui contient les listes de colonnes, insérer :

```jsx
      <div style={{ marginTop: '0.75rem' }}>
        <label className="plai-label" htmlFor="serie-meme-decor">
          <input id="serie-meme-decor" type="checkbox" checked={memeDecor} disabled={verrouille}
            aria-describedby="serie-meme-decor-aide" onChange={(e) => basculerMemeDecor(e.target.checked)} />
          {' '}Garder le même décor (la première image sert de référence aux suivantes)
        </label>
        <p className="plai-help" id="serie-meme-decor-aide">
          Fond, lumière et style restent identiques d'une image à l'autre. La taille et la position du sujet peuvent changer : un objet peut apparaître plus petit ou décentré. L'image de référence est renvoyée à BFL.
        </p>
        {memeDecor && (
          <p className="plai-help">Avec « même décor », seule la colonne « Détails du sujet » est possible : les autres champs contrediraient la référence.</p>
        )}
      </div>
```

- [ ] **Step 5: Câblage `Creer.jsx`**

Remplacer `generer={(g) => api.generer(g, null)}` par :

```jsx
            generer={(g, referenceId) => api.generer(g, null, referenceId)}
```

- [ ] **Step 6: Tests complets et build**

Run: `npx vitest run`
Expected: PASS (tous les fichiers).
Run: `npx vite build`
Expected: « built in … s ».

- [ ] **Step 7: Commit**

```bash
git add src/lib/serie.js src/lib/serie.test.js src/components/SerieForm.jsx src/components/SerieForm.test.jsx src/pages/Creer.jsx
git commit -m "feat(meme-decor): case « même décor » dans la série, colonnes compatibles, référence conservée à la relance

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

---

### Task 5: Textes, vérifications, essai réel, revue finale

**Files:**
- Modify: `public/modes-emploi/imagactif.html` (section « Créer une série d'images »)
- Modify (avec accord de JF) : `src/lib/terms.js` (ligne 7 et `TERMS_VERSION`)
- Modify: `../docs/imagactif-registre-rgpd.md` (ligne du sous-traitant BFL)

- [ ] **Step 1: Mode d'emploi**

Dans la section « Créer une série d'images », avant l'encadré « Limites, dites honnêtement », ajouter :

```html
    <p><strong>Garder le même décor (facultatif).</strong> Cochez « Garder le même décor » pour que la première image de la série serve de référence aux suivantes : le fond, la lumière et le style restent identiques (le même bureau, le même mur). Dans ce mode, seule la colonne « Détails du sujet » peut s'ajouter au sujet, car les autres champs contrediraient l'image de référence. Si la première image échoue, la série s'arrête : corrigez-la, puis cliquez sur « Créer les images restantes ».</p>
```

Dans la liste de l'encadré, ajouter ces deux puces :

```html
        <li><strong>Avec « même décor », la taille et la position du sujet ne sont pas contrôlées</strong> : un objet peut apparaître plus petit ou décentré que l'image de référence. Dans nos essais d'octobre 2026 (deux images, un seul sujet de base), le décor est resté identique, ce qui n'était pas le cas avec le texte seul.</li>
        <li><strong>L'image de référence est renvoyée à BFL</strong>, par un lien temporaire de 5 minutes, à chaque image de la série. La référence doit exister encore (30 jours après sa création).</li>
```

- [ ] **Step 2: Demander l'accord de JF avant de modifier les règles**

Les règles (`TERMS_POINTS[2]`) disent : « Pour retoucher une image, ImagActif renvoie cette image à BFL, par un lien temporaire de 5 minutes. » Il faut l'étendre à la série « même décor ». Changer ce texte impose d'incrémenter `TERMS_VERSION` et **redemande l'acceptation à tous les comptes**. Demander à JF : (a) incrémenter maintenant, (b) regrouper avec une autre modification des règles, (c) ne pas mettre en ligne l'option avant. Ne rien modifier dans `terms.js` sans réponse.

Une fois l'accord obtenu : remplacer la phrase par « Pour retoucher une image, ou pour créer une série avec l'option « même décor », ImagActif renvoie cette image à BFL, par un lien temporaire de 5 minutes. » et passer `TERMS_VERSION` à la date du jour. Lancer `npx vitest run` (des tests peuvent référencer la version ou le texte) et corriger ceux qui comparent un texte devenu obsolète.

- [ ] **Step 3: Registre RGPD**

Dans `../docs/imagactif-registre-rgpd.md`, dans la ligne du sous-traitant BFL, remplacer `**retouche** (ajout du 2026-10-09, règles version 2026-10-12)` par `**retouche** (ajout du 2026-10-09, règles version 2026-10-12) ou **série « même décor »** (ajout du 2026-10-15 : la première image de la série est renvoyée à BFL pour chaque image suivante, par lien signé de 300 secondes)`. Ajouter la version des règles quand elle est connue.

- [ ] **Step 4: Commit des textes**

```bash
git add public/modes-emploi/imagactif.html src/lib/terms.js
git commit -m "docs(meme-decor): mode d'emploi et règles (image de référence renvoyée à BFL)

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

(Le registre est hors dépôt ImagActif : le modifier sans commit.)

- [ ] **Step 5: Vérification dans le navigateur, sans appel BFL**

Page jetable non commitée (`serie-demo.html` + `src/serie-demo.jsx`, comme pour le mode Série) avec une fausse API dont `generer(g, referenceId)` enregistre ses arguments dans `window.__appels`. Serveur : configuration `imagactif` de `.claude/launch.json` (port 5192). Contrôler :
1. La case est décochée par défaut ; l'aide est lisible ; à 375 px de large, pas de défilement horizontal.
2. Cocher la case avec une colonne « Lumière » choisie : la colonne disparaît, le message l'indique.
3. Avec la case cochée, le select n'offre que « Détails du sujet ».
4. Série de 3 lignes : l'appel 1 sans référence, les appels 2 et 3 avec l'identifiant de l'image 1.
5. Faire échouer la ligne 1 : le lot s'arrête avec le message « La première image n'a pas abouti… » ; relancer : la ligne 1 est recréée puis les suivantes partent avec elle en référence.
6. Relancer après un lot partiel : la référence déjà faite est réutilisée (appels sans recréer la base).
Supprimer les deux fichiers jetables à la fin et arrêter le serveur.

- [ ] **Step 6: Essai réel de 2 images (accord explicite de JF requis, dépense de crédit)**

Demander l'accord. Sur le site (ou en local avec compte de test de JF), série de 2 lignes avec « même décor » : la 2e image reprend le décor de la 1re ; elle apparaît dans l'Historique ; le compteur d'usage monte de 2 ; la 2e image a un lien parent vers la 1re et son JSON décrit son propre sujet.

- [ ] **Step 7: Revue finale globale**

Revue de toute la branche depuis le commit `21e5619` (skill `superpowers:requesting-code-review`) : cohérence `generate.js` / `retoucher.js` (aucune régression de la retouche), `lot.js`, `SerieForm.jsx`, absence de `console.log`, textes qui contredisent le comportement. Corriger, relancer `npx vitest run` et `npx vite build`.

- [ ] **Step 8: Publication (accord de JF requis)**

Après accord : `git push`, vérifier le déploiement, puis ajouter une phrase « même décor » dans la vignette portail (`projets/portail-plai/src/data/apps.ts`, entrée `imagactif`) et la carte de la landing (`landing-jfb4plai/index.html`), builds, commits, push avec accord. Mettre à jour la mémoire du projet.

import { randomInt } from 'node:crypto'
import { normaliserGabarit, validerPourGeneration } from '../../../src/lib/gabarit.js'
import { composePrompt } from '../../../src/lib/composePrompt.js'
import { composePromptReference } from '../../../src/lib/promptReference.js'
import { SUFFIXE_RETOUCHE } from './retoucher.js'
import { dimensions } from '../../../src/lib/ratios.js'
import { determineRegime } from '../../../src/lib/regime.js'
import { jourBruxelles } from '../../../src/lib/dates.js'
import { TERMS_VERSION } from '../../../src/lib/terms.js'
import { limitsFromEnv } from '../../../src/lib/limits.js'
import { MESSAGES } from '../../../src/lib/messages.js'
import { ProviderError } from '../providers/bfl.js'
import { cleApi } from '../resolveKey.js'
import { UUID_RE } from '../uuid.js'

const STALE_MS = 5 * 60 * 1000
const STATUTS = { invalid_key: 400, no_credits: 402, rate_limited: 429, provider_error: 502 }
const LIEN_SECONDES = 300

const echec = (res, status, code) => res.status(status).json({ error: MESSAGES[code], code })

export function createGenerateHandler({
  requireUser, repo, bfl, dechiffrer, ring,
  env = process.env,
  now = () => new Date(),
  seedAleatoire = () => randomInt(0, 4294967296),
}) {
  return async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store')
    if (req.method !== 'POST') return res.status(405).json({ error: 'Méthode non autorisée.' })
    const user = await requireUser(req, res)
    if (!user) return
    if (!user.email_confirmed_at) return echec(res, 403, 'email_unconfirmed')

    const account = await repo.getAccount(user.id)
    if (!account || account.terms_version !== TERMS_VERSION) return echec(res, 403, 'terms')

    let gabarit
    try {
      gabarit = normaliserGabarit(req.body?.gabarit).gabarit
    } catch (err) {
      return res.status(400).json({ error: err.message, code: 'invalid_json' })
    }
    const problemes = validerPourGeneration(gabarit)
    if (problemes.length) return res.status(400).json({ error: problemes.join(' '), code: 'invalid_json' })

    let parentId = null
    if (req.body?.parentId) {
      const idParent = String(req.body.parentId)
      if (!UUID_RE.test(idParent)) return echec(res, 400, 'invalid_parent')
      const parent = await repo.getGeneration(idParent, user.id)
      if (!parent) return echec(res, 400, 'invalid_parent')
      parentId = parent.id
    }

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

    const maintenant = now()
    const regime = determineRegime({ trialStartedAt: account.trial_started_at, hasOwnKey: account.has_own_key, now: maintenant })
    if (regime === 'none') return echec(res, 403, 'trial_over')

    // Débloque et rembourse les générations restées « en cours » trop longtemps.
    const perimees = await repo.failStalePending(user.id, new Date(maintenant.getTime() - STALE_MS).toISOString())
    for (const p of perimees) if (p.quota_day) await repo.refundQuota(user.id, p.quota_day)

    let quotaDay = null
    if (regime === 'trial') {
      const limites = limitsFromEnv(env)
      quotaDay = jourBruxelles(maintenant)
      const reservation = await repo.reserveQuota(user.id, quotaDay, limites.user, limites.global)
      if (reservation === 'user_limit') return echec(res, 429, 'quota_user')
      if (reservation === 'global_limit') return echec(res, 503, 'quota_global')
    }
    const rembourser = async () => { if (quotaDay) await repo.refundQuota(user.id, quotaDay) }

    let apiKey
    try {
      apiKey = await cleApi({ keyMode: regime, userId: user.id, repo, dechiffrer, ring, env })
    } catch (err) {
      await rembourser()
      const code = err instanceof ProviderError && err.code !== 'invalid_key' ? err.code : 'key_unreadable'
      return echec(res, 500, code)
    }

    const seed = gabarit.generation.seed ?? seedAleatoire()
    gabarit.generation.seed = seed
    const { width, height } = dimensions(gabarit.format.ratio)
    const promptText = reference ? composePromptReference(gabarit, SUFFIXE_RETOUCHE) : composePrompt(gabarit)

    let generation
    try {
      generation = await repo.insertGeneration({
        user_id: user.id, json: gabarit, prompt_text: promptText, seed, model: bfl.model,
        key_mode: regime, quota_day: quotaDay, parent_id: reference ? reference.id : parentId,
      })
    } catch (err) {
      await rembourser()
      if (err.code === 'busy') return echec(res, 409, 'busy')
      throw err
    }

    try {
      // Avec une référence, la taille de l'image suit la référence et aucune graine n'est envoyée (comme la retouche).
      const { pollingUrl } = reference
        ? await bfl.edit({ apiKey, prompt: promptText, inputImageUrl: await repo.signedUrl(reference.image_path, LIEN_SECONDES) })
        : await bfl.submit({ apiKey, prompt: promptText, width, height, seed })
      await repo.insertJob(generation.id, pollingUrl)
      return res.status(202).json({ id: generation.id })
    } catch (err) {
      await repo.markFailed(generation.id, 'failed')
      await rembourser()
      if (err instanceof ProviderError) return echec(res, STATUTS[err.code] ?? 502, err.code)
      throw err
    }
  }
}

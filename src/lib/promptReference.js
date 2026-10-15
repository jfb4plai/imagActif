// Prompt d'une image créée à partir d'une image de référence (série « même décor »).
// Formulation validée par l'essai réel du 2026-10-13 : on garde le décor, on remplace seulement le sujet.
const sansPoint = (s) => String(s ?? '').trim().replace(/[\s.!?…]+$/, '')

export function composePromptReference(g, suffixe) {
  const sujet = sansPoint(g.sujet.description)
  const details = sansPoint(g.sujet.details)
  return 'Garde exactement la même composition, le même cadrage, le même fond, le même style et la même lumière. '
    + `Remplace uniquement le sujet par : ${sujet}${details ? `. Détails : ${details}` : ''}. ${suffixe}`
}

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

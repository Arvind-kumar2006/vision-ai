import { getHealth } from '../api/client'

// One /api/health request per page load; every privacy note shares it.
let healthPromise = null
export const loadHealth = () => (healthPromise ??= getHealth().catch(() => null))

/** Where each feature's data goes, with the real AI provider names from the server. */
export function privacyText(feature, ai) {
  if (feature === 'caption') return 'Read on this device. Your photo isn’t sent to any other service or kept.'
  const providers = ai?.providers ?? []
  const via = providers.map((p) => `${p.provider} (${p.model})`).join(', or if busy ')
  if (feature === 'plant') {
    const names = providers.length ? ` Only the plant’s name is sent to ${via} to describe its medicinal uses.` : ''
    return `Your photos are sent to PlantNet (Pl@ntNet, France) to identify the plant.${names} Nothing is kept on this server.`
  }
  if (feature === 'prescription')
    return 'The photo and all its text are read on this computer with free, open-source models (PaddleOCR, BioBERT). No AI service is used. Only generic drug names (for example “paracetamol 650 mg”) are sent to the US National Library of Medicine’s free RxNorm service to get standard drug codes. Drafts are kept in memory for up to an hour for your review.'
  if (!providers.length) return 'Read on this computer only. No AI service is set up, so nothing leaves it.'
  const free = providers.some((p) => p.provider === 'OpenRouter')
    ? ' OpenRouter’s free models may use what they receive to improve their models.'
    : ''

  const vision = ai?.vision ?? []
  if (vision.length) {
    const reader = vision.map((p) => `${p.provider} (${p.model})`).join(', or if busy ')
    const freeVision = !free && vision.some((p) => p.provider === 'OpenRouter') ? ' OpenRouter’s free models may use what they receive to improve their models.' : ''
    return `The label photo is sent to ${reader} to read it. If that fails, it is read on this computer instead. Explanations send the values and any product name you typed to ${via}. Results are kept for up to an hour for the explanation.${free}${freeVision}`
  }
  return `The photo is read on this computer and never sent anywhere. Only if a printed value couldn’t be read is the label’s text sent to ${via}; explanations send the values and any product name you typed. Results are kept for up to an hour for the explanation.${free}`
}

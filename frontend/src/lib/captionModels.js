/** Captioning models offered in the UI (`?model=`). BLIP is the default (most accurate on our photos). */
const ALL_CAPTION_MODELS = [
  { id: 'blip', name: 'BLIP-base', hint: 'ViT + text decoder · larger model · slower first load' },
  { id: 'catr', name: 'CATR', hint: 'ResNet-101 + Transformer · COCO 2017' },
]

// A deployment can restrict the picker further with VITE_CAPTION_MODELS (comma-separated
// ids, set at build time). With no variable, both supported models are shown.
const allowed = (import.meta.env.VITE_CAPTION_MODELS || '')
  .split(',')
  .map((id) => id.trim())
  .filter(Boolean)

const selected = ALL_CAPTION_MODELS.filter((m) => !allowed.length || allowed.includes(m.id))
export const CAPTION_MODELS = selected.length ? selected : ALL_CAPTION_MODELS

/** Both models average their attention over heads and layers. */
export function heatmapLabel() {
  return 'Approximate attention (averaged across heads)'
}

export function modelName(modelId) {
  return CAPTION_MODELS.find((m) => m.id === modelId)?.name ?? modelId ?? 'the model'
}

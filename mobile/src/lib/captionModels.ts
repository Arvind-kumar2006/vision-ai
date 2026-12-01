export interface CaptionModel {
  id: string
  name: string
  hint: string
}

/** Same models as the web app; SAT is included because the API supports it. */
export const CAPTION_MODELS: CaptionModel[] = [
  { id: 'blip', name: 'BLIP-base', hint: 'Most accurate on our sample photos · slower first load' },
  { id: 'catr', name: 'CATR', hint: 'ResNet-101 + Transformer · COCO 2017' },
]

export const HEATMAP_LABEL = 'Approximate attention (averaged across heads)'

export const modelName = (id: string | undefined): string =>
  CAPTION_MODELS.find((m) => m.id === id)?.name ?? id ?? 'the model'

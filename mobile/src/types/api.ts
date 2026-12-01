/** Types for the FastAPI responses in `backend/app/schemas/`.
 * Fields are optional where older deployments may omit them, so the app degrades
 * gracefully instead of crashing on an unexpected payload. */
export interface HealthResponse {
  status: string
  device?: string
  modes?: Record<string, string>
  caption_model?: string
  caption_models?: Record<string, string>
  caption_model_labels?: Record<string, string>
  ai?: Record<string, unknown>
}

export interface CaptionResponse {
  caption: string
  model: string
  words: string[]
  alphas: number[][][]
  grid_shape: [number, number]
  inference_ms?: number
  generation_time_ms?: number
}

export interface OcrLine {
  text: string
  confidence?: number | null
  sent_to_ai?: boolean
}

export interface MedicineCandidate {
  name: string
  score: number
  variant_score?: number | null
  manufacturer?: string | null
  composition?: string | null
  pack_size?: string | null
  what_for?: string | null
  what_for_source?: string | null
  exact?: boolean
}

export interface MedicineInfo {
  source?: string
  composition?: string | null
  type?: string | null
  manufacturer?: string | null
  pack_size?: string | null
  description?: string | null
  side_effects?: string[] | null
  interactions?: { drug: string; effect?: string }[] | null
  variant_note?: string | null
}

export interface MedicineItem {
  name: string
  confidence?: number
  reader_confidence?: number
  read_as?: string
  suggested_name?: string | null
  match_status?: 'matched' | 'verify' | 'known_brand' | 'unmatched' | string
  non_medicine?: boolean
  match_score?: number | null
  candidates?: MedicineCandidate[]
  exact_candidate?: string | null
  db_info?: MedicineInfo | null
  known_brand?: { name: string; composition?: string | null; source?: string } | null
  in_ocr_text?: boolean
  strength?: string | null
  form?: string | null
  alternatives?: string[]
  alternative_matches?: Record<string, string | null>[]
  as_written?: string | null
  checks?: string[]
  what_for?: string | null
  what_for_source?: string | null
  confidence_level?: string
  confidence_factors?: { factor: string; effect?: string; value?: string }[]
  ocr_confidence?: number | null
  variant_mismatch?: boolean
  strength_variants?: number | null
  written_strength_in_brand?: boolean | null
  rival_score?: number | null
  review_note?: string | null
  other_uses?: string[]
  common_side_effects?: string[]
  drug_class?: string | null
  evidence?: string[]
  composition?: string | null
  dosage?: { text?: string | null; written?: string | null; [key: string]: unknown }
  dosage_checks?: { level: 'warning' | 'info' | string; text: string }[]
  removed?: boolean
}

export interface Diagnosis {
  text: string
  as_written?: string
  source?: string
  icd10?: { code: string; description?: string } | null
  status?: string
  removed?: boolean
}

export interface AllergyAlert {
  medicine: string
  allergy: string
  level: 'conflict' | 'caution' | string
  text: string
}

export interface PrescriptionResult {
  id: string
  status: 'ok' | 'unreadable' | 'no_medicines' | 'ai_busy' | string
  message?: string | null
  medicines: MedicineItem[]
  already_taking?: string[]
  review_notes?: string[]
  ocr_lines?: OcrLine[]
  lines_sent_to_ai?: number
  lines_kept_private?: number
  timings?: Record<string, number>
  ocr_engine?: string
  diagnoses?: Diagnosis[]
  allergies?: { status?: 'found' | 'none_known' | 'not_written' | string; items?: { substance: string; removed?: boolean }[] }
  allergy_alerts?: AllergyAlert[]
  review_status?: 'draft' | 'reviewed' | string
}

export interface AllergenHit {
  allergen: string
  label: string
  trigger: string
  source: string
}

export interface Allergens {
  status: 'found' | 'none_detected' | 'unknown' | string
  contains?: AllergenHit[]
  may_contain?: AllergenHit[]
  notes?: string[]
  ingredients_read?: boolean
  message?: string | null
}

export interface NutriScoreOut {
  grade?: string | null
  points?: number | null
  n_points?: number | null
  p_points?: number | null
  category?: string
  basis?: string | null
  breakdown?: Record<string, unknown>[]
  notes?: string[]
  algorithm?: string | null
}

export interface NutritionValue {
  value: number
  unit?: string | null
  basis: 'per_100g' | 'per_100ml' | 'per_serving' | 'unknown' | string
  less_than?: boolean
}

export interface NutritionRow {
  name: string
  key?: string | null
  values: NutritionValue[]
  daily_value_pct?: number | null
  per_100?: { value: number; unit?: string | null; how: string; less_than?: boolean } | null
  source?: string
}

export interface ProductLabelResult {
  session_id: string
  status: 'ok' | 'unreadable' | string
  product_name?: string | null
  message?: string | null
  ingredients?: string[]
  ingredients_text?: string | null
  nutrition_per_100?: Record<string, number>
  nutrition_basis?: string | null
  nutrition_per_serving?: Record<string, number>
  nutrition_flags?: Record<string, string[]>
  /** Every nutrition row printed on the label, as printed, with per 100 g when it can be worked out. */
  nutrition_rows?: NutritionRow[]
  serving_size?: { value?: number; unit?: string; text?: string } | null
  field_sources?: Record<string, string>
  rejected_ai_values?: Record<string, unknown>[]
  allergens?: Allergens
  additives?: { code?: string; name?: string; classes?: string[]; label?: string; note?: string; [key: string]: unknown }[]
  nutriscore?: NutriScoreOut
  nova_group?: number | null
  nova?: Record<string, unknown> | null
  upf_markers?: string[]
  top_3_ingredients?: string[]
  top_3_flags?: { ingredient?: string; flag?: string }[]
  hidden_sugars?: string[]
  extraction_source?: 'vlm' | 'ocr_fallback' | string
  quality?: Record<string, unknown>
  confidence_warnings?: string[]
  sanity?: Record<string, unknown> | null
  sanity_notes?: string[]
  photo_notes?: string[]
  ai?: Record<string, unknown> | null
  ai_note?: string | null
  transcript?: string[]
  label_type?: string
  label_facts?: Record<string, unknown>
  notes?: string[]
  tips?: string[]
  disclaimer?: string
  explanation?: string | null
  explanation_source?: string
  explanation_status?: string
  explanation_note?: string | null
  ai_score?: AiScore | null
  timings?: Record<string, number>
}

export interface AiScore {
  score: number
  out_of: number
  verdict: string
  reasons: string[]
  summary: string
  source?: string
  model?: string
}

export interface ExplanationResponse {
  session_id: string
  status: string
  explanation: string
  source?: 'llm' | 'template' | string
  note?: string | null
  ai_score?: AiScore | null
}

export interface PlantCandidate {
  scientific_name: string
  author?: string
  common_names?: string[]
  family?: string
  genus?: string
  score: number
}

export interface PlantGuide {
  in_guide?: boolean
  common_name?: string
  use?: string
  safety?: string
  translations?: Record<string, { common_name?: string; use?: string; safety?: string }>
}

export interface PlantResult {
  status: 'ok' | 'no_match' | string
  organ?: string
  images?: number
  best?: PlantCandidate | null
  candidates?: PlantCandidate[]
  low_confidence?: boolean
  guide?: PlantGuide | null
}

export interface PlantUse {
  use: string
  detail?: string
  evidence?: string
}

export interface PlantUsesResponse {
  status: 'ok' | 'busy' | 'unavailable' | string
  scientific_name?: string
  known_medicinal?: boolean
  summary?: string
  uses?: PlantUse[]
  parts_used?: string[]
  safety?: string[]
  toxic?: boolean
  source?: Record<string, unknown> | null
  lang?: string
  local_name?: string
}

// What the Listen button says on each result screen. Short, plain sentences read better at a slow rate.
import { strings } from '@/lib/plantStrings'
import { SpeechLang } from '@/lib/speech'
import {
  AiScore,
  MedicineItem,
  PlantCandidate,
  PlantGuide,
  PlantUsesResponse,
  PrescriptionResult,
  ProductLabelResult,
} from '@/types/api'

const join = (parts: (string | null | undefined | false)[]) =>
  parts
    .map((part) => (part || '').trim())
    .filter(Boolean)
    .join(' ')

const end = (text: string, lang: SpeechLang) => {
  const stop = lang === 'hi' ? '।' : '.'
  return /[.!?।]$/.test(text) ? text : `${text}${stop}`
}

export function captionSpeech(caption: string, lang: SpeechLang) {
  const text = caption.trim()
  if (!text) return ''
  return lang === 'hi' ? `इस फ़ोटो में: ${end(text, lang)}` : `This photo shows: ${end(text, lang)}`
}

export function prescriptionSpeech(
  result: PrescriptionResult,
  needsCheck: (item: MedicineItem) => boolean,
  lang: SpeechLang,
) {
  const hi = lang === 'hi'
  const medicines = (result.medicines ?? []).filter((item) => !item.removed)
  const identified = medicines.filter((item) => !needsCheck(item)).length
  const alerts = result.allergy_alerts ?? []

  const parts: string[] = []
  for (const alert of alerts) {
    parts.push(
      hi
        ? `एलर्जी चेतावनी: ${alert.medicine}, ${alert.allergy}।`
        : `Allergy warning: ${alert.medicine} and your ${alert.allergy} allergy. ${end(alert.text, lang)}`,
    )
  }

  if (!medicines.length) {
    parts.push(hi ? 'इस पर्चे में कोई दवा नहीं मिली।' : 'No medicines were found on this prescription.')
  } else {
    parts.push(
      hi
        ? `${medicines.length} में से ${identified} दवाइयाँ पहचानी गईं।`
        : `${identified} of ${medicines.length} ${medicines.length === 1 ? 'medicine' : 'medicines'} identified.`,
    )
    medicines.forEach((item, index) => {
      const name = item.suggested_name || item.read_as || item.name
      const dose = item.dosage?.text
      parts.push(
        join([
          hi ? `दवा ${index + 1}: ${name}` : `Medicine ${index + 1}: ${name}`,
          item.strength ? item.strength : null,
          '.',
          dose ? end(hi ? `खुराक: ${dose}` : `Dose: ${dose}`, lang) : null,
          item.what_for ? end(hi ? `उपयोग: ${item.what_for}` : `Used for: ${item.what_for}`, lang) : null,
          needsCheck(item)
            ? hi
              ? 'इस नाम को पर्चे से मिलाकर देखें।'
              : 'Check this name against the paper.'
            : null,
        ]).replace(' .', '.'),
      )
    })
  }

  parts.push(
    hi
      ? 'यह सिर्फ़ पढ़ने में मदद है, डॉक्टरी सलाह नहीं। हर दवा और खुराक अपने डॉक्टर या फार्मासिस्ट से पक्का करें।'
      : 'This is a reading aid, not medical advice. Confirm every medicine and dose with your doctor or pharmacist.',
  )
  return parts.join(' ')
}

export function productLabelSpeech(
  result: ProductLabelResult,
  aiScore: AiScore | null | undefined,
  explanation: string | null | undefined,
  lang: SpeechLang,
) {
  const hi = lang === 'hi'
  const contains = (result.allergens?.contains ?? []).map((hit) => hit.label)
  const mayContain = (result.allergens?.may_contain ?? []).map((hit) => hit.label)
  const grade = result.nutriscore?.grade?.toUpperCase()

  return join([
    result.product_name ? end(result.product_name, lang) : null,
    aiScore
      ? hi
        ? `स्कोर ${aiScore.out_of} में से ${aiScore.score}: ${end(aiScore.verdict, lang)}`
        : `Score ${aiScore.score} out of ${aiScore.out_of}: ${end(aiScore.verdict, lang)}`
      : grade
        ? hi
          ? `न्यूट्री-स्कोर ${grade}।`
          : `Nutri-Score ${grade}.`
        : null,
    contains.length
      ? hi
        ? `इसमें है: ${contains.join(', ')}।`
        : `Contains: ${contains.join(', ')}.`
      : null,
    mayContain.length
      ? hi
        ? `इसमें हो सकता है: ${mayContain.join(', ')}।`
        : `May contain: ${mayContain.join(', ')}.`
      : null,
    // The explanation is written in English, so only the English reading includes it.
    !hi && explanation ? end(explanation, lang) : null,
    contains.length || mayContain.length
      ? hi
        ? 'एलर्जी हो तो खाने से पहले पैकेट पर लिखी सामग्री ख़ुद पढ़ें।'
        : 'If you have an allergy, read the ingredients on the pack yourself before eating.'
      : null,
  ])
}

const TOXIC: Record<SpeechLang, string> = {
  en: 'Poisonous plant. Do not use it without expert advice.',
  hi: 'ज़हरीला पौधा। विशेषज्ञ की सलाह के बिना इस्तेमाल न करें।',
  kn: 'ವಿಷಕಾರಿ ಸಸ್ಯ. ತಜ್ಞರ ಸಲಹೆ ಇಲ್ಲದೆ ಬಳಸಬೇಡಿ.',
}

const MATCH: Record<SpeechLang, (pct: number) => string> = {
  en: (pct) => `${pct} percent match.`,
  hi: (pct) => `${pct} प्रतिशत मिलान।`,
  kn: (pct) => `${pct} ಶೇಕಡಾ ಹೊಂದಾಣಿಕೆ.`,
}

export function plantSpeech(
  best: PlantCandidate,
  options: {
    lowConfidence?: boolean
    guide?: PlantGuide | null
    uses?: PlantUsesResponse | null
  },
  lang: SpeechLang,
) {
  const s = strings(lang)
  const translated = options.guide?.translations?.[lang]
  const name = translated?.common_name || best.common_names?.[0] || options.guide?.common_name
  const useList = (options.uses?.uses ?? []).slice(0, 4).map((item) => item.use)

  return join([
    name ? `${name}.` : null,
    `${best.scientific_name}.`,
    MATCH[lang](Math.round(best.score * 100)),
    options.lowConfidence ? `${s.lowTitle}. ${s.lowBody}` : null,
    options.uses?.toxic ? TOXIC[lang] : null,
    options.uses?.summary ? end(options.uses.summary, lang) : null,
    !options.uses?.summary && useList.length ? `${useList.join(', ')}.` : null,
    translated?.safety || (lang === 'en' ? options.guide?.safety : null) || null,
    s.disclaimer,
  ])
}

// Terms the Hindi/Kannada translation must leave exactly as they are, so a medicine or product is still said
// by the name printed on the strip or pack.
export function prescriptionKeep(result: PrescriptionResult): string[] {
  const medicines = (result.medicines ?? []).filter((item) => !item.removed)
  return medicines.flatMap((item) => [item.suggested_name || item.read_as || item.name, item.strength ?? ''])
    .concat((result.allergy_alerts ?? []).map((alert) => alert.medicine))
    .filter(Boolean)
}

export function productKeep(result: ProductLabelResult): string[] {
  return result.product_name ? [result.product_name] : []
}

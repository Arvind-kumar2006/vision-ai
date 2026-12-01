/** Labels for the plant result in English, Hindi and Kannada. The AI-written text comes translated from the backend. */

export const LANGS = [
  { id: 'en', name: 'English' },
  { id: 'hi', name: 'हिन्दी' },
  { id: 'kn', name: 'ಕನ್ನಡ' },
] as const

export type PlantLang = (typeof LANGS)[number]['id']

interface Strings {
  language: string
  fromPlantNet: string
  bestMatch: (count: number) => string
  family: string
  confidence: string
  lowTitle: string
  lowBody: string
  others: string
  disclaimer: string
  noMatchTitle: string
  noMatchBody: string
}

const STRINGS: Record<PlantLang, Strings> = {
  en: {
    language: 'Language',
    fromPlantNet: 'from Pl@ntNet',
    bestMatch: (n) => `Best match from ${n} photo${n === 1 ? '' : 's'}`,
    family: 'Family',
    confidence: 'Pl@ntNet confidence',
    lowTitle: 'Low confidence',
    lowBody: 'Treat this as a candidate, not an identification. Try a sharper, closer photo, or add more views of the same plant.',
    others: 'Other possible plants',
    disclaimer:
      'A photo match is not botanical confirmation, and the uses are written by AI, not a doctor. Don’t eat or use a plant based on this result. Check it with a botanist and ask a doctor before any medicinal use.',
    noMatchTitle: 'No plant matched',
    noMatchBody: 'Pl@ntNet couldn’t match these photos to a plant. Try a sharper photo of a leaf or flower, taken close up.',
  },
  hi: {
    language: 'भाषा',
    fromPlantNet: 'PlantNet से',
    bestMatch: (n) => `${n} फ़ोटो से सबसे सही मिलान`,
    family: 'कुल',
    confidence: 'PlantNet का भरोसा',
    lowTitle: 'कम भरोसा',
    lowBody: 'इसे पक्की पहचान नहीं, सिर्फ़ एक संभावना मानें। ज़्यादा साफ़ और पास से ली गई फ़ोटो आज़माएँ, या उसी पौधे की और फ़ोटो जोड़ें।',
    others: 'अन्य संभावित पौधे',
    disclaimer:
      'फ़ोटो से मिलान पौधे की वैज्ञानिक पुष्टि नहीं है, और ये उपयोग AI ने लिखे हैं, डॉक्टर ने नहीं। इस नतीजे के आधार पर कोई पौधा न खाएँ और न इस्तेमाल करें। किसी वनस्पति विशेषज्ञ से इसकी जाँच कराएँ और औषधीय उपयोग से पहले डॉक्टर से पूछें।',
    noMatchTitle: 'कोई पौधा नहीं मिला',
    noMatchBody: 'PlantNet इन फ़ोटो से किसी पौधे का मिलान नहीं कर सका। पत्ते या फूल की पास से स्पष्ट फ़ोटो आज़माएँ।',
  },
  kn: {
    language: 'ಭಾಷೆ',
    fromPlantNet: 'PlantNet ನಿಂದ',
    bestMatch: (n) => `${n} ಫೋಟೋದಿಂದ ಅತ್ಯುತ್ತಮ ಹೊಂದಾಣಿಕೆ`,
    family: 'ಕುಟುಂಬ',
    confidence: 'PlantNet ವಿಶ್ವಾಸ',
    lowTitle: 'ಕಡಿಮೆ ವಿಶ್ವಾಸ',
    lowBody: 'ಇದನ್ನು ಖಚಿತ ಗುರುತು ಎಂದು ಅಲ್ಲ, ಕೇವಲ ಒಂದು ಸಾಧ್ಯತೆ ಎಂದು ಪರಿಗಣಿಸಿ. ಹೆಚ್ಚು ಸ್ಪಷ್ಟವಾದ, ಹತ್ತಿರದಿಂದ ತೆಗೆದ ಫೋಟೋ ಪ್ರಯತ್ನಿಸಿ, ಅಥವಾ ಅದೇ ಸಸ್ಯದ ಇನ್ನಷ್ಟು ಫೋಟೋಗಳನ್ನು ಸೇರಿಸಿ.',
    others: 'ಇತರ ಸಂಭಾವ್ಯ ಸಸ್ಯಗಳು',
    disclaimer:
      'ಫೋಟೋ ಹೊಂದಾಣಿಕೆ ಸಸ್ಯಶಾಸ್ತ್ರೀಯ ದೃಢೀಕರಣವಲ್ಲ, ಮತ್ತು ಈ ಉಪಯೋಗಗಳನ್ನು ಬರೆದಿರುವುದು AI, ವೈದ್ಯರಲ್ಲ. ಈ ಫಲಿತಾಂಶದ ಆಧಾರದ ಮೇಲೆ ಯಾವುದೇ ಸಸ್ಯವನ್ನು ತಿನ್ನಬೇಡಿ ಅಥವಾ ಬಳಸಬೇಡಿ. ಸಸ್ಯಶಾಸ್ತ್ರಜ್ಞರಿಂದ ಪರಿಶೀಲಿಸಿ ಮತ್ತು ಯಾವುದೇ ಔಷಧೀಯ ಬಳಕೆಗೆ ಮೊದಲು ವೈದ್ಯರನ್ನು ಕೇಳಿ.',
    noMatchTitle: 'ಯಾವುದೇ ಸಸ್ಯ ಹೊಂದಾಣಿಕೆ ಆಗಲಿಲ್ಲ',
    noMatchBody: 'ಈ ಫೋಟೋಗಳನ್ನು PlantNet ಯಾವುದೇ ಸಸ್ಯಕ್ಕೆ ಹೊಂದಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ಎಲೆ ಅಥವಾ ಹೂವಿನ ಹತ್ತಿರದಿಂದ ಸ್ಪಷ್ಟ ಫೋಟೋ ಪ್ರಯತ್ನಿಸಿ.',
  },
}

export const strings = (lang: string): Strings => STRINGS[lang as PlantLang] ?? STRINGS.en

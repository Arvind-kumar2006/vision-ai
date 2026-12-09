import { Card, CardBody } from '../components/ui'

const STAGES = [
  ['Capture', 'You take or upload a photo. For a plant you can add up to 5 photos of the same plant.'],
  ['Clean up', 'The photo is resized and its contrast evened out so the text or object is easier to read.'],
  ['Read', 'A model reads the photo: OCR for text, a vision model for labels and handwriting, an image model for plants and captions.'],
  ['Verify', 'What was read is checked against data and fixed rules. A value that fails a check is marked, not guessed.'],
  ['Explain', 'Only after the facts are checked does a language model put them in plain words. It never adds a medicine or a number.'],
]

const TOOLS = [
  {
    id: 'rx',
    title: 'Read a prescription',
    summary: 'Finds each medicine, its dose and timing, and turns them into a structured record.',
    steps: [
      'OpenCV clean-up: resize, then even out the lighting and contrast (CLAHE).',
      'PaddleOCR (PP-OCR through RapidOCR, English and Devanagari) reads every line with its box and confidence.',
      'Lines are grouped into rows by position, and the medicine section is separated from the header, patient details and signature.',
      'Optional: only a crop of the medicine section is sent to a cloud vision model, which reads handwriting better. Its names count as one more signal, not as the answer.',
      'Three signals vote on each medicine: prescription-line rules (“Tab X 500 mg 1-0-1”), BioBERT drug-name recognition, and a dictionary of about 254,000 Indian medicines that fixes spelling and maps brand to generic.',
      'Agreement raises confidence. A name only one signal saw is marked Verify, or left out if the dictionary doesn’t know it.',
      'Doses and timings are normalised (1-0-1 → morning and night) and checked against validation rules.',
      'Diagnoses are mapped to ICD-10-CM, allergies are cross-checked, and RxNorm codes are looked up from NLM RxNav using generic names only.',
      'The result is a FHIR R4 Bundle, kept as a draft until a person reviews it.',
    ],
  },
  {
    id: 'label',
    title: 'Check a food label',
    summary: 'Reads the nutrition table and ingredients, then scores the product with fixed rules.',
    steps: [
      'The photo is cleaned up and sent to a cloud vision model, which returns the nutrients and ingredients as JSON.',
      'A normaliser converts units (kJ to kcal, mg to g, per serving to per 100 g) and fixes common misreads.',
      'Sanity checks: energy must roughly match fat, carbohydrate and protein (Atwater factors), and no part can exceed 100 g per 100 g.',
      'Nutri-Score (2023 rules) gives the A–E grade, and NOVA gives the processing level.',
      'Ingredients are matched to allergens and to additives by E number or INS code.',
      'If the vision model is unavailable, on-device OCR reads the text, a regex parser pulls out the numbers, and a text model fills only the gaps.',
      'A language model then explains the grade, using only the checked numbers.',
    ],
  },
  {
    id: 'plant',
    title: 'Identify a plant',
    summary: 'Names the plant from your photos, then gives its traditional medicinal uses.',
    steps: [
      'Up to 5 photos are sent to the Pl@ntNet identification API, which returns the likely species with a score.',
      'Medicinal uses come first from curated, cited data (Dr. Duke’s USDA database, WHO monographs, NCCIH).',
      'If a plant isn’t in that data, the text model writes the uses from the plant name alone. Doses are stripped out and the answer is cached.',
      'Hindi and Kannada answers are translations of the checked English answer, so all three say the same thing.',
    ],
  },
  {
    id: 'caption',
    title: 'Caption a photo',
    summary: 'Describes the photo in one sentence and shows where the model looked for each word.',
    steps: [
      'BLIP-base (default): a ViT-B/16 image encoder splits the photo into a 24 × 24 grid of patches, and a text decoder writes the caption word by word.',
      'CATR (option): a ResNet-101 encoder with a transformer decoder.',
      'For each word, the decoder’s cross-attention over the image grid is averaged across heads and drawn as a heatmap over the photo.',
      'Both models run on the server, so the photo is not sent to any other service.',
    ],
  },
]

export default function About() {
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-medium">How it works</h1>
        <p className="text-ink-2">
          Every tool follows the same rule: the AI reads, data checks, and the language model only explains. Nothing it
          says about a medicine or a score is made up.
        </p>
      </div>

      <Card aria-labelledby="pipeline-h">
        <CardBody>
          <h2 id="pipeline-h" className="text-lg font-medium">
            The shared pipeline
          </h2>
          <ol className="grid gap-4 sm:grid-cols-5 sm:gap-3">
            {STAGES.map(([name, text], i) => (
              <li key={name} className="space-y-1 border-t border-hairline pt-3 sm:border-t-2 sm:border-accent">
                <p className="text-sm font-medium">
                  <span className="mr-1.5 font-mono text-xs text-ink-2">{i + 1}</span>
                  {name}
                </p>
                <p className="text-sm text-ink-2">{text}</p>
              </li>
            ))}
          </ol>
        </CardBody>
      </Card>

      {TOOLS.map((t) => (
        <Card key={t.id} aria-labelledby={`${t.id}-h`}>
          <CardBody>
            <div className="space-y-1">
              <h2 id={`${t.id}-h`} className="text-lg font-medium">
                {t.title}
              </h2>
              <p className="text-sm text-ink-2">{t.summary}</p>
            </div>
            <ol className="space-y-2.5 text-sm">
              {t.steps.map((s, i) => (
                <li key={i} className="grid grid-cols-[1.5rem_1fr] gap-2">
                  <span className="font-mono text-xs leading-5 text-ink-2">{i + 1}</span>
                  <span>{s}</span>
                </li>
              ))}
            </ol>
          </CardBody>
        </Card>
      ))}
    </div>
  )
}

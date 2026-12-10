import { ArrowRight, Camera, Wrench } from 'lucide-react'
import { ButtonLink, Disclosure, Hand, PageHead } from '../components/ui'

const FLOW = [
  { n: null, label: 'Your photo', cls: 'border border-control bg-card' },
  { n: '01', label: 'Read', cls: 'border border-control bg-card' },
  { n: '02', label: 'Check with rules and data', cls: 'bg-accent font-semibold text-on-accent shadow-peach' },
  { n: '03', label: 'AI explains', cls: 'bg-lav text-lav-ink' },
  { n: null, label: 'Your answer', cls: 'bg-dark text-on-dark' },
]

const ROWS = [
  {
    tool: 'Prescription',
    href: '#/prescription',
    read: 'Finds printed or handwritten lines and the medicine names on them',
    check: 'Matches each name to a medicine list, turns 1-0-1 into “twice a day”, checks your allergies, adds codes',
    explain: 'A short summary of each medicine, marked as a draft for review',
  },
  {
    tool: 'Food label',
    href: '#/product-label',
    read: 'Reads the nutrition table and the ingredients list',
    check:
      'Works out Nutri-Score and NOVA group with the official rules, checks the calories add up, names each additive and allergen',
    explain: '2 or 3 lines on why the product got its grade',
  },
  {
    tool: 'Plant',
    href: '#/plant',
    read: 'Looks at up to 5 photos of leaf, flower, fruit or bark',
    check: 'Compares them with known plant species and gives a match score for each',
    explain: 'Traditional uses in English, Hindi and Kannada, never doses',
  },
  {
    tool: 'Caption',
    href: '#/caption',
    read: 'Looks at the whole photo',
    check: 'Two models, CATR and BLIP, each write a sentence. You choose which to see',
    explain: 'The attention view shows where each word came from',
  },
]

// The full technical steps, for anyone who wants them.
const TECH = [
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
    <div className="space-y-16 sm:space-y-20">
      <section className="relative isolate text-center">
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 -top-12 -z-10 h-96 overflow-hidden">
          <div className="blob left-[4%] top-8 size-72 bg-sage" />
          <div className="blob breathe right-[6%] top-0 size-80 bg-accent" />
        </div>
        <PageHead
          eyebrow="How it works"
          className="mx-auto max-w-3xl [&_p:last-child]:mx-auto"
          sub="Every answer is made in three steps. The names and numbers you see come from step two, where they are checked against rules and data. The AI in step three only puts that checked result into plain words."
        >
          Read, check, then <Hand>explain</Hand>
        </PageHead>
        <ol aria-label="The steps" className="reveal mt-10 flex flex-wrap items-center justify-center gap-x-2 gap-y-3 [animation-delay:120ms]">
          {FLOW.map(({ n, label, cls }, i) => (
            <li key={label} className="flex items-center gap-2">
              {i > 0 && <ArrowRight className="size-4 text-ink-3" strokeWidth={1.75} aria-hidden="true" />}
              <span className={`inline-flex min-h-11 items-center gap-2 rounded-full px-5 text-sm ${cls}`}>
                {n && <span className="font-mono text-xs opacity-70">{n}</span>}
                {label}
              </span>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="table-h">
        <h2 id="table-h" className="sr-only">
          What each tool does at each step
        </h2>
        {/* Table on wide screens */}
        <div className="hidden overflow-hidden rounded-card border border-hairline bg-card md:block">
          <table className="w-full table-fixed text-left text-sm">
            <thead className="bg-raised font-mono text-xs uppercase tracking-[0.08em] text-ink-3">
              <tr>
                <th scope="col" className="w-[17%] px-6 py-4 font-normal">Tool</th>
                <th scope="col" className="px-6 py-4 font-normal">01 · Read</th>
                <th scope="col" className="bg-accent-soft px-6 py-4 font-normal">02 · Check</th>
                <th scope="col" className="px-6 py-4 font-normal">03 · Explain</th>
              </tr>
            </thead>
            <tbody>
              {ROWS.map((r) => (
                <tr key={r.tool} className="border-t border-hairline align-top">
                  <th scope="row" className="px-6 py-5 font-medium">
                    <a href={r.href} className="text-link underline underline-offset-4">
                      {r.tool}
                    </a>
                  </th>
                  <td className="px-6 py-5">{r.read}</td>
                  <td className="bg-accent-soft px-6 py-5">{r.check}</td>
                  <td className="px-6 py-5">{r.explain}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {/* Cards on phones */}
        <ul className="space-y-4 md:hidden">
          {ROWS.map((r) => (
            <li key={r.tool} className="space-y-3 rounded-card border border-hairline bg-card p-5">
              <a href={r.href} className="text-lg font-semibold text-link underline underline-offset-4">
                {r.tool}
              </a>
              <dl className="space-y-3 text-sm">
                {[
                  ['01 · Read', r.read, ''],
                  ['02 · Check', r.check, 'rounded-2xl bg-accent-soft p-3'],
                  ['03 · Explain', r.explain, ''],
                ].map(([k, v, cls]) => (
                  <div key={k} className={cls}>
                    <dt className="font-mono text-xs uppercase tracking-[0.08em] text-ink-3">{k}</dt>
                    <dd className="mt-0.5">{v}</dd>
                  </div>
                ))}
              </dl>
            </li>
          ))}
        </ul>
      </section>

      <section className="mx-auto max-w-2xl space-y-10 text-lg">
        <div className="space-y-2">
          <h2 className="text-2xl font-semibold tracking-tight">
            What the AI never <Hand>does</Hand>
          </h2>
          <p>
            It does not invent medicine names, doses, nutrient values or scores. If something could not be read, you see
            “Not sure”, never a guess. Those words are there on purpose, so you know when to ask someone.
          </p>
        </div>
        <div className="space-y-2">
          <h2 className="text-2xl font-semibold tracking-tight">What happens to your photo</h2>
          <p>It is sent to Pehchaan, processed, and then not kept. There is no account and no history.</p>
        </div>
        <div className="space-y-2">
          <h2 className="text-2xl font-semibold tracking-tight">When to ask a person</h2>
          <p>
            Always, for medicine. Pehchaan helps you read a prescription; your doctor or pharmacist decides. And never eat
            a plant because of a match.
          </p>
        </div>

        <div className="text-base">
          <p className="eyebrow mb-2">For the curious</p>
          {TECH.map((t) => (
            <Disclosure key={t.id} icon={Wrench} title={t.title} hint="Technical details">
              <p className="mb-3 text-sm text-ink-2">{t.summary}</p>
              <ol className="space-y-2.5 text-sm">
                {t.steps.map((s, i) => (
                  <li key={i} className="grid grid-cols-[1.5rem_1fr] gap-2">
                    <span className="font-mono text-xs leading-5 text-ink-3">{i + 1}</span>
                    <span>{s}</span>
                  </li>
                ))}
              </ol>
            </Disclosure>
          ))}
        </div>

        <div className="flex flex-wrap gap-3">
          <ButtonLink variant="primary" href="#/prescription">
            <Camera className="size-5" strokeWidth={1.75} aria-hidden="true" />
            Choose a photo
          </ButtonLink>
          <ButtonLink href="#/">Back to home</ButtonLink>
        </div>
      </section>
    </div>
  )
}

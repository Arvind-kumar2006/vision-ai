import { ChevronRight, Download, Image as ImageIcon, Info, Leaf, Lock, Package, Pill } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { ButtonLink, Hand, PageHead } from '../components/ui'

const APK_URL = 'https://expo.dev/artifacts/eas/JvyrpW83mzQlpGicLWv8QQuLtiSky9k6KTxJI6FwBEA.apk'

const TOOLS = [
  {
    href: '#/prescription',
    icon: Pill,
    title: 'Read a prescription',
    text: 'Medicine names, when to take them, and an allergy check',
  },
  {
    href: '#/product-label',
    icon: Package,
    title: 'Check a food label',
    text: 'Is it healthy? Grade A to E, allergens and additives',
  },
  {
    href: '#/plant',
    icon: Leaf,
    title: 'Identify a plant',
    text: 'Its name and traditional uses, in English, हिंदी and ಕನ್ನಡ',
  },
  {
    href: '#/caption',
    icon: ImageIcon,
    title: 'Caption a photo',
    text: 'One clear sentence about any photo',
  },
]

const STEPS = [
  ['01', 'Pehchaan reads your photo', 'The handwriting, the nutrition table, the leaf or flower.'],
  ['02', 'It checks against real data', 'Medicine lists, food rules and plant records. The names and numbers come from here.'],
  ['03', 'AI explains it simply', 'It only puts the checked result into plain words. It does not make up names or values.'],
]

export default function Home() {
  return (
    <div className="space-y-10">
      <PageHead
        eyebrow="Free · No sign-up · Works on any phone"
        sub="Take a photo of a prescription, a food label, a plant or anything else. Pehchaan tells you what it is, in plain words."
      >
        Photo lo, <Hand>pehchaano</Hand>.
      </PageHead>

      {/* Tools */}
      <section id="tools" aria-labelledby="tools-h" className="space-y-3">
        <h2 id="tools-h" className="eyebrow">
          Tools
        </h2>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {TOOLS.map(({ href, icon: Icon, title, text }) => (
            <li key={href}>
              <a
                href={href}
                className="flex h-full items-center gap-4 rounded-card border border-hairline bg-card p-4 text-ink no-underline transition-colors duration-150 hover:border-control hover:bg-raised/40 lg:flex-col lg:items-start lg:gap-3"
              >
                <span className="grid size-10 shrink-0 place-items-center rounded-control bg-accent-soft text-link">
                  <Icon className="size-5" strokeWidth={1.75} aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{title}</span>
                  <span className="mt-0.5 block text-sm text-ink-2">{text}</span>
                </span>
                <ChevronRight className="size-5 shrink-0 text-ink-3 lg:hidden" strokeWidth={1.75} aria-hidden="true" />
              </a>
            </li>
          ))}
        </ul>
      </section>

      {/* How it works */}
      <section aria-labelledby="how-h" className="space-y-3">
        <div className="flex items-baseline justify-between gap-4">
          <h2 id="how-h" className="eyebrow">
            How it works
          </h2>
          <a href="#/about" className="text-sm font-semibold text-link hover:underline">
            Read more
          </a>
        </div>
        <ol className="divide-y divide-hairline overflow-hidden rounded-card border border-hairline bg-card">
          {STEPS.map(([n, title, text]) => (
            <li key={n} className="flex gap-4 px-4 py-4 sm:px-5">
              <span className="grid size-7 shrink-0 place-items-center rounded-full bg-accent-soft text-sm font-semibold text-link tabular-nums">
                {Number(n)}
              </span>
              <span className="min-w-0">
                <span className="block font-semibold">{title}</span>
                <span className="mt-0.5 block text-ink-2">{text}</span>
              </span>
            </li>
          ))}
        </ol>
      </section>

      {/* App + notes */}
      <section aria-labelledby="app-h" className="space-y-3">
        <h2 className="eyebrow">Android app</h2>
        <div className="flex flex-col gap-6 rounded-card border border-hairline bg-card p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div className="max-w-md space-y-2">
            <h3 id="app-h" className="text-lg font-semibold">
              Keep Pehchaan on your phone
            </h3>
            <p className="text-ink-2">
              Download the app file (APK) and install it, or scan the code with your phone camera.
            </p>
            <div className="pt-3">
              <ButtonLink variant="primary" href={APK_URL} download>
                <Download strokeWidth={1.75} aria-hidden="true" />
                Download the APK
              </ButtonLink>
            </div>
          </div>
          <div className="self-start rounded-media border border-hairline bg-white p-3 sm:self-auto">
            <QRCodeSVG value={APK_URL} size={128} bgColor="#ffffff" fgColor="#14191f" title="QR code for the Pehchaan Android app" />
          </div>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          <p className="flex gap-3 rounded-card border border-hairline bg-card p-4 sm:p-5">
            <Lock className="mt-0.5 size-5 shrink-0 text-sage-ink" strokeWidth={1.75} aria-hidden="true" />
            <span>
              <strong className="font-semibold">Your photo is not kept.</strong> It is processed to give you the answer,
              then deleted.
            </span>
          </p>
          <p className="flex gap-3 rounded-card border border-hairline bg-card p-4 sm:p-5">
            <Info className="mt-0.5 size-5 shrink-0 text-link" strokeWidth={1.75} aria-hidden="true" />
            <span>
              <strong className="font-semibold">Helps you understand, never decides.</strong> Always check medicines with
              a doctor or pharmacist.
            </span>
          </p>
        </div>
      </section>
    </div>
  )
}

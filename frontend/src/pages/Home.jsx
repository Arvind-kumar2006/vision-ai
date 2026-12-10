import { ArrowRight, Camera, Download, Image as ImageIcon, Info, Leaf, Lock, Package, Pill } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { Button, ButtonLink, Hand, PageHead } from '../components/ui'

const APK_URL = 'https://expo.dev/artifacts/eas/JvyrpW83mzQlpGicLWv8QQuLtiSky9k6KTxJI6FwBEA.apk'

const TOOLS = [
  {
    href: '#/prescription',
    icon: Pill,
    title: 'Read a prescription',
    text: 'Medicine names, when to take them, and an allergy check',
    tone: 'bg-accent/45',
  },
  {
    href: '#/product-label',
    icon: Package,
    title: 'Check a food label',
    text: 'Is it healthy? Grade A to E, allergens and additives',
    tone: 'bg-accent-soft',
  },
  {
    href: '#/plant',
    icon: Leaf,
    title: 'Identify a plant',
    text: 'Its name and traditional uses, in English, हिंदी and ಕನ್ನಡ',
    tone: 'bg-sage',
  },
  {
    href: '#/caption',
    icon: ImageIcon,
    title: 'Caption a photo',
    text: 'One clear sentence about any photo',
    tone: 'bg-lav',
  },
]

const STEPS = [
  ['01', 'Pehchaan reads your photo', 'The handwriting, the nutrition table, the leaf or flower.'],
  ['02', 'It checks against real data', 'Medicine lists, food rules and plant records. The names and numbers come from here.'],
  ['03', 'AI explains it simply', 'It only puts the checked result into plain words. It does not make up names or values.'],
]

/** A sample result, drawn in HTML so it stays sharp and readable. */
function PhoneSample() {
  return (
    <div
      aria-label="Example: what a prescription result looks like"
      role="img"
      className="float-slow mx-auto w-full max-w-[19rem] rounded-[2.25rem] border border-hairline bg-card p-3 shadow-float"
    >
      <div className="space-y-3 rounded-[1.6rem] bg-page p-4 text-left">
        <div className="flex items-center justify-between">
          <p className="font-semibold">Prescription</p>
          <span className="rounded-full bg-raised px-2.5 py-0.5 font-mono text-[0.6875rem] uppercase tracking-wide text-ink-3">
            Sample
          </span>
        </div>
        <div className="rounded-2xl bg-accent-soft px-4 py-3 font-hand text-2xl leading-7 text-ink-2">
          <p>Rx</p>
          <p>Amoxicillin 500 1-1-1</p>
          <p>Pan 40 1-0-0</p>
        </div>
        <div className="rounded-2xl bg-sage px-4 py-3">
          <p className="font-semibold">Amoxicillin 500 mg</p>
          <p className="text-sm text-ink-2">3 times a day · 5 days</p>
          <p className="mt-1 text-xs font-medium text-sage-ink">✓ from medicine list</p>
        </div>
        <div className="rounded-2xl border border-danger-line bg-danger-soft px-4 py-3 text-sm">
          <span className="font-semibold text-danger">Penicillin allergy:</span> ask the doctor first
        </div>
      </div>
    </div>
  )
}

export default function Home() {
  const toTools = () => {
    const el = document.getElementById('tools')
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    el?.querySelector('a')?.focus({ preventScroll: true })
  }

  return (
    <div className="space-y-20 sm:space-y-28">
      {/* Hero */}
      <section className="relative isolate pt-4 text-center sm:pt-10">
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 -top-10 -z-10 h-[28rem] overflow-hidden">
          <div className="blob breathe left-[8%] top-10 size-72 bg-accent" />
          <div className="blob breathe right-[6%] top-24 size-80 bg-lav [animation-delay:-3s]" />
        </div>
        <PageHead
          eyebrow="Free · No sign-up · Works on any phone"
          className="mx-auto max-w-3xl [&_h1]:text-[2.75rem] [&_h1]:leading-[1.05] sm:[&_h1]:text-[4rem] [&_p:last-child]:mx-auto"
          sub="Take a photo of a prescription, a food label, a plant or anything else. Pehchaan tells you what it is, in plain words."
        >
          Photo lo, <Hand>pehchaano</Hand>.
        </PageHead>
        <div className="reveal mt-8 flex flex-wrap justify-center gap-3 [animation-delay:120ms]">
          <Button variant="primary" onClick={toTools}>
            <Camera className="size-5" strokeWidth={1.75} aria-hidden="true" />
            Choose a photo
          </Button>
          <ButtonLink href="#/about">How it works</ButtonLink>
        </div>
        <div className="mt-12 sm:mt-16">
          <PhoneSample />
        </div>
      </section>

      {/* Tools */}
      <section id="tools" aria-labelledby="tools-h" className="scroll-mt-24 space-y-8">
        <PageHead as="h2" size="section" eyebrow="Four tools" className="text-center">
          <span id="tools-h">
            What do you want to <Hand>know</Hand>?
          </span>
        </PageHead>
        <ul className="grid gap-4 sm:grid-cols-2">
          {TOOLS.map(({ href, icon: Icon, title, text, tone }) => (
            <li key={href}>
              <a
                href={href}
                className={`group flex h-full items-center gap-4 rounded-card p-5 text-ink no-underline transition-transform duration-200 ease-out hover:-translate-y-0.5 sm:p-7 ${tone}`}
              >
                <span className="grid size-14 shrink-0 place-items-center rounded-full bg-card shadow-sm">
                  <Icon className="size-6" strokeWidth={1.75} aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-lg font-semibold">{title}</span>
                  <span className="mt-0.5 block text-ink-2">{text}</span>
                </span>
                <ArrowRight
                  className="size-5 shrink-0 text-ink-2 transition-transform duration-200 group-hover:translate-x-1"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              </a>
            </li>
          ))}
        </ul>
      </section>

      {/* How it works */}
      <section aria-labelledby="how-h" className="space-y-8">
        <PageHead as="h2" size="section" eyebrow="How it works" className="text-center">
          <span id="how-h">
            Read, check, then <Hand>explain</Hand>
          </span>
        </PageHead>
        <ol className="grid gap-4 md:grid-cols-3">
          {STEPS.map(([n, title, text], i) => (
            <li
              key={n}
              className={`space-y-2 rounded-card p-6 sm:p-7 ${i === 1 ? 'bg-accent-soft' : 'border border-hairline bg-card'}`}
            >
              <p className="font-mono text-sm text-ink-3">{n}</p>
              <p className="text-lg font-semibold">{title}</p>
              <p className="text-ink-2">{text}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* App + notes */}
      <section aria-labelledby="app-h" className="space-y-4">
        <div className="flex flex-col gap-8 rounded-[2rem] bg-dark p-7 text-on-dark sm:flex-row sm:items-center sm:justify-between sm:p-10 dark:border dark:border-hairline">
          <div className="max-w-md space-y-3">
            <p className="eyebrow text-on-dark/60!">Android app</p>
            <h2 id="app-h" className="text-2xl font-semibold tracking-tight sm:text-3xl">
              Keep Pehchaan on your <Hand>phone</Hand>
            </h2>
            <p className="text-on-dark/75">
              Download the app file (APK) and install it, or scan the code with your phone camera.
            </p>
            <div className="pt-2">
              <ButtonLink variant="primary" href={APK_URL} download>
                <Download className="size-5" strokeWidth={1.75} aria-hidden="true" />
                Download the APK
              </ButtonLink>
            </div>
          </div>
          <div className="self-start rounded-3xl bg-white p-4 sm:self-auto">
            <QRCodeSVG value={APK_URL} size={136} bgColor="#ffffff" fgColor="#292524" title="QR code for the Pehchaan Android app" />
          </div>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <p className="flex gap-3 rounded-card bg-sage p-5 sm:p-6">
            <Lock className="mt-0.5 size-5 shrink-0 text-sage-ink" strokeWidth={1.75} aria-hidden="true" />
            <span>
              <strong className="font-semibold">Your photo is not kept.</strong> It is processed to give you the answer,
              then deleted.
            </span>
          </p>
          <p className="flex gap-3 rounded-card bg-lav p-5 sm:p-6">
            <Info className="mt-0.5 size-5 shrink-0 text-lav-ink" strokeWidth={1.75} aria-hidden="true" />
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

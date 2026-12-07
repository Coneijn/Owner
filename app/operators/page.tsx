import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import Header from '@/app/components/Header';
import OperatorCheckoutButton from './checkout-button';
import TerritoryMap from './territory-map';
import { OPERATORS_COPY, type Lang, type OperatorsCopy } from './copy';
import { formatOperatorCount, getOperatorStats, type OperatorStats } from './stats';

type PageProps = {
  searchParams?: Promise<{ lang?: string }>;
};

function resolveLang(lang?: string): Lang {
  return lang === 'en' ? 'en' : 'es';
}

export async function generateMetadata({ searchParams }: PageProps): Promise<Metadata> {
  const params = await searchParams;
  const lang = resolveLang(params?.lang);
  const t = OPERATORS_COPY[lang];

  return {
    title: t.metaTitle,
    description: t.metaDescription,
    alternates: {
      canonical: '/operators',
      languages: {
        es: '/operators',
        en: '/operators?lang=en',
      },
    },
    openGraph: {
      title: t.metaTitle,
      description: t.metaDescription,
      url: '/operators',
    },
  };
}

function Kicker({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-xs font-mono font-bold uppercase tracking-widest text-[#f8ed1a]">{children}</p>
  );
}

const TERRITORIES = [
  { name: 'Memphis, TN', hq: true },
  { name: 'Dallas, TX', hq: false },
  { name: 'Houston, TX', hq: false },
  { name: 'Atlanta, GA', hq: false },
  { name: 'Miami, FL', hq: false },
];

export default async function OperatorsPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const lang = resolveLang(params?.lang);
  const t = OPERATORS_COPY[lang];
  const stats = await getOperatorStats();
  const withLang = (href: string) => `${href}?lang=${lang}`;

  return (
    <div className="min-h-screen bg-[#0a0f1c] text-white font-sans antialiased scroll-smooth">
      <Header lang={lang} activePage="operators" />

      <Hero t={t} lang={lang} stats={stats} />
      <Proof t={t} lang={lang} stats={stats} />
      <HowItWorks t={t} />
      <Included t={t} />
      <Territories t={t} lang={lang} />
      <Pricing t={t} lang={lang} />
      <WhoItsFor t={t} />
      <Faq t={t} />
      <Apply t={t} lang={lang} />

      <footer className="bg-[#1a1a1a] border-t border-gray-800 pb-28 lg:pb-0">
        <div className="max-w-7xl mx-auto px-4 py-12 grid md:grid-cols-3 gap-8 text-sm">
          <div>
            <div className="flex items-center gap-2">
              <span className="relative w-10 h-10 rounded-full overflow-hidden border-2 border-[#f8ed1a] bg-[#f8ed1a]">
                <Image src="/logo.png" alt="Dueño a Dueño" fill className="object-cover" />
              </span>
              <span className="text-lg font-black uppercase tracking-tighter">
                Dueño a <span className="text-[#f8ed1a]">Dueño</span>
              </span>
            </div>
            <p className="mt-3 text-gray-400">{t.footerTag}</p>
          </div>
          <div className="flex flex-col gap-2 text-gray-300">
            {t.footerLinks.map((item) => (
              <Link key={item.href} href={withLang(item.href)} className="hover:text-white">
                {item.label}
              </Link>
            ))}
          </div>
          <div className="text-gray-400">
            <p className="text-white font-bold">{t.footerOperators}</p>
            <a href={`mailto:${t.footerEmail}`} className="mt-2 inline-block text-white hover:text-[#f8ed1a]">
              {t.footerEmail}
            </a>
          </div>
        </div>
        <div className="border-t border-gray-800 py-5 text-center text-xs text-gray-500">{t.copyright}</div>
      </footer>

      <div className="lg:hidden fixed bottom-0 inset-x-0 z-[70] p-3 bg-[#0a0f1c]/90 backdrop-blur border-t border-gray-800">
        <OperatorCheckoutButton
          lang={lang}
          wrapperClassName="block"
          className="flex w-full items-center justify-between bg-[#f8ed1a] text-black rounded-full pl-6 pr-2 py-2 disabled:opacity-60"
        >
          <span>
            <span className="block font-black uppercase tracking-tight leading-tight">{t.claim}</span>
            <span className="block text-xs font-medium">{t.stickyPrice}</span>
          </span>
          <span className="w-11 h-11 rounded-full bg-black text-[#f8ed1a] flex items-center justify-center font-black text-xl">→</span>
        </OperatorCheckoutButton>
      </div>
    </div>
  );
}

function Hero({ t, lang, stats }: { t: OperatorsCopy; lang: Lang; stats: OperatorStats | null }) {
  const cards = [
    stats ? { label: t.soldLabel, value: formatOperatorCount(stats.sold, lang) } : null,
    stats && stats.families > 0 ? { label: t.familiesLabel, value: formatOperatorCount(stats.families, lang) } : null,
  ].filter((card): card is { label: string; value: string } => card !== null);
  return (
    <section className="relative overflow-hidden bg-[radial-gradient(rgba(248,237,26,0.08)_1px,transparent_1px)] [background-size:22px_22px]">
      <div className="absolute -top-40 -right-40 w-[520px] h-[520px] rounded-full bg-[#f8ed1a]/10 blur-3xl" />
      <div className="max-w-7xl mx-auto px-4 pt-14 pb-20 md:pt-24 md:pb-28 grid lg:grid-cols-12 gap-12 items-center relative">
        <div className="lg:col-span-7">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#f8ed1a]/40 bg-[#f8ed1a]/10 px-3 py-1 text-xs font-mono font-bold uppercase tracking-widest text-[#f8ed1a]">
            <span className="w-2 h-2 rounded-full bg-[#f8ed1a] animate-pulse" />
            {t.badge}
          </div>
          <h1 className="mt-6 text-4xl sm:text-5xl md:text-7xl font-black uppercase tracking-tighter leading-[.95]">
            {t.heroTitleA}<br />{t.heroTitleB}<br />
            <span className="text-[#f8ed1a]">{t.heroTitleC}</span>
          </h1>
          <p className="mt-6 text-lg md:text-xl text-gray-300 max-w-2xl">
            {t.heroBodyBefore}<b className="text-white">{t.operator}</b>{t.heroBodyMid}
            <i>{t.rentToOwn}</i>{t.heroBodyAfter}<b className="text-white">{t.exclusive}</b>{t.heroBodyEnd}{' '}
            <span className="text-gray-400">{t.heroBodyNote}</span>
          </p>
          <div className="mt-8 flex flex-col sm:flex-row gap-3">
            <OperatorCheckoutButton
              lang={lang}
              className="bg-[#f8ed1a] text-black font-black uppercase tracking-tight rounded-full px-8 py-4 text-center hover:scale-105 transition shadow-[0_0_0_1px_rgba(248,237,26,0.35),0_20px_60px_-20px_rgba(248,237,26,0.35)] disabled:opacity-60 disabled:hover:scale-100"
            >
              {t.claimArrow}
            </OperatorCheckoutButton>
            <a href="#como" className="border border-gray-600 hover:border-white rounded-full px-8 py-4 text-center font-bold">
              {t.howCta}
            </a>
          </div>
          <div className="mt-10 grid grid-cols-3 gap-4 max-w-xl">
            <div>
              <div className="text-2xl md:text-3xl font-black text-[#f8ed1a]">1</div>
              <div className="text-xs text-gray-400 uppercase tracking-wide">{t.statOperator}</div>
            </div>
            <div>
              <div className="text-2xl md:text-3xl font-black text-[#f8ed1a]">5</div>
              <div className="text-xs text-gray-400 uppercase tracking-wide">{t.statPillars}</div>
            </div>
            <div>
              <div className="text-2xl md:text-3xl font-black text-[#f8ed1a]">1–4</div>
              <div className="text-xs text-gray-400 uppercase tracking-wide">{t.statAgents}</div>
            </div>
          </div>
        </div>
        <div className="lg:col-span-5">
          <div className="relative mx-auto max-w-md">
            <div className="absolute inset-0 rounded-[2rem] bg-[#f8ed1a] rotate-3" />
            <div className="relative rounded-[2rem] bg-[#121826] border border-gray-800 p-6">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono font-bold uppercase tracking-widest text-gray-400">{t.cardKicker}</span>
                <span className="text-[10px] font-mono font-bold uppercase tracking-widest bg-green-500/15 text-green-400 rounded-full px-2 py-1">● {t.cardStatus}</span>
              </div>
              <div className="mt-2 text-3xl font-black uppercase tracking-tighter">
                {t.cardTitle}<span className="text-[#f8ed1a]">{t.cardUsa}</span>
              </div>
              <Image
                src="/logo.png"
                alt=""
                width={192}
                height={192}
                className="w-48 h-48 mx-auto my-4 object-contain drop-shadow-[0_10px_30px_rgba(248,237,26,0.25)]"
              />
              {cards.length > 0 && (
                <div className={`grid gap-3 text-sm ${cards.length > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}>
                  {cards.map((card) => (
                    <div key={card.label} className="rounded-xl bg-[#0a0f1c] p-3">
                      <div className="text-gray-400 text-xs">{card.label}</div>
                      <div className="font-black text-lg">{card.value}</div>
                    </div>
                  ))}
                </div>
              )}
              <OperatorCheckoutButton
                lang={lang}
                wrapperClassName="mt-4 block"
                className="w-full text-center bg-[#f8ed1a] text-black font-black uppercase rounded-full py-3 disabled:opacity-60"
              >
                {t.claimShort}
              </OperatorCheckoutButton>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function Proof({ t, lang, stats }: { t: OperatorsCopy; lang: Lang; stats: OperatorStats | null }) {
  return (
    <section className="border-y border-gray-800 bg-[#121826]">
      <div className="max-w-7xl mx-auto px-4 py-6 flex flex-wrap justify-center md:justify-between gap-x-10 gap-y-3 text-sm text-gray-300">
        <span><b className="text-[#f8ed1a]">{t.proofHq}</b> {t.proofHqValue}</span>
        {stats && <span><b className="text-white">{formatOperatorCount(stats.sold, lang)}</b> {t.proofSold}</span>}
        {stats && <span><b className="text-white">{formatOperatorCount(stats.inventory, lang)}</b> {t.proofInventory}</span>}
      </div>
    </section>
  );
}

function HowItWorks({ t }: { t: OperatorsCopy }) {
  return (
    <section id="como" className="max-w-7xl mx-auto px-4 py-20 md:py-28 scroll-mt-24">
      <Kicker>{t.howKicker}</Kicker>
      <h2 className="mt-3 text-3xl md:text-5xl font-black uppercase tracking-tighter">
        {t.howTitle}<span className="text-[#f8ed1a]">{t.howTitleEm}</span>
      </h2>
      <div className="mt-12 grid md:grid-cols-2 lg:grid-cols-4 gap-5">
        {t.steps.map((step, index) => (
          <div key={step.title} className="rounded-3xl bg-[#121826] border border-gray-800 p-6 hover:border-[#f8ed1a]/60 transition">
            <div className="w-12 h-12 rounded-full bg-[#f8ed1a] text-black font-black text-xl flex items-center justify-center">{index + 1}</div>
            <h3 className="mt-5 text-xl font-black uppercase tracking-tight">{step.title}</h3>
            <p className="mt-2 text-gray-400">{step.body}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

function Included({ t }: { t: OperatorsCopy }) {
  return (
    <section id="incluye" className="bg-[#121826] border-y border-gray-800 scroll-mt-24">
      <div className="max-w-7xl mx-auto px-4 py-20 md:py-28">
        <div className="grid lg:grid-cols-12 gap-10 items-end">
          <div className="lg:col-span-8">
            <Kicker>{t.includedKicker}</Kicker>
            <h2 className="mt-3 text-3xl md:text-5xl font-black uppercase tracking-tighter">
              {t.includedTitle}<span className="text-[#f8ed1a]">{t.includedTitleEm}</span>
            </h2>
            <p className="mt-4 text-gray-400 max-w-2xl">{t.includedBody}</p>
          </div>
          <div className="lg:col-span-4 hidden lg:flex justify-end">
            <Image src="/operators/frog-apply.png" alt="" width={160} height={160} className="w-40 h-40" />
          </div>
        </div>
        <div className="mt-12 grid sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {t.pillars.map((pillar) => (
            <div key={pillar.title} className="rounded-3xl bg-[#0a0f1c] border border-gray-800 p-6 flex flex-col">
              <div className="flex items-center justify-between">
                <span className="text-3xl">{pillar.icon}</span>
                {pillar.included && (
                  <span className="text-[10px] font-mono font-bold uppercase tracking-widest bg-[#f8ed1a] text-black rounded-full px-2 py-1">
                    {t.includedBadge}
                  </span>
                )}
              </div>
              <h3 className="mt-4 text-xl font-black uppercase tracking-tight">{pillar.title}</h3>
              <p className="mt-2 text-gray-400">{pillar.body}</p>
            </div>
          ))}
        </div>
        <div className="mt-4 rounded-3xl bg-[#f8ed1a] text-black p-7 md:p-8 flex flex-col md:flex-row items-center gap-6">
          <div className="text-5xl md:text-6xl font-black leading-none">+</div>
          <div className="flex-1 text-center md:text-left">
            <div className="text-xs font-mono font-bold uppercase tracking-widest">{t.brandKicker}</div>
            <h3 className="mt-2 text-2xl md:text-4xl font-black uppercase tracking-tighter leading-none">{t.brandTitle}</h3>
            <p className="mt-3 font-medium max-w-2xl">{t.brandBody}</p>
          </div>
          <Image src="/logo.png" alt="" width={160} height={160} className="w-32 md:w-40 h-auto" />
        </div>
      </div>
    </section>
  );
}

function Territories({ t, lang }: { t: OperatorsCopy; lang: Lang }) {
  return (
    <section id="territorios" className="max-w-7xl mx-auto px-4 py-20 md:py-28 scroll-mt-24">
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-6">
        <div>
          <Kicker>{t.mapKicker}</Kicker>
          <h2 className="mt-3 text-3xl md:text-5xl font-black uppercase tracking-tighter">
            {t.mapTitle}<span className="text-[#f8ed1a]">{t.mapTitleEm}</span>
          </h2>
          <p className="mt-4 text-gray-400 max-w-xl">{t.mapBody}</p>
        </div>
        <div className="flex gap-5 text-sm">
          <span className="flex items-center gap-2"><span className="w-3 h-3 rounded-full bg-[#f8ed1a]" /> {t.legendHq}</span>
          <span className="flex items-center gap-2"><span className="w-3 h-3 rounded-full bg-green-400" /> {t.legendOpen}</span>
        </div>
      </div>
      <div className="mt-10 rounded-[2rem] bg-[#121826] border border-gray-800 p-4 md:p-10 relative">
        <span className="inline-block mb-3 md:mb-0 md:absolute md:top-4 md:right-4 text-[10px] font-mono font-bold uppercase tracking-widest text-gray-500 border border-gray-700 rounded-full px-2 py-1">
          {t.mapNote}
        </span>
        <TerritoryMap lang={lang} />
      </div>
      <div className="mt-6 grid grid-cols-2 md:grid-cols-5 gap-3 text-sm">
        {TERRITORIES.map((city) => (
          <div
            key={city.name}
            className={`rounded-2xl p-4 ${city.hq ? 'border border-[#f8ed1a]/50 bg-[#f8ed1a]/10' : 'border border-gray-800 bg-[#121826]'} ${city.name === 'Miami, FL' ? 'col-span-2 md:col-span-1' : ''}`}
          >
            <div className="font-black">{city.name}</div>
            <div className={`text-xs font-mono font-bold uppercase ${city.hq ? 'text-[#f8ed1a]' : 'text-green-400'}`}>
              {city.hq ? t.hqStatus : t.openStatus}
            </div>
          </div>
        ))}
      </div>
      <p className="mt-4 text-xs text-gray-500">{t.mapFoot}</p>
    </section>
  );
}

function Pricing({ t, lang }: { t: OperatorsCopy; lang: Lang }) {
  return (
    <section id="precio" className="border-y border-gray-800 bg-[#121826] bg-[radial-gradient(rgba(248,237,26,0.08)_1px,transparent_1px)] [background-size:22px_22px] scroll-mt-24">
      <div className="max-w-7xl mx-auto px-4 py-20 md:py-28">
        <div className="text-center">
          <Kicker>{t.priceKicker}</Kicker>
          <h2 className="mt-3 text-3xl md:text-5xl font-black uppercase tracking-tighter">
            {t.priceTitle}<span className="text-[#f8ed1a]">{t.priceTitleEm}</span>
          </h2>
        </div>
        <div className="mt-12 max-w-4xl mx-auto rounded-[2rem] bg-[#0a0f1c] border border-[#f8ed1a]/50 shadow-[0_0_0_1px_rgba(248,237,26,0.35),0_20px_60px_-20px_rgba(248,237,26,0.35)] overflow-hidden grid md:grid-cols-2">
          <div className="p-8 md:p-10">
            <div className="text-xs font-mono font-bold uppercase tracking-widest text-gray-400">{t.oneTime}</div>
            <div className="mt-3 text-6xl md:text-7xl font-black tracking-tighter">$10,000</div>
            <ul className="mt-6 space-y-3 text-gray-200">
              {t.oneTimeItems.map((item) => (
                <li key={item} className="flex gap-3"><span className="text-[#f8ed1a] font-black">✓</span> {item}</li>
              ))}
            </ul>
          </div>
          <div className="p-8 md:p-10 bg-[#f8ed1a] text-black">
            <div className="text-xs font-mono font-bold uppercase tracking-widest">{t.monthlyKicker}</div>
            <div className="mt-3 flex items-end gap-1">
              <span className="text-6xl md:text-7xl font-black tracking-tighter">$99</span>
              <span className="text-xl font-bold mb-2">{t.perMonth}</span>
            </div>
            <ul className="mt-6 space-y-3 font-medium">
              {t.monthlyItems.map((item) => (
                <li key={item} className="flex gap-3"><span className="font-black">✓</span> {item}</li>
              ))}
            </ul>
            <OperatorCheckoutButton
              lang={lang}
              wrapperClassName="mt-8 block"
              className="w-full text-center bg-black text-[#f8ed1a] font-black uppercase rounded-full py-4 hover:scale-[1.02] transition disabled:opacity-60 disabled:hover:scale-100"
            >
              {t.payNow}
            </OperatorCheckoutButton>
          </div>
        </div>
        <p className="mt-6 text-center text-xs text-gray-500">{t.priceNote}</p>
      </div>
    </section>
  );
}

function WhoItsFor({ t }: { t: OperatorsCopy }) {
  return (
    <section className="max-w-7xl mx-auto px-4 py-20 md:py-28 grid lg:grid-cols-2 gap-12">
      <div>
        <Kicker>{t.whoKicker}</Kicker>
        <h2 className="mt-3 text-3xl md:text-5xl font-black uppercase tracking-tighter">
          {t.whoTitle}<span className="text-[#f8ed1a]">{t.whoTitleEm}</span>
        </h2>
        <p className="mt-4 text-gray-400">{t.whoBody}</p>
      </div>
      <div className="grid sm:grid-cols-2 gap-4 content-start">
        {t.traits.map((trait) => (
          <div key={trait.title} className="rounded-2xl border border-gray-800 p-5">
            <div className="text-[#f8ed1a] font-black text-lg">{trait.title}</div>
            <p className="text-gray-400 text-sm mt-1">{trait.body}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

function Faq({ t }: { t: OperatorsCopy }) {
  return (
    <section id="faq" className="bg-[#121826] border-y border-gray-800 scroll-mt-24">
      <div className="max-w-3xl mx-auto px-4 py-20 md:py-28">
        <div className="text-center"><Kicker>{t.faqKicker}</Kicker></div>
        <h2 className="mt-3 text-3xl md:text-5xl font-black uppercase tracking-tighter text-center">{t.faqTitle}</h2>
        <div className="mt-10 space-y-3">
          {t.faqs.map((item, index) => (
            <details key={item.q} open={index === 0 || undefined} className="group rounded-2xl bg-[#0a0f1c] border border-gray-800 p-5">
              <summary className="flex justify-between items-center cursor-pointer font-bold text-lg list-none [&::-webkit-details-marker]:hidden">
                {item.q}
                <span className="text-[#f8ed1a] text-2xl transition group-open:rotate-45">+</span>
              </summary>
              <p className="mt-3 text-gray-400">{item.a}</p>
            </details>
          ))}
        </div>
        <p className="mt-6 text-xs text-gray-500 text-center">{t.faqLegal}</p>
      </div>
    </section>
  );
}

function Apply({ t, lang }: { t: OperatorsCopy; lang: Lang }) {
  return (
    <section id="aplicar" className="relative overflow-hidden scroll-mt-24">
      <div className="absolute inset-0 bg-[radial-gradient(rgba(248,237,26,0.08)_1px,transparent_1px)] [background-size:22px_22px]" />
      <div className="max-w-7xl mx-auto px-4 py-20 md:py-28 grid lg:grid-cols-2 gap-12 items-center relative">
        <div>
          <Kicker>{t.applyKicker}</Kicker>
          <h2 className="mt-3 text-4xl md:text-6xl font-black uppercase tracking-tighter leading-[.95]">
            {t.applyTitle}<br /><span className="text-[#f8ed1a]">{t.applyTitleEm}</span>
          </h2>
          <p className="mt-5 text-gray-300 text-lg max-w-md">{t.applyBody}</p>
          <Image src="/operators/frog-apply.png" alt="" width={256} height={256} className="mt-8 w-48 md:w-64 h-auto" />
        </div>
        <div id="pagar" className="rounded-[2rem] bg-[#121826] border border-[#f8ed1a]/50 p-6 md:p-8 shadow-[0_0_0_1px_rgba(248,237,26,0.35),0_20px_60px_-20px_rgba(248,237,26,0.35)]">
          <div className="text-xs font-mono font-bold uppercase tracking-widest text-gray-400">{t.paywall.dueToday}</div>
          <div className="mt-2 text-5xl md:text-6xl font-black tracking-tighter">$10,000</div>
          <ul className="mt-4 space-y-2 text-sm text-gray-200">
            {t.oneTimeItems.map((item) => (
              <li key={item} className="flex gap-2"><span className="text-[#f8ed1a] font-black">✓</span> {item}</li>
            ))}
          </ul>
          <div className="mt-6 text-xs font-mono font-bold uppercase tracking-widest text-[#f8ed1a]">{t.paywall.thenLabel}</div>
          <div className="mt-1 flex items-end gap-1">
            <span className="text-4xl font-black tracking-tighter">$99</span>
            <span className="text-lg font-bold mb-1 text-gray-300">{t.paywall.perMonth}</span>
          </div>
          <ul className="mt-4 space-y-2 text-sm text-gray-200">
            {t.monthlyItems.map((item) => (
              <li key={item} className="flex gap-2"><span className="text-[#f8ed1a] font-black">✓</span> {item}</li>
            ))}
          </ul>
          <p className="mt-5 text-sm text-gray-400">{t.paywall.collects}</p>
          <OperatorCheckoutButton
            lang={lang}
            wrapperClassName="mt-6 block"
            className="w-full bg-[#f8ed1a] text-black font-black uppercase tracking-tight rounded-full py-4 text-lg hover:scale-[1.01] transition disabled:opacity-60 disabled:hover:scale-100"
          >
            {t.paywall.submit}
          </OperatorCheckoutButton>
          <p className="mt-3 text-xs text-gray-500 text-center">{t.paywall.consent}</p>
        </div>
      </div>
    </section>
  );
}

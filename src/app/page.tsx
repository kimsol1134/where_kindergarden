import { DataSourceNote } from '@/components/DataSourceNote';
import { Header } from '@/components/landing/Header';
import { landingSchools } from '@/lib/landing-schools';
import { Hero } from '@/components/landing/Hero';
import { Features } from '@/components/landing/Features';
import { Stats } from '@/components/landing/Stats';
import { FAQ } from '@/components/landing/FAQ';
import { CTA } from '@/components/landing/CTA';
import { Footer } from '@/components/landing/Footer';
import { FAQJsonLd } from '@/components/JsonLd';
import { parentFAQ } from '@/lib/parent-faq';

const FAQ_DATA = parentFAQ.map(({ question, answer }) => ({
  questionName: question, acceptedAnswerText: answer,
}));

export default function Home() {
  const { districts, example } = landingSchools();
  return (
    <div className="min-h-screen font-sans [overflow-wrap:anywhere] text-[var(--brand-ink)]">
      <Header />
      <main>
        <Hero districts={districts} />
        <Features example={example} />
        <Stats />
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8"><DataSourceNote /></div>
        <FAQ />
        <CTA />
      </main>
      <Footer />
      <FAQJsonLd mainEntity={FAQ_DATA} />
    </div>
  );
}

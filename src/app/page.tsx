import { Header } from '@/components/landing/Header';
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
  return (
    <div className="min-h-screen font-sans text-[var(--brand-ink)]">
      <Header />
      <main>
        <Hero />
        <Features />
        <Stats />
        <FAQ />
        <CTA />
      </main>
      <Footer />
      <FAQJsonLd mainEntity={FAQ_DATA} />
    </div>
  );
}

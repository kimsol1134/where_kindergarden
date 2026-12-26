'use client';

import { useState } from 'react';
import ChevronDown from 'lucide-react/dist/esm/icons/chevron-down';
import { parentFAQ } from '@/lib/parent-faq';
import { cn } from '@/lib/utils';

export function FAQ() {
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  const toggleFAQ = (index: number) => {
    setOpenIndex(openIndex === index ? null : index);
  };

  return (
    <section id="faq" className="py-24">
      <div className="mx-auto max-w-3xl px-4 text-center sm:px-6 lg:px-8">
        <h2 className="mb-12 text-3xl font-bold tracking-[-0.04em] text-[var(--brand-ink)]">
          자주 묻는 질문
        </h2>

        <div className="space-y-4 text-left">
          {parentFAQ.map((faq, index) => (
            <div
              key={index}
              className="group brand-card rounded-[1.75rem] transition-colors hover:border-[rgba(78,169,109,0.42)]"
            >
              <button
                onClick={() => toggleFAQ(index)}
                aria-expanded={openIndex === index}
                aria-controls={'faq-panel-' + index}
                className="flex w-full cursor-pointer items-center justify-between p-6 text-left"
              >
                <h3 className="font-bold text-[var(--brand-ink)]">{faq.question}</h3>
                <ChevronDown
                  className={cn(
                    'h-5 w-5 shrink-0 text-[var(--brand-ink-soft)] transition-transform duration-300 group-hover:text-[var(--brand-leaf)]',
                    openIndex === index && 'rotate-180'
                  )}
                />
              </button>
              <div
                id={'faq-panel-' + index}
                aria-hidden={openIndex !== index}
                className={cn(
                  'grid transition-[grid-template-rows] duration-300 ease-out',
                  openIndex === index ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
                )}
              >
                <div className="overflow-hidden">
                  <p className="px-6 pb-6 text-sm leading-relaxed text-[var(--brand-ink-soft)]">
                    {faq.answer}
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

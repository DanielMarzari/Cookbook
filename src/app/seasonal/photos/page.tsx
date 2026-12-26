import Link from 'next/link';
import ProducePhotoDesk, { type ProduceRow } from '@/components/seasonal/ProducePhotoDesk';
import { ALL_PRODUCE } from '@/data/seasonal-regional';
import { produceSlug } from '@/lib/seasonal/photos';

export const metadata = { title: 'Produce photos · Seasonal · Cookbook' };

/**
 * Pictures for the produce calendar.
 *
 * Every crop the calendar can name, not just the ones in season today — a
 * picture taken in December for something that only shows in June needs
 * somewhere to go when you have it, not when the month comes round.
 */
export default function SeasonalPhotosPage() {
  const rows: ProduceRow[] = ALL_PRODUCE.map((p) => ({
    slug: produceSlug(p.name),
    name: p.name,
    family: p.family,
    months: p.months,
  }));

  return (
    <div className="max-w-[1680px] mx-auto px-4 md:px-8 xl:px-12 pb-24">
      <div className="pt-10 md:pt-16 pb-6">
        <p className="text-[11px] uppercase tracking-[0.16em] text-text-secondary mb-3">
          Seasonal · what the calendar looks like
        </p>
        <h1 className="text-[34px] md:text-[52px] leading-[1.02] tracking-[-0.02em] font-normal text-text mb-4">
          Produce photos
        </h1>
      </div>

      <nav className="flex gap-6 border-b border-border pb-2.5 mb-8 text-[13.5px]">
        <Link href="/seasonal" className="text-text-secondary hover:text-text transition-colors">
          The calendar
        </Link>
        <span className="text-text border-b border-text -mb-[11px] pb-2.5">Produce photos</span>
      </nav>

      <p className="text-[13px] text-text-secondary leading-[1.6] max-w-[70ch] mb-8">
        <span className="text-text">{rows.length}</span> crops the calendar can name — all of them, not just
        what is in season today, so a picture has somewhere to go the moment you have it. Paste a URL or
        upload a file and it goes live immediately. Pictures are stored as supplied; nothing is cut out or
        recoloured. A crop with no picture shows its name instead, which is no worse than a wrong photograph.
      </p>

      <ProducePhotoDesk rows={rows} />
    </div>
  );
}

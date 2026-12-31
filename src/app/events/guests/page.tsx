import { redirect } from 'next/navigation';
import EventsNav from '@/components/events/EventsNav';
import PeopleRoster from '@/components/events/PeopleRoster';
import { dinnerCounts, listPeople, suggestFromReplies } from '@/lib/events/store';
import { getSessionUser } from '@/lib/session';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Guests · Dinners · Cookbook' };

/**
 * The guest book.
 *
 * A static segment, so it wins over /events/[id] — a dinner's id is a uuid and
 * could never be the word "guests", but the resolution order is what makes that
 * safe rather than lucky.
 */
export default async function GuestsPage() {
  const user = await getSessionUser();
  if (!user) redirect('/login');

  const people = listPeople(user.id);
  const counts = Object.fromEntries(dinnerCounts(user.id));
  const suggestions = suggestFromReplies(user.id);

  return (
    <div className="max-w-5xl mx-auto px-4 md:px-8 pb-24">
      <div className="pt-10 md:pt-14">
        <h1 className="text-[34px] md:text-[52px] leading-[1.05] tracking-[-0.02em] font-normal m-0">Guests</h1>
        <p className="max-w-[62ch] text-[15px] leading-relaxed text-text-secondary mt-3 mb-0">
          What you know about the people you cook for, kept between dinners. Write it down once and
          every menu you build gets checked against it — including the things nobody remembers to
          mention on an invitation.
        </p>
      </div>

      <EventsNav />

      <PeopleRoster people={people} counts={counts} suggestions={suggestions} />
    </div>
  );
}

import { buildTodoReport } from '@/lib/todos';
import TodoList from '@/components/TodoList';
import { getSessionUser } from '@/lib/session';
import { redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'To-do · Cookbook' };

export default async function TodoPage() {
  // Owner-only at the edge as well; stated here so the page is safe on its own
  // terms and not merely because the proxy is configured correctly.
  const user = await getSessionUser();
  if (!user || user.role !== 'owner') redirect('/');
  const report = buildTodoReport(user.id);

  return (
    <div className="max-w-5xl mx-auto px-4 md:px-8 pb-24">
      <div className="pt-10 md:pt-14">
        <h1 className="text-[34px] md:text-[52px] leading-[1.05] tracking-[-0.02em] font-normal m-0">To-do</h1>
        <p className="max-w-[62ch] text-[15px] leading-relaxed text-text-secondary mt-3 mb-0">
          Nothing here was written by hand. Each line is something the library is missing, found
          by looking at it — fill the gap and the line is gone the next time this page loads.
          Where a gap is deliberate, set it aside and it stops asking.
        </p>
      </div>

      <TodoList
        groups={report.groups}
        recipeCount={report.recipeCount}
        ingredientCount={report.ingredientCount}
      />
    </div>
  );
}

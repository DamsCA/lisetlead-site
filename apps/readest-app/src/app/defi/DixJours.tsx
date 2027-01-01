import clsx from 'clsx';
import { LuCheck } from 'react-icons/lu';

/** The days a reader needs, a mark for each: « 3 jours sur 10 » at a glance. */
export const DixJours = ({ faits, total }: { faits: number; total: number }) => (
  <ol
    className='grid gap-[3px]'
    style={{ gridTemplateColumns: `repeat(${total}, minmax(0, 1fr))` }}
    aria-hidden='true'
  >
    {Array.from({ length: total }, (_, i) => (
      <li
        key={i}
        className={clsx(
          'font-display flex aspect-square items-center justify-center rounded-full text-xs font-bold leading-none tabular-nums',
          i < faits
            ? 'bg-[#e8c06a] text-[#101728]'
            : 'bg-white/[0.07] text-[#f3ecdd]/60 ring-1 ring-inset ring-white/10',
        )}
      >
        {i < faits ? <LuCheck strokeWidth={3.5} className='h-3.5 w-3.5' /> : i + 1}
      </li>
    ))}
  </ol>
);

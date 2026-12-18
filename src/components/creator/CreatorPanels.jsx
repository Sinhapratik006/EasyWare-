import Link from 'next/link';
import { CalendarDays, Clapperboard, Flame, HandCoins, Image as ImageIcon } from 'lucide-react';
import { CREATOR_TOOLS } from '../../creator';

const ICONS = { clips: Clapperboard, planner: CalendarDays, research: Flame, studio: ImageIcon, deals: HandCoins };

// Laid out like a comic page: two wide panels, then three.
export default function CreatorPanels() {
  return (
    <ul className="grid grid-cols-1 sm:grid-cols-6 gap-5">
      {CREATOR_TOOLS.map((tool, i) => {
        const Icon = ICONS[tool.id];
        return (
          <li key={tool.id} className={i < 2 ? 'sm:col-span-3' : 'sm:col-span-2'}>
            <Link href={`/creator/${tool.id}`} className={`panel flex flex-col h-full p-5 ${tool.color}`}>
              <Icon size={44} strokeWidth={2.2} aria-hidden="true" className="mb-4" />
              <span className="display text-2xl sm:text-3xl">{tool.name}</span>
              <span className="mt-2 font-bold">{tool.desc}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

import Link from 'next/link';
import { CalendarDays, Clapperboard, Flame, HandCoins, Image as ImageIcon, PenLine } from 'lucide-react';
import { CREATOR_TOOLS } from '../../creator';

const ICONS = { clips: Clapperboard, planner: CalendarDays, research: Flame, studio: ImageIcon, deals: HandCoins, 'x-posts': PenLine };

export default function CreatorPanels() {
  return (
    <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
      {CREATOR_TOOLS.map(tool => {
        const Icon = ICONS[tool.id];
        return (
          <li key={tool.id}>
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

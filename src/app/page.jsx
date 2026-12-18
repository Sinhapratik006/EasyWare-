import Link from 'next/link';
import CreatorPanels from '../components/creator/CreatorPanels';
import PageShell from '../components/ui/PageShell';
import { COFFEE_USERNAME, SPONSOR_CONTACT, SPONSOR_SLOTS, SPONSORS } from '../config/support';
import StandardTemplate from '../templates/StandardTemplate';
import { STANDARD_TEMPLATES } from '../templates/standardTemplates';
import { CATEGORIES, TOOLS, toolHref } from '../tools';

const SAMPLE_TEMPLATE = STANDARD_TEMPLATES.find(t => t.id === 'corporate');
const SAMPLE_RESUME = {
  fullName: 'Alex Morgan',
  email: 'alex@example.com',
  phone: '+91 98765 43210',
  location: 'Pune, India',
  linkedin: 'https://linkedin.com/in/example',
  summary: 'Software engineer with five years of experience building web products for finance and retail teams.',
  experience: [
    { title: 'Senior Software Engineer', company: 'Acme Corp', startDate: 'Jan 2022', endDate: '', description: 'Led the move of the billing platform to smaller services\nReduced page load time by 40%\nMentored three junior engineers' },
    { title: 'Software Engineer', company: 'Globex', startDate: 'Jun 2019', endDate: 'Dec 2021', description: 'Built reporting tools used by the finance team\nAdded automated tests to the payment flow' },
  ],
  education: [{ degree: 'B.Tech, Computer Science', school: 'Example University', year: '2019', gpa: '8.7' }],
  skills: ['JavaScript', 'React', 'Node.js', 'Python', 'PostgreSQL', 'Docker'],
  projects: [{ name: 'Budget App', tech: 'React, Firebase', description: 'Tracks monthly spending and exports reports.' }],
};

function Intro() {
  return (
    <section className="panel mb-10 grid grid-cols-1 lg:grid-cols-[1.15fr_1fr] overflow-hidden">
      <div className="flex flex-col items-start p-5 sm:p-8 fill-cyan">
        <p className="bubble text-(--text) font-bold">Hey, what are we making today?</p>
        <h1 className="display mt-8 text-4xl sm:text-6xl">Tools for creators, coders and job hunters</h1>
        <p className="mt-4 max-w-prose text-lg font-bold">
          Cut clips, plan posts, design thumbnails, track sponsors, build a resume and fix messy JSON.
        </p>
        <div className="flex flex-wrap gap-3 mt-6">
          <Link href="/creator" className="btn btn-primary">Open creator tools</Link>
          <Link href="/resume" className="btn btn-secondary">Build your resume</Link>
        </div>
      </div>
      {/* A real template, shrunk to fit. "inert" keeps its sample links out of reach. */}
      <div inert aria-hidden="true" className="relative h-64 lg:h-auto overflow-hidden border-t-3 lg:border-t-0 lg:border-l-3 border-(--ink) fill-pink">
        <div className="absolute top-8 left-8 right-[-20%] h-[130%] overflow-hidden border-3 border-(--ink) bg-white rotate-3">
          <div className="absolute top-0 left-0 w-[170%] origin-top-left scale-[0.588]">
            <StandardTemplate data={SAMPLE_RESUME} config={SAMPLE_TEMPLATE} />
          </div>
        </div>
      </div>
    </section>
  );
}

function Creator() {
  return (
    <section aria-labelledby="creator" className="pb-10">
      <h2 id="creator" className="display mb-5 text-3xl sm:text-4xl">For creators</h2>
      <CreatorPanels />
    </section>
  );
}

function Tools() {
  return (
    <section aria-labelledby="tools" className="pb-10">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 mb-5">
        <h2 id="tools" className="display text-3xl sm:text-4xl">All tools</h2>
        <Link href="/tools" className="font-bold text-(--primary) underline">Search all {TOOLS.length} tools</Link>
      </div>
      <div className="panel p-5 sm:p-6 sm:columns-2 lg:columns-3 gap-8">
        {CATEGORIES.map(category => (
          <div key={category.name} className="mb-7 break-inside-avoid">
            <h3 className="display mb-2 text-xl">{category.name}</h3>
            <ul>
              {category.tools.map(tool => (
                <li key={tool.id}>
                  <Link href={toolHref(tool)} prefetch={false} className="block py-1 hover:text-(--primary) hover:underline">
                    {tool.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}

function Sponsor({ name, url, logo }) {
  return (
    <a href={url} target="_blank" rel="sponsored noopener noreferrer"
      className="flex items-center justify-center h-20 px-5 border border-(--ink) bg-white text-[#141414] font-bold hover:bg-[#ffd83d]">
      {logo ? <img src={logo} alt={name} className="max-h-12 max-w-full object-contain" /> : name}
    </a>
  );
}

function OpenSlot() {
  const style = 'flex items-center justify-center h-20 px-3 border border-dashed border-(--border-strong) bg-(--surface-alt) font-bold text-(--muted)';
  return SPONSOR_CONTACT
    ? <a href={SPONSOR_CONTACT} className={`${style} hover:border-(--primary) hover:text-(--primary)`}>Your logo here</a>
    : <div className={style}>Available</div>;
}

function Sponsors() {
  const openSlots = Math.max(0, SPONSOR_SLOTS - SPONSORS.length);
  return (
    <aside aria-labelledby="sponsors" className="pb-10 lg:col-start-2 lg:row-start-1 lg:row-span-2">
      <div className="panel lg:sticky lg:top-8">
        <h2 id="sponsors" className="display px-4 py-2 border-b-3 border-(--ink) text-2xl fill-green">Sponsors</h2>
        <ul className="grid grid-cols-2 lg:grid-cols-1 gap-3 p-4">
          {SPONSORS.map(sponsor => <li key={sponsor.name}><Sponsor {...sponsor} /></li>)}
          {Array.from({ length: openSlots }, (_, i) => <li key={`open-${i}`}><OpenSlot /></li>)}
        </ul>
        {SPONSOR_CONTACT && <a href={SPONSOR_CONTACT} className="btn btn-secondary mx-4 mb-4 flex">Become a sponsor</a>}
      </div>
    </aside>
  );
}

function Coffee() {
  return (
    <section aria-labelledby="coffee" className="panel flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6 mb-4 fill-pink">
      <div>
        <h2 id="coffee" className="display text-3xl">Buy me a coffee</h2>
        <p className="mt-1 font-bold">If Easyware helped you, a small one-time payment helps keep it running.</p>
      </div>
      {COFFEE_USERNAME ? (
        <a href={`https://buymeacoffee.com/${encodeURIComponent(COFFEE_USERNAME)}`} target="_blank" rel="noopener noreferrer"
          className="btn btn-primary">
          Buy me a coffee
        </a>
      ) : (
        <button className="btn btn-primary">Buy</button>
      )}
    </section>
  );
}

export default function HomePage() {
  return (
    <PageShell>
      {/* Large screens: sponsors in a right column. Small screens: sponsors after the intro. */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_240px] lg:gap-x-8">
        <Intro />
        <Sponsors />
        <div className="min-w-0">
          <Creator />
          <Tools />
          <Coffee />
        </div>
      </div>
    </PageShell>
  );
}

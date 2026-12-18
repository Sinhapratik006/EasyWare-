'use client';

import { useState } from 'react';
import Link from 'next/link';
import { CATEGORIES, TOOLS, toolHref } from '../../tools';

export default function ToolList() {
  const [query, setQuery] = useState('');

  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const groups = CATEGORIES
    .map(category => ({
      ...category,
      tools: category.tools.filter(tool => {
        const haystack = `${tool.name} ${tool.desc} ${category.name}`.toLowerCase();
        return words.every(word => haystack.includes(word));
      }),
    }))
    .filter(category => category.tools.length > 0);

  return (
    <>
      <h1 className="display text-4xl sm:text-5xl">Tools</h1>
      <p className="mt-2 text-lg font-bold">
        {TOOLS.length} free tools. Most run fully in your browser. A tool that sends something elsewhere says so on its page.
      </p>
      <input type="search" aria-label="Search tools" placeholder="Search tools" value={query}
        onChange={e => setQuery(e.target.value)} className="field mt-5 max-w-md" />

      {groups.map(category => (
        <section key={category.name} className="mt-8">
          <h2 className="display mb-3 text-2xl">{category.name}</h2>
          <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {category.tools.map(tool => (
              <li key={tool.id}>
                <Link href={toolHref(tool)} prefetch={false}
                  className="panel block h-full px-4 py-3">
                  <span className="block font-bold">{tool.name}{(tool.ask || tool.sends) && <span className="ml-2 px-1.5 text-xs fill-yellow border border-(--ink)">AI</span>}</span>
                  <span className="block mt-0.5 text-sm text-(--muted)">{tool.desc}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {groups.length === 0 && <p className="mt-8 font-bold">No tools match “{query}”.</p>}
    </>
  );
}

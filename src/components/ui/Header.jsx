'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Moon, Sun } from 'lucide-react';
import { useResume } from '../../context/useResume';
import ResetButton from './ResetButton';

function NavLink({ href, active, children }) {
  return (
    <Link href={href} aria-current={active ? 'page' : undefined}
      className={`flex items-center h-full px-1.5 sm:px-3 font-bold ${active
        ? 'fill-yellow'
        : 'hover:bg-(--primary-soft)'}`}>
      {children}
    </Link>
  );
}

export default function Header() {
  const { isDark, setIsDark, previewMode, setPreviewMode } = useResume();
  const pathname = usePathname();
  const onResume = pathname === '/resume';

  return (
    <header className="no-print h-14 shrink-0 flex items-center justify-between gap-2 px-3 sm:px-5 border-b-3 border-(--ink) bg-(--surface)">
      <div className="flex items-center gap-2 sm:gap-5 h-full">
        <Link href="/" aria-label="Easyware home" className="shrink-0">
          <img src="/favicon.svg" alt="" width={32} height={32} className="sm:hidden" />
          <span className="display hidden sm:inline text-3xl">Easyware</span>
        </Link>
        <nav aria-label="Main" className="flex items-center h-full">
          <NavLink href="/creator" active={pathname.startsWith('/creator')}>Creator</NavLink>
          <NavLink href="/resume" active={onResume}>Resume</NavLink>
          <NavLink href="/tools" active={pathname.startsWith('/tools')}>Tools</NavLink>
        </nav>
      </div>

      <div className="flex items-center gap-1">
        {onResume && (
          <>
            <button onClick={() => setPreviewMode(!previewMode)} className="btn btn-secondary lg:hidden">
              {previewMode ? 'Edit' : 'Preview'}
            </button>
            <ResetButton className="hidden lg:inline-flex" />
          </>
        )}
        <button onClick={() => setIsDark(!isDark)} className={`btn btn-text ${onResume ? 'hidden sm:inline-flex' : ''}`}
          aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}>
          {isDark ? <Sun size={17} /> : <Moon size={17} />}
        </button>
      </div>
    </header>
  );
}

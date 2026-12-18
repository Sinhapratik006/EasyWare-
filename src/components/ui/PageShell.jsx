import Header from './Header';

// Header plus a scrolling, centered page. Used by every page except the resume editor.
export default function PageShell({ children }) {
  return (
    <div className="flex flex-col h-dvh">
      <Header />
      <main className="flex-1 overflow-y-auto">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8">{children}</div>
      </main>
    </div>
  );
}

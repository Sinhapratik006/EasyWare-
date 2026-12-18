import CreatorPanels from '../../components/creator/CreatorPanels';

export const metadata = {
  title: 'Creator tools - Easyware',
  description: 'Make clips, plan posts, research hooks, design thumbnails and track sponsor deals.',
};

export default function CreatorPage() {
  return (
    <>
      <h1 className="display text-4xl sm:text-5xl">Creator tools</h1>
      <p className="mt-2 mb-6 text-lg font-bold">Find ideas, make content and get paid for it. No account needed.</p>
      <CreatorPanels />
    </>
  );
}

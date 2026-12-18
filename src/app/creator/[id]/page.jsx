import Link from 'next/link';
import ClipMaker from '../../../components/creator/ClipMaker';
import ContentPlanner from '../../../components/creator/ContentPlanner';
import DealManager from '../../../components/creator/DealManager';
import ThumbnailStudio from '../../../components/creator/ThumbnailStudio';
import ViralResearch from '../../../components/creator/ViralResearch';
import XPostMaker from '../../../components/creator/XPostMaker';
import { BrowserOnly } from '../../../components/creator/shared';
import { CREATOR_TOOLS, findCreatorTool } from '../../../creator';

const SCREENS = {
  clips: ClipMaker, planner: ContentPlanner, research: ViralResearch, studio: ThumbnailStudio, deals: DealManager, 'x-posts': XPostMaker,
};

export const dynamicParams = false;

export const generateStaticParams = () => CREATOR_TOOLS.map(({ id }) => ({ id }));

export async function generateMetadata({ params }) {
  const tool = findCreatorTool((await params).id);
  return { title: `${tool.name} - Easyware`, description: tool.desc };
}

export default async function CreatorToolPage({ params }) {
  const tool = findCreatorTool((await params).id);
  const Screen = SCREENS[tool.id];

  return (
    <>
      <Link href="/creator" className="font-bold text-(--primary) underline">All creator tools</Link>
      <h1 className="display mt-3 text-4xl sm:text-5xl">{tool.name}</h1>
      <p className="mt-2 mb-6 text-lg font-bold">{tool.desc}</p>
      <BrowserOnly><Screen /></BrowserOnly>
    </>
  );
}

import Link from 'next/link';
import ToolRunner from '../../../components/tools/ToolRunner';
import MediaDownloader from '../../../components/tools/screens/MediaDownloader';
import VideoToMp3 from '../../../components/tools/screens/VideoToMp3';
import { BrowserOnly } from '../../../components/creator/shared';
import { PAGES, findTool } from '../../../tools';

const SCREENS = { 'media-downloader': MediaDownloader, 'video-to-mp3': VideoToMp3 };

export const dynamicParams = false;

export const generateStaticParams = () => PAGES.map(({ id }) => ({ id }));

export async function generateMetadata({ params }) {
  const tool = findTool((await params).id);
  return { title: `${tool.name} - Easyware`, description: tool.desc };
}

export default async function ToolPage({ params }) {
  const tool = findTool((await params).id);
  const Screen = SCREENS[tool.id];
  const runner = <ToolRunner id={tool.id} />;

  return (
    <>
      <Link href="/tools" className="font-bold text-(--primary) underline">All tools</Link>
      <h1 className="display mt-3 text-4xl">{tool.name}</h1>
      <p className="mt-2 mb-6 text-lg font-bold">{tool.desc}</p>
      {Screen || tool.save ? <BrowserOnly>{Screen ? <Screen /> : runner}</BrowserOnly> : runner}
    </>
  );
}

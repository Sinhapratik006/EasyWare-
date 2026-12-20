import Link from 'next/link';
import ToolRunner from '../../../components/tools/ToolRunner';
import AgentBuilder from '../../../components/tools/screens/AgentBuilder';
import ApiMonitor from '../../../components/tools/screens/ApiMonitor';
import DatabaseVisualizer from '../../../components/tools/screens/DatabaseVisualizer';
import MediaDownloader from '../../../components/tools/screens/MediaDownloader';
import PdfEditor from '../../../components/tools/screens/PdfEditor';
import PdfIntelligence from '../../../components/tools/screens/PdfIntelligence';
import PptEditor from '../../../components/tools/screens/PptEditor';
import PromptLibrary from '../../../components/tools/screens/PromptLibrary';
import VideoToMp3 from '../../../components/tools/screens/VideoToMp3';
import VotingBoard from '../../../components/tools/screens/VotingBoard';
import WebhookInspector from '../../../components/tools/screens/WebhookInspector';
import WorkflowBuilder from '../../../components/tools/screens/WorkflowBuilder';
import { BrowserOnly } from '../../../components/creator/shared';
import { PAGES, findTool } from '../../../tools';

const SCREENS = {
  'agent-builder': AgentBuilder, 'api-monitor': ApiMonitor, 'database-visualizer': DatabaseVisualizer, 'pdf-intelligence': PdfIntelligence,
  'pdf-editor': PdfEditor, 'ppt-editor': PptEditor, 'video-to-mp3': VideoToMp3, 'media-downloader': MediaDownloader, 'prompt-library': PromptLibrary, 'voting-board': VotingBoard, 'webhook-inspector': WebhookInspector, 'workflow-builder': WorkflowBuilder,
};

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

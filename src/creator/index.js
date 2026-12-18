// "color" is a .fill-* class from index.css. Components are matched by id in app/creator/[id]/page.jsx.
export const CREATOR_TOOLS = [
  {
    id: 'clips', name: 'Viral Clip Maker', color: 'fill-cyan',
    desc: 'Turn a long video or podcast into short vertical clips with hooks and subtitles.',
  },
  {
    id: 'planner', name: 'Content Planner', color: 'fill-pink',
    desc: 'Plan, write and schedule posts for X, Instagram, LinkedIn and YouTube in one place.',
  },
  {
    id: 'research', name: 'Viral Research', color: 'fill-green',
    desc: 'See what is trending, find which competitor hooks work, and get new post ideas.',
  },
  {
    id: 'studio', name: 'Thumbnail Studio', color: 'fill-orange',
    desc: 'Make thumbnails, meme cards and social graphics in your brand colors.',
  },
  {
    id: 'deals', name: 'Sponsor Deals', color: 'fill-yellow',
    desc: 'Find brands, write outreach, build a media kit and track who still owes you.',
  },
  {
    id: 'x-posts', name: 'X Niche & Post Maker', color: 'fill-pink',
    desc: 'Find the niche that fits you on X, then write posts for it with AI.',
  },
];

export const findCreatorTool = id => CREATOR_TOOLS.find(tool => tool.id === id);

import basics from './basics.js';
import social from './social.js';

export const CATEGORIES = [
  { name: 'Social media', tools: social },
  { name: 'Creator basics', tools: basics },
];

export const TOOLS = CATEGORIES.flatMap(category => category.tools);
// Tools with their own page. The others link elsewhere.
export const PAGES = TOOLS.filter(tool => !tool.href);
export const findTool = (id) => PAGES.find(tool => tool.id === id);
export const toolHref = (tool) => tool.href ?? `/tools/${tool.id}`;

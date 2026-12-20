import ai from './ai.js';
import api from './api.js';
import code from './code.js';
import data from './data.js';
import documents from './documents.js';
import encoding from './encoding.js';
import founder from './founder.js';
import social from './social.js';
import text from './text.js';
import numbers from './numbers.js';
import web from './web.js';
import { git, career } from './workflow.js';

export const CATEGORIES = [
  { name: 'Code and GitHub', tools: code },
  { name: 'APIs and servers', tools: api },
  { name: 'AI', tools: ai },
  { name: 'PDF and PowerPoint', tools: documents },
  { name: 'Social media', tools: social },
  { name: 'Startups', tools: founder },
  { name: 'Data and formatting', tools: data },
  { name: 'Encoding and security', tools: encoding },
  { name: 'Text', tools: text },
  { name: 'Dates and numbers', tools: numbers },
  { name: 'Web and network', tools: web },
  { name: 'Git and projects', tools: git },
  { name: 'Career and planning', tools: career },
];

export const TOOLS = CATEGORIES.flatMap(category => category.tools);
// Tools with their own page. The others link elsewhere.
export const PAGES = TOOLS.filter(tool => !tool.href);
export const findTool = (id) => PAGES.find(tool => tool.id === id);
export const toolHref = (tool) => tool.href ?? `/tools/${tool.id}`;

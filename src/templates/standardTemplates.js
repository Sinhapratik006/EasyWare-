const DEFAULT_ORDER = ['summary', 'experience', 'education', 'skills', 'projects', 'achievements', 'certifications', 'languages'];
const EDUCATION_FIRST = ['summary', 'education', 'experience', 'projects', 'skills', 'achievements', 'certifications', 'languages'];
const SKILLS_FIRST = ['summary', 'skills', 'experience', 'projects', 'education', 'certifications', 'achievements', 'languages'];

// Each entry is a resume design rendered by StandardTemplate.
//   header:  'left' | 'center' | 'split' (contact details on the right)
//   heading: 'underline' | 'plain' | 'bar' | 'centered' | 'boxed' | 'side' (title in a left column)
// Web fonts must also be listed in RESUME_FONTS in src/app/layout.jsx.
export const STANDARD_TEMPLATES = [
  { id: 'executive', label: 'Executive', desc: 'Refined serif for senior roles', font: "'EB Garamond', Garamond, serif", accent: '#1f2937', header: 'split', heading: 'underline', size: 12.5, order: DEFAULT_ORDER },
  { id: 'corporate', label: 'Corporate', desc: 'Navy accents, business-ready', font: "'Lato', Arial, sans-serif", accent: '#1e3a5f', header: 'left', heading: 'underline', size: 11, order: DEFAULT_ORDER },
  { id: 'professional', label: 'Professional', desc: 'Clean all-rounder', font: "'Source Sans 3', Arial, sans-serif", accent: '#1d4ed8', header: 'center', heading: 'plain', size: 11.5, order: DEFAULT_ORDER },
  { id: 'academic', label: 'Academic', desc: 'Education first', font: "'Source Serif 4', Georgia, serif", accent: '#111111', header: 'center', heading: 'underline', size: 11, order: EDUCATION_FIRST },
  { id: 'technical', label: 'Technical', desc: 'Skills first, for engineers', font: "'IBM Plex Sans', Arial, sans-serif", accent: '#0f766e', header: 'left', heading: 'plain', size: 10.5, order: SKILLS_FIRST },
  { id: 'consultant', label: 'Consultant', desc: 'Section titles in a side column', font: "'Merriweather', Georgia, serif", accent: '#334155', header: 'left', heading: 'side', size: 10, order: DEFAULT_ORDER },
  { id: 'compact', label: 'Compact', desc: 'Fits more on one page', font: "'Roboto', Arial, sans-serif", accent: '#222222', header: 'split', heading: 'underline', size: 10, compact: true, order: DEFAULT_ORDER },
  { id: 'elegant', label: 'Elegant', desc: 'Centered serif headings', font: "'Lora', Georgia, serif", accent: '#5b4636', header: 'center', heading: 'centered', size: 11, order: DEFAULT_ORDER },
  { id: 'clean', label: 'Clean', desc: 'Airy two-column rows', font: "'Inter', Arial, sans-serif", accent: '#111827', header: 'split', heading: 'side', size: 10.5, order: DEFAULT_ORDER },
  { id: 'graduate', label: 'Graduate', desc: 'For students and first jobs', font: "'Open Sans', Arial, sans-serif", accent: '#166534', header: 'center', heading: 'boxed', size: 10.5, order: EDUCATION_FIRST },
  { id: 'finance', label: 'Finance', desc: 'Conservative black and white', font: "'Libre Baskerville', Baskerville, serif", accent: '#000000', header: 'center', heading: 'boxed', size: 10, compact: true, order: DEFAULT_ORDER },
  { id: 'contemporary', label: 'Contemporary', desc: 'Modern sans with accent bars', font: "'Work Sans', Arial, sans-serif", accent: '#7f1d1d', header: 'left', heading: 'bar', size: 10.5, order: DEFAULT_ORDER },
];

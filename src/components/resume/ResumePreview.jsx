'use client';

import { useState } from 'react';
import { X } from 'lucide-react';
import toast from 'react-hot-toast';
import { useResume } from '../../context/useResume';
import ClassicTemplate from '../../templates/ClassicTemplate';
import ModernTemplate from '../../templates/ModernTemplate';
import CreativeTemplate from '../../templates/CreativeTemplate';
import MinimalTemplate from '../../templates/MinimalTemplate';
import StandardTemplate from '../../templates/StandardTemplate';
import { STANDARD_TEMPLATES } from '../../templates/standardTemplates';
import { exportToPDF, exportToDOCX } from '../../utils/exportUtils';
import { aiErrorText } from '../creator/shared';
import ApiKeyButton from '../ui/ApiKeyButton';
import { scoreResume } from '../../services/aiService';

const TEMPLATES = [
  { id: 'classic', label: 'Classic', desc: 'Traditional serif', component: ClassicTemplate },
  { id: 'modern', label: 'Modern', desc: 'Navy sidebar', component: ModernTemplate },
  { id: 'creative', label: 'Creative', desc: 'Dark header', component: CreativeTemplate },
  { id: 'minimal', label: 'Minimal', desc: 'Plain single column', component: MinimalTemplate },
  ...STANDARD_TEMPLATES,
];

function scoreRating(score) {
  if (score >= 80) return { text: 'Excellent', color: 'var(--success)' };
  if (score >= 60) return { text: 'Good, with room to improve', color: 'var(--warning)' };
  return { text: 'Needs work', color: 'var(--danger)' };
}

function ScoreList({ title, items }) {
  if (!items?.length) return null;
  return (
    <div className="flex-1 min-w-52">
      <h3 className="text-[13px] font-semibold mb-1">{title}</h3>
      <ul className="list-disc pl-4 space-y-1 text-[13px] text-(--muted)">
        {items.map((item, i) => <li key={i}>{item}</li>)}
      </ul>
    </div>
  );
}

function ScorePanel({ score, onClose }) {
  const rating = scoreRating(score.score);
  return (
    <section aria-label="ATS score" className="shrink-0 max-h-[45%] overflow-y-auto px-5 py-4 border-b border-(--border) bg-(--surface)">
      <div className="flex items-start justify-between gap-3 mb-3">
        <p className="text-sm">
          <span className="text-xl font-semibold">{score.score}</span>
          <span className="text-(--muted)"> / 100 ATS score</span>
          <span className="ml-3 font-medium" style={{ color: rating.color }}>{rating.text}</span>
        </p>
        <button onClick={onClose} aria-label="Close ATS score" className="p-1 text-(--muted) hover:text-(--text)"><X size={17} /></button>
      </div>
      <div className="flex flex-wrap gap-x-8 gap-y-3">
        <ScoreList title="To improve" items={score.tips} />
        <ScoreList title="Strengths" items={score.strengths} />
      </div>
    </section>
  );
}

export default function ResumePreview() {
  const { resumeData, template, setTemplate } = useResume();
  const [exporting, setExporting] = useState(null);
  const [score, setScore] = useState(null);
  const [scoring, setScoring] = useState(false);

  const selected = TEMPLATES.find(t => t.id === template) || TEMPLATES[0];
  const TemplateComponent = selected.component || StandardTemplate;

  const handleExport = async (type) => {
    setExporting(type);
    try {
      if (type === 'pdf') await exportToPDF();
      else await exportToDOCX(resumeData);
      toast.success(`${type === 'pdf' ? 'PDF' : 'Word file'} downloaded`);
    } catch (e) {
      toast.error(`Export failed: ${e.message}`);
    } finally {
      setExporting(null);
    }
  };

  const handleScore = async () => {
    setScoring(true);
    try {
      setScore(await scoreResume(resumeData));
    } catch (e) {
      toast.error(aiErrorText(e));
    } finally {
      setScoring(false);
    }
  };

  return (
    <div className="flex flex-col h-full">
      <div className="no-print shrink-0 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-2.5 border-b border-(--border) bg-(--surface)">
        <label className="flex items-center gap-2 text-sm font-medium">
          Template
          <select value={selected.id} onChange={e => setTemplate(e.target.value)} className="field font-normal max-w-60">
            {TEMPLATES.map(t => <option key={t.id} value={t.id}>{t.label} – {t.desc}</option>)}
          </select>
        </label>

        <div className="flex flex-wrap items-center gap-2">
          <button onClick={handleScore} disabled={scoring} className="btn btn-text">
            {scoring ? 'Checking…' : 'ATS score'}
          </button>
          <ApiKeyButton />
          <button onClick={() => handleExport('docx')} disabled={!!exporting} className="btn btn-secondary">
            {exporting === 'docx' ? 'Preparing…' : 'Word'}
          </button>
          <button onClick={() => handleExport('pdf')} disabled={!!exporting} className="btn btn-primary">
            {exporting === 'pdf' ? 'Preparing…' : 'Download PDF'}
          </button>
        </div>
      </div>

      {score && <ScorePanel score={score} onClose={() => setScore(null)} />}

      <div className="flex-1 overflow-auto p-3 sm:p-6">
        <div className="panel mx-auto max-w-[210mm]" style={{ background: '#ffffff' }}>
          <TemplateComponent key={selected.id} data={resumeData} config={selected} />
        </div>
      </div>
    </div>
  );
}

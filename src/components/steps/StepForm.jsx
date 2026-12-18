'use client';

import { useId, useRef, useState } from 'react';
import { Plus, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { useResume } from '../../context/useResume';
import { STEPS, TOTAL_STEPS } from '../../utils/steps';
import ApiKeyButton from '../ui/ApiKeyButton';
import ResetButton from '../ui/ResetButton';
import { aiErrorText } from '../creator/shared';
import { generateSummary, suggestSkills } from '../../services/aiService';

function TagInput({ id, value, onChange, placeholder }) {
  const [input, setInput] = useState('');
  const inputRef = useRef(null);

  const addTag = (tag) => {
    const trimmed = tag.trim();
    if (trimmed && !value.includes(trimmed)) onChange([...value, trimmed]);
    setInput('');
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      addTag(input);
    } else if (e.key === 'Backspace' && !input && value.length) {
      onChange(value.slice(0, -1));
    }
  };

  return (
    <div className="field min-h-24 cursor-text" onClick={() => inputRef.current?.focus()}>
      <div className="flex flex-wrap items-center gap-1.5">
        {value.map(tag => (
          <span key={tag} className="inline-flex items-center gap-1 pl-2 pr-1 py-0.5 rounded-[3px] border border-(--border) bg-(--surface-alt) text-[13px]">
            {tag}
            <button type="button" aria-label={`Remove ${tag}`} onClick={() => onChange(value.filter(t => t !== tag))}
              className="p-0.5 text-(--muted) hover:text-(--danger)">
              <X size={13} />
            </button>
          </span>
        ))}
        <input
          id={id}
          ref={inputRef}
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          onBlur={() => input && addTag(input)}
          placeholder={value.length === 0 ? placeholder : 'Add another'}
          className="flex-1 min-w-28 py-0.5 bg-transparent"
        />
      </div>
    </div>
  );
}

function Field({ field, value, onChange, error }) {
  const id = useId();
  const errorId = `${id}-error`;
  const common = {
    id,
    value: value || '',
    onChange: e => onChange(e.target.value),
    placeholder: field.placeholder,
    className: 'field',
    'aria-invalid': !!error,
    'aria-describedby': error ? errorId : undefined,
  };

  let control;
  if (field.type === 'tags') {
    control = <TagInput id={id} value={value || []} onChange={onChange} placeholder={field.placeholder} />;
  } else if (field.type === 'textarea') {
    control = <textarea {...common} rows={field.rows || 4} />;
  } else {
    control = <input {...common} type={field.type || 'text'} required={field.required} />;
  }

  return (
    <div>
      <label htmlFor={id} className="label">
        {field.label}
        {field.required && <span className="text-(--danger)"> *</span>}
      </label>
      {control}
      {error && <p id={errorId} className="mt-1.5 text-[13px] text-(--danger)">{error}</p>}
    </div>
  );
}

function ArraySection({ step, items, onChange }) {
  const addItem = () => onChange([...items, Object.fromEntries(step.arrayFields.map(f => [f.key, '']))]);
  const removeItem = (index) => onChange(items.filter((_, i) => i !== index));
  const updateItem = (index, key, value) =>
    onChange(items.map((item, i) => (i === index ? { ...item, [key]: value } : item)));

  return (
    <div>
      {items.map((item, index) => (
        <fieldset key={index} className="mb-6 pb-6 border-b border-(--border)">
          <div className="flex items-center justify-between gap-3 mb-3">
            <h3 className="text-sm font-semibold truncate">
              {item[step.arrayFields[0].key] || `Entry ${index + 1}`}
            </h3>
            <button type="button" onClick={() => removeItem(index)} aria-label={`Remove entry ${index + 1}`}
              className="text-[13px] text-(--danger) hover:underline">
              Remove
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {step.arrayFields.map(field => (
              <div key={field.key} className={field.type === 'textarea' ? 'sm:col-span-2' : ''}>
                <Field field={field} value={item[field.key]} onChange={value => updateItem(index, field.key, value)} />
              </div>
            ))}
          </div>
        </fieldset>
      ))}
      <button type="button" onClick={addItem} className="btn btn-secondary">
        <Plus size={16} />
        {items.length ? 'Add another' : 'Add entry'}
      </button>
    </div>
  );
}

function SkillSuggestions({ loading, onSuggest }) {
  const id = useId();
  const [jobRole, setJobRole] = useState('');

  return (
    <form className="mt-6 pt-6 border-t border-(--border)"
      onSubmit={e => { e.preventDefault(); if (jobRole.trim()) onSuggest(jobRole.trim()); }}>
      <label htmlFor={id} className="label">Suggest skills for a job title</label>
      <div className="flex gap-2">
        <input id={id} value={jobRole} onChange={e => setJobRole(e.target.value)} placeholder="e.g. Data analyst" className="field min-w-0" />
        <button type="submit" disabled={loading || !jobRole.trim()} className="btn btn-secondary">
          {loading ? 'Suggesting…' : 'Suggest'}
        </button>
      </div>
    </form>
  );
}

export default function StepForm() {
  const { resumeData, updateField, currentStep, setCurrentStep, setPreviewMode } = useResume();
  const [aiLoading, setAiLoading] = useState(false);
  const [errors, setErrors] = useState({});

  const step = STEPS[currentStep];
  const isLast = currentStep === TOTAL_STEPS - 1;

  const handleNext = () => {
    const newErrors = {};
    step.fields?.forEach(f => {
      if (f.required && !resumeData[f.key]) newErrors[f.key] = `${f.label} is required`;
    });
    setErrors(newErrors);
    if (Object.keys(newErrors).length === 0) setCurrentStep(currentStep + 1);
  };

  const runAI = async (task, successMessage) => {
    setAiLoading(true);
    try {
      await task();
      toast.success(successMessage);
    } catch (e) {
      toast.error(aiErrorText(e));
    } finally {
      setAiLoading(false);
    }
  };

  const handleAISummary = () => runAI(async () => {
    updateField('summary', await generateSummary(resumeData));
  }, 'Summary written');

  const handleAISkills = (jobRole) => runAI(async () => {
    const suggestions = await suggestSkills(jobRole, resumeData.skills);
    updateField('skills', [...new Set([...resumeData.skills, ...suggestions])]);
  }, 'Skills added');

  return (
    <div className="flex flex-col h-full">
      <div className="lg:hidden flex gap-2 px-5 py-3 border-b border-(--border) bg-(--surface-alt)">
        <select aria-label="Resume section" value={currentStep} onChange={e => setCurrentStep(Number(e.target.value))} className="field">
          {STEPS.map((s, i) => <option key={s.id} value={i}>{i + 1}. {s.title}</option>)}
        </select>
        <ResetButton />
      </div>

      <div key={step.id} className="flex-1 overflow-y-auto px-5 lg:px-7 py-7">
        <h1 className="display text-3xl">{step.title}</h1>
        <p className="mt-1 mb-6 text-sm text-(--muted)">{step.subtitle}</p>

        {step.isArray ? (
          <ArraySection step={step} items={resumeData[step.arrayKey] || []} onChange={value => updateField(step.arrayKey, value)} />
        ) : (
          <div className="space-y-5">
            {step.fields.map(field => (
              <Field key={field.key} field={field} value={resumeData[field.key]}
                error={resumeData[field.key] ? undefined : errors[field.key]}
                onChange={value => updateField(field.key, value)} />
            ))}
          </div>
        )}

        {step.id === 'summary' && (
          <button onClick={handleAISummary} disabled={aiLoading} className="btn btn-secondary mt-4">
            {aiLoading ? 'Writing…' : 'Write with AI'}
          </button>
        )}
        {step.id === 'skills' && <SkillSuggestions loading={aiLoading} onSuggest={handleAISkills} />}
        {['summary', 'skills'].includes(step.id) && <div className="mt-3"><ApiKeyButton /></div>}
      </div>

      <div className="shrink-0 flex items-center justify-between px-5 lg:px-7 py-3.5 border-t border-(--border)">
        <button onClick={() => setCurrentStep(currentStep - 1)} disabled={currentStep === 0} className="btn btn-secondary">Back</button>
        <span className="text-[13px] text-(--muted)">Step {currentStep + 1} of {TOTAL_STEPS}</span>
        {isLast ? (
          <>
            <button onClick={() => setPreviewMode(true)} className="btn btn-primary lg:hidden">View resume</button>
            <button disabled className="btn btn-primary hidden lg:inline-flex">Next</button>
          </>
        ) : (
          <button onClick={handleNext} className="btn btn-primary">Next</button>
        )}
      </div>
    </div>
  );
}

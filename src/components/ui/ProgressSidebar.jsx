'use client';

import { Check } from 'lucide-react';
import { STEPS } from '../../utils/steps';
import { useResume } from '../../context/useResume';

function isStepComplete(step, data) {
  if (step.isArray) return data[step.arrayKey]?.length > 0;
  if (step.isSkills) return data[step.fields[0].key]?.length > 0;
  const required = step.fields.filter(f => f.required);
  return required.length > 0
    ? required.every(f => data[f.key])
    : step.fields.some(f => data[f.key]);
}

export default function ProgressSidebar() {
  const { currentStep, setCurrentStep, resumeData } = useResume();

  return (
    <aside className="no-print hidden lg:flex flex-col w-56 shrink-0 border-r border-(--border) bg-(--surface-alt)">
      <nav aria-label="Resume sections" className="flex-1 overflow-y-auto py-3">
        {STEPS.map((step, index) => {
          const active = index === currentStep;
          return (
            <button
              key={step.id}
              onClick={() => setCurrentStep(index)}
              aria-current={active ? 'step' : undefined}
              className={`w-full flex items-center justify-between gap-2 pl-4 pr-4 py-2.5 border-l-[6px] text-left ${active
                ? 'border-(--action) fill-yellow font-bold'
                : 'border-transparent text-(--muted) hover:bg-(--primary-soft) hover:text-(--text)'}`}
            >
              {step.title}
              {isStepComplete(step, resumeData) && (
                <Check size={15} role="img" aria-label="Filled in" className={`shrink-0 ${active ? '' : 'text-(--success)'}`} />
              )}
            </button>
          );
        })}
      </nav>
      <p className="px-5 py-4 border-t border-(--border) text-xs text-(--muted)">
        Changes are saved in this browser.
      </p>
    </aside>
  );
}

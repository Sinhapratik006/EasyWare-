'use client';

import { useState, useEffect } from 'react';
import { defaultResumeData } from './defaultResumeData';
import { ResumeContext } from './resumeContextValue';

export function ResumeProvider({ children }) {
  const [resumeData, setResumeData] = useState(defaultResumeData);

  const [currentStep, setCurrentStep] = useState(0);
  const [template, setTemplate] = useState('classic');
  const [isDark, setIsDark] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);
  const [previewMode, setPreviewMode] = useState(false);
  const [sectionOrder, setSectionOrder] = useState([
    'summary', 'experience', 'education', 'skills',
    'projects', 'achievements', 'certifications', 'languages'
  ]);

  // Restore saved state after hydration: the first client render must match the
  // server HTML, which has no access to localStorage.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    try {
      setIsDark(localStorage.getItem('darkMode') === 'true');
      const saved = localStorage.getItem('resumeData');
      if (saved) setResumeData(JSON.parse(saved));
    } catch { /* unreadable storage: keep defaults */ }
    setIsLoaded(true);
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  // Don't persist until the saved state is loaded, or defaults would overwrite it.
  useEffect(() => {
    if (!isLoaded) return;
    localStorage.setItem('resumeData', JSON.stringify(resumeData));
  }, [resumeData, isLoaded]);

  useEffect(() => {
    if (!isLoaded) return;
    localStorage.setItem('darkMode', isDark);
    if (isDark) document.documentElement.classList.add('dark');
    else document.documentElement.classList.remove('dark');
  }, [isDark, isLoaded]);

  const updateField = (field, value) => {
    setResumeData(prev => ({ ...prev, [field]: value }));
  };

  const resetResume = () => {
    setResumeData(defaultResumeData);
    setCurrentStep(0);
  };

  return (
    <ResumeContext.Provider value={{
      resumeData, setResumeData, updateField,
      currentStep, setCurrentStep,
      template, setTemplate,
      isDark, setIsDark,
      previewMode, setPreviewMode,
      sectionOrder, setSectionOrder,
      resetResume,
    }}>
      {children}
    </ResumeContext.Provider>
  );
}

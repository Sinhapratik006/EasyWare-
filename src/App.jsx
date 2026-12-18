'use client';

import { Toaster } from 'react-hot-toast';
import { useResume } from './context/useResume';
import Header from './components/ui/Header';
import ProgressSidebar from './components/ui/ProgressSidebar';
import StepForm from './components/steps/StepForm';
import ResumePreview from './components/resume/ResumePreview';

export default function App() {
  const { previewMode } = useResume();

  // Small screens show the form or the preview; large screens show both.
  return (
    <div className="flex flex-col h-dvh overflow-hidden">
      <Header />
      <div className="flex flex-1 min-h-0">
        <ProgressSidebar />
        <main className="flex flex-1 min-w-0">
          <div className={`${previewMode ? 'hidden' : 'block'} lg:block w-full lg:w-[400px] xl:w-[440px] shrink-0 lg:border-r border-(--border) bg-(--surface)`}>
            <StepForm />
          </div>
          <div className={`${previewMode ? 'block' : 'hidden'} lg:block flex-1 min-w-0`}>
            <ResumePreview />
          </div>
        </main>
      </div>

      <Toaster position="bottom-right" toastOptions={{
        style: { background: 'var(--surface)', color: 'var(--text)', border: '3px solid var(--ink)', borderRadius: '6px', fontWeight: 700 },
      }} />
    </div>
  );
}

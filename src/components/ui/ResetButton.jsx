'use client';

import toast from 'react-hot-toast';
import { useResume } from '../../context/useResume';

export default function ResetButton({ className = '' }) {
  const { resetResume } = useResume();

  const handleReset = () => {
    if (confirm('Reset all resume data? This cannot be undone.')) {
      resetResume();
      toast.success('Resume reset');
    }
  };

  return <button onClick={handleReset} className={`btn btn-text ${className}`}>Reset</button>;
}

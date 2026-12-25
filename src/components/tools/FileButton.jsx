'use client';

import { useRef } from 'react';

// A button that opens the file dialog.
export default function FileButton({ accept, multiple, onFiles, className = 'btn-secondary', disabled, children }) {
  const input = useRef(null);
  return (
    <>
      <button type="button" disabled={disabled} onClick={() => input.current.click()} className={`btn ${className}`}>{children}</button>
      <input ref={input} type="file" accept={accept} multiple={multiple} hidden onChange={e => {
        const files = [...e.target.files];
        e.target.value = ''; // So the same file can be picked again.
        if (files.length) onFiles(files);
      }} />
    </>
  );
}

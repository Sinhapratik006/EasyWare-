'use client';

// Parts shared by the PDF and PowerPoint editors.
import { useCallback, useEffect, useReducer, useRef, useState } from 'react';

const LIMIT = 100;

function history(state, action) {
  const { past, now, future, tag } = state;
  if (action.type === 'reset') return { past: [], now: action.value, future: [], tag: null };
  if (action.type === 'undo') return past.length ? { past: past.slice(0, -1), now: past.at(-1), future: [now, ...future], tag: null } : state;
  if (action.type === 'redo') return future.length ? { past: [...past, now], now: future[0], future: future.slice(1), tag: null } : state;
  const next = action.update(now);
  if (next === now) return state;
  // Changes with the same tag, such as typing in one box, are undone together.
  if (action.tag && action.tag === tag) return { past, now: next, future: [], tag };
  return { past: [...past.slice(1 - LIMIT), now], now: next, future: [], tag: action.tag };
}

export function useHistory(initial) {
  const [{ past, now, future }, dispatch] = useReducer(history, { past: [], now: initial, future: [], tag: null });
  const edited = past.length > 0;

  useEffect(() => {
    if (!edited) return undefined;
    const warn = e => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [edited]);

  return {
    now, canUndo: edited, canRedo: future.length > 0,
    change: useCallback((update, tag = null) => dispatch({ type: 'change', update, tag }), []),
    undo: useCallback(() => dispatch({ type: 'undo' }), []),
    redo: useCallback(() => dispatch({ type: 'redo' }), []),
    reset: useCallback(value => dispatch({ type: 'reset', value }), []),
  };
}

// Returns [ref, width] for an element.
export function useWidth() {
  const [width, setWidth] = useState(0);
  const ref = useCallback(node => {
    if (!node) return undefined;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return [ref, width];
}

// A button that opens the file dialog.
export function FileButton({ accept, multiple, onFiles, className = 'btn-secondary', disabled, children }) {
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

const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
const MIN = 4;

// A box on a page that can be moved and resized by mouse, touch or keyboard.
// rect is in page units, scale is pixels per unit, and turn is how far the page itself is rotated on screen.
export function Box({ rect, scale, turn = 0, label, selected, onSelect, onChange, onRemove, movable = true, resizable = true, keepRatio = false, rotate = 0, children }) {
  const [drag, setDrag] = useState(null); // { mode, x, y, dx, dy }

  const apply = ({ mode, dx, dy }) => {
    if (mode === 'move') return { ...rect, x: rect.x + dx, y: rect.y + dy };
    const w = Math.max(MIN, rect.w + dx);
    return { ...rect, w, h: keepRatio ? (w * rect.h) / (rect.w || 1) : Math.max(MIN, rect.h + dy) };
  };
  const shown = drag ? apply(drag) : rect;

  const start = mode => e => {
    if (e.button) return;
    e.stopPropagation();
    onSelect();
    if (!movable) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({ mode, x: e.clientX, y: e.clientY, dx: 0, dy: 0 });
  };
  const move = e => {
    if (!drag) return;
    const angle = (-turn * Math.PI) / 180;
    const [sx, sy] = [(e.clientX - drag.x) / scale, (e.clientY - drag.y) / scale];
    setDrag({ ...drag, dx: sx * Math.cos(angle) - sy * Math.sin(angle), dy: sx * Math.sin(angle) + sy * Math.cos(angle) });
  };
  const end = () => {
    if (drag && Math.hypot(drag.dx, drag.dy) * scale > 3) onChange(apply(drag));
    setDrag(null);
  };
  const handlers = mode => ({ onPointerDown: start(mode), onPointerMove: move, onPointerUp: end, onPointerCancel: () => setDrag(null) });

  const key = e => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onSelect();
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && onRemove) {
      e.preventDefault();
      onRemove();
    } else if (ARROWS[e.key] && movable) {
      e.preventDefault();
      const step = e.shiftKey ? 10 : 1;
      const [dx, dy] = ARROWS[e.key].map(n => n * step);
      onChange({ ...rect, x: rect.x + dx, y: rect.y + dy });
    }
  };

  return (
    <div role="button" tabIndex={0} aria-label={label} aria-pressed={selected} onKeyDown={key} {...handlers('move')}
      className={`absolute touch-none ${movable ? 'cursor-move' : 'cursor-pointer'} ${selected ? 'outline-2 outline-[#1d6fe0] z-10' : 'hover:outline-2 hover:outline-dashed hover:outline-[#1d6fe0]'}`}
      style={{ left: shown.x * scale, top: shown.y * scale, width: Math.max(2, shown.w * scale), height: Math.max(2, shown.h * scale), transform: rotate ? `rotate(${rotate}deg)` : undefined }}>
      {typeof children === 'function' ? children(shown) : children}
      {selected && movable && resizable && (
        <span {...handlers('resize')} aria-hidden="true" className="absolute -right-2 -bottom-2 size-4 border-2 border-white bg-[#1d6fe0] cursor-nwse-resize touch-none" />
      )}
    </div>
  );
}

export function ColorInput({ label, value, onChange }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      <input type="color" value={value} onChange={e => onChange(e.target.value)}
        className="block h-10 w-full p-1 border border-(--border-strong) rounded-md bg-(--surface) cursor-pointer" />
    </label>
  );
}

import { Fragment } from 'react';

// Draws what viewSlide() in editors/slides.js returns. "scale" is pixels per point.

function Paragraphs({ list, scale, textScale = 1 }) {
  return list.map((p, i) => {
    const size = p.base.size * textScale * scale;
    return (
      <p key={i} style={{
        textAlign: p.align, paddingLeft: p.left * scale, textIndent: p.indent * scale, lineHeight: 1.2 * p.line, fontSize: size, minHeight: size * 1.2 * p.line,
        marginTop: i ? p.before * scale : 0, overflowWrap: 'break-word',
      }}>
        {p.bullet && (
          <span style={{ display: 'inline-block', minWidth: Math.max(0, -p.indent * scale), textIndent: 0, color: p.base.color, fontFamily: `"${p.base.font}", sans-serif` }}>{p.bullet}</span>
        )}
        {p.runs.map((run, j) => (
          <span key={j} style={{
            whiteSpace: 'pre-wrap', fontSize: run.size * textScale * scale, color: run.color, fontFamily: `"${run.font}", sans-serif`,
            fontWeight: run.bold ? 700 : 400, fontStyle: run.italic ? 'italic' : 'normal', textDecoration: run.underline ? 'underline' : 'none',
          }}>{run.text}</span>
        ))}
      </p>
    );
  });
}

const lineStyle = (line, scale) => (line ? `${Math.max(0.5, line.width * scale)}px solid ${line.color}` : undefined);

function Table({ shape, scale }) {
  const total = shape.columns.reduce((sum, w) => sum + w, 0) || 1;
  return (
    <table className="w-full table-fixed border-collapse" style={{ color: '#000000' }}>
      <colgroup>{shape.columns.map((w, i) => <col key={i} style={{ width: `${(w / total) * 100}%` }} />)}</colgroup>
      <tbody>
        {shape.rows.map((row, i) => (
          <tr key={i} style={{ height: row.h * scale }}>
            {row.cells.map((cell, j) => !cell.hidden && (
              <td key={j} colSpan={cell.colSpan} rowSpan={cell.rowSpan} className="align-top" style={{ border: `${Math.max(0.5, scale)}px solid #a0a0a0`, background: cell.fill ?? undefined, padding: `${3.6 * scale}px ${7.2 * scale}px` }}>
                <Paragraphs list={cell.paragraphs} scale={scale} />
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

// rect: the size to draw at, which differs from the shape's own while it is being resized.
export function ShapeView({ shape, scale, rect = shape.rect, prompts = false }) {
  const [w, h] = [rect.w * scale, rect.h * scale];
  if (shape.kind === 'group') return null;
  if (shape.kind === 'table') return <Table shape={shape} scale={scale} />;
  if (shape.kind === 'line') {
    return shape.line && (
      <svg className="absolute inset-0 w-full h-full overflow-visible" aria-hidden="true">
        <line x1={0} x2={w} y1={shape.flip ? h : 0} y2={shape.flip ? 0 : h} stroke={shape.line.color} strokeWidth={Math.max(0.5, shape.line.width * scale)} />
      </svg>
    );
  }
  if (shape.kind === 'picture' && shape.src) {
    const [l, t, r, b] = shape.crop;
    const [cw, ch] = [1 - l - r || 1, 1 - t - b || 1];
    return (
      <div className="relative w-full h-full overflow-hidden" style={{ border: lineStyle(shape.line, scale) }}>
        <img src={shape.src} alt="" draggable={false} className="absolute max-w-none" style={{ width: `${100 / cw}%`, height: `${100 / ch}%`, left: `${(-l / cw) * 100}%`, top: `${(-t / ch) * 100}%` }} />
      </div>
    );
  }
  if (shape.kind !== 'text') {
    return (
      <div className="grid place-items-center w-full h-full overflow-hidden border border-dashed border-[#777777] bg-[#eeeeee] text-center text-[#444444]" style={{ fontSize: 14 * scale }}>
        {shape.label}: not shown here, kept in the file
      </div>
    );
  }
  const base = shape.paragraphs[0]?.base;
  return (
    <div className="flex flex-col w-full h-full" style={{
      justifyContent: shape.anchor, background: shape.fill ?? undefined, border: lineStyle(shape.line, scale),
      borderRadius: shape.round === 'some' ? Math.min(w, h) / 6 : shape.round, padding: shape.inset.map(n => `${n * scale}px`).join(' '),
    }}>
      <div style={{ width: shape.wrap ? '100%' : 'max-content', alignSelf: shape.wrap ? undefined : { center: 'center', right: 'flex-end' }[shape.paragraphs[0]?.align] }}>
        {prompts && shape.prompt
          ? <p style={{ color: '#767676', fontSize: (base?.size ?? 18) * scale, textAlign: shape.paragraphs[0]?.align, lineHeight: 1.2 }}>{shape.prompt}</p>
          : <Paragraphs list={shape.paragraphs} scale={scale} textScale={shape.textScale} />}
      </div>
    </div>
  );
}

const Still = ({ shape, scale }) => (
  <div className="absolute pointer-events-none" style={{
    left: shape.rect.x * scale, top: shape.rect.y * scale, width: shape.rect.w * scale, height: shape.rect.h * scale, transform: shape.turn ? `rotate(${shape.turn}deg)` : undefined,
  }}><ShapeView shape={shape} scale={scale} /></div>
);

// Without renderShape, the slide is a still picture.
export default function SlideView({ view, w, h, scale, renderShape }) {
  return (
    <div className="relative isolate overflow-hidden text-left font-normal" style={{ width: w * scale, height: h * scale, background: view.background }}>
      {view.behind.map(shape => <Still key={shape.id} shape={shape} scale={scale} />)}
      {view.shapes.map(shape => <Fragment key={shape.id}>{renderShape ? renderShape(shape) : <Still shape={shape} scale={scale} />}</Fragment>)}
    </div>
  );
}

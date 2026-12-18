'use client';

import { useMemo, useRef, useState } from 'react';
import { parseSchema } from '../../../tools/schema';
import { Field, Panel, download } from '../../creator/shared';

const SAMPLE = `CREATE TABLE users (
  id serial PRIMARY KEY,
  email varchar(255) NOT NULL UNIQUE,
  name text
);
CREATE TABLE orders (
  id serial PRIMARY KEY,
  user_id int NOT NULL REFERENCES users(id),
  total numeric(10, 2),
  created_at timestamptz
);
CREATE TABLE order_items (
  order_id int REFERENCES orders(id),
  product_id int REFERENCES products(id),
  quantity int,
  PRIMARY KEY (order_id, product_id)
);
CREATE TABLE products (
  id serial PRIMARY KEY,
  name text,
  price numeric(10, 2)
);`;

const W = 230;
const HEAD = 32;
const ROW = 24;
const COLORS = ['#4fc3f7', '#ffd83d', '#ff8ab5', '#7ddb6b', '#ffa940'];
const heightOf = table => HEAD + table.columns.length * ROW + 6;

// Places tables in columns, always adding to the shortest one.
function startLayout(tables) {
  const bottoms = Array(Math.min(4, Math.max(1, Math.ceil(Math.sqrt(tables.length))))).fill(20);
  return Object.fromEntries(tables.map(table => {
    const column = bottoms.indexOf(Math.min(...bottoms));
    const place = { x: 20 + column * (W + 90), y: bottoms[column] };
    bottoms[column] += heightOf(table) + 40;
    return [table.name, place];
  }));
}

function Link({ link, tables, places }) {
  const [from, to] = [link.from, link.to].map(name => tables.find(t => t.name === name));
  const rowY = (table, column) => places[table.name].y + HEAD + (Math.max(0, table.columns.findIndex(c => c.name === column)) + 0.5) * ROW;
  const primary = to.columns.find(c => c.primary)?.name;
  const [y1, y2] = [rowY(from, link.column), rowY(to, link.target || primary)];
  const right = places[to.name].x >= places[from.name].x;
  const x1 = places[from.name].x + (right ? W : 0);
  const x2 = places[to.name].x + (right ? (from === to ? W : 0) : W);
  const bend = right ? 45 : -45;
  return (
    <g fill="none" stroke="#141414" strokeWidth="2.5">
      <path d={`M${x1} ${y1} C${x1 + bend} ${y1} ${x2 - (from === to ? -bend : bend)} ${y2} ${x2} ${y2}`} />
      <circle cx={x1} cy={y1} r="4" fill="#d62718" />
      <circle cx={x2} cy={y2} r="4" fill="#141414" />
    </g>
  );
}

export default function DatabaseVisualizer() {
  const [sql, setSql] = useState(SAMPLE);
  const [moved, setMoved] = useState({});
  const svg = useRef(null);
  const drag = useRef(null);

  const { tables, links, error } = useMemo(() => {
    try {
      return parseSchema(sql);
    } catch (e) {
      return { tables: [], links: [], error: e.message };
    }
  }, [sql]);

  const places = { ...startLayout(tables), ...moved };
  const width = Math.max(400, ...tables.map(t => places[t.name].x + W + 60));
  const height = Math.max(200, ...tables.map(t => places[t.name].y + heightOf(t) + 30));

  const point = e => {
    const { x, y } = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current.getScreenCTM().inverse());
    return { x, y };
  };
  const move = (name, x, y) => setMoved(m => ({ ...m, [name]: { x: Math.max(5, x), y: Math.max(5, y) } }));
  const onKeyDown = (e, name) => {
    const step = { ArrowLeft: [-20, 0], ArrowRight: [20, 0], ArrowUp: [0, -20], ArrowDown: [0, 20] }[e.key];
    if (!step) return;
    e.preventDefault();
    move(name, places[name].x + step[0], places[name].y + step[1]);
  };

  return (
    <div className="space-y-6">
      <Panel>
        <Field label="CREATE TABLE statements" rows={10} value={sql} onChange={setSql} spellCheck={false} />
        {error && <p role="status" className="mt-2 font-bold text-(--danger)">{error}</p>}
        {!error && !tables.length && <p role="status" className="mt-2 font-bold">No CREATE TABLE statements were found.</p>}
      </Panel>
      {tables.length > 0 && (
        <Panel title={`${tables.length} tables, ${links.length} links`} actions={(
          <>
            <button onClick={() => setMoved({})} className="btn btn-secondary">Reset layout</button>
            <button onClick={() => download(new XMLSerializer().serializeToString(svg.current), 'database.svg', 'image/svg+xml')} className="btn btn-primary">Download SVG</button>
          </>
        )}>
          <p className="mb-3 text-sm text-(--muted)">Drag a table to move it, or select it and use the arrow keys.</p>
          <div className="overflow-auto border border-(--border) bg-white">
            <svg ref={svg} xmlns="http://www.w3.org/2000/svg" width={width} height={height} viewBox={`0 0 ${width} ${height}`} fontFamily="Arial, sans-serif" fontSize="13" className="block max-w-none">
              <rect width="100%" height="100%" fill="#ffffff" />
              {links.map((link, i) => <Link key={i} link={link} tables={tables} places={places} />)}
              {tables.map((table, i) => (
                <g key={table.name} transform={`translate(${places[table.name].x} ${places[table.name].y})`} tabIndex={0} role="group" aria-label={`Table ${table.name}`}
                  style={{ cursor: 'grab', touchAction: 'none', userSelect: 'none' }} onKeyDown={e => onKeyDown(e, table.name)}
                  onPointerDown={e => {
                    e.currentTarget.setPointerCapture(e.pointerId);
                    const at = point(e);
                    drag.current = { name: table.name, dx: at.x - places[table.name].x, dy: at.y - places[table.name].y };
                  }}
                  onPointerMove={e => {
                    if (drag.current?.name !== table.name) return;
                    const at = point(e);
                    move(table.name, at.x - drag.current.dx, at.y - drag.current.dy);
                  }}
                  onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}>
                  <rect width={W} height={heightOf(table)} fill="#ffffff" stroke="#141414" strokeWidth="2.5" />
                  <rect width={W} height={HEAD} fill={COLORS[i % COLORS.length]} stroke="#141414" strokeWidth="2.5" />
                  <text x="10" y="21" fontWeight="700" fontSize="15" fill="#141414">{table.name}</text>
                  {table.columns.map((column, row) => (
                    <g key={column.name} transform={`translate(0 ${HEAD + row * ROW})`}>
                      <text x="10" y="17" fontWeight={column.primary ? 700 : 400} fill="#141414">{column.name}{column.primary ? ' (PK)' : ''}</text>
                      <text x={W - 10} y="17" textAnchor="end" fill="#555555">{column.type}</text>
                    </g>
                  ))}
                </g>
              ))}
            </svg>
          </div>
        </Panel>
      )}
    </div>
  );
}

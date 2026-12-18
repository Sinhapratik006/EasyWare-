const TITLES = {
  summary: 'Professional Summary',
  experience: 'Experience',
  education: 'Education',
  skills: 'Skills',
  projects: 'Projects',
  achievements: 'Achievements',
  certifications: 'Certifications',
  languages: 'Languages',
};

const MUTED = '#555555';

const stripProtocol = (url) => url.replace(/^https?:\/\//, '').replace(/\/$/, '');
const join = (parts, separator) => parts.filter(Boolean).join(separator);
const dateRange = ({ startDate, endDate }) => (startDate || endDate ? join([startDate, endDate || 'Present'], ' – ') : '');

export default function StandardTemplate({ data, config }) {
  const { font, size, compact, order } = config;

  return (
    <div id="resume-preview" style={{
      fontFamily: font,
      fontSize: `${size}px`,
      lineHeight: compact ? 1.4 : 1.55,
      background: '#ffffff',
      color: '#222222',
      width: '100%',
      minHeight: '297mm',
      padding: compact ? '10mm 12mm' : '14mm 16mm',
      overflowWrap: 'anywhere',
    }}>
      <Header data={data} config={config} />
      {order.filter(key => data[key]?.length > 0).map(key => (
        <Section key={key} title={TITLES[key]} config={config}>
          <SectionBody type={key} value={data[key]} gap={compact ? '5px' : '9px'} />
        </Section>
      ))}
    </div>
  );
}

function Header({ data, config }) {
  const { accent, header, compact } = config;
  const contacts = [data.email, data.phone, data.location].filter(Boolean);
  const links = [data.linkedin, data.github, data.portfolio].filter(Boolean);
  const split = header === 'split';

  const items = [
    ...contacts.map(text => <span key={text}>{text}</span>),
    ...links.map(url => <a key={url} href={url} style={{ color: 'inherit', textDecoration: 'none' }}>{stripProtocol(url)}</a>),
  ];

  return (
    <div style={{
      display: split ? 'flex' : 'block',
      justifyContent: 'space-between',
      alignItems: 'flex-end',
      gap: '20px',
      textAlign: header === 'center' ? 'center' : 'left',
      marginBottom: compact ? '10px' : '16px',
    }}>
      <h1 style={{ fontSize: compact ? '23px' : '27px', fontWeight: 700, lineHeight: 1.25, margin: 0, color: accent }}>
        {data.fullName || 'Your Name'}
      </h1>
      <div style={{
        display: 'flex',
        flexDirection: split ? 'column' : 'row',
        flexWrap: split ? 'nowrap' : 'wrap',
        justifyContent: header === 'center' ? 'center' : 'flex-start',
        gap: split ? '0' : '2px 14px',
        marginTop: split ? 0 : '4px',
        textAlign: split ? 'right' : 'inherit',
        fontSize: '0.92em',
        color: MUTED,
      }}>
        {items}
      </div>
    </div>
  );
}

function Section({ title, config, children }) {
  const { accent, heading, compact } = config;
  const marginBottom = compact ? '9px' : '14px';
  const base = { fontSize: '1.08em', fontWeight: 700, lineHeight: 1.4, color: accent, margin: '0 0 6px' };

  if (heading === 'side') {
    return (
      <div style={{ display: 'flex', gap: '18px', borderTop: '1px solid #d4d4d4', paddingTop: '9px', marginBottom }}>
        <h2 style={{ ...base, width: '22%', flexShrink: 0, margin: 0 }}>{title}</h2>
        <div style={{ flex: 1, minWidth: 0 }}>{children}</div>
      </div>
    );
  }

  const styles = {
    underline: { textTransform: 'uppercase', letterSpacing: '0.8px', borderBottom: `1px solid ${accent}`, paddingBottom: '3px' },
    plain: { fontSize: '1.2em', marginBottom: '4px' },
    bar: { borderLeft: `4px solid ${accent}`, paddingLeft: '8px', fontSize: '1.15em' },
    centered: { textAlign: 'center', fontSize: '1.2em', borderTop: '1px solid #cfc6bd', paddingTop: '8px' },
    boxed: { background: '#f0f0f0', padding: '3px 8px', textTransform: 'uppercase', letterSpacing: '0.5px' },
  };

  return (
    <div style={{ marginBottom }}>
      <h2 style={{ ...base, ...styles[heading] }}>{title}</h2>
      {children}
    </div>
  );
}

function SectionBody({ type, value, gap }) {
  switch (type) {
    case 'summary':
      return <p style={{ margin: 0, whiteSpace: 'pre-line' }}>{value}</p>;
    case 'skills':
    case 'languages':
      return <p style={{ margin: 0 }}>{value.join(', ')}</p>;
    case 'experience':
      return value.map((e, i) => (
        <Entry key={i} gap={gap} title={e.title} subtitle={e.company} aside={dateRange(e)} text={e.description} bullets />
      ));
    case 'education':
      return value.map((e, i) => (
        <Entry key={i} gap={gap} title={e.degree} subtitle={join([e.school, e.gpa && `GPA: ${e.gpa}`], ' | ')} aside={e.year} />
      ));
    case 'projects':
      return value.map((p, i) => (
        <Entry key={i} gap={gap} title={p.name} subtitle={p.tech} text={p.description}
          aside={p.link && <a href={p.link} style={{ color: 'inherit', textDecoration: 'none' }}>{stripProtocol(p.link)}</a>} />
      ));
    case 'achievements':
      return value.map((a, i) => (
        <Entry key={i} gap={gap} title={a.title} subtitle={a.org} aside={a.year} text={a.description} />
      ));
    case 'certifications':
      return value.map((c, i) => (
        <Entry key={i} gap={gap} title={c.name} subtitle={c.issuer} aside={c.year} />
      ));
    default:
      return null;
  }
}

function Entry({ title, subtitle, aside, text, bullets, gap }) {
  const lines = (text || '').split('\n').map(line => line.trim()).filter(Boolean);

  return (
    <div style={{ marginBottom: gap }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '14px' }}>
        <strong style={{ fontWeight: 700 }}>{title}</strong>
        {aside && <span style={{ color: MUTED, fontSize: '0.92em', textAlign: 'right', maxWidth: '50%' }}>{aside}</span>}
      </div>
      {subtitle && <div style={{ color: MUTED, fontStyle: 'italic' }}>{subtitle}</div>}
      {lines.map((line, i) => (bullets ? (
        <div key={i} style={{ display: 'flex', gap: '7px', paddingLeft: '6px' }}>
          <span>•</span>
          <span style={{ flex: 1, minWidth: 0 }}>{line.replace(/^[•*-]\s*/, '')}</span>
        </div>
      ) : <div key={i}>{line}</div>))}
    </div>
  );
}

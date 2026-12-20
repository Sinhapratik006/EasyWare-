// The parts of an empty presentation: one theme, one master and four layouts.
import { REL } from './xml.js';

const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const DRAWING = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"';
const SPACES = `${DRAWING} xmlns:r="${REL}" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"`;
const GROUP = '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>';

const rels = list => `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${list.map(([type, target], i) =>
  `<Relationship Id="rId${i + 1}" Type="${REL}/${type}" Target="/${target}"/>`).join('')}</Relationships>`;

// A text box that slides inherit from. box: [x, y, width, height].
const holder = (id, ph, prompt, { box, body = '<a:bodyPr/>', list = '<a:lstStyle/>' } = {}) =>
  `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${prompt}"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph ${ph}/></p:nvPr></p:nvSpPr><p:spPr>${
    box ? `<a:xfrm><a:off x="${box[0]}" y="${box[1]}"/><a:ext cx="${box[2]}" cy="${box[3]}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom>` : ''
  }</p:spPr><p:txBody>${body}${list}<a:p><a:r><a:rPr lang="en-US"/><a:t>${prompt}</a:t></a:r></a:p></p:txBody></p:sp>`;

const layout = (name, type, shapes) =>
  `${HEAD}<p:sldLayout ${SPACES} type="${type}" preserve="1"><p:cSld name="${name}"><p:spTree>${GROUP}${shapes}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`;

const LAYOUTS = [
  layout('Title slide', 'title', holder(2, 'type="ctrTitle"', 'Add a title', {
    box: [1524000, 1122363, 9144000, 2387600], body: '<a:bodyPr anchor="b"/>', list: '<a:lstStyle><a:lvl1pPr algn="ctr"><a:defRPr sz="6000"/></a:lvl1pPr></a:lstStyle>',
  }) + holder(3, 'type="subTitle" idx="1"', 'Add a subtitle', {
    box: [1524000, 3602038, 9144000, 1655762], list: '<a:lstStyle><a:lvl1pPr marL="0" indent="0" algn="ctr"><a:buNone/><a:defRPr sz="2400"/></a:lvl1pPr></a:lstStyle>',
  })),
  layout('Title and text', 'obj', holder(2, 'type="title"', 'Add a title') + holder(3, 'idx="1"', 'Add text')),
  layout('Title only', 'titleOnly', holder(2, 'type="title"', 'Add a title')),
  layout('Blank', 'blank', ''),
];

const look = (size, font) => `<a:defRPr sz="${size}" kern="1200"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill><a:latin typeface="+${font}-lt"/><a:ea typeface="+${font}-ea"/><a:cs typeface="+${font}-cs"/></a:defRPr>`;
const PARAGRAPH = 'algn="l" defTabSz="914400" rtl="0" eaLnBrk="1" latinLnBrk="0" hangingPunct="1"';
const LINE = '<a:lnSpc><a:spcPct val="90000"/></a:lnSpc>';
const level = (size, i) => `<a:lvl${i + 1}pPr marL="${228600 + i * 457200}" indent="-228600" ${PARAGRAPH}>${LINE}<a:spcBef><a:spcPts val="${i ? 500 : 1000}"/></a:spcBef><a:buFont typeface="Arial"/><a:buChar char="•"/>${look(size, 'mn')}</a:lvl${i + 1}pPr>`;
const INSETS = 'vert="horz" lIns="91440" tIns="45720" rIns="91440" bIns="45720" rtlCol="0"';
const COLOR_MAP = [['bg1', 'lt1'], ['tx1', 'dk1'], ['bg2', 'lt2'], ['tx2', 'dk2'], ...['accent1', 'accent2', 'accent3', 'accent4', 'accent5', 'accent6', 'hlink', 'folHlink'].map(c => [c, c])];

const MASTER = `${HEAD}<p:sldMaster ${SPACES}><p:cSld><p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg><p:spTree>${GROUP}${
  holder(2, 'type="title"', 'Add a title', { box: [838200, 365125, 10515600, 1325563], body: `<a:bodyPr ${INSETS} anchor="ctr"><a:normAutofit/></a:bodyPr>` })}${
  holder(3, 'type="body" idx="1"', 'Add text', { box: [838200, 1825625, 10515600, 4351338], body: `<a:bodyPr ${INSETS}><a:normAutofit/></a:bodyPr>` })
}</p:spTree></p:cSld><p:clrMap ${COLOR_MAP.map(([name, value]) => `${name}="${value}"`).join(' ')}/><p:sldLayoutIdLst>${
  LAYOUTS.map((_, i) => `<p:sldLayoutId id="${2147483649 + i}" r:id="rId${i + 1}"/>`).join('')
}</p:sldLayoutIdLst><p:txStyles><p:titleStyle><a:lvl1pPr ${PARAGRAPH}>${LINE}<a:spcBef><a:spcPct val="0"/></a:spcBef><a:buNone/>${look(4400, 'mj')}</a:lvl1pPr></p:titleStyle><p:bodyStyle>${
  [2800, 2400, 2000, 1800, 1800].map(level).join('')
}</p:bodyStyle><p:otherStyle><a:defPPr><a:defRPr lang="en-US"/></a:defPPr></p:otherStyle></p:txStyles></p:sldMaster>`;

const COLORS = { dk2: '44546A', lt2: 'E7E6E6', accent1: '4472C4', accent2: 'ED7D31', accent3: 'A5A5A5', accent4: 'FFC000', accent5: '5B9BD5', accent6: '70AD47', hlink: '0563C1', folHlink: '954F72' };
const FILL = '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>';
const FONT = '<a:latin typeface="Arial"/><a:ea typeface=""/><a:cs typeface=""/>';
const THEME = `${HEAD}<a:theme ${DRAWING} name="Easyware"><a:themeElements><a:clrScheme name="Easyware"><a:dk1><a:sysClr val="windowText" lastClr="000000"/></a:dk1><a:lt1><a:sysClr val="window" lastClr="FFFFFF"/></a:lt1>${
  Object.entries(COLORS).map(([name, value]) => `<a:${name}><a:srgbClr val="${value}"/></a:${name}>`).join('')
}</a:clrScheme><a:fontScheme name="Easyware"><a:majorFont>${FONT}</a:majorFont><a:minorFont>${FONT}</a:minorFont></a:fontScheme><a:fmtScheme name="Easyware"><a:fillStyleLst>${FILL.repeat(3)}</a:fillStyleLst><a:lnStyleLst>${
  [6350, 12700, 19050].map(w => `<a:ln w="${w}" cap="flat" cmpd="sng" algn="ctr">${FILL}<a:prstDash val="solid"/></a:ln>`).join('')
}</a:lnStyleLst><a:effectStyleLst>${'<a:effectStyle><a:effectLst/></a:effectStyle>'.repeat(3)}</a:effectStyleLst><a:bgFillStyleLst>${FILL.repeat(3)}</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`;

export function emptyParts() {
  const main = 'ppt/presentation.xml';
  const master = 'ppt/slideMasters/slideMaster1.xml';
  const theme = 'ppt/theme/theme1.xml';
  const layouts = LAYOUTS.map((_, i) => `ppt/slideLayouts/slideLayout${i + 1}.xml`);
  const types = [[main, 'presentationml.presentation.main'], [master, 'presentationml.slideMaster'], ...layouts.map(path => [path, 'presentationml.slideLayout']), [theme, 'theme']];
  const parts = {
    '[Content_Types].xml': `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${
      types.map(([path, type]) => `<Override PartName="/${path}" ContentType="application/vnd.openxmlformats-officedocument.${type}+xml"/>`).join('')}</Types>`,
    '_rels/.rels': rels([['officeDocument', main]]),
    [main]: `${HEAD}<p:presentation ${SPACES}><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldSz cx="12192000" cy="6858000"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`,
    'ppt/_rels/presentation.xml.rels': rels([['slideMaster', master], ['theme', theme]]),
    [theme]: THEME,
    [master]: MASTER,
    'ppt/slideMasters/_rels/slideMaster1.xml.rels': rels([...layouts.map(path => ['slideLayout', path]), ['theme', theme]]),
    ...Object.fromEntries(layouts.flatMap((path, i) => [
      [path, LAYOUTS[i]], [`ppt/slideLayouts/_rels/slideLayout${i + 1}.xml.rels`, rels([['slideMaster', master]])],
    ])),
  };
  const encoder = new TextEncoder();
  return new Map(Object.entries(parts).map(([path, text]) => [path, encoder.encode(text)]));
}

export const STAGES = ['To contact', 'Contacted', 'Negotiating', 'Agreed', 'Delivered', 'Paid', 'Declined'];
export const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP', 'AUD', 'CAD', 'AED', 'SGD'];

export const DEFAULT_PROFILE = { name: '', niche: '', audience: '', email: '', bio: '', channels: '', services: '', currency: 'INR' };

export const newDeal = (fields = {}) => ({
  id: crypto.randomUUID(), brand: '', contact: '', email: '', value: '', stage: 'To contact', due: '', notes: '', ...fields,
});

const OWED = ['Agreed', 'Delivered'];
const OPEN = ['To contact', 'Contacted', 'Negotiating'];

export const isOverdue = (deal, today) => Boolean(deal.due) && OWED.includes(deal.stage) && deal.due < today;

export function dealTotals(deals, today) {
  const sum = list => list.reduce((total, deal) => total + (Number(deal.value) || 0), 0);
  return {
    open: sum(deals.filter(deal => OPEN.includes(deal.stage))),
    owed: sum(deals.filter(deal => OWED.includes(deal.stage))),
    overdue: sum(deals.filter(deal => isOverdue(deal, today))),
    paid: sum(deals.filter(deal => deal.stage === 'Paid')),
  };
}

export const money = (value, currency) =>
  new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en', { style: 'currency', currency, maximumFractionDigits: 0 }).format(value);

// Quotes every cell, and stops spreadsheets from running a cell as a formula.
const csvCell = value => `"${String(value).replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g, '""')}"`;

export const dealsToCsv = deals => [
  ['Brand', 'Contact', 'Email', 'Value', 'Stage', 'Payment due', 'Notes'],
  ...deals.map(d => [d.brand, d.contact, d.email, d.value, d.stage, d.due, d.notes]),
].map(row => row.map(csvCell).join(',')).join('\r\n');

export function emailTemplate(profile, deal) {
  const reach = profile.channels.split('\n').map(line => line.trim()).filter(Boolean).join(', ');
  return [
    `Subject: ${profile.name || '[Your name]'} x ${deal.brand}`,
    '',
    `Hi ${deal.contact || 'there'},`,
    '',
    `I'm ${profile.name || '[your name]'}, and I make content about ${profile.niche || '[your niche]'}.${profile.audience ? ` My audience is ${profile.audience}.` : ''}${reach ? ` You can find me here: ${reach}.` : ''}`,
    '',
    `I'd like to work with ${deal.brand}. ${deal.notes ? `My idea: ${deal.notes}` : '[Add one specific idea for this brand.]'}`,
    '',
    'Would you be open to a quick call or email chat about it? I can send my media kit and rates.',
    '',
    'Thanks,',
    profile.name || '[Your name]',
  ].join('\n');
}

export function mailtoLink(address, email) {
  const [, subject = '', body = email] = email.match(/^Subject:\s*(.*)\r?\n+([\s\S]*)$/i) ?? [];
  return `mailto:${encodeURIComponent(address).replace('%40', '@')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export const brandSearches = niche => [
  `${niche} brand ambassador program`,
  `${niche} affiliate program for creators`,
  `${niche} "sponsored by" youtube`,
  `${niche} influencer marketing contact`,
].map(query => ({ query, url: `https://www.google.com/search?q=${encodeURIComponent(query)}` }));

const escapeHtml = value => String(value).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

// A complete one-page document, used for the preview, printing and the HTML download.
export function mediaKitHtml(profile) {
  const lines = value => value.split('\n').map(line => line.trim()).filter(Boolean);
  const section = (title, body) => (body ? `<section><h2>${title}</h2>${body}</section>` : '');
  const rows = lines(profile.channels).map(line => {
    const [channel, ...rest] = line.split('|').map(part => part.trim());
    return `<tr><th>${escapeHtml(channel)}</th>${rest.map(cell => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`;
  }).join('');
  const services = lines(profile.services).map(line => `<li>${escapeHtml(line)}</li>`).join('');
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>${escapeHtml(profile.name || 'Creator')} - media kit</title>
<style>
  @page { margin: 14mm }
  body { margin: 0; padding: 28px; font: 16px/1.5 Arial, sans-serif; color: #141414; background: #fff; print-color-adjust: exact; -webkit-print-color-adjust: exact }
  header { padding: 22px; border: 3px solid #141414; background: #ffd83d }
  h1 { margin: 0; font-size: 34px; line-height: 1.15 }
  header p { margin: 6px 0 0 }
  h2 { margin: 26px 0 8px; font-size: 19px }
  table { width: 100%; border-collapse: collapse }
  th, td { padding: 9px 10px; border: 2px solid #141414; text-align: left }
  th { background: #bfe8ff }
  ul { margin: 0; padding-left: 20px }
  p { overflow-wrap: anywhere }
</style></head><body>
<header><h1>${escapeHtml(profile.name || 'Your name')}</h1><p>${escapeHtml(profile.niche || 'Your niche')}</p></header>
${section('About', profile.bio && `<p>${escapeHtml(profile.bio)}</p>`)}
${section('Audience', profile.audience && `<p>${escapeHtml(profile.audience)}</p>`)}
${section('Channels', rows && `<table>${rows}</table>`)}
${section('Work with me', services && `<ul>${services}</ul>`)}
${section('Contact', profile.email && `<p>${escapeHtml(profile.email)}</p>`)}
</body></html>`;
}

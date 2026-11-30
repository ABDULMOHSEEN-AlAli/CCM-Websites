// PREVIEW ONLY, never uploaded.
// The text page parts, their options, and the choices made on index.html.
// index.html builds one card per option and saves the choices in this browser;
// sample.html reads them (from the link, or from this browser) and shows the
// page with them. Each choice is one class on the .ccm-prose wrapper:
// ccm-tx-<part>-<option> (design-system/components/text.css).
(() => {
  const PARTS = [
    { id: 'head', name: 'Headings and Text', cover: 'headings',
      what: 'Section headings, sub-headings, paragraphs, links and machine names. Almost every page has them.',
      options: [
        { name: 'Classic', desc: 'Bold KFUPM Display headings and underlined links: the design system as it is today.' },
        { name: 'Accent Bar', desc: 'A short college-colour bar under each section heading, like the section titles elsewhere on the site.' },
        { name: 'Lined', desc: 'A thin line above each section heading, so a long page reads in clear blocks; smaller sub-headings in turquoise.' },
        { name: 'Chapter Numbers', wow: true, desc: 'Each section gets a large outlined number (01, 02 …) and a colour line that draws itself as you scroll to it.' },
      ] },
    { id: 'list', name: 'Bullet Lists', cover: 'lists',
      what: 'Lists the editor types as bullets.',
      options: [
        { name: 'Dots', desc: 'Turquoise dots: the design system as it is today.' },
        { name: 'Check Marks', desc: 'A soft turquoise circle with a check. Good for features and requirements.' },
        { name: 'Short Lines', desc: 'A short college-colour line and a little more space between items. The quietest.' },
      ] },
    { id: 'steps', name: 'Numbered Steps', cover: 'steps',
      what: 'How-to steps, each with a short title: IT guides, printing, admission.',
      options: [
        { name: 'Numbers', desc: 'A turquoise number beside each step. The simplest.' },
        { name: 'Circles and a Line', desc: 'Numbered circles joined by a line, so the order is easy to follow.' },
        { name: 'Step Cards', desc: 'Each step in its own light card with a "Step 1" label.' },
        { name: 'Progress Path', wow: true, desc: 'Large outlined numbers on a path that fills with colour as you scroll; each number fills in and each step slides in as you reach it.' },
      ] },
    { id: 'shot', name: 'Screenshot With Caption', cover: 'image',
      what: 'A screenshot or photo with a short caption. IT guides have many.',
      options: [
        { name: 'Simple', desc: 'Rounded corners and a thin border, the caption below.' },
        { name: 'Card', desc: 'Screenshot and caption together in a soft beige card.' },
        { name: 'Window', desc: 'The screenshot inside a simple app window with a title bar.' },
        { name: 'Showcase', wow: true, desc: 'The window floats on a soft colour stage with a deep shadow and rises into place as you scroll; the caption sits on the stage as a label.' },
      ] },
    { id: 'note', name: 'Note and Warning', cover: 'note',
      what: 'A box for a note (turquoise) or a warning (yellow), so it isn\'t missed.',
      options: [
        { name: 'Side Bar', desc: 'A coloured bar on the left of a light panel.' },
        { name: 'Icon Box', desc: 'A round "i" or "!" beside the text on a soft panel.' },
        { name: 'Outline', desc: 'A white box with a coloured border and the icon sitting on its top edge.' },
      ] },
    { id: 'table', name: 'Tables', cover: 'table',
      what: 'A data table, such as the PC labs list. Wide tables scroll sideways on phones.',
      options: [
        { name: 'Lines', desc: 'A soft header and thin lines: the design system as it is today.' },
        { name: 'Turquoise Header', desc: 'A turquoise header row and light beige stripes.' },
        { name: 'Card', desc: 'A rounded frame, small uppercase headings, the first column in bold and a highlight on the row you point at.' },
      ] },
    { id: 'files', name: 'Downloads', cover: 'downloads',
      what: 'Files to download: manuals, forms, software.',
      options: [
        { name: 'Simple List', desc: 'A small document icon, the file name as a link and its type.' },
        { name: 'Rows', desc: 'Each file on its own row: icon, name, type label and a download arrow.' },
        { name: 'Tiles', desc: 'One card per file, with the type at the top.' },
        { name: 'Paper', wow: true, desc: 'Each file is a sheet of paper with a folded corner and its type in large letters; it lifts when you point at it.' },
      ] },
    { id: 'faq', name: 'Questions That Open', cover: 'faq',
      what: 'Frequently asked questions that open and close one at a time.',
      options: [
        { name: 'Lines', desc: 'Thin lines between the questions and a + that turns into ×.' },
        { name: 'Boxes', desc: 'Each question in its own box; the open one turns beige.' },
        { name: 'Q and A', desc: 'A round "Q" before each question and an "A" before the answer.' },
        { name: 'Numbered', wow: true, desc: 'Large numbers, a beige panel with a turquoise edge when open, and answers that slide open smoothly.' },
      ] },
    { id: 'help', name: 'Help Line', cover: 'help',
      what: 'A last line that says who can help.',
      options: [
        { name: 'Simple Line', desc: 'A thin line, a short sentence and a link. The quietest.' },
        { name: 'Beige Box', desc: 'A beige box with an icon and a button.' },
        { name: 'Turquoise Card', desc: 'A small turquoise card with a light button.' },
      ] },
  ];

  const KEY = 'ccm-text-page-choices-v1';
  const blank = () => ({ picks: {}, notes: {}, general: '', name: '' });
  function load() {
    let s = blank();
    try { s = { ...s, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { /* private window */ }
    return s;
  }
  function save(s) {
    try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* not saved */ }
  }
  function fromHash() {
    const h = new URLSearchParams(location.hash.slice(1));
    const picks = {};
    for (const p of PARTS) {
      const n = Number(h.get(p.id));
      if (n >= 1 && n <= p.options.length) picks[p.id] = n;
    }
    return picks;
  }
  const pick = (s, p) => s.picks[p.id] || 1;
  const hash = (s) => '#' + PARTS.map((p) => `${p.id}=${pick(s, p)}`).join('&');
  function apply(el, s) {
    el.className = el.className.split(/\s+/).filter((c) => c && !c.startsWith('ccm-tx-')).join(' ');
    for (const p of PARTS) el.classList.add(`ccm-tx-${p.id}-${pick(s, p)}`);
  }
  function summary(s) {
    const lines = ['Text page parts, round 1: my choices'];
    if (s.name) lines.push(`From: ${s.name}`);
    for (const p of PARTS) {
      const n = pick(s, p);
      const o = p.options[n - 1];
      lines.push(`- ${p.name}: option ${n}, ${o.name}${o.wow ? ' (WOW)' : ''}${s.picks[p.id] ? '' : ' (not chosen yet, default)'}`);
      if (s.notes[p.id]) lines.push(`  Comment: ${s.notes[p.id]}`);
    }
    if (s.general) lines.push(`Overall: ${s.general}`);
    return lines.join('\n');
  }

  window.CCM_TX = { PARTS, load, save, fromHash, pick, hash, apply, summary };
})();

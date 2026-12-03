// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 The OpenCleave Authors
// Ctrl+K command bar: sections, links, tasks, actions, arithmetic, unit conversion, world time and web search.

// Arithmetic without eval: + - * / % ^ and brackets.
export function calc(src) {
  const tokens = src.replace(/\s+/g, '').match(/\d*\.?\d+(?:e[+-]?\d+)?|[-+*/%^()]/gi);
  if (!tokens || tokens.join('') !== src.replace(/\s+/g, '')) return null;
  let i = 0;
  const peek = () => tokens[i], next = () => tokens[i++];
  function primary() {
    const t = next();
    if (t === '(') { const v = expr(); if (next() !== ')') throw 0; return v; }
    if (t === '-') return -primary();
    if (t === '+') return primary();
    const n = Number(t); if (Number.isNaN(n)) throw 0; return n;
  }
  function power() { let b = primary(); while (peek() === '^') { next(); b = b ** primary(); } return b; }
  function term() {
    let v = power();
    while (['*', '/', '%'].includes(peek())) { const op = next(), r = power(); v = op === '*' ? v * r : op === '/' ? v / r : v % r; }
    return v;
  }
  function expr() { let v = term(); while (['+', '-'].includes(peek())) { const op = next(), r = term(); v = op === '+' ? v + r : v - r; } return v; }
  try { const v = expr(); return i === tokens.length && Number.isFinite(v) ? v : null; } catch { return null; }
}

const UNITS = {
  km: ['length', 1000], m: ['length', 1], cm: ['length', 0.01], mm: ['length', 0.001], mi: ['length', 1609.344], ft: ['length', 0.3048], in: ['length', 0.0254],
  kg: ['mass', 1], g: ['mass', 0.001], lb: ['mass', 0.45359237], oz: ['mass', 0.028349523],
  l: ['volume', 1], ml: ['volume', 0.001], gal: ['volume', 3.785411784],
  c: ['temp'], f: ['temp'], k: ['temp'],
};
export function convert(q) {
  const m = q.trim().toLowerCase().match(/^(-?[\d.]+)\s*([a-z]+)\s+(?:in|to)\s+([a-z]+)$/);
  if (!m) return null;
  const v = Number(m[1]), a = UNITS[m[2]], b = UNITS[m[3]];
  if (!a || !b || a[0] !== b[0] || Number.isNaN(v)) return null;
  let out;
  if (a[0] === 'temp') {
    const c = m[2] === 'c' ? v : m[2] === 'f' ? (v - 32) * 5 / 9 : v - 273.15;
    out = m[3] === 'c' ? c : m[3] === 'f' ? c * 9 / 5 + 32 : c + 273.15;
  } else out = (v * a[1]) / b[1];
  return `${+out.toFixed(4)} ${m[3]}`;
}

const fmt = (n) => (Math.abs(n) >= 1e12 || (Math.abs(n) < 1e-6 && n !== 0) ? n.toExponential(6) : String(+n.toFixed(10)));

const SECTIONS = ['Now', 'Sky', 'Weather', 'Links', 'Notes', 'World'];

export function initCommandBar({ getLinks, getTasks, addTask, goSection, actions, zones, startFocus, understand }) {
  const box = document.getElementById('cmd'), input = document.getElementById('cmd-in'), list = document.getElementById('cmd-list');
  let items = [], sel = 0, lastFocus = null;

  const searches = {
    g: ['Google', 'https://www.google.com/search?q='], yt: ['YouTube', 'https://www.youtube.com/results?search_query='],
    w: ['Wikipedia', 'https://en.wikipedia.org/w/index.php?search='], ddg: ['DuckDuckGo', 'https://duckduckgo.com/?q='],
  };

  function build(q) {
    const raw = q.trim(), lq = raw.toLowerCase();
    const out = [];
    if (!raw) {
      SECTIONS.forEach((n, i) => out.push({ label: `Go to ${n}`, hint: String(i + 1), run: () => goSection(i) }));
      actions.forEach((a) => out.push(a));
      return out;
    }
    if (understand) out.push(...understand(raw));
    const v = /[\d)]/.test(raw) && /^[\d\s.+\-*/%^()e]+$/i.test(raw) ? calc(raw) : null;
    if (v !== null) out.push({ label: `= ${fmt(v)}`, hint: 'Copy', run: () => navigator.clipboard?.writeText(fmt(v)) });
    const c = convert(raw);
    if (c) out.push({ label: `= ${c}`, hint: 'Copy', run: () => navigator.clipboard?.writeText(c) });
    const tm = lq.match(/^time\s+(?:in\s+)?(.+)$/);
    if (tm) {
      const want = tm[1].replace(/\s+/g, '_');
      const all = Intl.supportedValuesOf ? Intl.supportedValuesOf('timeZone') : zones();
      all.filter((z) => z.toLowerCase().includes(want)).slice(0, 4).forEach((z) => {
        const t = new Intl.DateTimeFormat(undefined, { timeZone: z, hour: '2-digit', minute: '2-digit', weekday: 'short', hour12: false }).format(new Date());
        out.push({ label: `${z.split('/').pop().replace(/_/g, ' ')}: ${t}`, hint: z });
      });
    }
    const fm = lq.match(/^focus\s+(\d{1,3})(?:\s*m(?:in)?)?$/);
    if (fm) out.push({ label: `Start a ${fm[1]}-minute focus`, hint: 'Focus', run: () => startFocus(Number(fm[1])) });
    if (raw.startsWith('+') && raw.length > 1) out.push({ label: `Add task: ${raw.slice(1).trim()}`, hint: 'Notes', run: () => addTask(raw.slice(1).trim()) });
    const sp = raw.match(/^(\w+)\s+(.+)$/);
    if (sp && searches[sp[1].toLowerCase()]) {
      const [name, url] = searches[sp[1].toLowerCase()];
      out.push({ label: `Search ${name} for “${sp[2]}”`, hint: name, run: () => { location.href = url + encodeURIComponent(sp[2]); } });
    }
    const score = (text) => { const t = text.toLowerCase(); const i = t.indexOf(lq); return i < 0 ? -1 : (i === 0 ? 2 : 1); };
    SECTIONS.forEach((n, i) => { if (score(n) >= 0) out.push({ label: `Go to ${n}`, hint: String(i + 1), run: () => goSection(i) }); });
    getLinks().filter((l) => score(l.name) >= 0 || l.url.toLowerCase().includes(lq))
      .sort((a, b) => score(b.name) - score(a.name))
      .forEach((l) => out.push({ label: `Open ${l.name}`, hint: new URL(l.url).hostname.replace(/^www\./, ''), run: () => { location.href = l.url; } }));
    getTasks().filter((t) => score(t.text) >= 0).slice(0, 5).forEach((t) => out.push({ label: `Task: ${t.text}`, hint: t.done ? 'Done' : 'Open', run: () => goSection(4) }));
    actions.filter((a) => score(a.label) >= 0).forEach((a) => out.push(a));
    if (/^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(raw)) out.push({ label: `Go to ${raw}`, hint: 'Address', run: () => { location.href = 'https://' + raw; } });
    out.push({ label: `Search Google for “${raw}”`, hint: 'Enter', run: () => { location.href = searches.g[1] + encodeURIComponent(raw); } });
    return out;
  }

  function render() {
    list.replaceChildren();
    items.forEach((it, i) => {
      const li = document.createElement('li');
      li.setAttribute('role', 'option');
      li.id = 'cmd-opt-' + i;
      li.className = i === sel ? 'on' : '';
      li.setAttribute('aria-selected', i === sel);
      const a = document.createElement('span'); a.textContent = it.label;
      const b = document.createElement('small'); b.textContent = it.hint || '';
      li.append(a, b);
      li.addEventListener('mousemove', () => { if (sel !== i) { sel = i; render(); } });
      li.addEventListener('click', () => choose(i));
      list.append(li);
    });
    input.setAttribute('aria-activedescendant', items.length ? 'cmd-opt-' + sel : '');
    list.children[sel]?.scrollIntoView({ block: 'nearest' });
  }
  function choose(i) {
    const it = items[i];
    if (!it) return;
    if (it.run) { close(); it.run(); }
  }
  function open() {
    lastFocus = document.activeElement;
    box.hidden = false; input.value = ''; sel = 0; items = build(''); render();
    input.focus();
  }
  function close() { box.hidden = true; lastFocus?.focus?.({ preventScroll: true }); }

  input.addEventListener('input', () => { sel = 0; items = build(input.value); render(); });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(items.length - 1, sel + 1); render(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(0, sel - 1); render(); }
    else if (e.key === 'Enter') { e.preventDefault(); choose(sel); }
    else if (e.key === 'Escape') { e.preventDefault(); close(); }
  });
  box.addEventListener('mousedown', (e) => { if (e.target === box) close(); });
  addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); box.hidden ? open() : close(); }
  });
  return { open, close };
}

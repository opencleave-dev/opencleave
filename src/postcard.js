// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 The OpenCleave Authors
// Sky postcard: one high-resolution frame of the live sky with a caption, saved as a PNG or shared.

export async function makePostcard(frameUrl, { place, when, lines, labels = [] }) {
  const img = new Image();
  img.src = frameUrl;
  await img.decode();
  const W = img.naturalWidth, H = img.naturalHeight, u = Math.max(1, W / 1600);
  const c = Object.assign(document.createElement('canvas'), { width: W, height: H });
  const g = c.getContext('2d');
  g.drawImage(img, 0, 0);
  // the labels that were on screen, drawn into the picture
  const fam = getComputedStyle(document.body).fontFamily;
  g.font = `500 ${15 * Math.max(1, W / 1600)}px ${fam}`;
  g.shadowColor = 'rgba(0,0,0,.85)'; g.shadowBlur = 6 * Math.max(1, W / 1600);
  const COL = { planet: '#f2d7a6', star: 'rgba(220,228,245,.85)', body: '#ffe9c4', sat: '#c8f0ff', compass: '#d6aa68' };
  for (const l of labels) { if (l.y > 0.78) continue; g.fillStyle = COL[l.kind] || '#fff'; g.fillText(l.name, l.x * W + 8 * Math.max(1, W / 1600), l.y * H - 14 * Math.max(1, W / 1600)); }
  g.shadowBlur = 0;
  const grad = g.createLinearGradient(0, H * 0.62, 0, H);
  grad.addColorStop(0, 'rgba(4,7,16,0)'); grad.addColorStop(1, 'rgba(4,7,16,0.86)');
  g.fillStyle = grad; g.fillRect(0, H * 0.62, W, H * 0.38);
  await document.fonts.ready;
  const display = getComputedStyle(document.documentElement).getPropertyValue('--display').trim() || 'serif';
  const body = getComputedStyle(document.body).fontFamily;
  const x = 64 * u;
  g.textBaseline = 'alphabetic';
  g.fillStyle = '#eef2fa';
  g.font = `380 ${54 * u}px ${display}`;
  g.fillText(place, x, H - 150 * u);
  g.font = `400 ${24 * u}px ${body}`;
  g.fillStyle = '#d6aa68';
  g.fillText(when, x, H - 108 * u);
  g.fillStyle = '#c9d3e6';
  g.font = `400 ${21 * u}px ${body}`;
  lines.slice(0, 2).forEach((l, i) => g.fillText(l, x, H - 70 * u + i * 30 * u));
  g.textAlign = 'right';
  g.fillStyle = 'rgba(238,242,250,0.85)';
  g.font = `420 ${22 * u}px ${display}`;
  g.fillText('opencleave.com', W - x, H - 40 * u);
  const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
  return { blob, url: URL.createObjectURL(blob) };
}

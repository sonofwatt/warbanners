// The Home title banner's forked fanion (David, 2026-12-15): today's flag beside frames of the new waving one, at
// the size Home shows it and close up. Run: npx tsx scripts/fanion-sheet.ts [out dir]
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { fanionFrame, fanionFrames, FANION_DISC_R } from '../src/ui/art/fanion';

const out = process.argv[2] ?? 'docs/superpowers/plans/shots/fanion';
mkdirSync(out, { recursive: true });
const red = { main: '#B3261E', dark: '#8E1C16' }, gold = '#C8963E';
const g = { g0: '#A6D86E', g1: '#8DC05A', g2: '#76A84A', deep: '#5F8A3A' };
const base = `<polygon points="66,380 151,465 151,525 66,440" fill="${g.g1}"/><polygon points="151,465 361,465 361,525 151,525" fill="${g.g2}"/>
<polygon points="361,465 446,380 446,440 361,525" fill="${g.deep}"/><polygon points="66,380 151,295 361,295 446,380 361,465 151,465" fill="${g.g0}"/>
<ellipse cx="256" cy="392" rx="62" ry="20" fill="${g.g1}"/><rect x="244" y="86" width="22" height="316" rx="6" fill="${gold}"/><circle cx="255" cy="76" r="22" fill="${gold}"/>`;
const old = `<polygon points="266,104 432,104 384,168 432,232 266,232" fill="${red.main}"/><polygon points="266,196 410,196 384,232 266,232" fill="${red.dark}"/><circle cx="330" cy="150" r="26" fill="${gold}"/>`;
const svg = (flag: string, w: number): string => `<svg viewBox="56 60 400 470" width="${w}">${base}${flag}</svg>`;
const frame = (p: number): string => {
  const f = fanionFrame(p);
  return `<polygon points="${f.flag}" fill="${red.main}"/><polygon points="${f.shade}" fill="${red.dark}"/><circle cx="${f.disc.cx}" cy="${f.disc.cy}" r="${FANION_DISC_R}" fill="${gold}"/>`;
};
const fr = fanionFrames(12);
const live = `<polygon fill="${red.main}"><animate attributeName="points" dur="1.8s" repeatCount="indefinite" values="${fr.map((f) => f.flag).join(';')}"/></polygon>
<polygon fill="${red.dark}"><animate attributeName="points" dur="1.8s" repeatCount="indefinite" values="${fr.map((f) => f.shade).join(';')}"/></polygon>
<circle r="${FANION_DISC_R}" fill="${gold}" cx="${fr[0]!.disc.cx}"><animate attributeName="cy" dur="1.8s" repeatCount="indefinite" values="${fr.map((f) => f.disc.cy.toFixed(1)).join(';')}"/><animate attributeName="cx" dur="1.8s" repeatCount="indefinite" values="${fr.map((f) => f.disc.cx.toFixed(1)).join(';')}"/></circle>`;
const cell = (label: string, body: string): string => `<figure style="margin:0;text-align:center">${body}<figcaption>${label}</figcaption></figure>`;
const html = `<html><body style="margin:0;padding:16px;background:#7CC8EE;font:600 15px system-ui;color:#2b2418">
<div style="font-size:20px;margin-bottom:10px">Home title banner: today and the forked fanion, waving (4 moments of one wave)</div>
<div style="display:flex;gap:14px;align-items:flex-end">${cell('today', svg(old, 200))}${[0, 0.25, 0.5, 0.75].map((p) => cell(`wave ${p * 100}%`, svg(frame(p), 200))).join('')}</div>
<div style="display:flex;gap:28px;align-items:flex-end;margin-top:14px">${cell('today, Home size', svg(old, 120))}${cell('fanion, Home size', svg(frame(0.25), 120))}</div>
</body></html>`;
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1130, height: 500 }, deviceScaleFactor: 2 });
  await page.setContent(html);
  await page.screenshot({ path: join(out, 'fanion-sheet.png'), fullPage: true });
  // A short clip of the live wave, frames for a strip.
  await page.setContent(`<html><body style="margin:0;background:#7CC8EE">${svg(live, 300)}</body></html>`);
  await page.setViewportSize({ width: 300, height: 360 });
  (await import('node:fs')).writeFileSync(join(out, 'live.html'), await page.content());
  for (let i = 0; i < 6; i++) { await page.waitForTimeout(300); await page.screenshot({ path: join(out, `live-${i}.png`) }); }
} finally { await browser.close(); }
console.log('wrote', out);

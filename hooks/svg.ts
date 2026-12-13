// Disegna la banda come SVG per le superfici grafiche (app desktop, mobile, VS Code).
// Nessuna dipendenza: solo stringhe, così si può provare anche fuori da Claude Code.

export type BandData = {
  cache: { isWarm: boolean; label: string }
  context: { percent: number; tokens?: string }
  limits: { name: string; percent: number; reset?: string }[]
  cost?: string
}

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const tone = (p: number) => (p >= 80 ? 'bad' : p >= 50 ? 'warn' : 'ok')

// Larghezza stimata del testo nel font di sistema, carattere per carattere.
function textWidth(str: string, size: number, bold = false): number {
  let w = 0
  for (const ch of str) {
    if (/[0-9]/.test(ch)) w += 0.6
    else if (ch === ' ') w += 0.28
    else if (ch === '%') w += 0.9
    else if (ch === '$') w += 0.62
    else if (ch === '.' || ch === ',') w += 0.3
    else if (ch === '↻') w += 0.95
    else if (/[mw]/.test(ch)) w += 0.85
    else if (/[iljtf]/.test(ch)) w += 0.3
    else if (/[A-Z]/.test(ch)) w += 0.68
    else w += 0.55
  }
  return Math.ceil(w * size * (bold ? 1.06 : 1))
}

type Run = { text: string; cls: string; size: number; bold?: boolean; dx?: number }

export function bandSvg(d: BandData): { source: string; width: number; height: number } {
  const H = 32
  const mid = H / 2
  const base = mid + 4
  const parts: string[] = []
  let x = 4
  const GAP = 16

  // Una riga di testo fatta di pezzi consecutivi: le distanze interne sono esatte.
  const line = (runs: Run[]) => {
    const spans = runs
      .map(r => `<tspan class="${r.cls}"${r.dx ? ` dx="${r.dx}"` : ''}>${esc(r.text)}</tspan>`)
      .join('')
    parts.push(`<text x="${x}" y="${base}">${spans}</text>`)
    x += runs.reduce((n, r) => n + textWidth(r.text, r.size, r.bold) + (r.dx ?? 0), 0)
  }

  const divider = () => {
    x += GAP
    parts.push(`<line class="div" x1="${x}" y1="10" x2="${x}" y2="${H - 10}"/>`)
    x += GAP
  }

  function lbl(text: string, dx?: number): Run {
    return { text, cls: 'lbl', size: 12, dx }
  }
  function val(text: string, extra = '', dx = 6): Run {
    return { text, cls: 'val ' + extra, size: 12.5, bold: true, dx }
  }
  function sub(text: string, dx = 7): Run {
    return { text, cls: 'sub', size: 11, dx }
  }

  // Cache: pallino con alone, etichetta e minuti.
  {
    const cls = d.cache.isWarm ? 'ok' : 'off'
    parts.push(`<circle class="halo ${cls}" cx="${x + 5}" cy="${mid}" r="5.5"/>`)
    parts.push(`<circle class="fill ${cls}" cx="${x + 5}" cy="${mid}" r="3"/>`)
    x += 17
    line([lbl('cache'), val(d.cache.label, d.cache.isWarm ? 'ok' : 'muted')])
  }

  divider()

  // Contesto: etichetta, barra arrotondata, percentuale e token.
  {
    const p = Math.min(100, Math.max(0, d.context.percent))
    line([lbl('contesto')])
    x += 9
    const W = 88
    const fill = Math.max(p > 0 ? 6 : 0, (p / 100) * W)
    parts.push(`<rect class="track" x="${x}" y="${mid - 3}" width="${W}" height="6" rx="3"/>`)
    parts.push(`<rect class="bar ${tone(p)}" x="${x}" y="${mid - 3}" width="${fill.toFixed(1)}" height="6" rx="3"/>`)
    x += W + 3
    const runs = [val(`${Math.round(p)}%`, p >= 50 ? tone(p) : '')]
    if (d.context.tokens) runs.push(sub(d.context.tokens))
    line(runs)
  }

  // Limiti: anello di avanzamento, nome, percentuale, reset.
  for (const l of d.limits) {
    divider()
    const p = Math.min(100, Math.max(0, l.percent))
    const r = 6.5
    const c = 2 * Math.PI * r
    const cx = x + r + 1
    parts.push(`<circle class="ring-track" cx="${cx}" cy="${mid}" r="${r}"/>`)
    if (p > 0)
      parts.push(
        `<circle class="ring ${tone(p)}" cx="${cx}" cy="${mid}" r="${r}" stroke-dasharray="${Math.max(1, (p / 100) * c).toFixed(2)} ${c.toFixed(2)}" transform="rotate(-90 ${cx} ${mid})"/>`,
      )
    x += r * 2 + 9
    const runs = [lbl(l.name), val(`${Math.round(p)}%`, p >= 50 ? tone(p) : '')]
    if (l.reset) runs.push(sub(`↻ ${l.reset}`))
    line(runs)
  }

  if (d.cost) {
    divider()
    line([lbl('costo'), val(d.cost)])
  }

  const width = Math.ceil(x + 8)
  const style = `
    text{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Inter,system-ui,sans-serif;font-variant-numeric:tabular-nums}
    .lbl{font-size:12px;fill:#6b6b6b;font-weight:450}
    .val{font-size:12.5px;font-weight:600;fill:#1f1f1f}
    .sub{font-size:11px;fill:#8a8a8a}
    tspan.val{font-size:12.5px}
    .muted{fill:#8a8a8a}
    .div{stroke:#000;stroke-opacity:.1;stroke-width:1}
    .track{fill:#000;fill-opacity:.08}
    .ring-track{fill:none;stroke:#000;stroke-opacity:.1;stroke-width:2.5}
    .ring{fill:none;stroke-width:2.5;stroke-linecap:round}
    .ok{--c:#2f9e5b}.warn{--c:#d08a1d}.bad{--c:#d9534f}.off{--c:#9a9a9a}
    .bar.ok{fill:#2f9e5b}.bar.warn{fill:#d08a1d}.bar.bad{fill:#d9534f}
    .ring.ok{stroke:#2f9e5b}.ring.warn{stroke:#d08a1d}.ring.bad{stroke:#d9534f}
    .val.ok{fill:#2f9e5b}.val.warn{fill:#d08a1d}.val.bad{fill:#d9534f}
    .fill.ok{fill:#2f9e5b}.fill.off{fill:#9a9a9a}
    .halo{opacity:.22}.halo.ok{fill:#2f9e5b}.halo.off{fill:#9a9a9a}
    @media (prefers-color-scheme: dark){
      .lbl{fill:#a3a3a3}.val{fill:#f2f2f2}.sub,.muted{fill:#8c8c8c}
      .div{stroke:#fff;stroke-opacity:.14}.track{fill:#fff;fill-opacity:.12}
      .ring-track{stroke:#fff;stroke-opacity:.14}
      .bar.ok,.fill.ok,.halo.ok{fill:#4cc27a}.ring.ok{stroke:#4cc27a}.val.ok{fill:#4cc27a}
      .bar.warn{fill:#e6a23c}.ring.warn{stroke:#e6a23c}.val.warn{fill:#e6a23c}
      .bar.bad{fill:#ef6b66}.ring.bad{stroke:#ef6b66}.val.bad{fill:#ef6b66}
    }`
  const source =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${H}" viewBox="0 0 ${width} ${H}">` +
    `<style>${style}</style>${parts.join('')}</svg>`
  return { source, width, height: H }
}

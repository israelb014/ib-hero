// Circular SVG progress rings (all progress in the app is shown as rings).
export function ring(frac: number, opts: { size?: number; stroke?: number; color?: string; track?: string; inner?: string; cls?: string; glow?: boolean } = {}): string {
  const size = opts.size ?? 64;
  const sw = opts.stroke ?? 6;
  const r = (size - sw) / 2 - 1;
  const c = 2 * Math.PI * r;
  const f = Math.max(0, Math.min(1, frac));
  const col = opts.color ?? 'var(--amber)';
  return `<div class="ring ${opts.cls ?? ''}" style="width:${size}px;height:${size}px">
    <svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">
      <circle cx="${size / 2}" cy="${size / 2}" r="${r}" stroke="${opts.track ?? 'rgba(255,255,255,.09)'}" stroke-width="${sw}" fill="none"/>
      <circle class="ring-arc" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke="${col}" stroke-width="${sw}" fill="none" stroke-linecap="round"
        stroke-dasharray="${c.toFixed(2)}" stroke-dashoffset="${(c * (1 - f)).toFixed(2)}" transform="rotate(-90 ${size / 2} ${size / 2})"
        ${opts.glow ? `style="filter:drop-shadow(0 0 ${Math.round(sw)}px ${col})"` : ''}/>
    </svg>
    <div class="ring-in">${opts.inner ?? ''}</div>
  </div>`;
}

/** Update an existing ring's arc in place (cheap, for per-frame HUD). */
export function setRing(el: Element | null, frac: number, color?: string): void {
  const arc = el?.querySelector<SVGCircleElement>('.ring-arc');
  if (!arc) return;
  const c = parseFloat(arc.getAttribute('stroke-dasharray') || '0');
  arc.setAttribute('stroke-dashoffset', (c * (1 - Math.max(0, Math.min(1, frac)))).toFixed(2));
  if (color) arc.setAttribute('stroke', color);
}

// Procedural stage backdrop: dark venue, light truss, amp stacks, and crowd silhouettes. No images.

function rng(seed: number) {
  return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
}

export function drawStage(w: number, h: number, low: boolean): { stage: HTMLCanvasElement; crowd: HTMLCanvasElement } {
  const r = rng(7);
  const stage = document.createElement('canvas');
  stage.width = w; stage.height = h;
  const g = stage.getContext('2d')!;
  const bg = g.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#0A0810');
  bg.addColorStop(0.55, '#171020');
  bg.addColorStop(1, '#241526');
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  // warm glow behind the stage
  const glow = g.createRadialGradient(w / 2, h * 0.75, 10, w / 2, h * 0.75, w * 0.5);
  glow.addColorStop(0, 'rgba(255,178,62,.35)');
  glow.addColorStop(0.5, 'rgba(255,120,40,.10)');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = glow;
  g.fillRect(0, 0, w, h);
  // light beams from the truss
  if (!low) {
    g.globalCompositeOperation = 'lighter';
    const beams = ['255,178,62', '62,168,255', '255,77,94', '62,224,122', '255,210,62', '62,168,255', '255,178,62'];
    beams.forEach((c, i) => {
      const x = w * (0.08 + i * 0.14);
      const tilt = (r() - 0.5) * w * 0.25;
      const gr = g.createLinearGradient(x, h * 0.12, x + tilt, h);
      gr.addColorStop(0, `rgba(${c},.35)`);
      gr.addColorStop(1, `rgba(${c},0)`);
      g.fillStyle = gr;
      g.beginPath();
      g.moveTo(x - 4, h * 0.12);
      g.lineTo(x + 4, h * 0.12);
      g.lineTo(x + tilt + 60, h);
      g.lineTo(x + tilt - 60, h);
      g.closePath();
      g.fill();
    });
    g.globalCompositeOperation = 'source-over';
  }
  // truss
  g.strokeStyle = '#3A3242';
  g.lineWidth = 3;
  const ty = h * 0.1;
  g.strokeRect(-5, ty, w + 10, 16);
  for (let x = 0; x < w; x += 24) { g.beginPath(); g.moveTo(x, ty); g.lineTo(x + 12, ty + 16); g.lineTo(x + 24, ty); g.stroke(); }
  // can lights on the truss
  for (let i = 0; i < 7; i++) {
    const x = w * (0.08 + i * 0.14);
    g.fillStyle = '#221C2A';
    g.fillRect(x - 9, ty + 16, 18, 16);
    g.fillStyle = '#FFF4D8';
    g.beginPath(); g.arc(x, ty + 33, 6, 0, Math.PI * 2); g.fill();
  }
  // amp stacks on both sides
  for (const side of [0.06, 0.82]) {
    for (let k = 0; k < 2; k++) {
      const x = w * side + k * 46, y = h * 0.56;
      g.fillStyle = '#121016';
      g.fillRect(x, y, 42, 90);
      g.strokeStyle = '#2E2836';
      g.strokeRect(x, y, 42, 90);
      g.fillStyle = '#1C1822';
      for (let j = 0; j < 2; j++) { g.beginPath(); g.arc(x + 21, y + 26 + j * 40, 15, 0, Math.PI * 2); g.fill(); }
    }
  }
  // stage floor edge
  g.fillStyle = '#0E0B12';
  g.fillRect(0, h * 0.86, w, h * 0.14);
  g.fillStyle = 'rgba(255,178,62,.35)';
  g.fillRect(0, h * 0.86, w, 2);

  // crowd silhouettes (separate layer so it can bob)
  const crowd = document.createElement('canvas');
  crowd.width = w; crowd.height = Math.round(h * 0.25);
  const c = crowd.getContext('2d')!;
  const ch = crowd.height;
  for (let row = 0; row < 3; row++) {
    c.fillStyle = ['#1B1422', '#120E17', '#08070B'][row];
    const step = 15 + row * 4;
    for (let x = -10; x < w + 10; x += step + r() * 8) {
      const head = 6 + row * 1.6 + r() * 2;
      const y = ch * (0.38 + row * 0.2) + r() * 8;
      c.beginPath();
      c.arc(x, y, head, 0, Math.PI * 2);
      c.fill();
      c.beginPath();
      c.ellipse(x, y + head * 2.6, head * 1.7, head * 2, 0, Math.PI, 0);
      c.fillRect(x - head * 1.7, y + head * 2.5, head * 3.4, ch);
      c.fill();
      if (r() < 0.22) { // raised arm
        c.save();
        c.translate(x + head * 1.2, y + head * 1.6);
        c.rotate(-0.4 + r() * 0.5);
        c.fillRect(-2, -head * 3.6, 4.5, head * 3.6);
        c.beginPath(); c.arc(0, -head * 3.7, 3.4, 0, Math.PI * 2); c.fill();
        c.restore();
      }
    }
  }
  return { stage, crowd };
}

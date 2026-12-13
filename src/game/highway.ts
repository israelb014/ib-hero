// 3D note highway (Three.js). Lane 0 is leftmost. Notes travel toward the camera along +z; hit line at z = 0.
import * as THREE from 'three';
import type { Note } from '../chart/types';
import { LANE_COLORS } from '../ui/dom';
import { drawStage } from './stage';

const LEN = 26;          // visible highway length (world units)
const LANE_W = 1;
const STAR_COLOR = new THREE.Color('#BFF1FF');
const STRING_COLORS = ['#C9A46A', '#C9A46A', '#C9A46A', '#D8D8E0', '#D8D8E0', '#D8D8E0'];

export interface HighwayOpts { lanes: number; guitar: boolean; fx: 'high' | 'low'; speed: number }
export interface FrameState {
  now: number;
  hit: Uint8Array;        // 1 = hit
  missed: Uint8Array;
  holding: Uint8Array;
  pressed: boolean[];
  star: boolean;          // star power active
}

export class Highway {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(52, 1, 0.1, 200);
  private notes: Note[] = [];
  private beats: number[] = [];
  private gems!: THREE.InstancedMesh;
  private rims!: THREE.InstancedMesh;
  private tails!: THREE.InstancedMesh;
  private beatLines!: THREE.InstancedMesh;
  private targets: THREE.Mesh[] = [];
  private targetCores: THREE.Mesh[] = [];
  private flames: { m: THREE.Mesh; t: number }[] = [];
  private fretSprites: THREE.Sprite[] = [];
  private fretMats: THREE.SpriteMaterial[] = [];
  private cones: THREE.Mesh[] = [];
  private stage!: THREE.Mesh;
  private crowd!: THREE.Mesh;
  private highway!: THREE.Mesh;
  private edgeGlow!: THREE.Mesh[];
  private hitLine!: THREE.Mesh;
  private tmp = new THREE.Object3D();
  private col = new THREE.Color();
  private unitsPerSec: number;
  private maxGems = 220;
  /** gems drawn in the last frame (used by the automated tests) */
  drawnCount = 0;
  private w = 1;
  private h = 1;

  constructor(private canvas: HTMLCanvasElement, private o: HighwayOpts) {
    const low = o.fx === 'low';
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !low, powerPreference: 'high-performance', alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, low ? 1.25 : 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.setClearColor('#07060A');
    this.unitsPerSec = 9 * o.speed;
    this.build();
    this.resize();
  }

  get lookahead(): number { return LEN / this.unitsPerSec; }
  private laneX(l: number): number { return (l - (this.o.lanes - 1) / 2) * LANE_W; }
  private get width(): number { return this.o.lanes * LANE_W; }

  private build(): void {
    const s = this.scene;
    const low = this.o.fx === 'low';
    s.fog = new THREE.Fog('#07060A', LEN * 0.55, LEN + 6);
    s.add(new THREE.AmbientLight('#ffffff', 0.9));
    const key = new THREE.DirectionalLight('#FFE2B0', 1.6);
    key.position.set(-2, 6, 4);
    s.add(key);

    // stage backdrop with crowd + trusses (procedural canvas)
    const bg = drawStage(1024, 512, low);
    const bgTex = new THREE.CanvasTexture(bg.stage);
    bgTex.colorSpace = THREE.SRGBColorSpace;
    this.stage = new THREE.Mesh(new THREE.PlaneGeometry(90, 45), new THREE.MeshBasicMaterial({ map: bgTex, fog: false, depthWrite: false }));
    this.stage.position.set(0, 9, -LEN - 14);
    s.add(this.stage);
    const crowdTex = new THREE.CanvasTexture(bg.crowd);
    crowdTex.colorSpace = THREE.SRGBColorSpace;
    this.crowd = new THREE.Mesh(new THREE.PlaneGeometry(90, 11), new THREE.MeshBasicMaterial({ map: crowdTex, transparent: true, fog: false, depthWrite: false }));
    this.crowd.position.set(0, -1.6, -LEN - 12);
    s.add(this.crowd);

    if (!low) {
      // swinging light cones (additive)
      const coneGeo = new THREE.ConeGeometry(3.2, 26, 24, 1, true);
      coneGeo.translate(0, -13, 0);
      const colors = ['#FFB23E', '#3EA8FF', '#FF4D5E', '#FFB23E', '#3EE07A'];
      for (let i = 0; i < 5; i++) {
        const m = new THREE.Mesh(coneGeo, new THREE.MeshBasicMaterial({ color: colors[i], transparent: true, opacity: 0.07, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
        m.position.set(-24 + i * 12, 22, -LEN - 8);
        s.add(m);
        this.cones.push(m);
      }
    }

    // highway surface
    const tex = new THREE.CanvasTexture(this.boardCanvas());
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 4;
    tex.repeat.set(1, 4);
    this.highway = new THREE.Mesh(new THREE.PlaneGeometry(this.width + 0.3, LEN + 2), new THREE.MeshBasicMaterial({ map: tex }));
    this.highway.rotation.x = -Math.PI / 2;
    this.highway.position.set(0, 0, -(LEN + 2) / 2 + 1.5);
    s.add(this.highway);
    // side rails glow
    this.edgeGlow = [-1, 1].map((sgn) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, LEN + 2), new THREE.MeshBasicMaterial({ color: '#FFB23E' }));
      m.position.set(sgn * (this.width / 2 + 0.17), 0.04, -(LEN + 2) / 2 + 1.5);
      s.add(m);
      return m;
    });

    // beat lines
    this.beatLines = new THREE.InstancedMesh(new THREE.BoxGeometry(this.width, 0.012, 0.05), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.22 }), 64);
    this.beatLines.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.beatLines.frustumCulled = false;
    s.add(this.beatLines);

    // hit line
    this.hitLine = new THREE.Mesh(new THREE.BoxGeometry(this.width + 0.3, 0.03, 0.08), new THREE.MeshBasicMaterial({ color: '#FFF1D6' }));
    this.hitLine.position.set(0, 0.02, 0);
    s.add(this.hitLine);

    // hit targets per lane (rings) + flames
    const ringGeo = new THREE.TorusGeometry(this.o.guitar ? 0.32 : 0.36, 0.06, 10, 40);
    const coreGeo = new THREE.CircleGeometry(this.o.guitar ? 0.28 : 0.31, 32);
    const flameGeo = new THREE.PlaneGeometry(1.1, 1.6);
    flameGeo.translate(0, 0.8, 0);
    for (let l = 0; l < this.o.lanes; l++) {
      const c = this.o.guitar ? '#FFB23E' : LANE_COLORS[l];
      const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: c }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(this.laneX(l), 0.05, 0);
      s.add(ring);
      this.targets.push(ring);
      const core = new THREE.Mesh(coreGeo, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.12 }));
      core.rotation.x = -Math.PI / 2;
      core.position.set(this.laneX(l), 0.04, 0);
      s.add(core);
      this.targetCores.push(core);
      const fm = new THREE.Mesh(flameGeo, new THREE.MeshBasicMaterial({ map: flameTexture(c), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
      fm.position.set(this.laneX(l), 0.05, 0.05);
      s.add(fm);
      this.flames.push({ m: fm, t: -10 });
    }

    // gems
    const gemGeo = new THREE.CylinderGeometry(0.34, 0.38, 0.16, 32);
    const gemMat = new THREE.MeshStandardMaterial({ roughness: 0.25, metalness: 0.2, emissive: '#000000' });
    this.gems = new THREE.InstancedMesh(gemGeo, gemMat, this.maxGems);
    this.gems.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.gems.setColorAt(0, new THREE.Color());
    this.gems.frustumCulled = false;
    s.add(this.gems);
    const rimGeo = new THREE.TorusGeometry(0.25, 0.045, 8, 28);
    rimGeo.rotateX(-Math.PI / 2);
    rimGeo.translate(0, 0.09, 0);
    this.rims = new THREE.InstancedMesh(rimGeo, new THREE.MeshBasicMaterial({ color: '#ffffff' }), this.maxGems);
    this.rims.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.rims.frustumCulled = false;
    s.add(this.rims);
    const tailGeo = new THREE.PlaneGeometry(1, 1);
    tailGeo.rotateX(-Math.PI / 2);
    tailGeo.translate(0, 0, -0.5);
    this.tails = new THREE.InstancedMesh(tailGeo, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.85 }), 64);
    this.tails.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.tails.setColorAt(0, new THREE.Color());
    this.tails.frustumCulled = false;
    s.add(this.tails);

    if (this.o.guitar) {
      this.gems.visible = false;
      this.rims.visible = false;
      for (let f = 0; f <= 5; f++) this.fretMats.push(new THREE.SpriteMaterial({ map: fretTexture(f), transparent: true, depthWrite: false }));
      for (let i = 0; i < 80; i++) {
        const sp = new THREE.Sprite(this.fretMats[0]);
        sp.scale.set(0.62, 0.62, 1);
        sp.visible = false;
        s.add(sp);
        this.fretSprites.push(sp);
      }
    }
  }

  private boardCanvas(): HTMLCanvasElement {
    const c = document.createElement('canvas');
    const lanes = this.o.lanes;
    c.width = 64 * lanes + 20;
    c.height = 256;
    const g = c.getContext('2d')!;
    const grad = g.createLinearGradient(0, 0, c.width, 0);
    grad.addColorStop(0, '#14111B');
    grad.addColorStop(0.5, '#1D1926');
    grad.addColorStop(1, '#14111B');
    g.fillStyle = grad;
    g.fillRect(0, 0, c.width, c.height);
    // wood-like grain
    for (let i = 0; i < 90; i++) {
      g.fillStyle = `rgba(255,255,255,${0.012 + (i % 5) * 0.004})`;
      g.fillRect((i * 37) % c.width, 0, 1 + (i % 3), c.height);
    }
    for (let l = 0; l <= lanes; l++) {
      const x = 10 + l * 64;
      if (this.o.guitar && l > 0 && l < lanes + 1) continue;
      g.fillStyle = l === 0 || l === lanes ? 'rgba(255,178,62,.6)' : 'rgba(255,255,255,.14)';
      g.fillRect(x - 1, 0, 2, c.height);
    }
    if (this.o.guitar) {
      // strings: thick low to thin high
      for (let l = 0; l < lanes; l++) {
        const x = 10 + l * 64 + 32;
        const w = 4.5 - l * 0.6;
        g.fillStyle = STRING_COLORS[l];
        g.globalAlpha = 0.8;
        g.fillRect(x - w / 2, 0, w, c.height);
        g.globalAlpha = 1;
      }
    }
    return c;
  }

  setChart(notes: Note[], beats: number[]): void {
    this.notes = notes;
    this.beats = beats;
  }

  resize(): void {
    const r = this.canvas.getBoundingClientRect();
    this.w = Math.max(1, r.width);
    this.h = Math.max(1, r.height);
    this.renderer.setSize(this.w, this.h, false);
    const aspect = this.w / this.h;
    const cam = this.camera;
    cam.aspect = aspect;
    cam.fov = aspect < 1 ? 64 : 48;
    cam.clearViewOffset();
    // hit line width as a fraction of the screen width, and where it sits vertically (NDC y)
    const wantW = aspect < 1 ? 0.96 : aspect < 1.5 ? 0.62 : 0.44;
    const wantY = aspect < 1 ? -0.5 : this.h < 520 ? -0.5 : -0.62;
    const half = Math.max(this.width, 5) / 2 + 0.25; // fewer lanes = narrower highway, same camera
    let d = 6;
    let lookZ = -10;
    for (let k = 0; k < 40; k++) {
      cam.position.set(0, d * (aspect < 1 ? 0.85 : 0.6), d * (aspect < 1 ? 0.55 : 0.7));
      cam.lookAt(0, 0, lookZ);
      cam.updateProjectionMatrix();
      cam.updateMatrixWorld();
      const p = new THREE.Vector3(half, 0, 0).project(cam);
      const c = new THREE.Vector3(0, 0, 0).project(cam);
      d *= Math.pow(p.x / wantW, 0.7);
      lookZ -= (c.y - wantY) * 8;
    }
    cam.updateProjectionMatrix();
  }

  /** Screen position (CSS px) of a lane's hit target. */
  lanePixel(l: number): { x: number; y: number; size: number } {
    const p = new THREE.Vector3(this.laneX(l), 0, 0).project(this.camera);
    const q = new THREE.Vector3(this.laneX(l) + 0.4, 0, 0).project(this.camera);
    return { x: (p.x + 1) / 2 * this.w, y: (1 - p.y) / 2 * this.h, size: Math.abs(q.x - p.x) / 2 * this.w * 2 };
  }

  flash(lane: number, now: number): void {
    const f = this.flames[lane];
    if (f) f.t = now;
  }

  render(st: FrameState): void {
    const now = st.now;
    const ups = this.unitsPerSec;
    const zOf = (t: number) => -(t - now) * ups;
    const ahead = now + this.lookahead;
    const anim = performance.now() / 1000;

    // board scroll
    const tex = (this.highway.material as THREE.MeshBasicMaterial).map!;
    tex.offset.y = (now * ups) / ((LEN + 2) / 4);
    const edgeC = st.star ? '#7FDBFF' : '#FFB23E';
    for (const e of this.edgeGlow) (e.material as THREE.MeshBasicMaterial).color.set(edgeC);

    // beat lines
    let bi = 0;
    for (let i = 0; i < this.beats.length && bi < 64; i++) {
      const t = this.beats[i];
      if (t < now - 0.1) continue;
      if (t > ahead) break;
      this.tmp.position.set(0, 0.006, zOf(t));
      this.tmp.scale.set(1, 1, i % 4 === 0 ? 2.2 : 1);
      this.tmp.rotation.set(0, 0, 0);
      this.tmp.updateMatrix();
      this.beatLines.setMatrixAt(bi++, this.tmp.matrix);
    }
    this.beatLines.count = bi;
    this.beatLines.instanceMatrix.needsUpdate = true;

    // gems + tails
    let gi = 0, ti = 0, si = 0;
    const n = this.notes;
    // binary search first note with t + dur >= now - 0.25
    let lo = 0, hi = n.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (n[mid].t < now - 3) lo = mid + 1; else hi = mid; }
    for (let i = lo; i < n.length; i++) {
      const note = n[i];
      if (note.t > ahead) break;
      const end = note.t + note.dur;
      if (end < now - 0.3) continue;
      const hit = st.hit[i] === 1;
      const missed = st.missed[i] === 1;
      const x = this.laneX(note.lane);
      // sustain tail
      if (note.dur > 0 && ti < 64) {
        const from = hit ? Math.max(note.t, now) : note.t;
        const len = (end - from) * ups;
        if (len > 0.02 && !(hit && !st.holding[i])) {
          this.tmp.position.set(x, 0.03, zOf(from));
          this.tmp.rotation.set(0, 0, 0);
          this.tmp.scale.set(st.holding[i] ? 0.26 : 0.2, 1, len);
          this.tmp.updateMatrix();
          this.tails.setMatrixAt(ti, this.tmp.matrix);
          this.col.set(this.o.guitar ? '#FFB23E' : LANE_COLORS[note.lane]);
          if (note.star) this.col.lerp(STAR_COLOR, 0.6);
          if (missed) this.col.multiplyScalar(0.3);
          else if (st.holding[i]) this.col.offsetHSL(0, 0, 0.15 + Math.sin(anim * 30) * 0.05);
          this.tails.setColorAt(ti, this.col);
          ti++;
        }
      }
      if (hit) continue;
      const z = zOf(note.t);
      if (this.o.guitar) {
        if (si < this.fretSprites.length) {
          const sp = this.fretSprites[si++];
          sp.material = this.fretMats[Math.max(0, Math.min(5, note.fret))];
          sp.position.set(x, 0.35, z);
          sp.material.opacity = missed ? 0.35 : 1;
          sp.visible = true;
        }
        continue;
      }
      if (gi >= this.maxGems) continue;
      this.tmp.position.set(x, 0.08, z);
      this.tmp.rotation.set(0, 0, 0);
      const sc = missed ? 0.9 : 1;
      this.tmp.scale.set(sc, 1, sc * 0.82);
      this.tmp.updateMatrix();
      this.gems.setMatrixAt(gi, this.tmp.matrix);
      this.rims.setMatrixAt(gi, this.tmp.matrix);
      if (note.star) this.col.copy(STAR_COLOR); else this.col.set(LANE_COLORS[note.lane]);
      if (st.star && !missed) this.col.lerp(STAR_COLOR, 0.55);
      if (missed) this.col.multiplyScalar(0.28);
      this.gems.setColorAt(gi, this.col);
      gi++;
    }
    for (let k = si; k < this.fretSprites.length; k++) this.fretSprites[k].visible = false;
    this.drawnCount = gi + si;
    this.gems.count = gi;
    this.rims.count = gi;
    this.tails.count = ti;
    this.gems.instanceMatrix.needsUpdate = true;
    this.rims.instanceMatrix.needsUpdate = true;
    this.tails.instanceMatrix.needsUpdate = true;
    if (this.gems.instanceColor) this.gems.instanceColor.needsUpdate = true;
    if (this.tails.instanceColor) this.tails.instanceColor.needsUpdate = true;
    (this.gems.material as THREE.MeshStandardMaterial).emissive.set(st.star ? '#1d4a5a' : '#2a2016');

    // targets + flames
    for (let l = 0; l < this.o.lanes; l++) {
      const p = st.pressed[l];
      const tg = this.targets[l];
      tg.scale.setScalar(p ? 0.9 : 1);
      (this.targetCores[l].material as THREE.MeshBasicMaterial).opacity = p ? 0.7 : 0.14;
      const f = this.flames[l];
      const age = now - f.t;
      const mat = f.m.material as THREE.MeshBasicMaterial;
      if (age >= 0 && age < 0.28) {
        mat.opacity = 1 - age / 0.28;
        f.m.scale.set(1 + age * 1.5, 0.6 + age * 3, 1);
      } else mat.opacity = 0;
      f.m.lookAt(this.camera.position.x, f.m.position.y, this.camera.position.z);
    }

    // stage animation
    if (this.cones.length) {
      this.cones.forEach((c, i) => {
        c.rotation.z = Math.sin(anim * 0.6 + i * 1.3) * 0.5;
        (c.material as THREE.MeshBasicMaterial).opacity = st.star ? 0.16 : 0.07;
      });
      this.crowd.position.y = -1.6 + Math.abs(Math.sin(anim * 4.2)) * 0.25;
    }
    this.renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
      for (const mt of mats) { (mt as THREE.MeshBasicMaterial).map?.dispose(); mt.dispose(); }
    });
    this.renderer.dispose();
  }
}

function flameTexture(color: string): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 128;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 120, 4, 32, 90, 70);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.25, color);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.beginPath();
  g.moveTo(4, 128);
  g.quadraticCurveTo(0, 50, 32, 0);
  g.quadraticCurveTo(64, 50, 60, 128);
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function fretTexture(f: number): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.beginPath();
  g.arc(64, 64, 56, 0, Math.PI * 2);
  const grad = g.createRadialGradient(64, 50, 8, 64, 64, 60);
  grad.addColorStop(0, '#FFE3A8');
  grad.addColorStop(1, '#FF9A2E');
  g.fillStyle = grad;
  g.fill();
  g.lineWidth = 8;
  g.strokeStyle = '#ffffff';
  g.stroke();
  g.fillStyle = '#1A0F02';
  g.font = '900 72px Heebo, Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(String(f), 64, 70);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

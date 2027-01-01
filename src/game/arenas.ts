// Venues. Each one is a palette plus a few procedural painters, so there are
// no image assets to ship: these are the knobs to turn.
import { HL, HW } from '../sim/types';
import { mulberry } from '../data/teams';
import type { Sky } from '../weather';

export interface Arena {
  id: string;
  name: string;
  sub: string;
  floor: string;
  floorB: string;
  line: string;
  crease: string;
  boards: string;
  boardTrim: string;
  kick: string;
  wall: 'chain' | 'glass';
  ground: string;
  sky: [string, string];
  weather: 'none' | 'rain' | 'snow' | 'dust' | 'steam';
  dark: number;
  tint: string;
  crowd: number;
  backdrop: 'skyline' | 'neon' | 'containers' | 'stands' | 'tunnel' | 'pines';
  surface: 'asphalt' | 'turf' | 'concrete' | 'tile' | 'ice';
  logo: string;
  tags: string[];
  dust: string;
  stage: number; // circuit stage that unlocks it (0 = from the start)
  /** What it's doing out there tonight (see weather.ts). Nothing: the way the place usually looks. */
  wx?: Sky;
  /** What time it is, if anybody's counting (run.ts HOURS: 0 sundown .. 8 sunrise, 9 the morning after, and anywhere in
   *  between). Nothing: the light it's known for. */
  hr?: number;
  /** BLOCK PARTY's on: after dark, mirror ball, tube men, the lot. */
  party?: boolean;
}

export const ARENAS: Arena[] = [
  {
    id: 'lot', name: 'THE LOT', sub: 'Iron Alley · cracked asphalt, chain link', floor: '#4a4d52', floorB: '#3b3e43', line: '#e8c531', crease: 'rgba(232,197,49,0.16)',
    boards: '#8a8f96', boardTrim: '#d9412b', kick: '#e8c531', wall: 'chain', ground: '#2a2b2e', sky: ['#f08a3c', '#3a2a4a'], weather: 'dust', dark: 0.12,
    tint: 'rgba(255,150,60,0.07)', crowd: 0.62, backdrop: 'skyline', surface: 'asphalt', logo: 'THE LOT', tags: ['NO BLOOD NO FOUL', 'RATS RUN THIS', 'LAX', 'KEEP OUT'], dust: 'rgba(190,180,160,0.5)', stage: 0,
  },
  {
    id: 'docks', name: 'PIER 9', sub: 'Dockside · wet concrete, sodium lights', floor: '#586470', floorB: '#46525e', line: '#f2f2f2', crease: 'rgba(120,200,255,0.14)',
    boards: '#2f4a63', boardTrim: '#e8731a', kick: '#e8731a', wall: 'chain', ground: '#1d242b', sky: ['#1d2a3a', '#0b0f16'], weather: 'rain', dark: 0.34,
    tint: 'rgba(255,170,60,0.08)', crowd: 0.55, backdrop: 'containers', surface: 'concrete', logo: 'PIER 9', tags: ['WRECKERS', 'LOAD IT UP', 'HOOK & HAUL'], dust: 'rgba(200,220,235,0.5)', stage: 2,
  },
  {
    id: 'frost', name: 'FROSTBITE', sub: 'Northgate · hard-pack snow, no heat', floor: '#cfe0ea', floorB: '#b6ccd9', line: '#c0392b', crease: 'rgba(40,110,200,0.16)',
    boards: '#e9eef2', boardTrim: '#1aa6a6', kick: '#1aa6a6', wall: 'glass', ground: '#e6eef3', sky: ['#9fb9c9', '#5c7485'], weather: 'snow', dark: 0.05,
    tint: 'rgba(120,180,255,0.07)', crowd: 0.62, backdrop: 'pines', surface: 'ice', logo: 'FROSTBITE', tags: ['GHOSTS', 'COLD HANDS', 'NORTHGATE'], dust: 'rgba(255,255,255,0.7)', stage: 3,
  },
  {
    id: 'subway', name: 'THE DEPOT', sub: 'Railyard · tile, steam and third rails', floor: '#6d675c', floorB: '#5c574d', line: '#f25c05', crease: 'rgba(242,92,5,0.15)',
    boards: '#3a3d42', boardTrim: '#f2c230', kick: '#f2c230', wall: 'chain', ground: '#191a1c', sky: ['#22252b', '#0c0d0f'], weather: 'steam', dark: 0.4,
    tint: 'rgba(120,255,160,0.05)', crowd: 0.66, backdrop: 'tunnel', surface: 'tile', logo: 'DEPOT', tags: ['WATCH THE GAP', 'MIDNIGHT SHIFT', 'LINE 6'], dust: 'rgba(210,210,200,0.5)', stage: 6,
  },
  {
    id: 'roof', name: 'THE ROOFTOP', sub: 'Uptown · neon turf, forty floors up', floor: '#1f4f4a', floorB: '#1a433f', line: '#ff3fa4', crease: 'rgba(60,240,255,0.16)',
    boards: '#221a33', boardTrim: '#3cf0ff', kick: '#ff3fa4', wall: 'glass', ground: '#0e0c16', sky: ['#2a1048', '#06040c'], weather: 'none', dark: 0.38,
    tint: 'rgba(200,60,255,0.08)', crowd: 0.78, backdrop: 'neon', surface: 'turf', logo: 'KINGS', tags: ['ROOFTOP KINGS', 'UPTOWN', '40TH FLOOR'], dust: 'rgba(160,220,210,0.4)', stage: 7,
  },
  {
    id: 'barn', name: 'THE OLD BARN', sub: 'Where it started · turf, wood and ghosts', floor: '#46603f', floorB: '#3b5437', line: '#f4f1e6', crease: 'rgba(244,241,230,0.16)',
    boards: '#a8793f', boardTrim: '#b3261e', kick: '#efe3c8', wall: 'glass', ground: '#2a1f16', sky: ['#3b2a1c', '#140e09'], weather: 'dust', dark: 0.22,
    tint: 'rgba(255,200,120,0.08)', crowd: 1, backdrop: 'stands', surface: 'turf', logo: 'EST. 1931', tags: ['ORIGINALS', 'THE BARN', 'HOME ICE'], dust: 'rgba(230,210,170,0.4)', stage: 8,
  },
];

/** That floor at that time of night: the lamps come on, and by five they're thinking about going off again. */
export function at(a: Arena, hr: number): Arena {
  const own = arenaById(a.id);
  const up = hr > 7 ? Math.max(0, 1 - (hr - 7) * 0.6) : 1;
  return { ...a, hr, dark: Math.max(own.dark * up, 0.34 * Math.min(1, hr * 1.6) * up), sky: hr > 0.6 && hr < 7 ? ['#241436', '#07060e'] : own.sky };
}

export const arenaById = (id: string) => ARENAS.find((a) => a.id === id) || ARENAS[0];

const TEX = 5; // px per foot

/** Grime, cracks and stencil paint for the playing surface (no lines). */
export function buildFloor(a: Arena): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = HL * 2 * TEX;
  c.height = HW * 2 * TEX;
  const g = c.getContext('2d')!;
  const r = mulberry(a.id.length * 977 + a.id.charCodeAt(0) * 31);
  g.fillStyle = a.floor;
  g.fillRect(0, 0, c.width, c.height);
  if (a.surface === 'turf') {
    for (let i = 0; i < 20; i++) {
      if (i % 2) continue;
      g.fillStyle = a.floorB;
      g.fillRect((i * c.width) / 20, 0, c.width / 20, c.height);
    }
  }
  if (a.surface === 'tile') {
    g.strokeStyle = 'rgba(0,0,0,0.22)';
    g.lineWidth = 1;
    for (let x = 0; x < c.width; x += 20) {
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x, c.height);
      g.stroke();
    }
    for (let y = 0; y < c.height; y += 20) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(c.width, y);
      g.stroke();
    }
  }
  // blotches
  for (let i = 0; i < 260; i++) {
    const x = r() * c.width;
    const y = r() * c.height;
    const rad = 10 + r() * 70;
    g.fillStyle = r() < 0.5 ? a.floorB : 'rgba(0,0,0,0.5)';
    g.globalAlpha = 0.03 + r() * 0.07;
    g.beginPath();
    g.ellipse(x, y, rad, rad * (0.4 + r() * 0.6), r() * 3, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
  // speckle
  for (let i = 0; i < 5000; i++) {
    g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.12)';
    g.fillRect(r() * c.width, r() * c.height, 1 + r() * 2, 1 + r() * 2);
  }
  if (a.surface === 'asphalt' || a.surface === 'concrete' || a.surface === 'ice') {
    g.strokeStyle = a.surface === 'ice' ? 'rgba(255,255,255,0.5)' : a.surface === 'concrete' ? 'rgba(0,0,0,0.26)' : 'rgba(0,0,0,0.42)';
    for (let i = 0; i < 16; i++) {
      let x = r() * c.width;
      let y = r() * c.height;
      g.lineWidth = 0.8 + r() * 1.4;
      g.beginPath();
      g.moveTo(x, y);
      let an = r() * 6.28;
      for (let k = 0; k < 9; k++) {
        an += (r() - 0.5) * 1.3;
        x += Math.cos(an) * (10 + r() * 22);
        y += Math.sin(an) * (10 + r() * 22);
        g.lineTo(x, y);
      }
      g.stroke();
    }
  }
  if (a.surface === 'turf') {
    // the pile: short strokes along the lie of it
    for (let i = 0; i < 9000; i++) {
      const x = r() * c.width;
      const y = r() * c.height;
      g.strokeStyle = r() < 0.5 ? 'rgba(255,255,220,0.05)' : 'rgba(0,0,0,0.1)';
      g.lineWidth = 0.7;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + 2 + r() * 4, y + (r() - 0.5) * 2);
      g.stroke();
    }
  }
  if (a.id === 'lot' || a.id === 'barn') {
    // ninety years of feet: worn through to the sand round both creases, at the draw and along the boards
    const worn = (x: number, y: number, rx: number, ry: number, k: number) => {
      g.save();
      g.translate(x, y);
      g.rotate((r() - 0.5) * 0.5);
      g.scale(rx, ry);
      const q = g.createRadialGradient(0, 0, 0, 0, 0, 1);
      q.addColorStop(0, `rgba(158,130,84,${k})`);
      q.addColorStop(0.55, `rgba(150,124,80,${k * 0.6})`);
      q.addColorStop(1, 'rgba(150,124,80,0)');
      g.fillStyle = q;
      g.fillRect(-1, -1, 2, 2);
      g.restore();
    };
    for (const sx of [0.06, 0.94]) for (let i = 0; i < 9; i++) worn(sx * c.width + (r() - 0.5) * 130 + (sx < 0.5 ? 40 : -40), c.height / 2 + (r() - 0.5) * 190, 34 + r() * 50, 26 + r() * 40, 0.3 + r() * 0.22);
    for (let i = 0; i < 6; i++) worn(c.width / 2 + (r() - 0.5) * 90, c.height / 2 + (r() - 0.5) * 80, 30 + r() * 40, 24 + r() * 30, 0.28 + r() * 0.2);
    for (let i = 0; i < 26; i++) worn(r() * c.width, r() < 0.5 ? r() * 26 : c.height - r() * 26, 50 + r() * 90, 14 + r() * 20, 0.24 + r() * 0.2);
    for (let i = 0; i < 22; i++) worn(r() * c.width, r() * c.height, 18 + r() * 46, 12 + r() * 26, 0.1 + r() * 0.18);
  }
  if (a.surface === 'concrete') {
    for (let i = 0; i < 10; i++) {
      g.fillStyle = 'rgba(200,225,255,0.10)';
      g.beginPath();
      g.ellipse(r() * c.width, r() * c.height, 30 + r() * 60, 10 + r() * 22, r() * 0.6, 0, Math.PI * 2);
      g.fill();
    }
  }
  // scuffed-up creases and the faceoff dot
  for (const sx of [0.06, 0.5, 0.94]) {
    for (let i = 0; i < 40; i++) {
      g.strokeStyle = 'rgba(0,0,0,0.10)';
      g.lineWidth = 1 + r() * 2;
      const x = sx * c.width + (r() - 0.5) * 120;
      const y = c.height / 2 + (r() - 0.5) * 120;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + (r() - 0.5) * 50, y + (r() - 0.5) * 50);
      g.stroke();
    }
  }
  // stencil logo at centre
  g.save();
  g.translate(c.width / 2, c.height / 2);
  g.rotate(-0.06);
  g.font = '900 86px Impact, "Arial Black", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.globalAlpha = 0.13;
  g.fillStyle = a.line;
  g.fillText(a.logo, 0, 6);
  g.globalAlpha = 1;
  g.restore();
  // a couple of spray tags
  g.font = '900 30px Impact, "Arial Black", sans-serif';
  for (let i = 0; i < a.tags.length; i++) {
    g.save();
    g.translate((0.18 + 0.2 * i + r() * 0.08) * c.width, (i % 2 ? 0.2 : 0.82) * c.height);
    g.rotate((r() - 0.5) * 0.3);
    g.globalAlpha = 0.07;
    g.fillStyle = i % 2 ? a.boardTrim : '#ffffff';
    g.fillText(a.tags[i], 0, 0);
    g.restore();
  }
  return c;
}

/** Pools of light for the night venues: a dark sheet with holes punched in it. */
export function buildLights(a: Arena): HTMLCanvasElement | null {
  if (a.dark < 0.1) return null;
  const S = 2;
  const mx = 24;
  const c = document.createElement('canvas');
  c.width = (HL * 2 + mx * 2) * S;
  c.height = (HW * 2 + mx * 2) * S;
  const g = c.getContext('2d')!;
  g.fillStyle = `rgba(4,6,14,${a.dark})`;
  g.fillRect(0, 0, c.width, c.height);
  g.globalCompositeOperation = 'destination-out';
  const lights: [number, number, number][] = [];
  for (let i = -2; i <= 2; i++) {
    lights.push([i * 44, -22, 44]);
    lights.push([i * 44, 22, 44]);
  }
  lights.push([-88, 0, 30], [88, 0, 30]);
  for (const [x, y, rad] of lights) {
    const px = (x + HL + mx) * S;
    const py = (y + HW + mx) * S;
    const gr = g.createRadialGradient(px, py, 0, px, py, rad * S);
    gr.addColorStop(0, 'rgba(0,0,0,0.9)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.beginPath();
    g.arc(px, py, rad * S, 0, Math.PI * 2);
    g.fill();
  }
  return c;
}

export const LIGHT_MARGIN = 24;

export function buildGrain(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = 160;
  const g = c.getContext('2d')!;
  const d = g.createImageData(160, 160);
  for (let i = 0; i < d.data.length; i += 4) {
    const v = Math.random() * 255;
    d.data[i] = d.data[i + 1] = d.data[i + 2] = v;
    d.data[i + 3] = 26;
  }
  g.putImageData(d, 0, 0);
  return c;
}

export function buildChain(color: string): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = 12;
  const g = c.getContext('2d')!;
  g.strokeStyle = color;
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(12, 12);
  g.moveTo(12, 0);
  g.lineTo(0, 12);
  g.stroke();
  return c;
}

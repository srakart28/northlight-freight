// world.js — the fjord itself: terrain height, the water channel that winds
// through the snow, villages with lit windows, the lighthouse, and the
// perspective projection every renderer shares.
//
// Coordinates: x east, z north, y up, all metres. Heading 0 = north (+z),
// growing clockwise, so heading vector is (sin h, cos h) in (x, z).

import { STRIPS } from './data-aircraft.js';
import { clamp, hash2, makeRng, rad } from './rng.js';

// The fjord channel: a sine river of black water running north-south,
// widening into bays near Qilaq and Sermit.
export function fjordCenterX(z) {
  return Math.sin(z * 0.00042) * 1500 + Math.sin(z * 0.0011 + 1.7) * 420;
}

export function fjordHalfWidth(z) {
  return 620 + Math.sin(z * 0.0007 + 0.5) * 260;
}

export function isWater(x, z) {
  return Math.abs(x - fjordCenterX(z)) < fjordHalfWidth(z);
}

// Gentle snowfield with ridges away from the fjord; flat pads around strips
// so a runway is a runway, not a ski jump.
export function terrainHeight(x, z) {
  let h = 14 + Math.sin(x * 0.0009) * Math.cos(z * 0.0008) * 26;
  const distFjord = Math.abs(x - fjordCenterX(z)) - fjordHalfWidth(z);
  if (distFjord > 0) h += clamp(distFjord * 0.05, 0, 150) * (0.55 + hash2(Math.floor(x / 700), Math.floor(z / 700)) * 0.7);
  else h = -4;
  for (const strip of STRIPS) {
    const d = Math.hypot(x - strip.x, z - strip.z);
    if (d < 900) {
      const t = clamp((d - 380) / 520, 0, 1);
      h = h * t + 0 * (1 - t);
    }
  }
  return h;
}

export function nearestStrip(x, z) {
  let best = null;
  let bestDist = Infinity;
  for (const strip of STRIPS) {
    const d = Math.hypot(x - strip.x, z - strip.z);
    if (d < bestDist) {
      bestDist = d;
      best = strip;
    }
  }
  return { strip: best, distance: bestDist };
}

// Is (x,z) on a strip's packed snow, and how aligned is the heading?
export function runwayState(x, z, heading) {
  for (const strip of STRIPS) {
    const h = rad(strip.headingDeg);
    const along = (x - strip.x) * Math.sin(h) + (z - strip.z) * Math.cos(h);
    const across = (x - strip.x) * Math.cos(h) - (z - strip.z) * Math.sin(h);
    if (Math.abs(along) < strip.length / 2 && Math.abs(across) < 26) {
      let align = Math.abs(Math.cos(heading - h));
      return { strip, onRunway: true, along, across, alignment: align };
    }
  }
  return { strip: null, onRunway: false, along: 0, across: 0, alignment: 0 };
}

// Villages: deterministic houses clustered beside each strip, each with a
// warm window or two. Generated once, drawn as lit boxes in the dark.
export function buildVillages() {
  const villages = [];
  for (const strip of STRIPS) {
    const rng = makeRng(1000 + strip.x * 3 + strip.z * 7);
    const houses = [];
    for (let i = 0; i < strip.houses; i++) {
      const angle = rng() * Math.PI * 2;
      const dist = 180 + rng() * 520;
      const hx = strip.x + Math.cos(angle) * dist + 160;
      const hz = strip.z + Math.sin(angle) * dist * 0.8;
      houses.push({
        x: hx,
        z: hz,
        w: 14 + rng() * 16,
        d: 12 + rng() * 14,
        h: 8 + rng() * 10,
        hue: rng(),
        windows: 2 + Math.floor(rng() * 4),
        seed: rng(),
      });
    }
    villages.push({ strip, houses });
  }
  return villages;
}

export const LIGHTHOUSE = { x: -3520, z: -2480, height: 46, name: 'Qilaq light' };

export function buildStars(count = 260, seed = 42) {
  const rng = makeRng(seed);
  const stars = [];
  for (let i = 0; i < count; i++) {
    stars.push({ az: rng() * Math.PI * 2, el: 0.06 + rng() * 0.85, size: 0.6 + rng() * 1.7, tw: rng() * 6.28 });
  }
  return stars;
}

// Perspective projector: camera sits behind/above the aircraft looking along
// its heading with a touch of pitch. project() returns screen coords plus
// depth, or null when the point is behind the camera.
export function makeProjector(cam, width, height) {
  const sinH = Math.sin(cam.heading);
  const cosH = Math.cos(cam.heading);
  const focal = height * 1.05;
  const horizonY = height * 0.46 + Math.sin(cam.pitch || 0) * height * 0.55;
  return {
    horizonY,
    focal,
    project(x, y, z) {
      const dx = x - cam.x;
      const dz = z - cam.z;
      const forward = dx * sinH + dz * cosH;
      if (forward < 6) return null;
      const right = dx * cosH - dz * sinH;
      const up = y - cam.y;
      return {
        x: width / 2 + (right / forward) * focal,
        y: horizonY - (up / forward) * focal,
        depth: forward,
        scale: focal / forward,
      };
    },
  };
}

export function groundColorAt(x, z) {
  if (isWater(x, z)) return '#0e2c4a';
  const n = hash2(Math.floor(x / 420), Math.floor(z / 420), 11);
  if (n > 0.82) return '#54648a'; // wind-scoured rock
  if (n > 0.62) return '#9db4d8'; // blue shadow snow
  return '#cfe0f4'; // fresh snow
}

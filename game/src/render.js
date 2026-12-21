// render.js — painting the polar dawn.
//
// A small software 3D renderer on Canvas 2D: aurora ribbons and stars over
// a blue-violet dawn, a snowfield cut by a black fjord, villages with lit
// windows, amber runway lamps, gold contract rings, and the freighter
// herself — banking in chase view, or framed by a lit cockpit panel.

import { STRIPS } from './data-aircraft.js';
import { LIGHTHOUSE, groundColorAt, isWater, makeProjector, terrainHeight } from './world.js';
import { clamp, hash2, lerp, rad, wrapAngle } from './rng.js';

function mixColor(hexA, hexB, t) {
  const a = parseInt(hexA.slice(1), 16);
  const b = parseInt(hexB.slice(1), 16);
  const r = Math.round(lerp((a >> 16) & 255, (b >> 16) & 255, t));
  const g = Math.round(lerp((a >> 8) & 255, (b >> 8) & 255, t));
  const bl = Math.round(lerp(a & 255, b & 255, t));
  return `rgb(${r},${g},${bl})`;
}

export function drawSky(ctx, W, H, state, stars, time) {
  const horizon = H * 0.46 + Math.sin(state.pitch) * H * 0.55;
  const grad = ctx.createLinearGradient(0, 0, 0, Math.max(horizon, 1));
  grad.addColorStop(0, '#0a1030');
  grad.addColorStop(0.45, '#1d2a63');
  grad.addColorStop(0.78, '#4a4a8f');
  grad.addColorStop(1, '#c97b8a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Stars, fixed to the sky sphere so turning sweeps them past.
  for (const star of stars) {
    const rel = wrapAngle(star.az - state.heading);
    if (Math.abs(rel) > 1.15) continue;
    const x = W / 2 + Math.tan(rel) * H * 1.05;
    const y = horizon - star.el * H * 0.95;
    if (y < -4) continue;
    const twinkle = 0.55 + 0.45 * Math.sin(time * 2.2 + star.tw);
    ctx.globalAlpha = twinkle * clamp(1 - star.el * 0.35, 0.3, 1);
    ctx.fillStyle = '#eaf2ff';
    ctx.beginPath();
    ctx.arc(x, y, star.size, 0, 6.29);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Moon with a halo.
  const moonRel = wrapAngle(rad(318) - state.heading);
  if (Math.abs(moonRel) < 1.1) {
    const mx = W / 2 + Math.tan(moonRel) * H * 1.05;
    const my = horizon - H * 0.52;
    const halo = ctx.createRadialGradient(mx, my, 4, mx, my, 90);
    halo.addColorStop(0, 'rgba(240,246,255,0.55)');
    halo.addColorStop(1, 'rgba(240,246,255,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(mx - 90, my - 90, 180, 180);
    ctx.fillStyle = '#f4f7ff';
    ctx.beginPath();
    ctx.arc(mx, my, 21, 0, 6.29);
    ctx.fill();
    ctx.fillStyle = 'rgba(190,200,225,0.7)';
    ctx.beginPath();
    ctx.arc(mx - 7, my - 4, 4.5, 0, 6.29);
    ctx.arc(mx + 6, my + 7, 3.2, 0, 6.29);
    ctx.fill();
  }

  drawAurora(ctx, W, H, state, horizon, time);
  drawMountainLayers(ctx, W, H, state, horizon);
}

function drawAurora(ctx, W, H, state, horizon, time) {
  const bands = [
    { base: 0.16, amp: 34, color: 'rgba(64,255,176,', alpha: 0.34, speed: 0.16 },
    { base: 0.24, amp: 46, color: 'rgba(64,220,255,', alpha: 0.24, speed: 0.11 },
    { base: 0.1, amp: 26, color: 'rgba(178,120,255,', alpha: 0.2, speed: 0.21 },
  ];
  const headingShift = state.heading * 160;
  for (const band of bands) {
    ctx.beginPath();
    const topY = horizon - H * (0.62 - band.base);
    for (let x = -40; x <= W + 40; x += 26) {
      const wave = Math.sin(x * 0.0042 + time * band.speed + headingShift * 0.01) * band.amp
        + Math.sin(x * 0.011 - time * band.speed * 1.7) * band.amp * 0.35;
      const y = topY + wave;
      if (x === -40) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    for (let x = W + 40; x >= -40; x -= 26) {
      const wave = Math.sin(x * 0.0042 + time * band.speed + headingShift * 0.01) * band.amp
        + Math.sin(x * 0.011 - time * band.speed * 1.7) * band.amp * 0.35;
      const curtain = 90 + 55 * Math.sin(x * 0.017 + time * 0.6 + band.base * 40);
      ctx.lineTo(x, topY + wave + curtain);
    }
    ctx.closePath();
    const grad = ctx.createLinearGradient(0, topY - 30, 0, topY + 190);
    grad.addColorStop(0, band.color + '0)');
    grad.addColorStop(0.35, band.color + band.alpha + ')');
    grad.addColorStop(1, band.color + '0)');
    ctx.fillStyle = grad;
    ctx.fill();
  }
}

function drawMountainLayers(ctx, W, H, state, horizon) {
  const layers = [
    { height: 150, color: '#2c3568', freq: 0.9, seed: 3 },
    { height: 96, color: '#232c56', freq: 1.7, seed: 9 },
  ];
  for (const layer of layers) {
    ctx.beginPath();
    ctx.moveTo(-10, horizon + 4);
    for (let x = -10; x <= W + 10; x += 18) {
      const worldAz = state.heading + (x - W / 2) / (H * 1.05);
      const ridge = Math.abs(Math.sin(worldAz * 7 * layer.freq + layer.seed))
        * 0.65 + Math.abs(Math.sin(worldAz * 23 * layer.freq + layer.seed * 2)) * 0.35;
      const y = horizon - 6 - ridge * layer.height * clamp(1 - state.y / 2600, 0.25, 1);
      ctx.lineTo(x, y);
    }
    ctx.lineTo(W + 10, horizon + 4);
    ctx.closePath();
    ctx.fillStyle = layer.color;
    ctx.fill();
    // Snow caps catching first light.
    ctx.globalAlpha = 0.35;
    ctx.strokeStyle = '#cdd9f2';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
}

// Snowfield + fjord as a projected quad grid, far rows first.
export function drawTerrain(ctx, W, H, state, projector) {
  const sinH = Math.sin(state.heading);
  const cosH = Math.cos(state.heading);
  const step = 260;
  const rows = 23;
  const cols = 18;
  const fogColor = '#7d86b8';
  for (let r = rows - 1; r >= 0; r--) {
    const fwdNear = r * step - 200;
    const fwdFar = fwdNear + step;
    for (let c = -cols; c < cols; c++) {
      const rightNear = c * step;
      const corners = [
        [fwdNear, rightNear], [fwdNear, rightNear + step],
        [fwdFar, rightNear + step], [fwdFar, rightNear],
      ].map(([fwd, right]) => {
        const wx = state.x + sinH * fwd + cosH * right;
        const wz = state.z + cosH * fwd - sinH * right;
        return { wx, wz, p: projector.project(wx, terrainHeight(wx, wz), wz) };
      });
      if (corners.some((corner) => !corner.p)) continue;
      const cx = corners[0].wx + step / 3;
      const cz = corners[0].wz + step / 3;
      let color = groundColorAt(cx, cz);
      if (isWater(cx, cz) && hash2(Math.floor(cx / 380), Math.floor(cz / 380), 23) > 0.72) {
        color = '#1b3d5c'; // ice floe glint
      }
      const depth = corners[2].p.depth;
      ctx.fillStyle = mixColor(color.startsWith('#') ? color : '#d7e4f5', fogColor, clamp(depth / 9200, 0, 0.72));
      ctx.beginPath();
      ctx.moveTo(corners[0].p.x, corners[0].p.y);
      for (let i = 1; i < 4; i++) ctx.lineTo(corners[i].p.x, corners[i].p.y);
      ctx.closePath();
      ctx.fill();
    }
  }
  // Dawn glow band along the horizon.
  const glow = ctx.createLinearGradient(0, projector.horizonY - 60, 0, projector.horizonY + 90);
  glow.addColorStop(0, 'rgba(255,170,150,0)');
  glow.addColorStop(0.5, 'rgba(255,170,150,0.08)');
  glow.addColorStop(1, 'rgba(255,170,150,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, projector.horizonY - 60, W, 150);
}

export function drawRunways(ctx, state, projector, time) {
  for (const strip of STRIPS) {
    const h = rad(strip.headingDeg);
    const sinH = Math.sin(h);
    const cosH = Math.cos(h);
    const halfL = strip.length / 2;
    const halfW = 24;
    const corner = (along, across) => projector.project(
      strip.x + sinH * along + cosH * across, 1.5,
      strip.z + cosH * along - sinH * across,
    );
    const pts = [corner(-halfL, -halfW), corner(-halfL, halfW), corner(halfL, halfW), corner(halfL, -halfW)];
    if (pts.some((p) => !p)) continue;
    if (pts[0].depth > 9000) continue;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < 4; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.fillStyle = '#46506e';
    ctx.fill();
    ctx.strokeStyle = 'rgba(240,246,255,0.85)';
    ctx.lineWidth = Math.max(1, pts[0].scale * 1.6);
    ctx.stroke();

    // Centreline dashes.
    ctx.fillStyle = 'rgba(255,244,200,0.9)';
    for (let along = -halfL + 50; along < halfL - 30; along += 85) {
      const a = corner(along, -2.2);
      const b = corner(along, 2.2);
      const c = corner(along + 42, 2.2);
      const d = corner(along + 42, -2.2);
      if (!a || !b || !c || !d) continue;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y);
      ctx.closePath();
      ctx.fill();
    }
    // Amber edge lamps — the thing you look for in a whiteout.
    for (let along = -halfL; along <= halfL; along += 90) {
      for (const side of [-halfW - 5, halfW + 5]) {
        const p = corner(along, side);
        if (!p) continue;
        const r = clamp(p.scale * 2.6, 1.2, 7);
        const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 3.4);
        glow.addColorStop(0, 'rgba(255,190,80,0.95)');
        glow.addColorStop(1, 'rgba(255,190,80,0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r * 3.4, 0, 6.29);
        ctx.fill();
      }
    }
    // Runway numbers at the near threshold when close enough to read.
    const near = corner(-halfL + 95, 0);
    if (near && near.depth < 2600) {
      ctx.save();
      ctx.translate(near.x, near.y);
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.font = `900 ${clamp(near.scale * 30, 10, 64)}px "Trebuchet MS", sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(strip.runway, 0, 0);
      ctx.restore();
    }
    // Approach beacon pillar so a strip can be found from the fjord.
    const beacon = projector.project(strip.x, 150, strip.z);
    const base = projector.project(strip.x, 0, strip.z);
    if (beacon && base && base.depth < 8000) {
      ctx.strokeStyle = `rgba(255,205,110,${0.24 + 0.12 * Math.sin(time * 2.4)})`;
      ctx.lineWidth = clamp(base.scale * 3, 1, 5);
      ctx.beginPath();
      ctx.moveTo(base.x, base.y);
      ctx.lineTo(beacon.x, beacon.y);
      ctx.stroke();
    }
  }
}

export function drawVillages(ctx, projector, villages, time) {
  const visible = [];
  for (const village of villages) {
    for (const house of village.houses) {
      const p = projector.project(house.x, terrainHeight(house.x, house.z), house.z);
      if (p && p.depth < 4400) visible.push({ house, p });
    }
  }
  visible.sort((a, b) => b.p.depth - a.p.depth);
  const wallColors = ['#8a4a3a', '#a05a3a', '#5a6e8c', '#7a5a72', '#946b4a'];
  for (const { house, p } of visible) {
    const w = clamp(house.w * p.scale, 2, 62);
    const h = clamp(house.h * p.scale, 2, 42);
    ctx.fillStyle = wallColors[Math.floor(house.hue * wallColors.length) % wallColors.length];
    ctx.fillRect(p.x - w / 2, p.y - h, w, h);
    ctx.fillStyle = '#e8eef8';
    ctx.beginPath();
    ctx.moveTo(p.x - w * 0.62, p.y - h);
    ctx.lineTo(p.x, p.y - h - w * 0.34);
    ctx.lineTo(p.x + w * 0.62, p.y - h);
    ctx.closePath();
    ctx.fill();
    // Lit windows: the whole reason the villages read as alive.
    ctx.fillStyle = `rgba(255,196,92,${0.82 + 0.18 * Math.sin(time * 3 + house.seed * 20)})`;
    const winW = Math.max(1.4, w * 0.13);
    for (let i = 0; i < house.windows; i++) {
      const wx = p.x - w / 2 + (i + 0.7) * (w / (house.windows + 0.6));
      ctx.fillRect(wx, p.y - h * 0.62, winW, winW * 1.25);
    }
  }
  // Lighthouse with a sweeping beam.
  const base = projector.project(LIGHTHOUSE.x, 0, LIGHTHOUSE.z);
  const top = projector.project(LIGHTHOUSE.x, LIGHTHOUSE.height, LIGHTHOUSE.z);
  if (base && top && base.depth < 7000) {
    const w = clamp(9 * base.scale, 2, 26);
    ctx.fillStyle = '#e8e4da';
    ctx.fillRect(base.x - w / 2, top.y, w, base.y - top.y);
    ctx.fillStyle = '#b83a2e';
    ctx.fillRect(base.x - w / 2, top.y + (base.y - top.y) * 0.3, w, (base.y - top.y) * 0.18);
    ctx.fillRect(base.x - w / 2, top.y + (base.y - top.y) * 0.62, w, (base.y - top.y) * 0.18);
    const beamAngle = time * 0.55;
    const beamLen = clamp(340 * base.scale, 30, 420);
    const grad = ctx.createRadialGradient(top.x, top.y, 2, top.x, top.y, beamLen);
    grad.addColorStop(0, 'rgba(255,240,190,0.5)');
    grad.addColorStop(1, 'rgba(255,240,190,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(top.x, top.y);
    ctx.arc(top.x, top.y, beamLen, beamAngle - 0.09, beamAngle + 0.09);
    ctx.closePath();
    ctx.fill();
  }
}

export function drawObjectives(ctx, projector, mission, time) {
  if (!mission) return;
  mission.objectives.forEach((objective, i) => {
    if (objective.done || i > mission.index + 1) return;
    const isCurrent = i === mission.index;
    if (objective.kind === 'ring') {
      const p = projector.project(objective.x, objective.y, objective.z);
      if (!p) return;
      const r = clamp(objective.radius * p.scale, 6, 340);
      ctx.save();
      ctx.globalAlpha = isCurrent ? 1 : 0.4;
      ctx.strokeStyle = isCurrent ? '#ffd24a' : '#c9a84a';
      ctx.lineWidth = clamp(r * 0.09, 2, 16);
      ctx.shadowColor = 'rgba(255,190,40,0.9)';
      ctx.shadowBlur = isCurrent ? 26 : 8;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, r * 0.82, r, 0, 0, 6.29);
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(255,246,210,0.95)';
      ctx.lineWidth = clamp(r * 0.03, 1, 5);
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, r * 0.82, r, 0, 0, 6.29);
      ctx.stroke();
      // Chevrons pulsing toward the centre.
      if (isCurrent) {
        ctx.fillStyle = '#ffe9a8';
        for (let k = 0; k < 4; k++) {
          const a = (k / 4) * Math.PI * 2 + time * 1.4;
          const cx = p.x + Math.cos(a) * r * 0.82;
          const cy = p.y + Math.sin(a) * r;
          ctx.beginPath();
          ctx.arc(cx, cy, clamp(r * 0.055, 2, 9), 0, 6.29);
          ctx.fill();
        }
      }
      ctx.restore();
    } else if (objective.kind === 'drop' || objective.kind === 'photo' || objective.kind === 'pickup' || objective.kind === 'land') {
      const groundY = Math.max(0, terrainHeight(objective.x, objective.z));
      const centre = projector.project(objective.x, groundY + 2, objective.z);
      const top = projector.project(objective.x, groundY + 190, objective.z);
      if (!centre) return;
      const color = objective.kind === 'drop' ? '255,140,50' : objective.kind === 'photo' ? '90,220,255' : '120,255,170';
      if (top && isCurrent) {
        ctx.strokeStyle = `rgba(${color},${0.5 + 0.25 * Math.sin(time * 3)})`;
        ctx.lineWidth = clamp(centre.scale * 4, 1.5, 7);
        ctx.beginPath();
        ctx.moveTo(centre.x, centre.y);
        ctx.lineTo(top.x, top.y);
        ctx.stroke();
      }
      // Ground ring of marker lamps (drop/photo marks only; a runway speaks for itself).
      if (objective.kind === 'land' || objective.kind === 'pickup') return;
      ctx.fillStyle = `rgba(${color},0.95)`;
      const ringR = objective.kind === 'photo' ? objective.radius * 0.55 : objective.radius;
      for (let k = 0; k < 14; k++) {
        const a = (k / 14) * Math.PI * 2;
        const p = projector.project(objective.x + Math.cos(a) * ringR, groundY + 3, objective.z + Math.sin(a) * ringR);
        if (!p) continue;
        ctx.beginPath();
        ctx.arc(p.x, p.y, clamp(p.scale * 3.2, 1.4, 8), 0, 6.29);
        ctx.fill();
      }
      if (objective.kind === 'drop') {
        ctx.fillStyle = 'rgba(255,150,60,0.9)';
        ctx.font = `900 ${clamp(centre.scale * 34, 12, 54)}px "Trebuchet MS", sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText('X', centre.x, centre.y);
      }
    }
  });
  // Falling crates under parachutes.
  for (const crate of mission.crates) {
    const p = projector.project(crate.x, crate.y, crate.z);
    if (!p) continue;
    const s = clamp(p.scale * 7, 2, 30);
    ctx.strokeStyle = 'rgba(240,240,240,0.9)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(p.x - s, p.y - s * 1.5);
    ctx.lineTo(p.x, p.y);
    ctx.lineTo(p.x + s, p.y - s * 1.5);
    ctx.stroke();
    ctx.fillStyle = '#ff8c32';
    ctx.beginPath();
    ctx.arc(p.x, p.y - s * 1.5, s, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#8a5a2e';
    ctx.fillRect(p.x - s * 0.42, p.y, s * 0.84, s * 0.7);
  }
}

export function drawSnowAndFog(ctx, W, H, state, time) {
  const snow = state.weather.snow;
  if (snow > 0.02) {
    ctx.fillStyle = 'rgba(240,246,255,0.85)';
    const count = Math.floor(snow * 240);
    for (let i = 0; i < count; i++) {
      const seed = hash2(i, 77);
      const x = ((seed * W + time * (60 + state.speed * 6) * (0.4 + seed)) % (W + 40)) - 20;
      const y = ((hash2(i, 31) * H + time * (90 + seed * 140)) % (H + 20)) - 10;
      ctx.globalAlpha = 0.25 + seed * 0.6;
      ctx.beginPath();
      ctx.arc(x, y, 1 + seed * 2.2, 0, 6.29);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  if (state.weather.fog > 0.02) {
    const fog = ctx.createLinearGradient(0, H * 0.2, 0, H * 0.75);
    fog.addColorStop(0, `rgba(200,210,235,${state.weather.fog * 0.25})`);
    fog.addColorStop(0.55, `rgba(200,210,235,${state.weather.fog * 0.55})`);
    fog.addColorStop(1, `rgba(200,210,235,${state.weather.fog * 0.18})`);
    ctx.fillStyle = fog;
    ctx.fillRect(0, 0, W, H);
  }
  // Vignette to seat the eye.
  const vig = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.95);
  vig.addColorStop(0, 'rgba(4,6,20,0)');
  vig.addColorStop(1, 'rgba(4,6,20,0.42)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, W, H);
}

// The freighter herself, rear three-quarter, banking with the roll.
export function drawAircraft(ctx, cx, cy, size, state, time) {
  const a = state.aircraft;
  const s = size;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(state.roll * 0.92);
  const bob = Math.sin(time * 2.1) * s * 0.008;
  ctx.translate(0, bob);

  // Exhaust / prop wash haze.
  if (state.throttle > 0.15) {
    ctx.fillStyle = 'rgba(220,232,248,0.13)';
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.ellipse(0, s * (0.16 + i * 0.13), s * (0.1 + i * 0.07), s * 0.07, 0, 0, 6.29);
      ctx.fill();
    }
  }

  // Main wing: broad trapezoid with accent tips and aileron lines.
  const wingY = -s * 0.02;
  const halfSpan = s * (a.wingspan / 13) * 1.32;
  const wingGrad = ctx.createLinearGradient(-halfSpan, 0, halfSpan, 0);
  wingGrad.addColorStop(0, a.accentColor);
  wingGrad.addColorStop(0.18, a.bodyColor);
  wingGrad.addColorStop(0.5, a.trimColor);
  wingGrad.addColorStop(0.82, a.bodyColor);
  wingGrad.addColorStop(1, a.accentColor);
  ctx.fillStyle = wingGrad;
  ctx.beginPath();
  ctx.moveTo(-halfSpan, wingY + s * 0.05);
  ctx.lineTo(-s * 0.16, wingY - s * 0.1);
  ctx.lineTo(s * 0.16, wingY - s * 0.1);
  ctx.lineTo(halfSpan, wingY + s * 0.05);
  ctx.lineTo(halfSpan * 0.97, wingY + s * 0.17);
  ctx.lineTo(-halfSpan * 0.97, wingY + s * 0.17);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(10,16,40,0.45)';
  ctx.lineWidth = Math.max(1.4, s * 0.008);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(10,16,40,0.3)';
  for (const fx of [-0.72, -0.45, 0.45, 0.72]) {
    ctx.beginPath();
    ctx.moveTo(halfSpan * fx, wingY + s * 0.02);
    ctx.lineTo(halfSpan * fx, wingY + s * 0.15);
    ctx.stroke();
  }

  // Engine nacelles / prop discs / jet nozzles.
  const propAngle = time * (14 + state.throttle * 46);
  const nacelle = (nx) => {
    ctx.fillStyle = a.trimColor;
    ctx.beginPath();
    ctx.ellipse(nx, wingY + s * 0.05, s * 0.085, s * 0.13, 0, 0, 6.29);
    ctx.fill();
    ctx.strokeStyle = 'rgba(10,16,40,0.4)';
    ctx.stroke();
    if (a.id === 'gyrfalcon') {
      ctx.fillStyle = '#22262f';
      ctx.beginPath();
      ctx.ellipse(nx, wingY + s * 0.15, s * 0.055, s * 0.045, 0, 0, 6.29);
      ctx.fill();
      if (state.throttle > 0.3) {
        ctx.fillStyle = `rgba(150,200,255,${0.35 + state.throttle * 0.4})`;
        ctx.beginPath();
        ctx.ellipse(nx, wingY + s * 0.24, s * 0.035, s * 0.1 * state.throttle, 0, 0, 6.29);
        ctx.fill();
      }
    } else {
      ctx.fillStyle = 'rgba(30,34,48,0.28)';
      ctx.beginPath();
      ctx.ellipse(nx, wingY - s * 0.02, s * 0.16, s * 0.2, 0, 0, 6.29);
      ctx.fill();
      ctx.strokeStyle = 'rgba(24,28,44,0.85)';
      ctx.lineWidth = Math.max(2, s * 0.016);
      for (let b = 0; b < 3; b++) {
        const ang = propAngle + (b / 3) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(nx, wingY - s * 0.02);
        ctx.lineTo(nx + Math.cos(ang) * s * 0.15, wingY - s * 0.02 + Math.sin(ang) * s * 0.19);
        ctx.stroke();
      }
      ctx.fillStyle = a.accentColor;
      ctx.beginPath();
      ctx.arc(nx, wingY - s * 0.02, s * 0.032, 0, 6.29);
      ctx.fill();
    }
  };
  if (a.engines >= 2) {
    nacelle(-halfSpan * 0.42);
    nacelle(halfSpan * 0.42);
  }

  // Fuselage: tapered body with cheatline and cargo door.
  const bodyGrad = ctx.createLinearGradient(-s * 0.2, 0, s * 0.2, 0);
  bodyGrad.addColorStop(0, a.bodyColor);
  bodyGrad.addColorStop(0.5, a.trimColor);
  bodyGrad.addColorStop(1, a.bodyColor);
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(-s * 0.13, -s * 0.34);
  ctx.quadraticCurveTo(0, -s * 0.44, s * 0.13, -s * 0.34);
  ctx.lineTo(s * 0.17, s * 0.2);
  ctx.quadraticCurveTo(s * 0.1, s * 0.36, 0, s * 0.38);
  ctx.quadraticCurveTo(-s * 0.1, s * 0.36, -s * 0.17, s * 0.2);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(10,16,40,0.5)';
  ctx.lineWidth = Math.max(1.4, s * 0.009);
  ctx.stroke();
  ctx.fillStyle = a.accentColor;
  ctx.fillRect(-s * 0.155, s * 0.02, s * 0.31, s * 0.055);
  // Cabin windows glowing amber.
  ctx.fillStyle = 'rgba(255,205,110,0.95)';
  for (let i = 0; i < 4; i++) {
    const wy = -s * 0.16 + i * s * 0.11;
    ctx.beginPath();
    ctx.ellipse(-s * 0.118, wy, s * 0.017, s * 0.024, 0, 0, 6.29);
    ctx.ellipse(s * 0.118, wy, s * 0.017, s * 0.024, 0, 0, 6.29);
    ctx.fill();
  }
  // Canopy.
  ctx.fillStyle = 'rgba(140,210,245,0.92)';
  ctx.beginPath();
  ctx.ellipse(0, -s * 0.3, s * 0.088, s * 0.095, 0, 0, 6.29);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath();
  ctx.ellipse(-s * 0.04, -s * 0.35, s * 0.04, s * 0.05, -0.5, 0, 6.29);
  ctx.fill();
  if (a.engines === 1 && a.id !== 'gyrfalcon') {
    // Nose prop for the singles.
    ctx.fillStyle = 'rgba(30,34,48,0.22)';
    ctx.beginPath();
    ctx.ellipse(0, -s * 0.42, s * 0.2, s * 0.1, 0, 0, 6.29);
    ctx.fill();
    ctx.strokeStyle = 'rgba(24,28,44,0.8)';
    ctx.lineWidth = Math.max(2, s * 0.015);
    for (let b = 0; b < 2; b++) {
      const ang = propAngle + b * Math.PI;
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.42);
      ctx.lineTo(Math.cos(ang) * s * 0.19, -s * 0.42 + Math.sin(ang) * s * 0.09);
      ctx.stroke();
    }
  }
  // Belly cargo pod on the hauler.
  if (a.id === 'kittiwake') {
    ctx.fillStyle = a.accentColor;
    ctx.beginPath();
    ctx.ellipse(0, s * 0.3, s * 0.13, s * 0.1, 0, 0, 6.29);
    ctx.fill();
    ctx.strokeStyle = 'rgba(10,16,40,0.4)';
    ctx.stroke();
  }

  // Tail: fin with accent flash + stabiliser.
  ctx.fillStyle = a.bodyColor;
  ctx.beginPath();
  ctx.moveTo(-s * 0.035, s * 0.18);
  ctx.lineTo(0, -s * 0.02);
  ctx.lineTo(s * 0.035, s * 0.18);
  ctx.lineTo(s * 0.05, s * 0.4);
  ctx.lineTo(-s * 0.05, s * 0.4);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = a.accentColor;
  ctx.beginPath();
  ctx.moveTo(-s * 0.028, s * 0.1);
  ctx.lineTo(0, -s * 0.02);
  ctx.lineTo(s * 0.028, s * 0.1);
  ctx.lineTo(s * 0.03, s * 0.2);
  ctx.lineTo(-s * 0.03, s * 0.2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = a.bodyColor;
  ctx.beginPath();
  ctx.moveTo(-s * 0.52, s * 0.34);
  ctx.lineTo(s * 0.52, s * 0.34);
  ctx.lineTo(s * 0.46, s * 0.44);
  ctx.lineTo(-s * 0.46, s * 0.44);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(10,16,40,0.4)';
  ctx.stroke();

  // Gear: skis, floats, or wheels, by type and extension.
  const gearT = state.gear;
  if (gearT > 0.08) {
    ctx.globalAlpha = clamp(gearT * 1.4, 0, 1);
    ctx.strokeStyle = '#2b3040';
    ctx.lineWidth = Math.max(2, s * 0.018);
    for (const side of [-1, 1]) {
      const gx = side * s * 0.3;
      ctx.beginPath();
      ctx.moveTo(side * s * 0.14, s * 0.24);
      ctx.lineTo(gx, s * 0.52);
      ctx.stroke();
      if (a.gearType === 'floats') {
        ctx.fillStyle = a.accentColor;
        ctx.beginPath();
        ctx.ellipse(gx, s * 0.6, s * 0.075, s * 0.24, 0, 0, 6.29);
        ctx.fill();
      } else if (a.gearType === 'wheels') {
        ctx.fillStyle = '#1c2029';
        ctx.beginPath();
        ctx.arc(gx, s * 0.58, s * 0.075, 0, 6.29);
        ctx.fill();
        ctx.fillStyle = '#c8ccd6';
        ctx.beginPath();
        ctx.arc(gx, s * 0.58, s * 0.032, 0, 6.29);
        ctx.fill();
      } else {
        ctx.strokeStyle = a.accentColor;
        ctx.lineWidth = Math.max(3, s * 0.03);
        ctx.beginPath();
        ctx.moveTo(gx, s * 0.4);
        ctx.lineTo(gx, s * 0.68);
        ctx.stroke();
        ctx.strokeStyle = '#2b3040';
      }
    }
    ctx.globalAlpha = 1;
  }

  // Navigation lights + strobe.
  const strobe = (time % 1.1) < 0.07;
  ctx.fillStyle = '#ff4040';
  ctx.beginPath(); ctx.arc(-halfSpan, wingY + s * 0.08, s * 0.022, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#38ff88';
  ctx.beginPath(); ctx.arc(halfSpan, wingY + s * 0.08, s * 0.022, 0, 6.29); ctx.fill();
  if (strobe) {
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.beginPath(); ctx.arc(0, s * 0.42, s * 0.03, 0, 6.29); ctx.fill();
  }
  ctx.restore();
}

// Cockpit framing: pillars, glareshield, nose and prop arc. Gauges are
// drawn by hud.js onto the panel this leaves at the bottom.
export function drawCockpitFrame(ctx, W, H, state, time) {
  const a = state.aircraft;
  // Nose ahead.
  ctx.fillStyle = a.bodyColor;
  ctx.beginPath();
  ctx.moveTo(W * 0.36, H);
  ctx.quadraticCurveTo(W * 0.44, H * 0.72, W * 0.5, H * 0.7);
  ctx.quadraticCurveTo(W * 0.56, H * 0.72, W * 0.64, H);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = a.accentColor;
  ctx.beginPath();
  ctx.moveTo(W * 0.465, H);
  ctx.quadraticCurveTo(W * 0.485, H * 0.76, W * 0.5, H * 0.715);
  ctx.quadraticCurveTo(W * 0.515, H * 0.76, W * 0.535, H);
  ctx.closePath();
  ctx.fill();
  if (a.engines === 1) {
    ctx.strokeStyle = 'rgba(24,28,44,0.35)';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.ellipse(W / 2, H * 0.69, W * 0.105, H * 0.125, 0, 0, 6.29);
    ctx.stroke();
    const ang = time * (14 + state.throttle * 46);
    ctx.strokeStyle = 'rgba(24,28,44,0.75)';
    ctx.lineWidth = 6;
    for (let b = 0; b < 2; b++) {
      ctx.beginPath();
      ctx.moveTo(W / 2, H * 0.69);
      ctx.lineTo(W / 2 + Math.cos(ang + b * Math.PI) * W * 0.105, H * 0.69 + Math.sin(ang + b * Math.PI) * H * 0.125);
      ctx.stroke();
    }
  }
  // Windshield pillars and roof.
  ctx.fillStyle = '#141a2e';
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(W * 0.16, 0); ctx.lineTo(W * 0.3, H * 0.78); ctx.lineTo(0, H * 0.78);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(W, 0); ctx.lineTo(W * 0.84, 0); ctx.lineTo(W * 0.7, H * 0.78); ctx.lineTo(W, H * 0.78);
  ctx.closePath(); ctx.fill();
  ctx.fillRect(0, 0, W, H * 0.055);
  ctx.fillStyle = '#1d2748';
  ctx.fillRect(W * 0.485, 0, W * 0.03, H * 0.1);
  // Glareshield + panel.
  const panelGrad = ctx.createLinearGradient(0, H * 0.74, 0, H);
  panelGrad.addColorStop(0, '#232c4c');
  panelGrad.addColorStop(0.12, '#161d38');
  panelGrad.addColorStop(1, '#0c1126');
  ctx.fillStyle = panelGrad;
  ctx.beginPath();
  ctx.moveTo(0, H * 0.8);
  ctx.quadraticCurveTo(W / 2, H * 0.72, W, H * 0.8);
  ctx.lineTo(W, H);
  ctx.lineTo(0, H);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(120,200,230,0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Yoke.
  ctx.save();
  ctx.translate(W / 2, H * 0.94);
  ctx.rotate(state.roll * 0.7);
  ctx.strokeStyle = '#39466e';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(-W * 0.075, 0);
  ctx.quadraticCurveTo(0, H * 0.045, W * 0.075, 0);
  ctx.stroke();
  ctx.fillStyle = '#2a3558';
  ctx.fillRect(-16, -12, 32, 26);
  ctx.restore();
}

export function drawScene(ctx, W, H, state, mission, view, villages, stars, time) {
  const camBack = view === 'cockpit' ? 0 : 58;
  const cam = {
    x: state.x - Math.sin(state.heading) * camBack,
    z: state.z - Math.cos(state.heading) * camBack,
    y: state.y + (view === 'cockpit' ? 3.2 : 15),
    heading: state.heading,
    pitch: state.pitch * 0.55,
  };
  const projector = makeProjector(cam, W, H);
  drawSky(ctx, W, H, state, stars, time);
  drawTerrain(ctx, W, H, state, projector);
  drawRunways(ctx, state, projector, time);
  drawVillages(ctx, projector, villages, time);
  drawObjectives(ctx, projector, mission, time);
  if (view === 'chase') {
    drawAircraft(ctx, W / 2, H * 0.63, H * 0.37, state, time);
  } else {
    drawCockpitFrame(ctx, W, H, state, time);
  }
  drawSnowAndFog(ctx, W, H, state, time);
  return projector;
}

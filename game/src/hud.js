// hud.js — instruments that look flown: a lit top tape (ALT / SPD / HDG),
// compass strip, round gauges (airspeed, attitude, altimeter, fuel),
// throttle and damage bars, gear/fault lamps, the contract panel with
// objective pips, a minimap of the fjord, a guide arrow, and warnings.
//
// Instrument faults lie here on purpose: an iced pitot really does show
// 18 kt less, unless the Gyrfalcon glass panel is fitted in the workshop.

import { STRIPS } from './data-aircraft.js';
import { aggregateFaults, faultById } from './data-faults-parts.js';
import { FT, KT } from './physics.js';
import { currentObjective, guideInfo, objectiveMax, objectivePoints } from './missions.js';
import { clamp, formatClock, headingDeg, pad3, rad, wrapAngle } from './rng.js';

const INK = '#eaf4ff';
const DIM = '#9fc3dd';
const AMBER = '#ffc95e';
const TEAL = '#3fe0c8';
const RED = '#ff5a5a';

function panel(ctx, x, y, w, h, alpha = 0.62) {
  ctx.fillStyle = `rgba(8,14,34,${alpha})`;
  ctx.strokeStyle = 'rgba(110,200,235,0.4)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.stroke();
}

function text(ctx, str, x, y, size, color = INK, align = 'left', weight = 700) {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px "Trebuchet MS", "Segoe UI", sans-serif`;
  ctx.textAlign = align;
  ctx.fillText(str, x, y);
}

export function instrumentReadings(state) {
  const faults = aggregateFaults(state.activeFaults);
  const guarded = (state.stats.instrumentGuard || 0) > 0;
  const speedKt = state.speed * KT + (guarded ? 0 : faults.speedErrKt);
  const altFt = state.y * FT + (guarded ? 0 : faults.altErrFt);
  const hdg = headingDeg(state.heading) + (guarded ? 0 : faults.compassErrDeg);
  const fuelShown = faults.fuelGaugeStuck && !guarded ? state.fuelAtTakeoff : state.fuel;
  return { faults, speedKt: Math.max(0, speedKt), altFt: Math.max(0, altFt), hdg, fuelShown };
}

function drawTopTape(ctx, W, state, readings) {
  const w = 560;
  const x = W / 2 - w / 2;
  panel(ctx, x, 12, w, 64, 0.66);
  const cells = [
    ['ALT', `${Math.round(readings.altFt).toLocaleString('en-US')} ft`],
    ['SPD', `${Math.round(readings.speedKt)} kt`],
    ['HDG', `${pad3(readings.hdg)}°`],
    ['V/S', `${state.vspeed >= 0 ? '+' : ''}${Math.round(state.vspeed * FT * 0.6)}`],
  ];
  cells.forEach(([label, value], i) => {
    const cx = x + 76 + i * 138;
    text(ctx, label, cx, 36, 15, TEAL, 'center', 800);
    text(ctx, value, cx, 66, 27, INK, 'center', 900);
  });
  // Compass strip under the tape.
  const stripY = 84;
  panel(ctx, W / 2 - 210, stripY, 420, 30, 0.5);
  const pxPerDeg = 3.4;
  ctx.save();
  ctx.beginPath();
  ctx.rect(W / 2 - 206, stripY + 2, 412, 26);
  ctx.clip();
  const firstTick = Math.ceil((readings.hdg - 70) / 5) * 5;
  for (let heading = firstTick; heading <= readings.hdg + 70; heading += 5) {
    const d = heading - readings.hdg;
    const xPos = W / 2 + d * pxPerDeg;
    const norm = ((heading % 360) + 360) % 360;
    if (norm % 30 === 0) {
      const label = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[norm] || String(norm / 10).padStart(2, '0');
      text(ctx, label, xPos, stripY + 21, 14, norm % 90 === 0 ? AMBER : DIM, 'center', 800);
    } else {
      ctx.fillStyle = DIM;
      ctx.fillRect(xPos, stripY + 18, 1.6, 7);
    }
  }
  ctx.restore();
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 7, stripY + 1);
  ctx.lineTo(W / 2 + 7, stripY + 1);
  ctx.lineTo(W / 2, stripY + 11);
  ctx.closePath();
  ctx.fill();
}

function gauge(ctx, cx, cy, r, label, frac, valueText, color, redFrom = null) {
  ctx.fillStyle = 'rgba(10,16,38,0.88)';
  ctx.strokeStyle = 'rgba(150,210,240,0.65)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, 6.29);
  ctx.fill();
  ctx.stroke();
  const start = Math.PI * 0.75;
  const sweep = Math.PI * 1.5;
  for (let i = 0; i <= 10; i++) {
    const a = start + (i / 10) * sweep;
    const inner = i % 5 === 0 ? r * 0.78 : r * 0.86;
    ctx.strokeStyle = redFrom !== null && i / 10 >= redFrom ? RED : DIM;
    ctx.lineWidth = i % 5 === 0 ? 2.4 : 1.2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
    ctx.lineTo(cx + Math.cos(a) * r * 0.94, cy + Math.sin(a) * r * 0.94);
    ctx.stroke();
  }
  const needle = start + clamp(frac, 0, 1) * sweep;
  ctx.strokeStyle = color;
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(needle) * r * 0.8, cy + Math.sin(needle) * r * 0.8);
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(cx, cy, 4.5, 0, 6.29);
  ctx.fill();
  text(ctx, label, cx, cy + r * 0.52, 12, TEAL, 'center', 800);
  text(ctx, valueText, cx, cy + r * 0.78, 15, INK, 'center', 900);
}

function attitudeGauge(ctx, cx, cy, r, state, faults) {
  const guarded = (state.stats.instrumentGuard || 0) > 0;
  const horizonErr = guarded ? 0 : rad(faults.horizonErrDeg);
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, 6.29);
  ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-state.roll + horizonErr);
  const pitchOffset = clamp(state.pitch, -0.6, 0.6) * r * 1.5;
  ctx.fillStyle = '#2a5a9e';
  ctx.fillRect(-r * 1.6, -r * 1.6 + pitchOffset, r * 3.2, r * 1.6);
  ctx.fillStyle = '#7a5a3a';
  ctx.fillRect(-r * 1.6, pitchOffset, r * 3.2, r * 1.6);
  ctx.fillStyle = '#fff';
  ctx.fillRect(-r * 1.6, pitchOffset - 1.5, r * 3.2, 3);
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 1.6;
  for (const step of [-0.5, -0.25, 0.25, 0.5]) {
    const y = pitchOffset + step * r * 1.5;
    ctx.beginPath();
    ctx.moveTo(-r * 0.32, y);
    ctx.lineTo(r * 0.32, y);
    ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(150,210,240,0.65)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, 6.29);
  ctx.stroke();
  // Fixed aircraft symbol.
  ctx.strokeStyle = AMBER;
  ctx.lineWidth = 3.6;
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.62, cy);
  ctx.lineTo(cx - r * 0.18, cy);
  ctx.lineTo(cx - r * 0.18, cy + r * 0.14);
  ctx.moveTo(cx + r * 0.62, cy);
  ctx.lineTo(cx + r * 0.18, cy);
  ctx.lineTo(cx + r * 0.18, cy + r * 0.14);
  ctx.stroke();
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.arc(cx, cy, 3.6, 0, 6.29);
  ctx.fill();
  text(ctx, 'ATT', cx, cy + r * 0.82, 12, TEAL, 'center', 800);
}

function drawGauges(ctx, W, H, state, readings, view) {
  const baseY = view === 'cockpit' ? H - 92 : H - 86;
  const r = view === 'cockpit' ? 62 : 54;
  const xs = view === 'cockpit'
    ? [W * 0.24, W * 0.385, W * 0.615, W * 0.76]
    : [86, 214, W - 214, W - 86];
  gauge(ctx, xs[0], baseY, r, 'KNOTS', readings.speedKt / 220, `${Math.round(readings.speedKt)}`, AMBER, 0.82);
  attitudeGauge(ctx, xs[1], baseY, r, state, readings.faults);
  gauge(ctx, xs[2], baseY, r, 'ALT FT', (readings.altFt % 10000) / 10000, `${Math.round(readings.altFt).toLocaleString('en-US')}`, TEAL);
  gauge(ctx, xs[3], baseY, r, 'FUEL', readings.fuelShown / state.stats.fuelCapacity,
    `${Math.round(readings.fuelShown)}`, readings.fuelShown < state.stats.fuelCapacity * 0.18 ? RED : '#8fe388', null);
}

function drawBarsAndLamps(ctx, W, H, state, readings, time) {
  const x = 18;
  const y = H - 254;
  panel(ctx, x, y, 196, 108, 0.58);
  text(ctx, 'THROTTLE', x + 12, y + 22, 12, TEAL, 'left', 800);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(x + 12, y + 30, 172, 13);
  ctx.fillStyle = state.throttle > 0.92 ? RED : AMBER;
  ctx.fillRect(x + 12, y + 30, 172 * state.throttle, 13);
  text(ctx, `${Math.round(state.throttle * 100)}%`, x + 184, y + 22, 13, INK, 'right', 900);
  text(ctx, 'AIRFRAME', x + 12, y + 62, 12, TEAL, 'left', 800);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(x + 12, y + 70, 172, 11);
  ctx.fillStyle = state.damage > 55 ? RED : state.damage > 25 ? AMBER : '#8fe388';
  ctx.fillRect(x + 12, y + 70, 172 * clamp(1 - state.damage / 100, 0, 1), 11);
  text(ctx, state.ice > 0.12 ? `ICE ${Math.round(state.ice * 100)}%` : 'ICE —', x + 12, y + 100, 12,
    state.ice > 0.45 ? RED : DIM, 'left', 800);
  text(ctx, `FLAP ${Math.round(state.flaps * 100)}%`, x + 184, y + 100, 12, DIM, 'right', 800);

  // Gear + fault lamps.
  const lampX = W - 214;
  panel(ctx, lampX, y, 196, 108, 0.58);
  const gearDown = state.gear > 0.85;
  const gearMoving = state.gear > 0.08 && state.gear < 0.92;
  const lamp = (lx, ly, color, label, lit) => {
    ctx.fillStyle = lit ? color : 'rgba(255,255,255,0.12)';
    ctx.beginPath();
    ctx.arc(lx, ly, 8, 0, 6.29);
    ctx.fill();
    if (lit) {
      ctx.shadowColor = color;
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(lx, ly, 8, 0, 6.29);
      ctx.fill();
      ctx.shadowBlur = 0;
    }
    text(ctx, label, lx + 14, ly + 4, 12, lit ? INK : DIM, 'left', 800);
  };
  lamp(lampX + 20, y + 24, '#38ff88', gearDown ? 'GEAR DOWN' : gearMoving ? 'GEAR MOVING' : 'GEAR UP',
    gearDown || (gearMoving && Math.sin(time * 9) > 0));
  lamp(lampX + 20, y + 50, RED, state.activeFaults.length ? `${state.activeFaults.length} FAULT${state.activeFaults.length > 1 ? 'S' : ''}` : 'NO FAULTS',
    state.activeFaults.length > 0 && Math.sin(time * 5) > -0.4);
  lamp(lampX + 20, y + 76, AMBER, state.fuel < state.stats.fuelCapacity * 0.18 ? 'LOW FUEL' : 'FUEL OK',
    state.fuel < state.stats.fuelCapacity * 0.18);
  text(ctx, state.aircraft.name, lampX + 98, y + 100, 12, DIM, 'center', 800);
}

function drawMissionPanel(ctx, W, state, mission) {
  const w = 318;
  const x = W - w - 16;
  const y = 128;
  panel(ctx, x, y, w, 132, 0.62);
  text(ctx, state.contract.name.toUpperCase(), x + 14, y + 26, 16, AMBER, 'left', 900);
  text(ctx, `${state.contract.cargo} · ${state.contract.cargoKg} kg`, x + 14, y + 46, 12.5, DIM, 'left', 600);
  const objective = currentObjective(mission);
  text(ctx, objective ? objective.label : 'Contract complete', x + 14, y + 70, 15, INK, 'left', 800);
  // Objective pips.
  mission.objectives.forEach((o, i) => {
    const px = x + 18 + i * 24;
    ctx.fillStyle = o.done ? '#38ff88' : i === mission.index ? AMBER : 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.arc(px, y + 90, 7, 0, 6.29);
    ctx.fill();
    text(ctx, o.kind === 'ring' ? '◎' : o.kind === 'drop' ? '▽' : o.kind === 'photo' ? '▣' : '✚', px, y + 94, 10, '#0a1226', 'center', 900);
  });
  const par = state.contract.parSeconds;
  const timeColor = state.time > par ? RED : INK;
  text(ctx, `⏱ ${formatClock(state.time)} / par ${formatClock(par)}`, x + 14, y + 120, 13.5, timeColor, 'left', 800);
  text(ctx, `SCORE ${objectivePoints(mission)} / ${objectiveMax(mission)}`, x + w - 14, y + 120, 13.5, TEAL, 'right', 900);
  if (mission.cratesAboard > 0) {
    text(ctx, `CRATES ABOARD ${mission.cratesAboard} · B to drop`, x + w - 14, y + 46, 12, AMBER, 'right', 800);
  }
}

function drawMinimap(ctx, W, H, state, mission, readings) {
  const size = 168;
  const x = 16;
  const y = 128;
  panel(ctx, x, y, size, size + 24, 0.6);
  text(ctx, readings.faults.minimapOff && !(state.stats.instrumentGuard > 0) ? 'MAP — NO FIX' : 'FJORD MAP', x + size / 2, y + 18, 12, TEAL, 'center', 800);
  const mapY = y + 24;
  const scale = size / 9800;
  const toMap = (wx, wz) => [x + size / 2 + wx * scale, mapY + size / 2 - wz * scale];
  // Fjord water.
  ctx.strokeStyle = 'rgba(70,150,220,0.75)';
  ctx.lineWidth = 13;
  ctx.beginPath();
  for (let z = -4800; z <= 4800; z += 300) {
    const cx = Math.sin(z * 0.00042) * 1500 + Math.sin(z * 0.0011 + 1.7) * 420;
    const [mx, my] = toMap(cx, z);
    if (z === -4800) ctx.moveTo(mx, my);
    else ctx.lineTo(mx, my);
  }
  ctx.stroke();
  ctx.lineWidth = 1;
  for (const strip of STRIPS) {
    const [mx, my] = toMap(strip.x, strip.z);
    ctx.fillStyle = AMBER;
    ctx.fillRect(mx - 3, my - 3, 6, 6);
    text(ctx, strip.name.split(' ')[0], mx + 6, my + 3, 9.5, DIM, 'left', 700);
  }
  const objective = currentObjective(mission);
  if (objective) {
    const [ox, oy] = toMap(objective.x, objective.z);
    ctx.strokeStyle = '#ffd24a';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(ox, oy, 8, 0, 6.29);
    ctx.stroke();
  }
  const [px, py] = toMap(state.x, state.z);
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(state.heading);
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.moveTo(0, -9);
  ctx.lineTo(6, 7);
  ctx.lineTo(0, 3);
  ctx.lineTo(-6, 7);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  // North arrow.
  text(ctx, 'N ↑', x + size - 20, y + 18, 12, AMBER, 'center', 900);
}

function drawGuideArrow(ctx, W, H, state, mission, readings) {
  const guide = guideInfo(mission, state);
  if (!guide) return;
  const guideOff = readings.faults.guideOff && !(state.stats.guideGuard > 0);
  const cx = W / 2;
  const cy = 152;
  if (guideOff) {
    text(ctx, 'GUIDE OFFLINE — navigate by fjord', cx, cy + 6, 14, RED, 'center', 800);
    return;
  }
  const rel = wrapAngle(guide.relative);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rel);
  ctx.fillStyle = '#ffd24a';
  ctx.shadowColor = 'rgba(255,190,40,0.8)';
  ctx.shadowBlur = 10;
  ctx.beginPath();
  ctx.moveTo(0, -20);
  ctx.lineTo(11, 10);
  ctx.lineTo(0, 3);
  ctx.lineTo(-11, 10);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  const distText = guide.distance > 1000 ? `${(guide.distance / 1000).toFixed(1)} km` : `${Math.round(guide.distance)} m`;
  text(ctx, distText, cx, cy + 38, 15, INK, 'center', 900);
}

function drawWarnings(ctx, W, H, state, readings, time) {
  const warnings = [];
  if (state.stalled) warnings.push(['STALL — nose down, full throttle', RED]);
  if (!state.onGround && state.gear < 0.5 && state.y < 130 && state.vspeed < -1) warnings.push(['GEAR UP — G to lower', RED]);
  if (state.fuel < state.stats.fuelCapacity * 0.12) warnings.push(['FUEL CRITICAL', RED]);
  else if (state.fuel < state.stats.fuelCapacity * 0.2) warnings.push(['LOW FUEL', AMBER]);
  if (state.ice > 0.5) warnings.push(['SEVERE ICING — stall speed rising', AMBER]);
  if (state.damage > 65) warnings.push(['AIRFRAME CRITICAL', RED]);
  warnings.slice(0, 2).forEach(([msg, color], i) => {
    if (Math.sin(time * 6) < -0.55) return;
    const w = 430;
    panel(ctx, W / 2 - w / 2, H * 0.3 + i * 44, w, 36, 0.72);
    text(ctx, `⚠ ${msg}`, W / 2, H * 0.3 + 24 + i * 44, 17, color, 'center', 900);
  });
  // Active fault names, small, under the minimap.
  if (state.activeFaults.length) {
    const names = state.activeFaults.map((id) => faultById(id)?.name || id);
    text(ctx, `FAULT: ${names.join(' · ')}`, 16, 128 + 168 + 44, 12.5, RED, 'left', 800);
  }
}

export function drawHud(ctx, W, H, state, mission, view, time) {
  const readings = instrumentReadings(state);
  drawTopTape(ctx, W, state, readings);
  drawMinimap(ctx, W, H, state, mission, readings);
  drawMissionPanel(ctx, W, state, mission);
  drawGuideArrow(ctx, W, H, state, mission, readings);
  drawGauges(ctx, W, H, state, readings, view);
  drawBarsAndLamps(ctx, W, H, state, readings, time);
  drawWarnings(ctx, W, H, state, readings, time);
  if (mission.message && state.time < mission.messageUntil) {
    panel(ctx, W / 2 - 260, H - 176, 520, 40, 0.7);
    text(ctx, mission.message, W / 2, H - 150, 18, '#8fe388', 'center', 900);
  }
  text(ctx, '←→ roll · ↑↓ pitch · Shift/Ctrl throttle · G gear · F flaps · B drop · C camera · P pause',
    W / 2, H - 12, 12.5, 'rgba(200,225,245,0.75)', 'center', 600);
  return readings;
}

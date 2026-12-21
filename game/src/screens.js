// screens.js — the depot board, the part-swap workshop, and the report card.
//
// Title: pick one of 4 aircraft and one of 12 contracts.
// Workshop: swap any of 20 donor parts into 8 slots (stats move for real),
// inspect the 28-fault board, repair latent faults before departure.
// Report: grade S/A/B/C/D with every point accounted for.

import { AIRCRAFT, STRIPS, WEATHER, stripById } from './data-aircraft.js';
import { CONTRACTS, CONTRACT_TYPE_LABEL } from './data-contracts.js';
import { FAULTS, PARTS, PART_SLOTS, faultById, partById } from './data-faults-parts.js';
import { KT } from './physics.js';
import { clamp, formatClock } from './rng.js';
import { drawAircraft } from './render.js';

const INK = '#eef6ff';
const DIM = '#a8c8e0';
const AMBER = '#ffc95e';
const TEAL = '#3fe0c8';
const RED = '#ff6a6a';
const GREEN = '#5fe38a';

function panel(ctx, x, y, w, h, alpha = 0.78, stroke = 'rgba(110,200,235,0.45)') {
  ctx.fillStyle = `rgba(7,13,32,${alpha})`;
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 12);
  ctx.fill();
  ctx.stroke();
}

function text(ctx, str, x, y, size, color = INK, align = 'left', weight = 700) {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px "Trebuchet MS", "Segoe UI", sans-serif`;
  ctx.textAlign = align;
  ctx.fillText(str, x, y);
}

function button(ctx, zones, x, y, w, h, label, action, primary = false) {
  const grad = ctx.createLinearGradient(0, y, 0, y + h);
  if (primary) {
    grad.addColorStop(0, '#ffb03a');
    grad.addColorStop(1, '#e07b1e');
  } else {
    grad.addColorStop(0, '#24355f');
    grad.addColorStop(1, '#16224a');
  }
  ctx.fillStyle = grad;
  ctx.strokeStyle = primary ? '#ffe1a8' : 'rgba(140,210,245,0.7)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + 7, 19, primary ? '#2a1602' : INK, 'center', 900);
  zones.push({ x, y, w, h, action });
}

export function drawTitle(ctx, W, H, selection, time, previewState) {
  const zones = [];
  const shade = ctx.createLinearGradient(0, 0, W, 0);
  shade.addColorStop(0, 'rgba(5,9,26,0.82)');
  shade.addColorStop(0.55, 'rgba(5,9,26,0.55)');
  shade.addColorStop(1, 'rgba(5,9,26,0.78)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, W, H);

  text(ctx, 'NORTHLIGHT', 44, 84, 64, INK, 'left', 900);
  text(ctx, 'FREIGHT', 44, 146, 64, AMBER, 'left', 900);
  text(ctx, 'Aurora cargo over the fjord — 4 aircraft · 12 contracts · 28 faults', 46, 178, 17, TEAL, 'left', 800);
  text(ctx, 'part-swap workshop · 5 snow strips · one long polar dawn', 46, 202, 17, TEAL, 'left', 800);

  // Aircraft cards, 2 x 2.
  AIRCRAFT.forEach((aircraft, i) => {
    const x = 44 + (i % 2) * 308;
    const y = 228 + Math.floor(i / 2) * 168;
    const selected = i === selection.aircraftIdx;
    panel(ctx, x, y, 292, 152, selected ? 0.92 : 0.72, selected ? AMBER : 'rgba(110,200,235,0.4)');
    if (selected) {
      ctx.strokeStyle = AMBER;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(x, y, 292, 152, 12);
      ctx.stroke();
    }
    const mini = { ...previewState, aircraft, roll: 0.12, gear: 1, throttle: 0.5 };
    drawAircraft(ctx, x + 146, y + 54, 96, mini, time + i);
    text(ctx, aircraft.name, x + 146, y + 118, 19, selected ? AMBER : INK, 'center', 900);
    text(ctx, aircraft.kind, x + 146, y + 138, 13, DIM, 'center', 700);
    zones.push({ x, y, w: 292, h: 152, action: { type: 'aircraft', index: i } });
  });

  const chosen = AIRCRAFT[selection.aircraftIdx];
  panel(ctx, 44, 572, 600, 62, 0.8);
  text(ctx, chosen.blurb, 60, 596, 13.5, INK, 'left', 600);
  text(ctx, `max ${Math.round(chosen.maxSpeed * KT)} kt · stall ${Math.round(chosen.stallSpeed * KT)} kt · cargo ${chosen.cargoKg} kg · fuel ${chosen.fuelCapacity} · ${chosen.gearType}`,
    60, 620, 14, TEAL, 'left', 800);

  // Contract board.
  const boardX = 676;
  panel(ctx, boardX, 36, 560, 540, 0.84);
  text(ctx, 'CONTRACT BOARD', boardX + 20, 70, 22, AMBER, 'left', 900);
  text(ctx, 'click a contract · W workshop · Enter fly', boardX + 540, 70, 13, DIM, 'right', 700);
  CONTRACTS.forEach((contract, i) => {
    const y = 86 + i * 40;
    const selected = i === selection.contractIdx;
    if (selected) {
      ctx.fillStyle = 'rgba(255,176,58,0.2)';
      ctx.beginPath();
      ctx.roundRect(boardX + 10, y, 540, 37, 8);
      ctx.fill();
      ctx.strokeStyle = AMBER;
      ctx.lineWidth = 1.8;
      ctx.stroke();
    }
    const from = stripById(contract.from);
    const to = stripById(contract.to);
    text(ctx, `${i + 1}. ${contract.name}`, boardX + 20, y + 17, 15.5, selected ? AMBER : INK, 'left', 800);
    text(ctx, `${CONTRACT_TYPE_LABEL[contract.type]} · ${from.name} → ${to.name} · ${WEATHER[contract.weather].label}`,
      boardX + 20, y + 32, 11.5, DIM, 'left', 600);
    text(ctx, `${contract.pay} cr`, boardX + 540, y + 17, 15, GREEN, 'right', 900);
    text(ctx, `par ${formatClock(contract.parSeconds)}`, boardX + 540, y + 32, 11.5, DIM, 'right', 600);
    zones.push({ x: boardX + 10, y, w: 540, h: 37, action: { type: 'contract', index: i } });
  });

  const contract = CONTRACTS[selection.contractIdx];
  panel(ctx, boardX, 588, 560, 46, 0.8);
  text(ctx, contract.brief, boardX + 16, 617, 13.5, INK, 'left', 600);

  button(ctx, zones, 44, 648, 288, 52, '⚙  WORKSHOP  (W)', { type: 'workshop' });
  button(ctx, zones, 348, 648, 296, 52, '✈  FLY CONTRACT  (Enter)', { type: 'fly' }, true);
  text(ctx, 'arrows fly · Shift/Ctrl throttle · G gear · F flaps · B drop · C cockpit · mouse drag steers',
    boardX + 280, 678, 13, DIM, 'center', 600);
  return zones;
}

function statBar(ctx, x, y, w, label, value, min, max, format, baseValue) {
  text(ctx, label, x, y + 4, 12.5, DIM, 'left', 800);
  const barX = x + 92;
  const barW = w - 92 - 74;
  ctx.fillStyle = 'rgba(255,255,255,0.13)';
  ctx.fillRect(barX, y - 7, barW, 11);
  const frac = clamp((value - min) / (max - min), 0, 1);
  ctx.fillStyle = TEAL;
  ctx.fillRect(barX, y - 7, barW * frac, 11);
  if (baseValue !== undefined && Math.abs(baseValue - value) > 0.001) {
    const baseFrac = clamp((baseValue - min) / (max - min), 0, 1);
    ctx.fillStyle = AMBER;
    ctx.fillRect(barX + barW * baseFrac - 1.5, y - 10, 3, 17);
  }
  text(ctx, format(value), x + w, y + 4, 13, INK, 'right', 900);
}

export function drawWorkshop(ctx, W, H, workshop, previewState, time) {
  const zones = [];
  const { aircraft, contract, installedParts, activeFaults, stats } = workshop;
  const shade = ctx.createLinearGradient(0, 0, 0, H);
  shade.addColorStop(0, 'rgba(5,9,26,0.88)');
  shade.addColorStop(1, 'rgba(10,16,40,0.92)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, W, H);

  text(ctx, 'PART-SWAP WORKSHOP', 36, 52, 36, AMBER, 'left', 900);
  text(ctx, `${aircraft.name} for “${contract.name}” — donor parts keep their character. Click a part to fit or remove it.`,
    36, 80, 15, TEAL, 'left', 700);

  // Left: aircraft + live stats (amber tick = stock value).
  panel(ctx, 28, 98, 330, 540, 0.88);
  const mini = { ...previewState, aircraft, roll: 0.1, gear: 1, throttle: 0.35 };
  drawAircraft(ctx, 193, 186, 112, mini, time);
  text(ctx, aircraft.name, 193, 292, 21, INK, 'center', 900);
  text(ctx, aircraft.kind, 193, 314, 13, DIM, 'center', 700);
  const rows = [
    ['THRUST', stats.thrust, 5, 15, (v) => v.toFixed(1), aircraft.thrust],
    ['MAX SPD', stats.maxSpeed * KT, 90, 270, (v) => `${Math.round(v)} kt`, aircraft.maxSpeed * KT],
    ['STALL', stats.stallSpeed * KT, 30, 95, (v) => `${Math.round(v)} kt`, aircraft.stallSpeed * KT],
    ['ROLL', stats.rollRate, 0.6, 1.8, (v) => v.toFixed(2), aircraft.rollRate],
    ['PITCH', stats.pitchRate, 0.3, 1.0, (v) => v.toFixed(2), aircraft.pitchRate],
    ['FUEL', stats.fuelCapacity, 60, 300, (v) => `${Math.round(v)}`, aircraft.fuelCapacity],
    ['CARGO', stats.cargoKg, 200, 1400, (v) => `${Math.round(v)} kg`, aircraft.cargoKg],
    ['BURN', stats.fuelBurn, 0.2, 1.8, (v) => v.toFixed(2), aircraft.fuelBurn],
  ];
  rows.forEach(([label, value, min, max, format, base], i) => {
    statBar(ctx, 48, 348 + i * 30, 292, label, value, min, max, format, base);
  });
  const cargoWarn = contract.cargoKg > stats.cargoKg;
  text(ctx, cargoWarn
    ? `⚠ contract cargo ${contract.cargoKg} kg exceeds capacity — heavy, draggy, stall up`
    : `contract cargo ${contract.cargoKg} kg fits with ${stats.cargoKg - contract.cargoKg} kg to spare`,
  193, 604, 12.5, cargoWarn ? RED : GREEN, 'center', 800);

  // Centre: 20 donor parts in a 4 x 5 grid.
  const gridX = 374;
  const gridY = 98;
  const cardW = 138;
  const cardH = 102;
  PARTS.forEach((part, i) => {
    const x = gridX + (i % 4) * (cardW + 8);
    const y = gridY + Math.floor(i / 4) * (cardH + 8);
    const fitted = installedParts.includes(part.id);
    panel(ctx, x, y, cardW, cardH, fitted ? 0.95 : 0.78, fitted ? GREEN : 'rgba(110,200,235,0.35)');
    if (fitted) {
      ctx.strokeStyle = GREEN;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.roundRect(x, y, cardW, cardH, 12);
      ctx.stroke();
    }
    text(ctx, part.slot.toUpperCase(), x + 10, y + 20, 11, fitted ? GREEN : TEAL, 'left', 900);
    text(ctx, fitted ? 'FITTED ✓' : '', x + cardW - 10, y + 20, 11, GREEN, 'right', 900);
    const words = part.name.split(' ');
    let line = '';
    let ly = y + 40;
    for (const word of words) {
      if ((line + ' ' + word).trim().length > 16) {
        text(ctx, line.trim(), x + 10, ly, 12.5, INK, 'left', 800);
        ly += 15;
        line = word;
      } else line += ' ' + word;
    }
    if (line.trim()) text(ctx, line.trim(), x + 10, ly, 12.5, INK, 'left', 800);
    text(ctx, `ex ${part.donor}`, x + 10, y + cardH - 26, 10.5, DIM, 'left', 600);
    text(ctx, part.trait, x + 10, y + cardH - 11, 10.5, AMBER, 'left', 700);
    zones.push({ x, y, w: cardW, h: cardH, action: { type: 'part', id: part.id } });
  });

  // Right: fault board — all 28, active ones lit red.
  const boardX = 966;
  panel(ctx, boardX, 98, 286, 442, 0.88);
  text(ctx, 'FAULT BOARD · 28', boardX + 16, 126, 17, RED, 'left', 900);
  FAULTS.forEach((fault, i) => {
    const col = Math.floor(i / 14);
    const row = i % 14;
    const x = boardX + 14 + col * 140;
    const y = 148 + row * 27;
    const active = activeFaults.includes(fault.id);
    ctx.fillStyle = active ? RED : 'rgba(255,255,255,0.16)';
    ctx.beginPath();
    ctx.arc(x + 5, y - 4, 4.5, 0, 6.29);
    ctx.fill();
    text(ctx, fault.name, x + 15, y, 10.8, active ? RED : DIM, 'left', active ? 900 : 600);
  });
  if (activeFaults.length) {
    const names = activeFaults.map((id) => faultById(id)?.name).join(', ');
    text(ctx, 'Latent on this airframe:', boardX + 16, 548, 12, RED, 'left', 800);
    text(ctx, names, boardX + 16, 564, 11.5, RED, 'left', 700);
    button(ctx, zones, boardX + 16, 566, 254, 44, '🔧 REPAIR ALL (−120 cr)', { type: 'repair' });
  } else {
    text(ctx, 'Inspection clean. Faults can still', boardX + 16, 552, 12.5, GREEN, 'left', 700);
    text(ctx, 'strike in flight — watch the lamps.', boardX + 16, 570, 12.5, GREEN, 'left', 700);
  }

  const fittedNames = PART_SLOTS
    .map((slot) => installedParts.find((pid) => partById(pid)?.slot === slot))
    .filter(Boolean)
    .map((id) => partById(id).name);
  void fittedNames; // fitted state is shown on each part card

  button(ctx, zones, 28, 648, 240, 50, '← DEPOT BOARD', { type: 'back' });
  button(ctx, zones, 966, 648, 286, 50, '✈  FLY CONTRACT', { type: 'fly' }, true);
  return zones;
}

export function drawReport(ctx, W, H, report, state, mission) {
  const zones = [];
  ctx.fillStyle = 'rgba(5,9,26,0.72)';
  ctx.fillRect(0, 0, W, H);
  const x = W / 2 - 320;
  const y = 64;
  panel(ctx, x, y, 640, 560, 0.94, AMBER);
  text(ctx, 'CONTRACT REPORT', W / 2, y + 52, 30, AMBER, 'center', 900);
  text(ctx, `${state.contract.name} · ${state.aircraft.name}`, W / 2, y + 82, 16, DIM, 'center', 700);

  const gradeColor = { S: '#ffd24a', A: GREEN, B: TEAL, C: AMBER, D: RED }[report.grade];
  ctx.fillStyle = gradeColor;
  ctx.shadowColor = gradeColor;
  ctx.shadowBlur = 34;
  text(ctx, report.grade, x + 118, y + 238, 150, gradeColor, 'center', 900);
  ctx.shadowBlur = 0;
  text(ctx, 'GRADE', x + 118, y + 272, 15, DIM, 'center', 900);
  text(ctx, `${report.total} pts`, x + 118, y + 306, 26, INK, 'center', 900);
  text(ctx, report.payEarned > 0 ? `paid ${report.payEarned} cr` : 'no pay this time', x + 118, y + 336, 16,
    report.payEarned > 0 ? GREEN : RED, 'center', 800);

  let ly = y + 128;
  for (const [label, value] of report.lines) {
    text(ctx, label, x + 248, ly, 16, DIM, 'left', 700);
    text(ctx, `${value >= 0 ? '+' : ''}${value}`, x + 596, ly, 16, value >= 0 ? INK : RED, 'right', 900);
    ly += 32;
  }
  const landing = state.landingReport;
  ly += 8;
  if (state.crashed) {
    text(ctx, `💥 ${state.crashReason}`, x + 248, ly, 15, RED, 'left', 800);
    ly += 28;
  } else if (landing) {
    text(ctx, `Landing: ${landing.reason}`, x + 248, ly, 15, INK, 'left', 700);
    ly += 26;
    text(ctx, `${landing.stripName} · sink ${landing.sinkMs.toFixed(1)} m/s · ${Math.round(landing.speedKt)} kt · quality ${landing.quality}/100`,
      x + 248, ly, 13.5, DIM, 'left', 600);
    ly += 26;
  }
  text(ctx, `Time ${formatClock(state.time)} (par ${formatClock(state.contract.parSeconds)}) · fuel left ${Math.round(state.fuel)} · damage ${Math.round(state.damage)}%`,
    x + 248, ly, 13.5, DIM, 'left', 600);
  ly += 26;
  text(ctx, `Max altitude ${Math.round(state.maxAltFt).toLocaleString('en-US')} ft · distance ${(state.distanceFlown / 1000).toFixed(1)} km · strips: ${STRIPS.length} served`,
    x + 248, ly, 13.5, DIM, 'left', 600);
  if (state.activeFaults.length) {
    ly += 26;
    text(ctx, `Faults flown with: ${state.activeFaults.map((id) => faultById(id)?.name).join(', ')}`,
      x + 248, ly, 13.5, RED, 'left', 700);
  }
  const objectivesDone = mission.objectives.filter((o) => o.done).length;
  text(ctx, `Objectives ${objectivesDone}/${mission.objectives.length} complete`, x + 118, y + 392, 14, DIM, 'center', 700);

  button(ctx, zones, x + 44, y + 478, 260, 54, '↻ FLY IT AGAIN', { type: 'again' }, true);
  button(ctx, zones, x + 336, y + 478, 260, 54, 'DEPOT BOARD', { type: 'back' });
  return zones;
}

export function drawPause(ctx, W, H) {
  ctx.fillStyle = 'rgba(5,9,26,0.6)';
  ctx.fillRect(0, 0, W, H);
  panel(ctx, W / 2 - 240, H / 2 - 130, 480, 260, 0.92);
  text(ctx, 'PAUSED', W / 2, H / 2 - 62, 40, AMBER, 'center', 900);
  const lines = [
    '← → roll · ↑ ↓ pitch (pull = climb)',
    'Shift / Ctrl throttle · A / D rudder',
    'G gear · F flaps · B drop crate · Space brake',
    'C chase/cockpit · M mute · P resume · Esc depot',
  ];
  lines.forEach((line, i) => text(ctx, line, W / 2, H / 2 - 18 + i * 32, 16, INK, 'center', 700));
}

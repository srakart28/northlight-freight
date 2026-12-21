// missions.js — turning a contract on the board into a chain of objectives
// in the sky, and judging them as the pilot flies.
//
// Objective kinds: ring (thread the gold hoop), drop (parachute a crate onto
// the mark with B), photo (pass through the zone inside an altitude band),
// pickup (land at the strip and take the patient aboard), land (final
// arrival at the destination strip, graded by physics).

import { stripById } from './data-aircraft.js';
import { FT } from './physics.js';
import { bearingTo, clamp, distance2d, lerp, rad } from './rng.js';

function routePoint(from, to, t, lateral, altitude) {
  const x = lerp(from.x, to.x, t);
  const z = lerp(from.z, to.z, t);
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const len = Math.hypot(dx, dz) || 1;
  return {
    x: x + (-dz / len) * lateral,
    z: z + (dx / len) * lateral,
    y: altitude,
  };
}

export function buildObjectives(contract) {
  const from = stripById(contract.from);
  const to = stripById(contract.to);
  const objectives = [];
  const laterals = [0, 520, -640, 380, -420, 700, -300, 240];

  if (contract.type === 'rings' || contract.type === 'race' || contract.type === 'ferry') {
    const count = contract.rings || (contract.type === 'ferry' ? 3 : 5);
    for (let i = 0; i < count; i++) {
      const t = (i + 1) / (count + 1);
      const p = routePoint(from, to, t, laterals[i % laterals.length], 240 + (i % 3) * 90);
      objectives.push({
        kind: 'ring', ...p, radius: 85, points: contract.type === 'race' ? 90 : 80,
        label: `Ring ${i + 1}/${count}`, done: false, scored: 0,
      });
    }
  }
  if (contract.type === 'drop') {
    const count = contract.drops || 2;
    for (let i = 0; i < count; i++) {
      const angle = rad(to.headingDeg) + (i - (count - 1) / 2) * 0.7;
      objectives.push({
        kind: 'drop',
        x: to.x + Math.sin(angle) * (420 + i * 130),
        z: to.z + Math.cos(angle) * (420 + i * 130),
        y: 0, radius: 130, points: 160,
        label: `Drop crate ${i + 1}/${count} on the mark`, done: false, scored: 0,
      });
    }
  }
  if (contract.type === 'photo') {
    const count = contract.photos || 4;
    const band = contract.altBandFt || [700, 1500];
    for (let i = 0; i < count; i++) {
      const t = contract.from === contract.to ? (i + 1) / count : (i + 1) / (count + 1);
      const p = contract.from === contract.to
        ? { x: from.x + Math.cos(i * 1.7) * (1500 + i * 350), z: from.z + Math.sin(i * 1.7) * (1500 + i * 350), y: ((band[0] + band[1]) / 2) / FT }
        : routePoint(from, to, t, laterals[(i + 2) % laterals.length], ((band[0] + band[1]) / 2) / FT);
      objectives.push({
        kind: 'photo', ...p, radius: 340, points: 110, altBandFt: band,
        label: `Photo ${i + 1}/${count} · ${band[0]}–${band[1]} ft`, done: false, scored: 0,
      });
    }
  }
  if (contract.type === 'medevac') {
    objectives.push({
      kind: 'pickup', x: to.x, z: to.z, y: 0, radius: 500, points: 260,
      label: `Land at ${to.name}, collect patient`, done: false, scored: 0,
    });
    objectives.push({
      kind: 'land', x: from.x, z: from.z, y: 0, radius: 500, points: 200,
      label: `Bring patient home to ${from.name}`, done: false, scored: 0, stripId: from.id,
    });
    return objectives;
  }
  objectives.push({
    kind: 'land', x: to.x, z: to.z, y: 0, radius: 500, points: 200,
    label: `Land at ${to.name} RWY ${to.runway}`, done: false, scored: 0, stripId: to.id,
  });
  return objectives;
}

export function createMission(contract) {
  const objectives = buildObjectives(contract);
  return {
    contract,
    objectives,
    index: 0,
    crates: [], // falling parachute crates {x,y,z,vy,landed,score}
    cratesAboard: contract.type === 'drop' ? (contract.drops || 2) : 0,
    message: '',
    messageUntil: 0,
    finished: false,
  };
}

export function currentObjective(mission) {
  return mission.objectives[mission.index] || null;
}

export function objectivePoints(mission) {
  return mission.objectives.reduce((sum, o) => sum + o.scored, 0);
}

export function objectiveMax(mission) {
  return mission.objectives.reduce((sum, o) => sum + o.points, 0);
}

function complete(mission, objective, scored, message, now) {
  objective.done = true;
  objective.scored = Math.round(scored);
  mission.index += 1;
  mission.message = message;
  mission.messageUntil = now + 4;
  if (mission.index >= mission.objectives.length) mission.finished = true;
  return message;
}

// Drop a crate: it leaves with the aircraft's velocity, opens a parachute,
// and drifts with the wind. Accuracy is judged where it lands.
export function dropCrate(mission, state) {
  if (mission.cratesAboard <= 0 || state.onGround) return null;
  mission.cratesAboard -= 1;
  const crate = {
    x: state.x,
    y: Math.max(8, state.y - 4),
    z: state.z,
    vx: Math.sin(state.heading) * state.speed * 0.55,
    vz: Math.cos(state.heading) * state.speed * 0.55,
    vy: -1,
    landed: false,
    scored: 0,
  };
  mission.crates.push(crate);
  return crate;
}

// Advance objectives by one tick. Returns a list of announcement strings.
export function stepMission(mission, state, dt) {
  const announcements = [];
  const objective = currentObjective(mission);
  const now = state.time;

  for (const crate of mission.crates) {
    if (crate.landed) continue;
    crate.vy = Math.max(crate.vy - 3.2 * dt, -6.5); // parachute descent
    crate.vx *= Math.pow(0.45, dt);
    crate.vz *= Math.pow(0.45, dt);
    const windFrom = rad(state.weather.windFromDeg);
    crate.x += (crate.vx - Math.sin(windFrom) * state.weather.windKt * 0.28) * dt;
    crate.z += (crate.vz - Math.cos(windFrom) * state.weather.windKt * 0.28) * dt;
    crate.y += crate.vy * dt;
    if (crate.y <= 2) {
      crate.y = 2;
      crate.landed = true;
      if (objective && objective.kind === 'drop') {
        const dist = distance2d(crate.x, crate.z, objective.x, objective.z);
        const frac = clamp(1 - dist / (objective.radius * 2.4), 0.08, 1);
        const scored = objective.points * frac;
        announcements.push(complete(mission, objective, scored,
          dist < objective.radius ? `Crate on the mark! +${Math.round(scored)}` : `Crate down ${Math.round(dist)} m off. +${Math.round(scored)}`, now));
      }
    }
  }

  if (!objective) return announcements;
  const dist2d = distance2d(state.x, state.z, objective.x, objective.z);

  if (objective.kind === 'ring') {
    const dist3d = Math.hypot(state.x - objective.x, state.y - objective.y, state.z - objective.z);
    if (!state.onGround && dist3d < objective.radius) {
      const centreBonus = 1 - dist3d / objective.radius;
      const scored = objective.points * (0.7 + centreBonus * 0.5);
      announcements.push(complete(mission, objective, scored, `Ring threaded! +${Math.round(scored)}`, now));
    }
  } else if (objective.kind === 'photo') {
    const altFt = state.y * FT;
    const inBand = altFt >= objective.altBandFt[0] && altFt <= objective.altBandFt[1];
    if (!state.onGround && dist2d < objective.radius && inBand) {
      announcements.push(complete(mission, objective, objective.points, `Photo captured in band! +${objective.points}`, now));
    }
  } else if (objective.kind === 'pickup') {
    if (state.onGround && state.airborneOnce && state.speed < 3 && dist2d < objective.radius) {
      announcements.push(complete(mission, objective, objective.points, 'Patient aboard. Easy on the throttle home.', now));
      state.landed = false;
    }
  } else if (objective.kind === 'land') {
    if (state.onGround && state.airborneOnce && state.speed < 6 && dist2d < objective.radius) {
      const quality = state.landingReport ? state.landingReport.quality : 50;
      const scored = objective.points * clamp(quality / 85, 0.15, 1.15);
      announcements.push(complete(mission, objective, scored, `Down at ${objective.label.replace('Land at ', '')}. +${Math.round(scored)}`, now));
    }
  }
  return announcements;
}

export function guideInfo(mission, state) {
  const objective = currentObjective(mission);
  if (!objective) return null;
  const dist = distance2d(state.x, state.z, objective.x, objective.z);
  const bearing = bearingTo(state.x, state.z, objective.x, objective.z);
  return { objective, distance: dist, bearing, relative: bearing - state.heading };
}

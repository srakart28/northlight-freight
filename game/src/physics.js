// physics.js — how a Northlight freighter actually flies.
//
// A deliberately readable flight model: throttle spools, drag grows with
// speed squared, lift fails below the stall, banked wings turn the nose,
// gear and flaps cost speed, fuel burns, ice accretes, gusts shove, and
// the ground is unforgiving in proportion to how you meet it. Fault effects
// and swapped-part stats are folded in on every tick, so the workshop and
// the fault board are never cosmetic.

import { aggregateFaults, computeStats } from './data-faults-parts.js';
import { WEATHER, stripById } from './data-aircraft.js';
import { runwayState, terrainHeight } from './world.js';
import { clamp, rad, wrapAngle } from './rng.js';

export const KT = 1.94384; // m/s -> knots
export const FT = 3.28084; // m -> feet

export function createSortie({ aircraft, contract, installedParts = [], activeFaults = [] }) {
  const stats = computeStats(aircraft, installedParts);
  const home = stripById(contract.from);
  const heading = rad(home.headingDeg);
  // Start parked near the threshold, nose down the runway, ready to roll.
  const back = home.length / 2 - 90;
  return {
    aircraft,
    contract,
    stats,
    weather: WEATHER[contract.weather] || WEATHER.calm,
    installedParts: [...installedParts],
    activeFaults: [...activeFaults],
    x: home.x - Math.sin(heading) * back,
    z: home.z - Math.cos(heading) * back,
    y: 2,
    heading,
    pitch: 0,
    roll: 0,
    speed: 0,
    vspeed: 0,
    throttle: 0,
    throttleTarget: 0,
    gear: 1, // 1 = down, 0 = up
    gearTarget: 1,
    flaps: 0,
    fuel: stats.fuelCapacity,
    fuelAtTakeoff: stats.fuelCapacity,
    damage: 0,
    ice: 0,
    onGround: true,
    airborneOnce: false,
    stalled: false,
    crashed: false,
    crashReason: '',
    landed: false,
    landingReport: null,
    time: 0,
    distanceFlown: 0,
    maxAltFt: 0,
    gustPhase: Math.random() * 100,
    events: [],
  };
}

export function effectiveStallSpeed(state, faults) {
  const cargoFactor = 1 + Math.max(0, state.contract.cargoKg - state.stats.cargoKg) / 4000;
  return (state.stats.stallSpeed + faults.stallAdd + state.ice * 7) * cargoFactor * (1 - state.flaps * 0.14);
}

// One physics tick. input: {pitch:-1..1, roll:-1..1, yaw:-1..1,
// throttleDelta, brake:bool}. Returns events that happened this tick
// ('liftoff', 'touchdown', 'crash', 'stall-start', ...) for sound/score.
export function stepFlight(state, input, dt) {
  const events = [];
  if (state.crashed) return events;
  const faults = aggregateFaults(state.activeFaults);
  const stats = state.stats;
  state.time += dt;

  // --- throttle spool (turbo lag and light props live here) ---
  state.throttleTarget = clamp(state.throttleTarget + (input.throttleDelta || 0) * dt, 0, 1);
  const spoolRate = 0.9 * (stats.spool || 1) * faults.spoolMul;
  state.throttle += clamp(state.throttleTarget - state.throttle, -spoolRate * dt, spoolRate * dt);
  if (state.fuel <= 0) state.throttle = Math.max(0, state.throttle - dt * 0.8);

  // --- fuel burn ---
  const burn = stats.fuelBurn * (0.25 + state.throttle * 1.15) * faults.fuelMul;
  state.fuel = Math.max(0, state.fuel - burn * dt);

  // --- gear travel (hydraulics decide how fast) ---
  if (!faults.gearStuck) {
    const gearRate = 0.45 * faults.gearRateMul;
    state.gear += clamp(state.gearTarget - state.gear, -gearRate * dt, gearRate * dt);
  } else {
    state.gear = 1;
    state.gearTarget = 1;
  }

  // --- ice accretion vs de-ice ---
  const iceIn = (faults.iceRate * 0.012 + state.weather.snow * 0.004) * (1 - (stats.iceResist || 0));
  state.ice = clamp(state.ice + iceIn * dt - (state.y < 60 ? 0.004 * dt : 0), 0, 1);

  // --- control authority fades when slow ---
  const authority = clamp(state.speed / Math.max(18, stats.stallSpeed), 0.25, 1.15);
  const rollTarget = clamp((input.roll || 0) * 1.05 + faults.rollBias, -1.25, 1.25);
  state.roll += clamp(rollTarget - state.roll, -stats.rollRate * faults.rollMul * authority * dt * 2.2,
    stats.rollRate * faults.rollMul * authority * dt * 2.2);
  const pitchInput = (input.pitch || 0) + faults.pitchBias;
  state.pitch = clamp(state.pitch + pitchInput * stats.pitchRate * faults.pitchMul * authority * dt, -0.62, 0.58);
  if (!input.pitch) state.pitch *= Math.pow(0.55, dt); // stability: nose settles

  // --- turn: banked lift turns the aircraft, rudder trims it ---
  if (!state.onGround && state.speed > 8) {
    const turnRate = (9.81 * Math.tan(clamp(state.roll, -1.1, 1.1))) / Math.max(18, state.speed);
    state.heading = wrapAngle(state.heading + (turnRate + (input.yaw || 0) * 0.12 + faults.yawDrift) * dt);
  } else if (state.onGround && state.speed > 4) {
    state.heading = wrapAngle(state.heading + ((input.yaw || 0) * 0.35 + (input.roll || 0) * 0.18) * dt);
  }

  // --- longitudinal: thrust vs drag vs gravity ---
  const overweight = Math.max(0, state.contract.cargoKg - stats.cargoKg);
  const thrustAccel = state.throttle * stats.thrust * faults.thrustMul * (1 - overweight / 2600);
  const gearDrag = state.gear * 0.016;
  const flapDrag = state.flaps * 0.02;
  const dragAccel = (0.0016 + gearDrag * 0.12 + flapDrag * 0.1 + faults.dragAdd) * state.speed * state.speed * 0.028
    + state.speed * 0.012;
  const gravityAccel = Math.sin(state.pitch) * 9.81 * (state.onGround ? 0 : 0.82);
  let accel = thrustAccel - dragAccel - gravityAccel;
  if (state.onGround) {
    accel -= state.speed * 0.03 + (input.brake ? 4.2 * faults.brakeMul : 0);
    if (state.speed <= 0.01 && state.throttle < 0.08) accel = Math.min(accel, 0);
  }
  state.speed = clamp(state.speed + accel * dt, 0, stats.maxSpeed * 1.18);

  // --- vertical: flight path follows pitch when the wing is flying ---
  const stallSpeed = effectiveStallSpeed(state, faults);
  const wasStalled = state.stalled;
  state.stalled = !state.onGround && state.speed < stallSpeed;
  if (state.stalled && !wasStalled) events.push('stall-start');
  if (!state.stalled && wasStalled) events.push('stall-end');

  const groundY = Math.max(0, terrainHeight(state.x, state.z)) + 2;
  if (state.onGround) {
    state.vspeed = 0;
    state.y = groundY;
    const canLift = state.speed > stats.rotateSpeed * (1 - state.flaps * 0.12) && state.pitch > 0.05;
    if (canLift) {
      state.onGround = false;
      state.airborneOnce = true;
      state.vspeed = state.speed * Math.sin(state.pitch) * 0.8 + 1.2;
      events.push('liftoff');
    }
  } else {
    let targetVs = Math.sin(state.pitch) * state.speed * clamp(state.speed / stallSpeed, 0, 1.05);
    if (state.stalled) {
      targetVs = -6 - (stallSpeed - state.speed) * 0.55;
      state.pitch = Math.max(-0.45, state.pitch - dt * 0.5); // nose drops
    }
    state.vspeed += clamp(targetVs - state.vspeed, -14 * dt, 14 * dt);
    state.y += state.vspeed * dt;
  }

  // --- wind and gusts shove the airframe sideways ---
  state.gustPhase += dt;
  const gustKt = state.weather.gustKt * Math.sin(state.gustPhase * 0.9) * Math.sin(state.gustPhase * 0.37 + 2);
  const windKtNow = Math.max(0, state.weather.windKt + gustKt);
  const windFrom = rad(state.weather.windFromDeg);
  const windMs = windKtNow / KT;
  const windX = -Math.sin(windFrom) * windMs;
  const windZ = -Math.cos(windFrom) * windMs;
  const gustShake = state.onGround ? 0 : (1 - (stats.gustResist || 0)) * gustKt * 0.02;
  state.roll += Math.sin(state.gustPhase * 2.3) * gustShake * dt;

  // --- move ---
  const moveSpeed = state.speed;
  state.x += (Math.sin(state.heading) * moveSpeed + (state.onGround ? 0 : windX * 0.55)) * dt;
  state.z += (Math.cos(state.heading) * moveSpeed + (state.onGround ? 0 : windZ * 0.55)) * dt;
  state.distanceFlown += moveSpeed * dt;
  state.maxAltFt = Math.max(state.maxAltFt, state.y * FT);

  // --- engine damage creep from sick engines ---
  if (faults.damageRate > 0 && state.throttle > 0.4) {
    state.damage = clamp(state.damage + faults.damageRate * dt, 0, 100);
  }

  // --- ground contact ---
  const groundNow = Math.max(0, terrainHeight(state.x, state.z)) + 2;
  if (!state.onGround && state.y <= groundNow && (state.vspeed <= 0.5 || state.y < groundNow - 12)) {
    state.y = groundNow;
    const report = evaluateTouchdown(state, faults);
    state.landingReport = report;
    state.damage = clamp(state.damage + report.damage, 0, 100);
    if (report.crashed) {
      state.crashed = true;
      state.crashReason = report.reason;
      state.speed = 0;
      events.push('crash');
    } else {
      state.onGround = true;
      state.landed = true;
      state.pitch = Math.min(state.pitch, 0.04);
      events.push('touchdown');
    }
  }
  if (state.damage >= 100 && !state.crashed) {
    state.crashed = true;
    state.crashReason = 'Airframe gave up under accumulated damage.';
    events.push('crash');
  }
  state.events = events;
  return events;
}

// Grade a touchdown the moment the skis/wheels/floats meet the snow.
export function evaluateTouchdown(state, faults = aggregateFaults(state.activeFaults)) {
  const runway = runwayState(state.x, state.z, state.heading);
  const sink = -state.vspeed; // positive = descending
  const gearDown = state.gear > 0.85;
  const soft = state.stats.landingSoft || 0;
  let damage = 0;
  let crashed = false;
  let reason = '';

  if (!gearDown && state.stats.gearType !== 'floats') {
    damage += 55;
    crashed = sink > 3.2 || state.speed > 46;
    reason = crashed ? 'Gear-up arrival tore the belly out.' : 'Belly landing on the snow.';
  }
  if (sink > 7.5) {
    damage += 70;
    crashed = true;
    reason = 'Dropped in from a stall — the gear folded.';
  } else if (sink > 4.5) {
    damage += 34;
    reason = 'Heavy arrival, structure groaning.';
  } else if (sink > 2.6) {
    damage += 14;
    reason = 'Firm touchdown.';
  } else if (sink > 1.2) {
    damage += 4;
    reason = 'Tidy touchdown.';
  } else {
    reason = 'Greased it on.';
  }
  if (!runway.onRunway) {
    damage += state.stats.gearType === 'floats' ? 6 : 18;
    if (state.speed > 40) {
      damage += 30;
      crashed = crashed || sink > 3;
      reason = 'Fast arrival off-strip into rough snow.';
    }
  } else if (runway.alignment < 0.82) {
    damage += 16;
    reason = 'Crossed up with the runway heading.';
  }
  if (faults.gearCollapseRisk > 0 && sink > 2.2 && gearDown) {
    damage += 38;
    crashed = sink > 3.6;
    reason = 'The unreliable gear lock let go.';
  }
  if (!gearDown && crashed) reason = 'Gear-up arrival tore the belly out.';
  damage *= faults.landingDamageMul * (1 - soft * 0.55);
  damage = Math.round(clamp(damage, 0, 100));

  let quality = 100 - damage * 1.4 - Math.max(0, sink - 1) * 9;
  if (runway.onRunway && runway.alignment > 0.97) quality += 8;
  if (!gearDown) quality -= 30;
  quality = clamp(Math.round(quality), 0, 100);

  return {
    sinkMs: sink,
    speedKt: state.speed * KT,
    onRunway: runway.onRunway,
    stripName: runway.strip ? runway.strip.name : 'open snow',
    alignment: runway.alignment,
    gearDown,
    damage,
    crashed,
    reason,
    quality,
  };
}

export function gradeFromScore(score) {
  if (score >= 900) return 'S';
  if (score >= 750) return 'A';
  if (score >= 580) return 'B';
  if (score >= 400) return 'C';
  return 'D';
}

// Final report-card maths: objectives, landing, time, fuel, damage.
export function finalScore({ objectivePoints, objectiveMax, landingQuality, seconds, parSeconds, fuelLeft, fuelCapacity, damage, crashed, pay, scoreMul = 1 }) {
  if (crashed) {
    return { total: Math.round(objectivePoints * 0.25), grade: 'D', payEarned: 0, lines: [['Salvage value', Math.round(objectivePoints * 0.25)]] };
  }
  const objectiveFrac = objectiveMax > 0 ? objectivePoints / objectiveMax : 0;
  const timeBonus = Math.round(clamp((parSeconds - seconds) / parSeconds, -0.4, 0.6) * 180);
  const fuelBonus = Math.round(clamp(fuelLeft / Math.max(1, fuelCapacity), 0, 1) * 90);
  const landingPoints = Math.round(landingQuality * 2.2);
  const damagePenalty = Math.round(damage * 2.4);
  const lines = [
    [`Objectives ${Math.round(objectiveFrac * 100)}%`, Math.round(objectivePoints)],
    ['Landing', landingPoints],
    ['Time vs par', timeBonus],
    ['Fuel remaining', fuelBonus],
    ['Damage', -damagePenalty],
  ];
  const total = Math.max(0, Math.round(lines.reduce((sum, [, v]) => sum + v, 0) * scoreMul));
  const payEarned = Math.round(pay * clamp(objectiveFrac, 0, 1) * (landingQuality > 25 ? 1 : 0.4) * scoreMul);
  return { total, grade: gradeFromScore(total), payEarned, lines };
}

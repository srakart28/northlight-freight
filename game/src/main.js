// main.js — Northlight Freight game loop and screen flow.
//
// Depot board (4 aircraft x 12 contracts) -> part-swap workshop (20 donor
// parts, 28-fault board) -> fly the sortie (rings, parachute drops, photo
// bands, medevac pickup, graded landing) -> report card (grade S/A/B/C/D).
// Screenshot staging via ?shot=cover|workshop|cockpit|landing freezes a
// representative moment of the real game for the dossier.

import { AIRCRAFT, WEATHER, aircraftById, stripById } from './data-aircraft.js';
import { CONTRACTS, contractById } from './data-contracts.js';
import { FAULTS, computeStats, faultById, partById } from './data-faults-parts.js';
import { createSortie, finalScore, stepFlight } from './physics.js';
import { createMission, currentObjective, dropCrate, objectiveMax, objectivePoints, stepMission } from './missions.js';
import { buildStars, buildVillages } from './world.js';
import { drawScene } from './render.js';
import { drawHud } from './hud.js';
import { drawPause, drawReport, drawTitle, drawWorkshop } from './screens.js';
import { createInput } from './input.js';
import {
  initAudio, isMuted, playClick, playDrop, playFanfare, playGearClunk, playPhoto,
  playRing, playStallHorn, playThump, playWarning, setMuted, updateEngine,
} from './audio.js';
import { makeRng, rad } from './rng.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const W = canvas.width;
const H = canvas.height;
const input = createInput(canvas);
const villages = buildVillages();
const stars = buildStars();
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const seed = Number(params.get('seed') || 20261220);
const rng = makeRng(seed);

const game = {
  screen: 'title', // title | workshop | flying | report
  selection: { aircraftIdx: 1, contractIdx: 0 },
  installedParts: [],
  latentFaults: [],
  repairPenalty: 0,
  state: null,
  mission: null,
  view: 'chase',
  paused: false,
  report: null,
  reportAt: 0,
  zones: [],
  time: 0,
  faultTimer: 0,
  stallHornAt: 0,
};

// A scenic backdrop sortie for the title/workshop screens: the Kittiwake
// banking over the fjord under the aurora, forever on approach.
function makePreviewState() {
  const state = createSortie({
    aircraft: aircraftById('kittiwake'),
    contract: contractById('mail-run'),
    installedParts: [],
    activeFaults: [],
  });
  state.x = -900;
  state.z = -500;
  state.y = 320;
  state.heading = rad(238);
  state.roll = -0.34;
  state.pitch = 0.04;
  state.speed = 56;
  state.throttle = 0.72;
  state.gear = 0;
  state.onGround = false;
  state.airborneOnce = true;
  return state;
}
const previewState = makePreviewState();
const previewMission = createMission(contractById('mail-run'));

function selectedAircraft() {
  return AIRCRAFT[game.selection.aircraftIdx];
}

function selectedContract() {
  return CONTRACTS[game.selection.contractIdx];
}

// Inspection: sometimes the hangar finds a latent fault before departure.
function rollLatentFaults() {
  game.latentFaults = [];
  const reliability = selectedAircraft().reliability;
  if (rng() > reliability) {
    const fault = FAULTS[Math.floor(rng() * FAULTS.length)];
    game.latentFaults.push(fault.id);
  }
  if (rng() > reliability + 0.12) {
    const fault = FAULTS[Math.floor(rng() * FAULTS.length)];
    if (!game.latentFaults.includes(fault.id)) game.latentFaults.push(fault.id);
  }
}

function startSortie() {
  game.state = createSortie({
    aircraft: selectedAircraft(),
    contract: selectedContract(),
    installedParts: game.installedParts,
    activeFaults: game.latentFaults,
  });
  game.mission = createMission(selectedContract());
  game.screen = 'flying';
  game.view = 'chase';
  game.paused = false;
  game.report = null;
  game.faultTimer = 0;
  const home = stripById(selectedContract().from);
  game.mission.message = `${home.name} RWY ${home.runway} — throttle up (Shift), pull ↑ at rotate speed`;
  game.mission.messageUntil = 7;
}

function finishSortie() {
  const state = game.state;
  const mission = game.mission;
  const landingQuality = state.landingReport ? state.landingReport.quality : 0;
  const faultsScoreMul = state.activeFaults.includes('transponder') ? 0.95 : 1;
  const report = finalScore({
    objectivePoints: objectivePoints(mission),
    objectiveMax: objectiveMax(mission),
    landingQuality,
    seconds: state.time,
    parSeconds: state.contract.parSeconds,
    fuelLeft: state.fuel,
    fuelCapacity: state.stats.fuelCapacity,
    damage: state.damage,
    crashed: state.crashed,
    pay: state.contract.pay,
    scoreMul: faultsScoreMul,
  });
  if (game.repairPenalty > 0 && !state.crashed) {
    report.lines.push(['Workshop repairs', -game.repairPenalty]);
    report.total = Math.max(0, report.total - game.repairPenalty);
  }
  game.report = report;
  game.screen = 'report';
  playFanfare(report.grade === 'S' || report.grade === 'A' || report.grade === 'B');
}

function togglePart(partId) {
  const part = partById(partId);
  if (!part) return;
  if (game.installedParts.includes(partId)) {
    game.installedParts = game.installedParts.filter((id) => id !== partId);
  } else {
    game.installedParts = game.installedParts.filter((id) => partById(id)?.slot !== part.slot);
    game.installedParts.push(partId);
  }
  playClick();
}

function handleAction(action) {
  if (!action) return;
  initAudio();
  if (action.type === 'aircraft') {
    game.selection.aircraftIdx = action.index;
    rollLatentFaults();
    playClick();
  } else if (action.type === 'contract') {
    game.selection.contractIdx = action.index;
    playClick();
  } else if (action.type === 'workshop') {
    game.screen = 'workshop';
    playClick();
  } else if (action.type === 'back') {
    game.screen = 'title';
    game.repairPenalty = 0;
    playClick();
  } else if (action.type === 'fly' || action.type === 'again') {
    startSortie();
    playClick();
  } else if (action.type === 'part') {
    togglePart(action.id);
  } else if (action.type === 'repair') {
    game.latentFaults = [];
    game.repairPenalty += 120;
    playGearClunk();
  }
}

function handleKeys(pressed) {
  if (pressed.has('m')) setMuted(!isMuted());
  if (game.screen === 'title') {
    if (pressed.has('w')) game.screen = 'workshop';
    if (pressed.has('enter')) startSortie();
    if (pressed.has('arrowup')) game.selection.contractIdx = (game.selection.contractIdx + CONTRACTS.length - 1) % CONTRACTS.length;
    if (pressed.has('arrowdown')) game.selection.contractIdx = (game.selection.contractIdx + 1) % CONTRACTS.length;
    if (pressed.has('arrowleft')) { game.selection.aircraftIdx = (game.selection.aircraftIdx + AIRCRAFT.length - 1) % AIRCRAFT.length; rollLatentFaults(); }
    if (pressed.has('arrowright')) { game.selection.aircraftIdx = (game.selection.aircraftIdx + 1) % AIRCRAFT.length; rollLatentFaults(); }
  } else if (game.screen === 'workshop') {
    if (pressed.has('escape')) game.screen = 'title';
    if (pressed.has('enter')) startSortie();
  } else if (game.screen === 'report') {
    if (pressed.has('enter')) startSortie();
    if (pressed.has('escape')) game.screen = 'title';
  } else if (game.screen === 'flying') {
    const state = game.state;
    if (pressed.has('p')) game.paused = !game.paused;
    if (pressed.has('escape')) game.screen = 'title';
    if (game.paused) return;
    if (pressed.has('c')) {
      game.view = game.view === 'chase' ? 'cockpit' : 'chase';
      playClick();
    }
    if (pressed.has('g')) {
      state.gearTarget = state.gearTarget > 0.5 ? 0 : 1;
      playGearClunk();
    }
    if (pressed.has('f')) {
      const hydraulic = state.activeFaults.includes('hydraulic-leak') ? 0.5 : 1;
      state.flaps = state.flaps >= 0.99 ? 0 : Math.min(1, state.flaps + 0.5 * hydraulic + 0.25);
      playClick();
    }
    if (pressed.has('b')) {
      const crate = dropCrate(game.mission, state);
      if (crate) {
        playDrop();
        game.mission.message = 'Crate away — watch the parachute drift';
        game.mission.messageUntil = state.time + 3;
      }
    }
    if (pressed.has('enter') && state.onGround && state.airborneOnce && state.speed < 2) {
      finishSortie();
    }
  }
}

// Faults can also strike in flight, likelier on tired airframes.
function maybeTriggerFault(dt) {
  const state = game.state;
  if (state.onGround || state.crashed) return;
  game.faultTimer += dt;
  if (game.faultTimer < 1) return;
  game.faultTimer = 0;
  const chance = 0.006 * (2 - state.aircraft.reliability) * (1 + state.damage / 60);
  if (rng() < chance) {
    const candidates = FAULTS.filter((f) => !state.activeFaults.includes(f.id));
    const fault = candidates[Math.floor(rng() * candidates.length)];
    state.activeFaults.push(fault.id);
    game.mission.message = `⚠ FAULT: ${fault.name} — ${fault.desc}`;
    game.mission.messageUntil = state.time + 6;
    playWarning();
  }
}

function stepFlying(dt) {
  const state = game.state;
  const intent = input.flightIntent();
  const wheel = input.consumeWheel();
  if (wheel) state.throttleTarget = Math.max(0, Math.min(1, state.throttleTarget + wheel));
  const events = stepFlight(state, intent, dt);
  const announcements = stepMission(game.mission, state, dt);
  maybeTriggerFault(dt);

  for (const event of events) {
    if (event === 'liftoff') {
      game.mission.message = 'Airborne — gear up (G), follow the gold arrow';
      game.mission.messageUntil = state.time + 4;
    }
    if (event === 'touchdown') {
      playThump(state.landingReport && state.landingReport.sinkMs > 3);
      if (state.landingReport) {
        game.mission.message = state.landingReport.reason;
        game.mission.messageUntil = state.time + 4;
      }
    }
    if (event === 'crash') {
      playThump(true);
      game.reportAt = game.time + 1.4;
    }
    if (event === 'stall-start' && !state.activeFaults.includes('stall-horn')) playStallHorn();
  }
  for (const announcement of announcements) {
    if (announcement.includes('Ring')) playRing();
    else if (announcement.includes('Photo')) playPhoto();
    else playClick();
  }
  if (state.stalled && game.time - game.stallHornAt > 1.1 && !state.activeFaults.includes('stall-horn')) {
    game.stallHornAt = game.time;
    playStallHorn();
  }
  updateEngine(state.throttle, state.speed, state.aircraft.engines, state.stalled);

  if (game.mission.finished && state.speed < 8) finishSortie();
  else if (state.crashed && game.time >= game.reportAt) finishSortie();
}

// ---- screenshot staging: real game states, frozen for the dossier ----
function stageShot(name) {
  if (name === 'workshop') {
    game.selection = { aircraftIdx: 1, contractIdx: 10 };
    game.installedParts = ['gyrfalcon-turbofan', 'narwhal-wing', 'ptarmigan-skis', 'gyrfalcon-avionics', 'kittiwake-pod', 'kittiwake-deice'];
    game.latentFaults = ['pitot-ice', 'hydraulic-leak'];
    game.screen = 'workshop';
    return;
  }
  if (name === 'cover') {
    game.selection = { aircraftIdx: 1, contractIdx: 0 };
    game.installedParts = ['narwhal-wing', 'kittiwake-pod'];
    game.latentFaults = [];
    startSortie();
    const qilaq = stripById('qilaq');
    const state = game.state;
    state.x = qilaq.x - 1420;
    state.z = qilaq.z - 190;
    state.y = 228;
    state.heading = rad(86);
    state.roll = -0.36;
    state.pitch = 0.05;
    state.speed = 57;
    state.throttle = 0.76;
    state.throttleTarget = 0.76;
    state.gear = 0;
    state.gearTarget = 0;
    state.onGround = false;
    state.airborneOnce = true;
    state.time = 148;
    state.fuel = state.stats.fuelCapacity * 0.78;
    const ring = currentObjective(game.mission);
    ring.x = qilaq.x - 540;
    ring.z = qilaq.z - 105;
    ring.y = 238;
    ring.radius = 118;
    game.mission.message = 'Thread the gold ring — Qilaq Bay village ahead';
    game.mission.messageUntil = 9999;
    return;
  }
  if (name === 'cockpit') {
    game.selection = { aircraftIdx: 2, contractIdx: 9 };
    game.installedParts = ['gyrfalcon-avionics'];
    game.latentFaults = [];
    startSortie();
    const state = game.state;
    const objective = currentObjective(game.mission);
    state.x = objective.x - 1250;
    state.z = objective.z - 420;
    state.y = 245;
    state.heading = Math.atan2(objective.x - state.x, objective.z - state.z);
    state.roll = 0.18;
    state.pitch = 0.02;
    state.speed = 52;
    state.throttle = 0.68;
    state.throttleTarget = 0.68;
    state.gear = 0;
    state.gearTarget = 0;
    state.onGround = false;
    state.airborneOnce = true;
    state.time = 96;
    game.view = 'cockpit';
    return;
  }
  if (name === 'landing') {
    game.selection = { aircraftIdx: 0, contractIdx: 3 };
    game.installedParts = ['ptarmigan-skis'];
    game.latentFaults = [];
    startSortie();
    const home = stripById('aurora');
    const state = game.state;
    game.mission.index = game.mission.objectives.length - 1;
    game.mission.objectives.forEach((o, i) => { if (i < game.mission.index) { o.done = true; o.scored = o.points; } });
    state.x = home.x + 700;
    state.z = home.z + 235;
    state.y = 66;
    state.heading = rad(256);
    state.roll = 0.06;
    state.pitch = -0.045;
    state.speed = 39;
    state.vspeed = -2.4;
    state.throttle = 0.34;
    state.throttleTarget = 0.34;
    state.gear = 1;
    state.gearTarget = 1;
    state.flaps = 0.75;
    state.onGround = false;
    state.airborneOnce = true;
    state.time = 287;
    state.fuel = state.stats.fuelCapacity * 0.42;
    return;
  }
}

if (shot) stageShot(shot);
else rollLatentFaults();

let lastTimestamp = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastTimestamp) / 1000);
  lastTimestamp = now;
  game.time += dt;

  const pressed = input.consumePressed();
  if (!shot) handleKeys(pressed);
  const click = input.consumeClick();
  if (click && !shot) {
    initAudio();
    const zone = [...game.zones].reverse().find((z) =>
      click.x >= z.x && click.x <= z.x + z.w && click.y >= z.y && click.y <= z.y + z.h);
    if (zone) handleAction(zone.action);
  }

  if (game.screen === 'title') {
    previewState.heading += dt * 0.012;
    previewState.roll = -0.34 + Math.sin(game.time * 0.4) * 0.05;
    drawScene(ctx, W, H, previewState, previewMission, 'chase', villages, stars, game.time);
    game.zones = drawTitle(ctx, W, H, game.selection, game.time, previewState);
  } else if (game.screen === 'workshop') {
    drawScene(ctx, W, H, previewState, previewMission, 'chase', villages, stars, game.time);
    const workshop = {
      aircraft: selectedAircraft(),
      contract: selectedContract(),
      installedParts: game.installedParts,
      activeFaults: game.latentFaults,
      stats: computeStats(selectedAircraft(), game.installedParts),
    };
    game.zones = drawWorkshop(ctx, W, H, workshop, previewState, game.time);
  } else if (game.screen === 'flying' || game.screen === 'report') {
    if (game.screen === 'flying' && !game.paused && !shot) stepFlying(dt);
    drawScene(ctx, W, H, game.state, game.mission, game.view, villages, stars, game.time);
    drawHud(ctx, W, H, game.state, game.mission, game.view, game.time);
    if (game.paused) drawPause(ctx, W, H);
    if (game.screen === 'report') {
      game.zones = drawReport(ctx, W, H, game.report, game.state, game.mission);
    } else {
      game.zones = [];
    }
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Small handle for headless checks: proves the game booted and which
// screen/sortie it is showing, without reaching into closures.
window.__northlight = {
  version: 'northlight-freight-1',
  aircraft: AIRCRAFT.length,
  contracts: CONTRACTS.length,
  faults: FAULTS.length,
  strips: 5,
  weather: Object.keys(WEATHER),
  faultNames: FAULTS.map((f) => f.id),
  screen: () => game.screen,
  summary: () => ({
    screen: game.screen,
    aircraft: selectedAircraft().name,
    contract: selectedContract().name,
    installedParts: [...game.installedParts],
    activeFaults: game.state ? [...game.state.activeFaults] : [...game.latentFaults],
  }),
};

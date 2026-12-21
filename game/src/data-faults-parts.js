// data-faults-parts.js — the workshop's two ledgers.
//
// FAULTS: 28 named failures. Every one carries a real effect object the
// physics and HUD read each tick (thrust, drag, control authority, instrument
// error, gear behaviour, ice build-up...). A fault is never just a label.
//
// PARTS: 20 swappable components borrowed from donor aircraft. A part keeps
// the character of the machine it came off: the Ptarmigan's light prop spins
// up fast, the Narwhal's broad wing lifts early, the Gyrfalcon's avionics
// never lie. Installing one replaces whatever sits in that slot, and the
// stat sheet — and the aeroplane — change accordingly.

export const FAULTS = [
  { id: 'magneto-drop', name: 'Magneto drop', system: 'engine', severity: 2, effect: { thrustMul: 0.78 }, desc: 'One magneto sulking: power down, roughness up.' },
  { id: 'carb-ice', name: 'Carburettor icing', system: 'engine', severity: 2, effect: { thrustMul: 0.85, iceRate: 0.6 }, desc: 'Ice chokes the intake; power fades the longer you fly.' },
  { id: 'fuel-pump', name: 'Fuel pump cavitation', system: 'engine', severity: 3, effect: { thrustMul: 0.7, fuelMul: 1.15 }, desc: 'Pump gulps air in climbs. Throttle gently.' },
  { id: 'prop-nick', name: 'Prop blade nick', system: 'engine', severity: 1, effect: { thrustMul: 0.93, vibration: 1 }, desc: 'A stone took a bite. Vibration through the yoke.' },
  { id: 'turbo-lag', name: 'Turbocharger lag', system: 'engine', severity: 1, effect: { spoolMul: 0.45 }, desc: 'Throttle answers late, like it is thinking it over.' },
  { id: 'oil-pressure', name: 'Low oil pressure', system: 'engine', severity: 3, effect: { thrustMul: 0.88, damageRate: 0.25 }, desc: 'The needle sags. Every minute costs engine health.' },
  { id: 'hydraulic-leak', name: 'Hydraulic leak', system: 'hydraulics', severity: 2, effect: { gearRateMul: 0.35, flapMul: 0.5 }, desc: 'Gear and flaps crawl. Plan the descent early.' },
  { id: 'gear-stuck', name: 'Gear stuck down', system: 'hydraulics', severity: 1, effect: { gearStuck: 1, dragAdd: 0.012 }, desc: 'It will not retract. Draggy, but landings are simple.' },
  { id: 'gear-no-lock', name: 'Gear lock unreliable', system: 'hydraulics', severity: 3, effect: { gearCollapseRisk: 0.5 }, desc: 'Green light flickers. Touch down like it is made of eggs.' },
  { id: 'brake-fade', name: 'Brake fade', system: 'hydraulics', severity: 1, effect: { brakeMul: 0.4 }, desc: 'Pedals feel like stepping on a sponge.' },
  { id: 'aileron-cable', name: 'Aileron cable slack', system: 'controls', severity: 2, effect: { rollMul: 0.55 }, desc: 'Roll answers with a sigh instead of a snap.' },
  { id: 'elevator-trim', name: 'Runaway trim', system: 'controls', severity: 2, effect: { pitchBias: 0.12 }, desc: 'The nose keeps wanting to climb on its own.' },
  { id: 'rudder-jam', name: 'Rudder partially jammed', system: 'controls', severity: 2, effect: { yawDrift: 0.02, rollMul: 0.85 }, desc: 'A constant tug to the left in the pedals.' },
  { id: 'flap-asymmetry', name: 'Flap asymmetry', system: 'controls', severity: 2, effect: { rollBias: 0.06, stallAdd: 2 }, desc: 'One flap travels further. It rolls when slow.' },
  { id: 'pitot-ice', name: 'Pitot tube iced', system: 'instruments', severity: 2, effect: { speedErrKt: -18 }, desc: 'Airspeed reads low. Fly the attitude, not the dial.' },
  { id: 'static-block', name: 'Static port blocked', system: 'instruments', severity: 2, effect: { altErrFt: 240, vsErr: 1 }, desc: 'Altimeter lags and lies by a couple of hundred feet.' },
  { id: 'compass-swing', name: 'Compass swinging', system: 'instruments', severity: 1, effect: { compassErrDeg: 14 }, desc: 'The card wanders around the truth.' },
  { id: 'gyro-tumble', name: 'Attitude gyro tumbled', system: 'instruments', severity: 2, effect: { horizonErrDeg: 16 }, desc: 'The artificial horizon has given up being artificial.' },
  { id: 'radio-dead', name: 'Radio dead', system: 'avionics', severity: 1, effect: { guideOff: 1 }, desc: 'No vectors from the depot. The guide arrow goes dark.' },
  { id: 'gps-dropout', name: 'GPS dropout', system: 'avionics', severity: 1, effect: { minimapOff: 1 }, desc: 'Minimap frozen on the last fix. Navigate by fjord.' },
  { id: 'transponder', name: 'Transponder fault', system: 'avionics', severity: 1, effect: { scoreMul: 0.95 }, desc: 'Depot cannot verify your route. Pay docked 5%.' },
  { id: 'deice-fail', name: 'De-ice boots failed', system: 'airframe', severity: 3, effect: { iceRate: 1.4, stallAdd: 3 }, desc: 'Ice builds on the leading edges. Stall speed creeps up.' },
  { id: 'door-seal', name: 'Cargo door seal torn', system: 'airframe', severity: 1, effect: { dragAdd: 0.008, cargoRisk: 0.3 }, desc: 'A whistle, a draught, and crates that shift.' },
  { id: 'ski-crack', name: 'Ski pedestal cracked', system: 'airframe', severity: 2, effect: { landingDamageMul: 1.8 }, desc: 'Hard arrivals will be punished. Grease it on.' },
  { id: 'fuel-gauge', name: 'Fuel gauge stuck', system: 'instruments', severity: 2, effect: { fuelGaugeStuck: 1 }, desc: 'The gauge shows what it showed at takeoff. Forever.' },
  { id: 'fuel-leak', name: 'Fuel line weep', system: 'engine', severity: 3, effect: { fuelMul: 1.7 }, desc: 'A blue stain on the snow and a shorter leash home.' },
  { id: 'alternator', name: 'Alternator offline', system: 'electrical', severity: 2, effect: { lightsDim: 1, guideOff: 1 }, desc: 'Panel lights dim, guide arrow dies, battery drains.' },
  { id: 'stall-horn', name: 'Stall horn faulty', system: 'instruments', severity: 2, effect: { stallHornOff: 1 }, desc: 'No horn before the break. Watch the buffet yourself.' },
];

export function faultById(id) {
  return FAULTS.find((f) => f.id === id) || null;
}

// Merge the effect objects of every active fault into one modifier bag the
// physics consumes. Multiplicative keys multiply, additive keys add,
// boolean-ish keys latch on.
export function aggregateFaults(activeIds) {
  const agg = {
    thrustMul: 1, spoolMul: 1, rollMul: 1, pitchMul: 1, fuelMul: 1,
    gearRateMul: 1, flapMul: 1, brakeMul: 1, scoreMul: 1, landingDamageMul: 1,
    dragAdd: 0, stallAdd: 0, iceRate: 0, yawDrift: 0, pitchBias: 0, rollBias: 0,
    speedErrKt: 0, altErrFt: 0, compassErrDeg: 0, horizonErrDeg: 0, damageRate: 0,
    gearStuck: 0, gearCollapseRisk: 0, guideOff: 0, minimapOff: 0,
    fuelGaugeStuck: 0, stallHornOff: 0, lightsDim: 0, vibration: 0, cargoRisk: 0, vsErr: 0,
  };
  for (const id of activeIds) {
    const fault = faultById(id);
    if (!fault) continue;
    for (const [key, value] of Object.entries(fault.effect)) {
      if (key.endsWith('Mul')) agg[key] = (agg[key] ?? 1) * value;
      else if (key in agg && (key === 'gearStuck' || key.endsWith('Off') || key.endsWith('Stuck') || key === 'lightsDim' || key === 'vibration' || key === 'vsErr')) {
        agg[key] = Math.max(agg[key], value);
      } else agg[key] = (agg[key] ?? 0) + value;
    }
  }
  return agg;
}

export const PART_SLOTS = ['engine', 'wing', 'tail', 'gear', 'avionics', 'fuel', 'cargo', 'deice'];

export const PARTS = [
  { id: 'ptarmigan-prop', slot: 'engine', name: 'Ptarmigan light prop', donor: 'PTARMIGAN S-1', trait: 'spools up fast', mods: { thrust: 0.7, spool: 0.6 } },
  { id: 'kittiwake-twins', slot: 'engine', name: 'Kittiwake twin pack', donor: 'KITTIWAKE K-2', trait: 'steady grunt', mods: { thrust: 1.1, fuelBurn: 0.08 } },
  { id: 'gyrfalcon-turbofan', slot: 'engine', name: 'Gyrfalcon turbofan', donor: 'GYRFALCON G-4', trait: 'jet thrust, jet thirst', mods: { thrust: 2.4, maxSpeed: 14, fuelBurn: 0.35 } },
  { id: 'narwhal-radial', slot: 'engine', name: 'Narwhal radial', donor: 'NARWHAL N-3', trait: 'torque for days', mods: { thrust: 0.9, rollRate: -0.05 } },
  { id: 'narwhal-wing', slot: 'wing', name: 'Narwhal broad wing', donor: 'NARWHAL N-3', trait: 'lifts early, stalls late', mods: { stallSpeed: -3, maxSpeed: -4 } },
  { id: 'gyrfalcon-wing', slot: 'wing', name: 'Gyrfalcon swept wing', donor: 'GYRFALCON G-4', trait: 'slippery and quick', mods: { maxSpeed: 10, stallSpeed: 3, rollRate: 0.15 } },
  { id: 'ptarmigan-wing', slot: 'wing', name: 'Ptarmigan STOL wing', donor: 'PTARMIGAN S-1', trait: 'flying barn door', mods: { stallSpeed: -4, maxSpeed: -6, pitchRate: 0.05 } },
  { id: 'kittiwake-tail', slot: 'tail', name: 'Kittiwake tall tail', donor: 'KITTIWAKE K-2', trait: 'tracks straight in gusts', mods: { gustResist: 0.4, rollRate: -0.05 } },
  { id: 'gyrfalcon-tail', slot: 'tail', name: 'Gyrfalcon T-tail', donor: 'GYRFALCON G-4', trait: 'crisp pitch', mods: { pitchRate: 0.14, stallSpeed: 1 } },
  { id: 'ptarmigan-skis', slot: 'gear', name: 'Ptarmigan powder skis', donor: 'PTARMIGAN S-1', trait: 'soft snow landings', mods: { landingSoft: 0.45, maxSpeed: -3 } },
  { id: 'narwhal-floats', slot: 'gear', name: 'Narwhal floats', donor: 'NARWHAL N-3', trait: 'fjord-proof, draggy', mods: { landingSoft: 0.3, maxSpeed: -7, cargoKg: 60 } },
  { id: 'gyrfalcon-gear', slot: 'gear', name: 'Gyrfalcon retract gear', donor: 'GYRFALCON G-4', trait: 'clean airframe', mods: { maxSpeed: 6, landingSoft: -0.15 } },
  { id: 'gyrfalcon-avionics', slot: 'avionics', name: 'Gyrfalcon glass panel', donor: 'GYRFALCON G-4', trait: 'instruments never lie', mods: { instrumentGuard: 1 } },
  { id: 'kittiwake-radio', slot: 'avionics', name: 'Kittiwake long-range radio', donor: 'KITTIWAKE K-2', trait: 'guide arrow always on', mods: { guideGuard: 1 } },
  { id: 'kittiwake-tank', slot: 'fuel', name: 'Kittiwake belly tank', donor: 'KITTIWAKE K-2', trait: 'more hours aloft', mods: { fuelCapacity: 55, maxSpeed: -2 } },
  { id: 'ptarmigan-tank', slot: 'fuel', name: 'Ptarmigan ferry tank', donor: 'PTARMIGAN S-1', trait: 'light and long-legged', mods: { fuelCapacity: 30 } },
  { id: 'kittiwake-pod', slot: 'cargo', name: 'Kittiwake cargo pod', donor: 'KITTIWAKE K-2', trait: 'swallows crates whole', mods: { cargoKg: 380, maxSpeed: -3 } },
  { id: 'narwhal-hold', slot: 'cargo', name: 'Narwhal insulated hold', donor: 'NARWHAL N-3', trait: 'cargo arrives unfrozen', mods: { cargoKg: 150, cargoGuard: 1 } },
  { id: 'kittiwake-deice', slot: 'deice', name: 'Kittiwake de-ice boots', donor: 'KITTIWAKE K-2', trait: 'shrugs off rime', mods: { iceResist: 0.75 } },
  { id: 'gyrfalcon-deice', slot: 'deice', name: 'Gyrfalcon bleed-air de-ice', donor: 'GYRFALCON G-4', trait: 'hot wing, no ice', mods: { iceResist: 1, fuelBurn: 0.06 } },
];

export function partById(id) {
  return PARTS.find((p) => p.id === id) || null;
}

// The aeroplane you actually fly: base airframe plus every installed part.
export function computeStats(aircraft, installedPartIds) {
  const stats = {
    ...aircraft,
    spool: 1,
    gustResist: 0,
    landingSoft: 0,
    iceResist: 0,
    instrumentGuard: 0,
    guideGuard: 0,
    cargoGuard: 0,
    installed: [...installedPartIds],
  };
  for (const id of installedPartIds) {
    const part = partById(id);
    if (!part) continue;
    for (const [key, value] of Object.entries(part.mods)) {
      stats[key] = (stats[key] ?? 0) + value;
    }
  }
  stats.stallSpeed = Math.max(16, stats.stallSpeed);
  stats.maxSpeed = Math.max(45, stats.maxSpeed);
  stats.fuelCapacity = Math.max(40, stats.fuelCapacity);
  return stats;
}

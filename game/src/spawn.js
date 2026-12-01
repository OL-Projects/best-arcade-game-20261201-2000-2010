// Signal Keeper — wave composition: how many packets, of which kinds, how fast.
// The difficulty curve is data, not scattered numbers: waves 1-3 singles, 4-6 add
// splitters, 7-9 add curvers, 10+ add feinters, and every 5th wave is a surge.

import { VIEW, TUNING } from './config.js';

/** Count, interval, speed and the type weights for one wave. */
export function waveProfile(wave, surge) {
  const count = surge ? 8 + Math.floor(wave / 5) * 2 : 4 + wave;
  const interval = surge ? 0.17 : Math.max(0.34, 1.15 - wave * 0.06);
  const speed = Math.min(TUNING.packetMaxSpeed, TUNING.packetBaseSpeed + wave * TUNING.packetSpeedPerWave) * (surge ? 1.22 : 1);
  let weights = { single: 1 };
  if (wave >= 4) weights = { single: 0.78, splitter: 0.22 };
  if (wave >= 7) weights = { single: 0.55, splitter: 0.25, curver: 0.2 };
  if (wave >= 10) weights = { single: 0.42, splitter: 0.24, curver: 0.18, feinter: 0.16 };
  if (surge) weights = { single: 0.55, splitter: 0.25, curver: 0.12, feinter: 0.08 };
  return { count, interval, speed, weights };
}

/** One packet type drawn from the wave's weights, using the world's seeded PRNG. */
export function pickPacketType(world, weights) {
  const roll = world.rng();
  let carried = 0;
  for (const [type, weight] of Object.entries(weights)) {
    carried += weight;
    if (roll <= carried) return type;
  }
  return 'single';
}

/** Queue a whole wave: each packet gets its entry x, its delay and its fall speed. */
export function spawnWave(world, surge) {
  const { count, interval, speed, weights } = waveProfile(world.wave, surge);
  const margin = TUNING.spawnMargin;
  for (let i = 0; i < count; i++) {
    const type = pickPacketType(world, weights);
    const x = margin + world.rng() * (VIEW.width - margin * 2);
    world.spawnQueue.push({ delay: i * interval, type, x, speed: speed * (0.94 + world.rng() * 0.12) });
  }
}

/** Turn one queued entry into a live packet above the playfield. */
export function spawnPacket(world, type, x, speed) {
  const packet = {
    type,
    x,
    y: -24,
    baseX: x,
    vx: 0,
    vy: speed,
    speed,
    t: 0,
    phase: world.rng() * Math.PI * 2,
    sweep: 46 + world.rng() * 40,
    rate: 1.6 + world.rng() * 0.9,
    feinted: false,
    split: false,
    deflected: false,
  };
  world.packets.push(packet);
  return packet;
}

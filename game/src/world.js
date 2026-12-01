// Signal Keeper — the simulation: the deflector, the falling packets, the relay
// ring and the rules that connect them. Nothing here draws; nothing here reads
// the keyboard. updateWorld() is the only entry point, so a screenshot scene can
// fast-forward the real game by calling exactly what the player's frame calls.

import { VIEW, LAYOUT, TUNING, PACKETS, COLORS } from './config.js';
import { spawnWave, spawnPacket } from './spawn.js';

/** Deterministic PRNG (mulberry32): one seed replays one run, to the packet. */
export function createRng(seed) {
  let a = (seed >>> 0) || 0x9e3779b9;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The relay ring: five nodes on one shallow arc across the bottom of the playfield. */
export function nodeLine(count) {
  const nodes = [];
  const half = LAYOUT.nodeArcSpread / 2;
  for (let i = 0; i < count; i++) {
    const angle = (count === 1 ? 0 : -half + (LAYOUT.nodeArcSpread * i) / (count - 1)) * (Math.PI / 180);
    nodes.push({
      x: LAYOUT.nodeArcCenterX + Math.sin(angle) * LAYOUT.nodeArcRadius,
      y: LAYOUT.nodeArcCenterY - Math.cos(angle) * LAYOUT.nodeArcRadius,
      alive: true,
      hit: 0,
    });
  }
  return nodes;
}

export function createWorld(seed = 1) {
  return {
    seed,
    rng: createRng(seed),
    state: 'title',
    time: 0,
    wave: 0,
    score: 0,
    best: 0,
    lives: TUNING.maxLives,
    multiplier: 1,
    streak: 0,
    caught: 0,
    lost: 0,
    nodes: nodeLine(TUNING.maxLives),
    packets: [],
    spawnQueue: [],
    bursts: [],
    floats: [],
    deflector: { x: VIEW.width / 2, y: LAYOUT.deflectorY, vx: 0, width: LAYOUT.deflectorWidth },
    waveTimer: 0,
    surgeWarning: 0,
    shake: 0,
    flash: 0,
    scene: null,
  };
}

/** Begin a run: the ring is whole again, the score is zero, wave 1 is queued. */
export function startRun(world, seed = world.seed) {
  world.seed = seed;
  world.rng = createRng(seed);
  world.state = 'playing';
  world.time = 0;
  world.wave = 0;
  world.score = 0;
  world.lives = TUNING.maxLives;
  world.multiplier = 1;
  world.streak = 0;
  world.caught = 0;
  world.lost = 0;
  world.nodes = nodeLine(TUNING.maxLives);
  world.packets = [];
  world.spawnQueue = [];
  world.bursts = [];
  world.floats = [];
  world.waveTimer = 0;
  world.surgeWarning = 0;
  world.shake = 0;
  world.flash = 0;
  world.deflector.x = VIEW.width / 2;
  world.deflector.vx = 0;
  beginNextWave(world);
}

/** Every 5th wave warns for 1.5 s before it lands; the rest queue immediately. */
export function beginNextWave(world) {
  world.wave += 1;
  world.waveTimer = 0;
  if (world.wave % TUNING.surgeEvery === 0) {
    world.surgeWarning = TUNING.surgeWarning;
    return;
  }
  spawnWave(world, false);
}

/** One simulation step. `input` is {axis} or {aimX}; both are optional. */
export function updateWorld(world, dt, input) {
  if (world.state !== 'playing') return;
  world.time += dt;
  if (world.shake > 0) world.shake = Math.max(0, world.shake - dt * 3.4);
  if (world.flash > 0) world.flash = Math.max(0, world.flash - dt * 2.2);
  updateDeflector(world, dt, input);
  if (world.surgeWarning > 0) {
    world.surgeWarning = Math.max(0, world.surgeWarning - dt);
    if (world.surgeWarning === 0) spawnWave(world, true);
  }
  drainSpawnQueue(world, dt);
  updatePackets(world, dt);
  resolveCollisions(world);
  advanceWaves(world, dt);
  updateEffects(world, dt);
}

/** The deflector is the only thing the player moves, and it moves on one axis. */
export function updateDeflector(world, dt, input) {
  const d = world.deflector;
  let axis = 0;
  if (input && typeof input.axis === 'number') axis = input.axis;
  else if (input && typeof input.aimX === 'number') axis = Math.max(-1, Math.min(1, (input.aimX - d.x) / 70));
  const target = axis * TUNING.deflectorSpeed;
  d.vx += (target - d.vx) * Math.min(1, dt * 16);
  d.x += d.vx * dt;
  const half = d.width / 2;
  if (d.x < half + 34) { d.x = half + 34; d.vx = 0; }
  if (d.x > VIEW.width - half - 34) { d.x = VIEW.width - half - 34; d.vx = 0; }
}

export function drainSpawnQueue(world, dt) {
  if (world.spawnQueue.length === 0) return;
  for (let i = world.spawnQueue.length - 1; i >= 0; i--) {
    const item = world.spawnQueue[i];
    item.delay -= dt;
    if (item.delay <= 0) {
      spawnPacket(world, item.type, item.x, item.speed);
      world.spawnQueue.splice(i, 1);
    }
  }
}

/** Packet motion: each type breaks a different promise, and the colour says which. */
export function updatePackets(world, dt) {
  for (let i = world.packets.length - 1; i >= 0; i--) {
    const p = world.packets[i];
    p.t += dt;
    if (p.deflected) {
      p.y += p.vy * dt;
      p.x += p.vx * dt;
      if (p.y < -40 || p.x < -40 || p.x > VIEW.width + 40) world.packets.splice(i, 1);
      continue;
    }
    p.y += p.vy * dt;
    if (p.type === 'curver') {
      p.x = p.baseX + Math.sin(p.t * p.rate + p.phase) * p.sweep;
    } else if (p.type === 'feinter' && !p.feinted && p.y > LAYOUT.nodeHitY * 0.6) {
      const direction = world.rng() < 0.5 ? -1 : 1;
      p.baseX = Math.max(TUNING.spawnMargin * 0.6, Math.min(VIEW.width - TUNING.spawnMargin * 0.6, p.baseX + direction * (150 + world.rng() * 70)));
      p.x = p.baseX;
      p.feinted = true;
    } else if (p.type === 'splitter' && !p.split && p.y > LAYOUT.nodeHitY * PACKETS.splitter.splitAfter) {
      splitPacket(world, p);
      world.packets.splice(i, 1);
      continue;
    } else {
      p.x += p.vx * dt;
    }
    // A packet that drifts off the sides is dragged back: the ring is the only exit.
    if (p.x < 26) { p.x = 26; p.baseX = 26; }
    if (p.x > VIEW.width - 26) { p.x = VIEW.width - 26; p.baseX = VIEW.width - 26; }
  }
}

/** A splitter that reaches its depth becomes two shards: no score, one multiplier burned. */
export function splitPacket(world, packet) {
  burnMultiplier(world);
  for (const direction of [-1, 1]) {
    const shard = {
      type: 'shard',
      x: packet.x + direction * 12,
      y: packet.y,
      baseX: packet.x + direction * 12,
      // Shards fall straight; they only separate a little, so a deflector placed
      // between them can still catch both. A split is a tax on the multiplier,
      // not an automatic life.
      vx: direction * (18 + world.rng() * 10),
      vy: packet.vy,
      speed: packet.speed,
      t: 0,
      phase: 0,
      sweep: 0,
      rate: 0,
      feinted: true,
      split: true,
      deflected: false,
    };
    world.packets.push(shard);
  }
  addBurst(world, packet.x, packet.y, PACKETS.splitter.color, 10);
  addFloat(world, packet.x, packet.y - 14, 'SPLIT', PACKETS.splitter.color);
}

/** Contact with the deflector: an edge catch is worth double, and it is the safe shot. */
export function resolveCollisions(world) {
  const d = world.deflector;
  const half = d.width / 2;
  for (let i = world.packets.length - 1; i >= 0; i--) {
    const p = world.packets[i];
    if (p.deflected) continue;
    const dx = p.x - d.x;
    if (Math.abs(p.y - d.y) <= 15 && Math.abs(dx) <= half + 6) {
      catchPacket(world, p, dx, half);
      continue;
    }
    if (p.y >= LAYOUT.nodeHitY) {
      damageNode(world, p);
      if (world.state !== 'playing') return; // endRun() just replaced world.packets
      world.packets.splice(i, 1);
    }
  }
}

export function catchPacket(world, packet, offset, half) {
  const edge = Math.abs(offset) > half * TUNING.edgeCatchFraction;
  const base = PACKETS[packet.type].points;
  const gained = Math.round(base * world.multiplier * (edge ? 2 : 1));
  world.score += gained;
  world.caught += 1;
  world.streak += 1;
  world.multiplier = Math.min(TUNING.multiplierMax, 1 + Math.floor(world.streak / TUNING.multiplierStreak));
  packet.deflected = true;
  packet.vy = -packet.speed * 1.35;
  packet.vx = (offset / half) * 300;
  addFloat(world, packet.x, packet.y - 18, `+${gained}${edge ? ' EDGE 2x' : ''}`, edge ? COLORS.edge : PACKETS[packet.type].color);
  addBurst(world, packet.x, packet.y, PACKETS[packet.type].color, edge ? 8 : 5);
}

/** A packet reaches the ring: the nearest node dies with it, and the multiplier resets. */
export function damageNode(world, packet) {
  let target = null;
  let bestDistance = Infinity;
  for (const node of world.nodes) {
    if (!node.alive) continue;
    const distance = Math.abs(node.x - packet.x);
    if (distance < bestDistance) { bestDistance = distance; target = node; }
  }
  world.multiplier = 1;
  world.streak = 0;
  world.lost += 1;
  world.shake = 1;
  world.flash = 1;
  addBurst(world, packet.x, packet.y, COLORS.danger, 18);
  if (target) {
    target.alive = false;
    target.hit = 1;
    addBurst(world, target.x, target.y, COLORS.node, 14);
    relayoutNodes(world);
  }
  world.lives = Math.max(0, world.lives - 1);
  if (world.lives <= 0) endRun(world);
}

/** The ring shrinks inward: the survivors re-centre on the same arc. */
export function relayoutNodes(world) {
  const alive = world.nodes.filter((node) => node.alive);
  const spots = nodeLine(alive.length);
  alive.forEach((node, index) => {
    node.x = spots[index].x;
    node.y = spots[index].y;
  });
}

export function burnMultiplier(world) {
  world.streak = 0;
  world.multiplier = Math.max(1, world.multiplier - 1);
}

export function endRun(world) {
  world.state = 'over';
  world.best = Math.max(world.best, world.score);
  world.packets = [];
  world.spawnQueue = [];
}

/** The wave is over when nothing is queued, nothing is falling and no surge is pending. */
export function advanceWaves(world, dt) {
  if (world.surgeWarning > 0 || world.spawnQueue.length > 0 || world.packets.length > 0) return;
  world.waveTimer += dt;
  if (world.waveTimer >= TUNING.waveGap) beginNextWave(world);
}

export function addBurst(world, x, y, color, count) {
  const parts = [];
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + world.rng() * 0.6;
    const speed = 60 + world.rng() * 210;
    parts.push({ vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed });
  }
  world.bursts.push({ x, y, color, parts, life: 0.55 });
}

export function addFloat(world, x, y, text, color) {
  world.floats.push({ x, y, text, color, life: 1.05 });
}

export function updateEffects(world, dt) {
  for (let i = world.bursts.length - 1; i >= 0; i--) {
    const burst = world.bursts[i];
    burst.life -= dt;
    if (burst.life <= 0) { world.bursts.splice(i, 1); continue; }
    for (const part of burst.parts) {
      part.x = (part.x || 0) + part.vx * dt;
      part.y = (part.y || 0) + part.vy * dt;
      part.vx *= 0.94;
      part.vy *= 0.94;
    }
  }
  for (let i = world.floats.length - 1; i >= 0; i--) {
    const float = world.floats[i];
    float.life -= dt;
    float.y -= dt * 46;
    if (float.life <= 0) world.floats.splice(i, 1);
  }
  for (const node of world.nodes) if (node.hit > 0) node.hit = Math.max(0, node.hit - dt * 1.6);
}

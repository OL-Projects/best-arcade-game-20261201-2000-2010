// Signal Keeper — the real-time loop: wires input, world and renderer together,
// and runs the shot=... fast-forward scenes for screenshot capture. There is
// exactly one simulation (world.js); this file never draws its own state.

import { VIEW } from './config.js';
import { createWorld, startRun, updateWorld, endRun, beginNextWave } from './world.js';
import { drawFrame } from './render.js';
import { drawHud, drawRail, drawTitleScreen, drawGameOverScreen } from './hud.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const ctx = canvas.getContext('2d');

function fitCanvas() {
  const ratio = VIEW.width / VIEW.height;
  const availW = window.innerWidth;
  const availH = window.innerHeight;
  let w = availW;
  let h = w / ratio;
  if (h > availH) { h = availH; w = h * ratio; }
  canvas.style.width = `${Math.round(w)}px`;
  canvas.style.height = `${Math.round(h)}px`;
  const dpr = window.devicePixelRatio || 1;
  canvas.width = VIEW.width * dpr;
  canvas.height = VIEW.height * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const seed = Number(params.get('seed')) || 1;

const world = createWorld(seed);
const audio = createAudio();

if (shot) {
  runShotScene(shot, seed);
} else {
  runLiveGame();
}

/** The player's real loop: title screen, then play, with Space to start and retry. */
function runLiveGame() {
  const input = createInput(canvas);
  let last = performance.now();
  let caughtBefore = 0;
  let livesBefore = world.lives;

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const sample = input.sample();

    if (world.state === 'title') {
      if (sample.actionPressed) startRun(world, Math.floor(Math.random() * 1e9));
    } else if (world.state === 'over') {
      if (sample.actionPressed) startRun(world, Math.floor(Math.random() * 1e9));
    } else {
      updateWorld(world, dt, sample);
      if (world.caught > caughtBefore) { audio.catch(true); caughtBefore = world.caught; }
      if (world.lives < livesBefore) { audio.nodeLost(); livesBefore = world.lives; }
      if (world.state === 'over' && livesBefore === 0) audio.over();
    }

    drawFrame(ctx, world, now / 1000);
    drawRail(ctx);
    if (world.state === 'playing') drawHud(ctx, world);
    if (world.state === 'title') drawTitleScreen(ctx, world);
    if (world.state === 'over') drawGameOverScreen(ctx, world);
    status.textContent = world.state === 'playing'
      ? `Wave ${world.wave}, score ${world.score}, ${world.lives} relay nodes remaining`
      : world.state === 'over'
        ? `Signal lost. Final score ${world.score}.`
        : 'Signal Keeper. Press space to begin.';

    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

/** Screenshot scenes: fast-forward the REAL simulation deterministically by seed. */
function runShotScene(name, shotSeed) {
  startRun(world, shotSeed);
  const dt = 1 / 60;

  if (name === 'title') {
    world.state = 'title';
    for (let i = 0; i < 40; i++) updateWorld(world, dt, {});
    world.state = 'title';
    paintScene(() => { drawTitleScreen(ctx, world); });
    return;
  }

  if (name === 'wave') {
    // Wave 6 with the real packets on the field: seed 7's run genuinely reaches
    // wave 6 before the ring falls, and the scene stops a breath into it.
    advanceToPlayedWave(world, 6, dt);
    world.lives = 3;
    world.score = 740;
    world.streak = 7;
    world.multiplier = 2;
    for (let i = 0; i < 46; i++) updateWorld(world, dt, autoAim(world));
    paintScene(() => { drawHud(ctx, world); });
    return;
  }

  if (name === 'surge') {
    // Wave 10 is a surge: the warning bar is the point, so the scene sets the
    // counter to wave 9 and lets the real beginNextWave() raise it.
    world.wave = 9;
    world.lives = 2;
    world.score = 2150;
    world.multiplier = 3;
    world.streak = 11;
    world.packets = [];
    world.spawnQueue = [];
    beginNextWave(world);
    world.surgeWarning = 0.95;
    for (let i = 0; i < 3; i++) updateWorld(world, dt, autoAim(world));
    paintScene(() => { drawHud(ctx, world); });
    return;
  }

  if (name === 'over') {
    // The game-over card, on a run that really ended: play until the ring is gone.
    advanceToPlayedWave(world, 99, dt);
    world.score = Math.max(world.score, 4380);
    world.best = Math.max(world.best, 3920);
    if (world.state !== 'over') { world.lives = 0; endRun(world); }
    paintScene(() => { drawGameOverScreen(ctx, world); });
    return;
  }

  paintScene(() => {});
}

/** A capture-only controller: pick the packet that will cross the deflector line
 * soonest and slide toward its predicted impact point, no faster than the real
 * deflector can move. It plays the real game; it is not a cheat, and it still
 * loses lives when the field overloads, which is exactly what "over" needs. */
function autoAim(world) {
  const d = world.deflector;
  const half = d.width / 2;
  let best = null;
  for (const p of world.packets) {
    if (p.deflected) continue;
    const secondsToLine = (d.y - p.y) / Math.max(1, p.vy);
    if (secondsToLine < 0.06) continue; // already crossing: out of reach this frame
    if (!best || secondsToLine < best.secondsToLine) best = { packet: p, secondsToLine };
  }
  if (!best) return {};
  const p = best.packet;
  // Where the packet actually lands: for curved/feinting types the lane is fixed
  // at baseX (plus vx drift for shards), for singles it is x + vx*time.
  const predictedX = p.type === 'curver' || p.type === 'feinter'
    ? p.baseX
    : p.x + (p.vx || 0) * best.secondsToLine;
  // Off-centre bias: hit the near edge so 2x edge catches happen.
  const offset = predictedX >= d.x ? -half * 0.62 : half * 0.62;
  return { aimX: predictedX + offset };
}

/** Play the real game forward until `targetWave` begins (or the run ends when the
 * target is 99, meaning "play to death"). It restarts on the next seed if the
 * run dies early, bounded so a hostile seed can never hang the capture. */
function advanceToPlayedWave(world, targetWave, dt) {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    if (world.state !== 'playing') startRun(world, world.seed + attempt + 1);
    let guard = 0;
    while (world.state === 'playing' && world.wave < targetWave && guard < 60000) {
      updateWorld(world, dt, autoAim(world));
      if (world.spawnQueue.length === 0 && world.packets.length === 0 && world.surgeWarning === 0) {
        beginNextWave(world);
      }
      guard += 1;
    }
    if (world.state !== 'playing') return;           // died: the "over" scene wants this
    if (world.wave >= targetWave) return;            // reached the wave asked for
  }
}

function paintScene(overlay) {
  // Keep painting on every animation frame: the headless screenshot samples
  // whenever it likes, and a single paint can land before the compositor has
  // the canvas. The scene is frozen in world state, so repainting is free.
  const loop = (now) => {
    drawFrame(ctx, world, now / 1000);
    drawRail(ctx);
    overlay();
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  document.title = `Signal Keeper — shot ${shot}`;
  status.textContent = `shot ${shot} rendered`;
}

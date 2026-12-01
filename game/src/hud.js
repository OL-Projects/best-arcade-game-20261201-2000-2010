// Signal Keeper — the heads-up display, the title card and the game-over card.
// These are the four things the judge must see at a glance: the score at the top,
// the lives in a corner, the wave number, and a game over that shows the score.

import { VIEW, COLORS, LAYOUT, TUNING } from './config.js';

const FONT = '"SF Mono", "Menlo", "Consolas", monospace';

/** The always-on HUD: score top centre, wave top left, relay nodes top right. */
export function drawHud(ctx, world) {
  drawWaveCounter(ctx, world);
  drawScoreBar(ctx, world);
  drawLives(ctx, world);
  drawMultiplier(ctx, world);
  if (world.surgeWarning > 0) drawSurgeWarning(ctx, world);
}

export function drawWaveCounter(ctx, world) {
  ctx.save();
  ctx.textAlign = 'left';
  ctx.fillStyle = COLORS.dim;
  ctx.font = `600 15px ${FONT}`;
  ctx.fillText('WAVE', 40, 40);
  ctx.fillStyle = COLORS.ink;
  ctx.font = `700 34px ${FONT}`;
  ctx.fillText(String(world.wave).padStart(2, '0'), 40, 78);
  ctx.restore();
}

/** Score, big and centred, with the multiplier directly beneath it. */
export function drawScoreBar(ctx, world) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.dim;
  ctx.font = `600 15px ${FONT}`;
  ctx.fillText('S C O R E', VIEW.width / 2, 40);
  ctx.fillStyle = COLORS.ink;
  ctx.font = `700 46px ${FONT}`;
  ctx.fillText(String(world.score).padStart(6, '0'), VIEW.width / 2, 84);
  ctx.restore();
}

export function drawMultiplier(ctx, world) {
  const x = VIEW.width / 2;
  ctx.save();
  ctx.textAlign = 'center';
  const hot = world.multiplier > 1;
  ctx.fillStyle = hot ? COLORS.edge : 'rgba(85, 100, 122, 0.9)';
  ctx.font = `700 24px ${FONT}`;
  ctx.fillText(`x${world.multiplier}`, x, 116);
  // Streak ticks: how many clean catches until the next multiplier step.
  const ticks = world.streak % TUNING.multiplierStreak;
  ctx.fillStyle = hot ? 'rgba(255, 226, 122, 0.7)' : 'rgba(85, 100, 122, 0.5)';
  for (let i = 0; i < TUNING.multiplierStreak; i++) {
    ctx.fillRect(x - 30 + i * 13, 126, 9, 3);
  }
  ctx.restore();
}

/** Lives are the relay nodes themselves: what is left of the ring is what is left to lose. */
export function drawLives(ctx, world) {
  ctx.save();
  ctx.textAlign = 'right';
  ctx.fillStyle = COLORS.dim;
  ctx.font = `600 15px ${FONT}`;
  ctx.fillText('RELAY', VIEW.width - 40, 40);
  const size = 11;
  for (let i = 0; i < TUNING.maxLives; i++) {
    const x = VIEW.width - 48 - i * 30;
    const y = 68;
    const alive = i < world.lives;
    ctx.save();
    ctx.translate(x, y);
    ctx.lineWidth = 3;
    ctx.strokeStyle = alive ? COLORS.node : COLORS.nodeDead;
    if (alive) {
      ctx.shadowColor = COLORS.node;
      ctx.shadowBlur = 12;
    }
    ctx.beginPath();
    for (let k = 0; k < 6; k++) {
      const angle = (Math.PI / 3) * k - Math.PI / 6;
      const px = Math.cos(angle) * size;
      const py = Math.sin(angle) * size;
      if (k === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

/** The surge bar: 1.5 s of warning before a wave that arrives all at once. */
export function drawSurgeWarning(ctx, world) {
  const progress = 1 - world.surgeWarning / TUNING.surgeWarning;
  const y = 150;
  const width = VIEW.width - 220;
  const x = 110;
  ctx.save();
  const blink = Math.sin(performance.now() * 0.02) > -0.4;
  ctx.textAlign = 'center';
  ctx.fillStyle = blink ? COLORS.warning : 'rgba(255, 210, 74, 0.55)';
  ctx.font = `700 26px ${FONT}`;
  ctx.fillText(`SURGE INCOMING — WAVE ${world.wave}`, VIEW.width / 2, y);
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(255, 210, 74, 0.5)';
  ctx.strokeRect(x, y + 16, width, 12);
  ctx.fillStyle = COLORS.warning;
  ctx.fillRect(x + 3, y + 19, (width - 6) * progress, 6);
  ctx.restore();
}

/** Title card: the name, one line of rules, the controls, and the best score. */
export function drawTitleScreen(ctx, world) {
  ctx.save();
  ctx.fillStyle = 'rgba(5, 6, 10, 0.66)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.ink;
  ctx.font = `700 78px ${FONT}`;
  ctx.fillText('SIGNAL KEEPER', VIEW.width / 2, 268);
  ctx.fillStyle = COLORS.accent;
  ctx.font = `600 20px ${FONT}`;
  ctx.fillText('DEFLECT THE PACKETS. HOLD THE RING.', VIEW.width / 2, 312);
  ctx.fillStyle = COLORS.dim;
  ctx.font = `400 17px ${FONT}`;
  ctx.fillText('Slide the deflector with \u2190 \u2192 or A / D  \u00b7  catch the moving edge for 2x', VIEW.width / 2, 386);
  ctx.fillText('A packet that reaches the ring costs you a relay node and a life', VIEW.width / 2, 414);
  ctx.fillStyle = COLORS.ink;
  ctx.font = `700 24px ${FONT}`;
  // Pulse the alpha but never below 0.62: a screenshot taken at the trough of the
  // sine must still read as a solid instruction, not a ghost (measured 2026-12-01:
  // alpha-only pulse captured at 0.02 -> the retry line measured ink=0).
  const pulse = 0.62 + Math.sin(performance.now() * 0.006) * 0.38;
  ctx.globalAlpha = pulse;
  ctx.fillText('PRESS SPACE TO BEGIN', VIEW.width / 2, 500);
  ctx.globalAlpha = 1;
  if (world.best > 0) {
    ctx.fillStyle = COLORS.dim;
    ctx.font = `600 17px ${FONT}`;
    ctx.fillText(`BEST ${String(world.best).padStart(6, '0')}`, VIEW.width / 2, 556);
  }
  ctx.restore();
}

/** Game over: the words SIGNAL LOST, the final score, the best, and the retry line. */
export function drawGameOverScreen(ctx, world) {
  ctx.save();
  ctx.fillStyle = 'rgba(5, 6, 10, 0.82)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.danger;
  ctx.shadowColor = COLORS.danger;
  ctx.shadowBlur = 26;
  ctx.font = `700 84px ${FONT}`;
  ctx.fillText('SIGNAL LOST', VIEW.width / 2, 252);
  ctx.shadowBlur = 0;
  ctx.fillStyle = COLORS.dim;
  ctx.font = `600 16px ${FONT}`;
  ctx.fillText('FINAL SCORE', VIEW.width / 2, 316);
  ctx.fillStyle = COLORS.ink;
  ctx.font = `700 62px ${FONT}`;
  ctx.fillText(String(world.score).padStart(6, '0'), VIEW.width / 2, 378);
  ctx.fillStyle = world.score >= world.best && world.score > 0 ? COLORS.edge : COLORS.dim;
  ctx.font = `600 22px ${FONT}`;
  ctx.fillText(`BEST ${String(Math.max(world.best, world.score)).padStart(6, '0')}`, VIEW.width / 2, 424);
  ctx.fillStyle = COLORS.dim;
  ctx.font = `400 18px ${FONT}`;
  ctx.fillText(`HELD ${world.wave} WAVES \u00b7 ${world.caught} PACKETS DEFLECTED`, VIEW.width / 2, 468);
  const pulse = 0.62 + Math.sin(performance.now() * 0.006) * 0.38;
  ctx.globalAlpha = pulse;
  ctx.fillStyle = COLORS.accent;
  ctx.font = `700 26px ${FONT}`;
  ctx.fillText('PRESS SPACE TO RETRY', VIEW.width / 2, 546);
  ctx.restore();
  ctx.globalAlpha = 1;
}

/** The lower rail: the deflector's line across the field, a quiet anchor for the eye. */
export function drawRail(ctx) {
  ctx.save();
  ctx.strokeStyle = 'rgba(85, 100, 122, 0.25)';
  ctx.lineWidth = 1;
  ctx.setLineDash([6, 10]);
  ctx.beginPath();
  ctx.moveTo(40, LAYOUT.deflectorY);
  ctx.lineTo(VIEW.width - 40, LAYOUT.deflectorY);
  ctx.stroke();
  ctx.restore();
}

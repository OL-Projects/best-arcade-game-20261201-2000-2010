// Signal Keeper — everything that draws. The renderer reads world state and never
// changes it, so the same frame can be painted from a live run or from a
// fast-forwarded one; the screenshot scenes depend on that.

import { VIEW, LAYOUT, COLORS, PACKETS } from './config.js';

export function drawFrame(ctx, world, time) {
  ctx.save();
  if (world.shake > 0) {
    const amount = world.shake * 9;
    ctx.translate((Math.random() - 0.5) * amount, (Math.random() - 0.5) * amount);
  }
  drawBackdrop(ctx, time);
  drawGrid(ctx);
  drawRing(ctx, world);
  drawPackets(ctx, world, time);
  drawDeflector(ctx, world);
  drawBursts(ctx, world);
  drawFloats(ctx, world);
  drawScanlineSweep(ctx, time);
  if (world.flash > 0) {
    ctx.fillStyle = `rgba(255, 79, 109, ${world.flash * 0.16})`;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  }
  ctx.restore();
}

/** Near-black ground with a faint radial lift behind the ring. */
export function drawBackdrop(ctx, time) {
  ctx.fillStyle = COLORS.void;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const glow = ctx.createRadialGradient(VIEW.width / 2, 620, 40, VIEW.width / 2, 620, 620);
  glow.addColorStop(0, 'rgba(56, 225, 255, 0.085)');
  glow.addColorStop(1, 'rgba(56, 225, 255, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
}

/** A slow vertical drift keeps the empty field from reading as a dead one. */
export function drawGrid(ctx) {
  ctx.lineWidth = 1;
  ctx.strokeStyle = COLORS.grid;
  const step = 64;
  const offset = (performance.now() * 0.012) % step;
  ctx.beginPath();
  for (let x = 0; x <= VIEW.width; x += step) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, VIEW.height);
  }
  for (let y = -step; y <= VIEW.height; y += step) {
    ctx.moveTo(0, y + offset);
    ctx.lineTo(VIEW.width, y + offset);
  }
  ctx.stroke();
}

/** Packets: chunky 3px outlines, one accent colour and one silhouette per type. */
export function drawPackets(ctx, world, time) {
  for (const packet of world.packets) {
    const style = PACKETS[packet.type] || PACKETS.single;
    ctx.save();
    ctx.translate(packet.x, packet.y);
    ctx.lineWidth = 3;
    ctx.strokeStyle = style.color;
    ctx.fillStyle = 'rgba(5, 6, 10, 0.85)';
    ctx.shadowColor = style.color;
    ctx.shadowBlur = packet.deflected ? 22 : 12;
    const radius = style.radius;
    ctx.beginPath();
    if (packet.type === 'splitter') drawDiamond(ctx, radius);
    else if (packet.type === 'curver') drawHexagon(ctx, radius);
    else if (packet.type === 'feinter') drawTriangle(ctx, radius);
    else if (packet.type === 'shard') drawSquare(ctx, radius * 0.8);
    else drawCircle(ctx, radius);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;
    // The core shows which side of the packet is about to matter.
    ctx.beginPath();
    if (packet.type === 'splitter') {
      ctx.moveTo(0, -radius * 0.7);
      ctx.lineTo(0, radius * 0.7);
    } else if (packet.type === 'feinter') {
      ctx.moveTo(-radius * 0.4, -radius * 0.2);
      ctx.lineTo(radius * 0.4, -radius * 0.2);
    } else {
      ctx.arc(0, 0, radius * 0.28, 0, Math.PI * 2);
    }
    ctx.stroke();
    ctx.restore();
  }
}

export function drawCircle(ctx, radius) {
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
}

export function drawSquare(ctx, radius) {
  ctx.rect(-radius, -radius, radius * 2, radius * 2);
}

export function drawDiamond(ctx, radius) {
  ctx.moveTo(0, -radius);
  ctx.lineTo(radius, 0);
  ctx.lineTo(0, radius);
  ctx.lineTo(-radius, 0);
}

export function drawHexagon(ctx, radius) {
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 3) * i - Math.PI / 6;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
}

export function drawTriangle(ctx, radius) {
  ctx.moveTo(0, -radius);
  ctx.lineTo(radius, radius * 0.8);
  ctx.lineTo(-radius, radius * 0.8);
}

/** The relay ring: live nodes pulse, dead ones stay as a socket. */
export function drawRing(ctx, world) {
  ctx.save();
  ctx.lineWidth = 3;
  for (const node of world.nodes) {
    ctx.save();
    ctx.translate(node.x, node.y);
    if (node.alive) {
      const pulse = 1 + Math.sin(performance.now() * 0.004 + node.x * 0.01) * 0.06;
      ctx.strokeStyle = node.hit > 0 ? COLORS.danger : COLORS.node;
      ctx.shadowColor = COLORS.node;
      ctx.shadowBlur = 16;
      ctx.beginPath();
      drawHexagon(ctx, LAYOUT.nodeSize * pulse);
      ctx.stroke();
      ctx.beginPath();
      drawHexagon(ctx, LAYOUT.nodeSize * 0.42);
      ctx.fillStyle = COLORS.node;
      ctx.fill();
    } else {
      ctx.strokeStyle = COLORS.nodeDead;
      ctx.beginPath();
      drawHexagon(ctx, LAYOUT.nodeSize * 0.8);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-6, -6);
      ctx.lineTo(6, 6);
      ctx.moveTo(6, -6);
      ctx.lineTo(-6, 6);
      ctx.stroke();
    }
    ctx.restore();
  }
  // The arc the ring rides on, so the geometry reads as one structure.
  ctx.strokeStyle = 'rgba(126, 240, 200, 0.16)';
  ctx.beginPath();
  const half = LAYOUT.nodeArcSpread / 2;
  for (let i = 0; i <= 40; i++) {
    const angle = (-half + (LAYOUT.nodeArcSpread * i) / 40) * (Math.PI / 180);
    const x = LAYOUT.nodeArcCenterX + Math.sin(angle) * LAYOUT.nodeArcRadius;
    const y = LAYOUT.nodeArcCenterY - Math.cos(angle) * LAYOUT.nodeArcRadius;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.restore();
}

/** The deflector: a single bar, with its two catch edges lit while it is moving. */
export function drawDeflector(ctx, world) {
  const d = world.deflector;
  const half = d.width / 2;
  ctx.save();
  ctx.translate(d.x, d.y);
  ctx.lineWidth = 3;
  ctx.strokeStyle = COLORS.ink;
  ctx.shadowColor = COLORS.accent;
  ctx.shadowBlur = 18;
  ctx.beginPath();
  ctx.moveTo(-half, -LAYOUT.deflectorHeight / 2);
  ctx.lineTo(half, -LAYOUT.deflectorHeight / 2);
  ctx.stroke();
  ctx.shadowBlur = 0;
  const moving = Math.abs(d.vx) > 40;
  ctx.strokeStyle = moving ? COLORS.edge : 'rgba(233, 244, 255, 0.42)';
  ctx.beginPath();
  ctx.moveTo(-half, LAYOUT.deflectorHeight / 2);
  ctx.lineTo(half, LAYOUT.deflectorHeight / 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-half, -10);
  ctx.lineTo(-half, 10);
  ctx.moveTo(half, -10);
  ctx.lineTo(half, 10);
  ctx.stroke();
  ctx.restore();
}

export function drawBursts(ctx, world) {
  for (const burst of world.bursts) {
    const alpha = Math.max(0, burst.life / 0.55);
    ctx.strokeStyle = burst.color;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (const part of burst.parts) {
      const x = burst.x + (part.x || 0);
      const y = burst.y + (part.y || 0);
      ctx.moveTo(x, y);
      ctx.lineTo(x + part.vx * 0.012, y + part.vy * 0.012);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

export function drawFloats(ctx, world) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = '600 20px "SF Mono", "Menlo", monospace';
  for (const float of world.floats) {
    ctx.globalAlpha = Math.max(0, Math.min(1, float.life));
    ctx.fillStyle = float.color;
    ctx.fillText(float.text, float.x, float.y);
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}

/** The scanline sweep: one soft band travelling down, plus fixed thin scanlines. */
export function drawScanlineSweep(ctx, time) {
  const band = ((time * 90) % (VIEW.height + 220)) - 110;
  const gradient = ctx.createLinearGradient(0, band - 90, 0, band + 90);
  gradient.addColorStop(0, 'rgba(120, 220, 255, 0)');
  gradient.addColorStop(0.5, 'rgba(120, 220, 255, 0.075)');
  gradient.addColorStop(1, 'rgba(120, 220, 255, 0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, band - 90, VIEW.width, 180);
  ctx.fillStyle = COLORS.scanline;
  for (let y = 0; y < VIEW.height; y += 4) ctx.fillRect(0, y, VIEW.width, 1);
}

// Signal Keeper — tuning constants, palette and packet definitions.
// Every number the simulation and the renderer must agree on lives here, so a
// balance change is a one-line edit and no two files drift apart.

export const VIEW = { width: 1280, height: 720 };

export const COLORS = {
  void: '#05060a',
  grid: '#0e131c',
  ink: '#e9f4ff',
  dim: '#55647a',
  accent: '#38e1ff',
  warning: '#ffd24a',
  danger: '#ff4f6d',
  node: '#7ef0c8',
  nodeDead: '#18202b',
  edge: '#ffe27a',
  scanline: 'rgba(120, 220, 255, 0.030)',
};

// One accent colour per packet type: in this game colour is the only legend the
// player needs, because it tells them what the packet will do next.
export const PACKETS = {
  single: { color: '#38e1ff', radius: 9, points: 10, splitAfter: 0 },
  splitter: { color: '#ffb347', radius: 12, points: 15, splitAfter: 0.55 },
  curver: { color: '#ff4fa3', radius: 10, points: 20, splitAfter: 0 },
  feinter: { color: '#b6ff3b', radius: 10, points: 25, splitAfter: 0 },
  shard: { color: '#ff7a59', radius: 8, points: 10, splitAfter: 0 },
};

export const LAYOUT = {
  deflectorY: 520,
  deflectorWidth: 152,
  deflectorHeight: 10,
  nodeHitY: 566,
  nodeArcCenterX: VIEW.width / 2,
  nodeArcCenterY: 990,
  nodeArcRadius: 425,
  nodeArcSpread: 70,
  nodeSize: 15,
};

export const TUNING = {
  deflectorSpeed: 960,
  packetBaseSpeed: 230,
  packetSpeedPerWave: 13,
  packetMaxSpeed: 520,
  waveGap: 0.65,
  surgeWarning: 1.5,
  surgeEvery: 5,
  multiplierStreak: 5,
  multiplierMax: 8,
  edgeCatchFraction: 0.76,
  maxLives: 5,
  spawnMargin: 170,
};

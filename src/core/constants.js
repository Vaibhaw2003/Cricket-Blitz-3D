/**
 * Cricket Blitz 3D — Shared constants, field dimensions, and tuning values.
 * Coordinate system (right-handed, meters):
 *   Y = up (0.0 is outfield grass surface)
 *   Z = pitch axis (+Z is striker/batting end, -Z is bowler end)
 *   X = cross-pitch axis (for right-handed batsman facing -Z: +X is off-side, -X is leg-side)
 */

export const GAME_STATES = Object.freeze({
  LOADING: 'LOADING',
  MENU: 'MENU',
  READY: 'READY',
  BOWLING: 'BOWLING',
  BALL_IN_FLIGHT: 'BALL_IN_FLIGHT',
  SHOT_RESULT: 'SHOT_RESULT',
  INNINGS_OVER: 'INNINGS_OVER',
  PAUSED: 'PAUSED',
  ERROR: 'ERROR',
});

export const GAME_MODES = Object.freeze({
  super: {
    id: 'super',
    label: 'One-Over Match',
    overs: 1,
    wickets: 3,
    target: 16,
    description: '1 over · 6 legal balls · 3 wkts',
  },
  blitz: {
    id: 'blitz',
    label: 'Quick Blitz',
    overs: 2,
    wickets: 5,
    target: 32,
    description: '2 overs · 5 wickets',
  },
  powerplay: {
    id: 'powerplay',
    label: 'Powerplay',
    overs: 5,
    wickets: 10,
    target: 72,
    description: '5 overs · 10 wickets',
  },
});

export const EXTRA_TYPES = Object.freeze({
  NONE: 'none',
  WIDE: 'wide',
  NO_BALL: 'no_ball',
});

export const PITCH = Object.freeze({
  LENGTH: 20.12,            // Stump-to-stump 22 yards
  WIDTH: 3.05,              // 10 feet wide
  SURFACE_Y: 0.015,         // Slight proud offset above grass to prevent Z-fighting
  STRIKER_Z: 10.06,         // Striker stumps Z
  BOWLER_Z: -10.06,         // Bowler stumps Z
  CREASE_OFFSET: 1.22,      // Popping crease 4ft in front of stumps
  STRIKER_CREASE_Z: 8.84,
  BOWLER_CREASE_Z: -8.84,
  STUMP_HEIGHT: 0.711,
  STUMP_RADIUS: 0.022,
  STUMP_SPACING: 0.114,
  BAIL_LENGTH: 0.11,
  OUTFIELD_RADIUS: 64,      // Boundary rope radius
  INNER_CIRCLE_RADIUS: 27.4,// 30-yard fielding circle
  STADIUM_RADIUS: 78,
  WORLD_RADIUS: 190,
});

export const BALL = Object.freeze({
  RADIUS: 0.075,            // Slightly enlarged for clear 3D sightline readability
  GRAVITY: -9.81,
  FIXED_DT: 1 / 120,        // 120 Hz controlled physics step for cross-device consistency
  MAX_FRAME_DT: 0.05,       // Clamp extreme frame spikes
  MAX_SUB_STEPS: 8,         // Guard against spiral of death on slow devices
  MIN_BOWL_KMH: 80,
  MAX_BOWL_KMH: 145,
  SPEED_SCALE: 0.70,        // Converts real km/h into crisp playable browser flight speed
  PITCH_RESTITUTION: 0.56,
  GRASS_RESTITUTION: 0.42,
  GRASS_FRICTION: 0.88,
  PITCH_FRICTION: 0.94,
  AIR_DRAG: 0.016,
  MAX_FLIGHT_TIME: 5.5,
  STUMP_HALF_WIDTH: 0.114 + 0.022 + 0.03,
});

export const CAMERA_PRESETS = Object.freeze({
  broadcast: {
    id: 'broadcast',
    label: 'Broadcast',
    position: { x: 0.42, y: 2.32, z: 14.6 },
    target: { x: -0.05, y: 1.05, z: -4.2 },
    fov: 48,
  },
  hero: {
    id: 'hero',
    label: 'Helmet Cam',
    position: { x: 0.16, y: 1.76, z: 12.2 },
    target: { x: 0.0, y: 0.96, z: -7.5 },
    fov: 54,
  },
  side: {
    id: 'side',
    label: 'Pavilion',
    position: { x: 14.5, y: 5.2, z: 8.5 },
    target: { x: 0.0, y: 1.1, z: 1.5 },
    fov: 46,
  },
});

export const SHOT_DIRECTIONS = Object.freeze({
  LEFT: 'left',       // Leg-side / On-side for right-hander (-X)
  STRAIGHT: 'straight',
  RIGHT: 'right',     // Off-side for right-hander (+X)
});

export const SHOT_TYPES = Object.freeze({
  STRAIGHT_DRIVE: 'straightDrive',
  COVER_DRIVE: 'coverDrive',
  PULL: 'pull',
  HOOK: 'hook',
  CUT: 'cut',
  LOFTED: 'lofted',
});

export const QUALITY_PRESETS = Object.freeze({
  auto: { id: 'auto', label: 'Auto' },
  low: {
    id: 'low',
    label: 'Low',
    maxDpr: 1.0,
    shadows: false,
    shadowSize: 512,
    shadowType: 'basic',
    crowdRatio: 0.45,
    crowdFlashes: false,
    particleScale: 0.45,
    envIntensity: 0.45,
  },
  medium: {
    id: 'medium',
    label: 'Medium',
    maxDpr: 1.35,
    shadows: true,
    shadowSize: 1024,
    shadowType: 'pcf',
    crowdRatio: 0.72,
    crowdFlashes: true,
    particleScale: 0.72,
    envIntensity: 0.58,
  },
  high: {
    id: 'high',
    label: 'High',
    maxDpr: 2.0,
    shadows: true,
    shadowSize: 2048,
    shadowType: 'pcfSoft',
    crowdRatio: 1.0,
    crowdFlashes: true,
    particleScale: 1.0,
    envIntensity: 0.65,
  },
});

export const FIELDER_POSITIONS = Object.freeze([
  // Wicket keeper
  { role: 'keeper', x: 0.2, z: 13.4, ring: 'keeper' },
  // Inner ring fielders
  { role: 'slip', x: 3.8, z: 12.8, ring: 'inner' },
  { role: 'point', x: 15.5, z: 8.5, ring: 'inner' },
  { role: 'cover', x: 19.5, z: -2.0, ring: 'inner' },
  { role: 'midOff', x: 11.5, z: -17.5, ring: 'inner' },
  { role: 'midOn', x: -11.5, z: -17.5, ring: 'inner' },
  { role: 'midWicket', x: -20.0, z: -2.0, ring: 'inner' },
  // Outfield boundary riders
  { role: 'longOff', x: 24.0, z: -42.0, ring: 'deep' },
  { role: 'deepMidWicket', x: -34.0, z: -24.0, ring: 'deep' },
  { role: 'fineLeg', x: -26.0, z: 26.0, ring: 'deep' },
]);

export const STORAGE_KEYS = Object.freeze({
  STATS: 'cricket_blitz_3d_stats_v1',
  PREFS: 'cricket_blitz_3d_prefs_v1',
});

export const PALETTE = Object.freeze({
  SKY_TOP: 0x040914,
  SKY_MID: 0x0b1c38,
  SKY_HORIZON: 0x1b3457,
  FOG: 0x12243f,
  GRASS_DARK: '#1f6127',
  GRASS_LIGHT: '#2b7a32',
  PITCH_CLAY: '#d9be8e',
  PITCH_WEAR: '#bfa06e',
  FLOOD_KEY: 0xfff5e4,
  FLOOD_FILL: 0xcbe2ff,
  HEMI_SKY: 0x4b74b0,
  HEMI_GROUND: 0x1d4020,
  BALL_RED: 0x9e1b24,
  GOLD: 0xf59e0b,
  NAVY: 0x0b1624,
  BLUE_TEAM: 0x1756b8,
  FIELD_TEAM: 0xd9480f,
});

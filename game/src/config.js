// Every tuning number and colour for Gobble Dash in one place. The playfield is a
// fixed 1280x720 logical area; the renderer scales it to the window, so no rule below
// depends on the screen size. The turkey sprints right across a scrolling farm toward
// the forest gate 1000 m away while the farmer chases from the left edge.

export const FIELD = { width: 1280, height: 720, groundY: 612 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Metres of farm to freedom: reaching the forest gate wins the run. */
export const GOAL_METRES = 1000;
/** World pixels per metre of distance. */
export const PX_PER_METRE = 6;

export const TURKEY = {
  x: 300,
  width: 84,
  height: 64,
  /** Seconds of grace after a hit. */
  invulnerable: 1.6,
  jumpVelocity: -880,
  doubleJumpVelocity: -760,
  gravity: 2600,
  slideTime: 0.55,
};

/** The farmer's gap: metres behind the turkey. A hit or a stumble closes it; at 0 he grabs the turkey. */
export const FARMER = {
  startGap: 26,
  /** Gap recovered per second while the turkey runs clean. */
  recoverPerSecond: 1.4,
  /** Gap lost on a hit. */
  hitLoss: 7,
  /** Gap lost when the turkey trips on a fence or bale without jumping. */
  stumbleLoss: 5,
  width: 92,
  height: 128,
};

export const LIVES = 3;

/** Speed in px/s at the start of a run, and how much faster it gets per 100 m. */
export const SPEED = { base: 340, per100m: 26, max: 640 };

export const HAZARD = {
  /** Fence and hay bale: jump them (or slide under nothing — jump only). */
  fenceWidth: 26,
  fenceHeight: 74,
  baleWidth: 64,
  baleHeight: 58,
  /** The oven: a glowing ground hazard with fire; jump clean over it. */
  ovenWidth: 96,
  ovenHeight: 66,
  /** The carving knife: swoops down from the sky or arcs across at head height; slide under a low one, jump a ground one. */
  knifeWidth: 54,
  knifeHeight: 20,
  spawnInterval: 0.95,
  minInterval: 0.42,
  /** Density grows: one extra hazard pattern every this many metres. */
  densityStepMetres: 120,
};

export const PICKUP = {
  cornSize: 26,
  cornPoints: 10,
  featherSize: 34,
  featherPoints: 50,
  /** Seconds of shield a golden feather grants (hazards bounce off). */
  shieldSeconds: 4,
  interval: 1.15,
};

/** Score for each metre run, and the bonus for escaping. */
export const SCORE = { perMetre: 2, escapeBonus: 500 };

/** Palette: golden afternoon (0 m) -> orange sunset (500 m) -> purple dusk (1000 m). */
export const PALETTE = {
  backdrop: '#241a12',
  skyStops: [
    ['#ffd98a', '#ffb347', '#f78d3f'], // afternoon gold
    ['#ffb347', '#ff7e3f', '#e85d75'], // sunset orange
    ['#7e6bb8', '#5b4a8a', '#2e2450'], // purple dusk
  ],
  sun: '#fff3c4',
  sunDusk: '#ff9e7a',
  ground: '#8a6a3b',
  groundDusk: '#4a3550',
  grass: '#7fae4a',
  grassDusk: '#3f5a52',
  barn: '#a03d2d',
  barnDusk: '#5e2a33',
  fence: '#6b4a26',
  tree: '#3f7a34',
  treeDusk: '#2c3a5e',
  turkeyBody: '#8a5230',
  turkeyTail: ['#a0522d', '#d2691e', '#e8a33c', '#7a3b1e'],
  turkeyHead: '#dfe6f2',
  turkeyWattle: '#e5534b',
  farmerOveralls: '#3a5a8a',
  farmerShirt: '#c94f3d',
  farmerSkin: '#e8b98a',
  farmerHat: '#d9b36a',
  oven: '#3c3f45',
  ovenGlow: '#ff8c2e',
  flame: ['#ffd23f', '#ff8c2e', '#ff5a1f'],
  knifeBlade: '#d7dce4',
  knifeHandle: '#7a4a26',
  corn: '#f2c94c',
  feather: '#ffd94d',
  panel: '#241a12',
  panelEdge: '#f2c94c',
  text: '#fff6e0',
  muted: '#e8cfa0',
  danger: '#ff5a3c',
  good: '#7ee081',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'gobble-dash.best';

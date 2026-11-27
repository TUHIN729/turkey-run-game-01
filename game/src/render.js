// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the
// backdrop colour. Everything is canvas shapes: a side-view farm at dusk (parallax sky,
// sun, clouds, barn, fences, trees), the turkey, the chasing farmer, the oven, the
// carving knives, corn and golden feathers, plus the HUD and the panels. The palette
// shifts from golden afternoon to purple dusk as the run nears the forest gate.

import { FARMER, FIELD, FONT, GOAL_METRES, LIVES, PALETTE, PX_PER_METRE, TURKEY } from './config.js';
import { KIND_BALE, KIND_CORN, KIND_FEATHER, KIND_FENCE, KIND_KNIFE, KIND_OVEN } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PANEL = { width: 640, top: 120, line: 32, bottom: 84 };
const LIFE_SIZE = 22;
const LIFE_GAP = 8;

function hexToRgb(hex) {
  return [Number.parseInt(hex.slice(1, 3), 16), Number.parseInt(hex.slice(3, 5), 16), Number.parseInt(hex.slice(5, 7), 16)];
}

function mix(a, b, t) {
  const ra = hexToRgb(a);
  const rb = hexToRgb(b);
  return `rgb(${Math.round(ra[0] + (rb[0] - ra[0]) * t)},${Math.round(ra[1] + (rb[1] - ra[1]) * t)},${Math.round(ra[2] + (rb[2] - ra[2]) * t)})`;
}

/** The sky's three colours at this point in the run: 0 = golden afternoon, 1 = purple dusk. */
function skyAt(progress) {
  const stops = PALETTE.skyStops;
  const segment = Math.min(1, progress * 2);
  const from = stops[0];
  const to = progress < 0.5 ? stops[1] : stops[2];
  const t = progress < 0.5 ? segment : segment - 1;
  return [mix(from[0], to[0], t), mix(from[1], to[1], t), mix(from[2], to[2], t)];
}

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const scoreLabel = cachedLabel('SCORE ');
  const distanceLabel = cachedLabel('');
  const bestLabel = cachedLabel('BEST ');
  const finalLabel = cachedLabel('SCORE ');
  const fonts = new Map();

  /** The clickable buttons of the last drawn screen, in logical (1280x720) coords. */
  let buttons = [];

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  function toLogical(px, py) {
    return { x: (px - view.x) / view.scale, y: (py - view.y) / view.scale };
  }

  function text(value, x, y, size, color, align, weight) {
    const key = `${size}:${weight || ''}`;
    if (!fonts.has(key)) fonts.set(key, `${weight || ''} ${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function drawSun(progress, scrollPx) {
    const sunX = FIELD.width - 220 - (scrollPx * 0.02) % 200;
    const sunY = 120 + progress * 90;
    const color = mix(PALETTE.sun, PALETTE.sunDusk, progress);
    const glow = context.createRadialGradient(sunX, sunY, 10, sunX, sunY, 110);
    glow.addColorStop(0, color);
    glow.addColorStop(1, 'rgba(255, 200, 90, 0)');
    context.fillStyle = glow;
    context.fillRect(sunX - 110, sunY - 110, 220, 220);
    context.fillStyle = color;
    context.beginPath();
    context.arc(sunX, sunY, 44, 0, Math.PI * 2);
    context.fill();
  }

  function drawClouds(scrollPx, progress) {
    context.fillStyle = `rgba(255, 244, 214, ${0.85 - progress * 0.45})`;
    const clouds = [
      { x: 180, y: 90, s: 1 },
      { x: 620, y: 60, s: 0.7 },
      { x: 980, y: 130, s: 1.2 },
      { x: 1300, y: 70, s: 0.8 },
    ];
    for (const cloud of clouds) {
      const x = ((cloud.x - scrollPx * 0.08) % 1500 + 1500) % 1500 - 110;
      context.beginPath();
      context.ellipse(x, cloud.y, 70 * cloud.s, 20 * cloud.s, 0, 0, Math.PI * 2);
      context.ellipse(x + 40 * cloud.s, cloud.y + 8, 50 * cloud.s, 16 * cloud.s, 0, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawBarn(scrollPx, progress) {
    const x = ((420 - scrollPx * 0.25) % 2200 + 2200) % 2200 - 400;
    const color = mix(PALETTE.barn, PALETTE.barnDusk, progress);
    context.fillStyle = color;
    context.fillRect(x, FIELD.groundY - 150, 190, 150);
    context.fillStyle = mix('#7a2d20', '#47202a', progress);
    context.beginPath();
    context.moveTo(x - 12, FIELD.groundY - 150);
    context.lineTo(x + 95, FIELD.groundY - 215);
    context.lineTo(x + 202, FIELD.groundY - 150);
    context.closePath();
    context.fill();
    context.fillStyle = '#fff6e0';
    context.fillRect(x + 70, FIELD.groundY - 90, 50, 90);
    context.fillStyle = '#3a2418';
    context.fillRect(x + 74, FIELD.groundY - 86, 42, 40);
  }

  function drawTrees(scrollPx, progress) {
    const color = mix(PALETTE.tree, PALETTE.treeDusk, progress);
    for (let index = 0; index < 6; index += 1) {
      const base = index * 260 + 90;
      const x = ((base - scrollPx * 0.45) % 1560 + 1560) % 1560 - 140;
      const h = 90 + (index % 3) * 26;
      context.fillStyle = '#5a3d22';
      context.fillRect(x - 6, FIELD.groundY - h * 0.45, 12, h * 0.45);
      context.fillStyle = color;
      context.beginPath();
      context.arc(x, FIELD.groundY - h * 0.6, 52, 0, Math.PI * 2);
      context.arc(x - 34, FIELD.groundY - h * 0.42, 34, 0, Math.PI * 2);
      context.arc(x + 34, FIELD.groundY - h * 0.42, 34, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawFenceLine(scrollPx) {
    context.fillStyle = PALETTE.fence;
    for (let x = -((scrollPx * 0.9) % 90); x < FIELD.width + 90; x += 90) {
      context.fillRect(x, FIELD.groundY - 52, 10, 52);
      context.fillRect(x - 40, FIELD.groundY - 46, 90, 7);
      context.fillRect(x - 40, FIELD.groundY - 28, 90, 7);
    }
  }

  /** The forest gate at the end of the farm: two tall pines and a "FREEDOM" arch. */
  function drawForestGate(state) {
    const remaining = GOAL_METRES - state.distance;
    if (remaining > 140) return;
    const gateX = TURKEY.x + remaining * PX_PER_METRE;
    context.fillStyle = mix(PALETTE.tree, PALETTE.treeDusk, 1);
    for (const side of [-1, 1]) {
      const x = gateX + side * 130;
      context.beginPath();
      context.moveTo(x, FIELD.groundY - 260);
      context.lineTo(x - 55, FIELD.groundY - 140);
      context.lineTo(x + 55, FIELD.groundY - 140);
      context.closePath();
      context.fill();
      context.beginPath();
      context.moveTo(x, FIELD.groundY - 210);
      context.lineTo(x - 45, FIELD.groundY - 110);
      context.lineTo(x + 45, FIELD.groundY - 110);
      context.closePath();
      context.fill();
    }
    context.fillStyle = PALETTE.panelEdge;
    context.fillRect(gateX - 130, FIELD.groundY - 268, 260, 26);
    text('FREEDOM', gateX, FIELD.groundY - 246, 20, PALETTE.panel, 'center', '700');
  }

  /** The turkey, side view, running right: fanned tail, plump body, head and wattle, legs mid-stride. */
  function drawTurkey(turkey, state) {
    const cx = turkey.x + turkey.width / 2;
    const base = turkey.y + turkey.height;
    const phase = turkey.runPhase;
    const onGround = turkey.y >= FIELD.groundY - turkey.height;
    const sliding = turkey.sliding;
    const blink = turkey.invulnerable > 0 && Math.floor(turkey.invulnerable * 10) % 2 === 0;
    context.save();
    // Blink while invulnerable after a hit: faint, never gone — the turkey must
    // stay readable in a screenshot taken at any moment.
    if (blink) context.globalAlpha = 0.35;
    if (turkey.shield > 0) {
      context.strokeStyle = 'rgba(255, 217, 77, 0.85)';
      context.lineWidth = 4;
      context.beginPath();
      context.arc(cx, base - 34, 62 + Math.sin(phase * 2) * 3, 0, Math.PI * 2);
      context.stroke();
    }
    // Tail fan behind the body.
    const tailSpread = sliding ? 0.5 : 1;
    for (let index = 0; index < 4; index += 1) {
      const angle = -Math.PI * (0.15 + index * 0.22) * tailSpread;
      context.fillStyle = PALETTE.turkeyTail[index];
      context.save();
      context.translate(cx - 26, base - 26);
      context.rotate(angle + Math.PI / 2);
      context.beginPath();
      context.ellipse(0, -30, 13, 34, 0, 0, Math.PI * 2);
      context.fill();
      context.restore();
    }
    // Body.
    context.fillStyle = PALETTE.turkeyBody;
    context.beginPath();
    context.ellipse(cx, base - (sliding ? 18 : 26), 42, sliding ? 18 : 26, sliding ? -0.25 : 0, 0, Math.PI * 2);
    context.fill();
    // Wing.
    context.fillStyle = '#6e3f22';
    context.beginPath();
    context.ellipse(cx - 6, base - (sliding ? 16 : 24), 24, 13, -0.4, 0, Math.PI * 2);
    context.fill();
    // Head and beak, bobbing with the run.
    const bob = onGround ? Math.sin(phase * 2) * 3 : 0;
    const headY = base - (sliding ? 30 : 52) + bob;
    const headX = cx + 30;
    context.fillStyle = PALETTE.turkeyHead;
    context.beginPath();
    context.arc(headX, headY, 13, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#e8a33c';
    context.beginPath();
    context.moveTo(headX + 10, headY - 2);
    context.lineTo(headX + 26, headY + 3);
    context.lineTo(headX + 10, headY + 7);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.turkeyWattle;
    context.beginPath();
    context.ellipse(headX + 4, headY + 12, 5, 8, 0.2, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#1d1410';
    context.beginPath();
    context.arc(headX + 5, headY - 3, 2.5, 0, Math.PI * 2);
    context.fill();
    // Legs: two strides, or tucked while airborne / sliding.
    context.strokeStyle = '#e8a33c';
    context.lineWidth = 5;
    context.lineCap = 'round';
    if (sliding) {
      context.beginPath();
      context.moveTo(cx - 8, base - 8);
      context.lineTo(cx + 26, base);
      context.moveTo(cx + 6, base - 8);
      context.lineTo(cx + 34, base);
      context.stroke();
    } else if (!onGround) {
      context.beginPath();
      context.moveTo(cx - 10, base - 6);
      context.lineTo(cx - 16, base + 10);
      context.moveTo(cx + 8, base - 6);
      context.lineTo(cx + 14, base + 8);
      context.stroke();
    } else {
      const swing = Math.sin(phase * 2) * 16;
      context.beginPath();
      context.moveTo(cx - 8, base - 8);
      context.lineTo(cx - 8 + swing, base + 2);
      context.moveTo(cx + 10, base - 8);
      context.lineTo(cx + 10 - swing, base + 2);
      context.stroke();
    }
    context.restore();
    void state;
  }

  /** The farmer, chasing from the left: overalls, red shirt, straw hat, pitchfork, angry stride. */
  function drawFarmer(state) {
    const gapPx = 40 + state.gap * 8;
    const x = TURKEY.x - gapPx;
    if (x + FARMER.width < 0) return;
    const base = FIELD.groundY;
    const phase = state.turkey.runPhase;
    const swing = Math.sin(phase * 2.2) * 14;
    context.save();
    // Legs.
    context.strokeStyle = PALETTE.farmerOveralls;
    context.lineWidth = 11;
    context.lineCap = 'round';
    context.beginPath();
    context.moveTo(x + 34, base - 62);
    context.lineTo(x + 34 + swing, base);
    context.moveTo(x + 56, base - 62);
    context.lineTo(x + 56 - swing, base);
    context.stroke();
    // Overalls body.
    context.fillStyle = PALETTE.farmerOveralls;
    context.fillRect(x + 22, base - 104, 52, 48);
    context.fillStyle = PALETTE.farmerShirt;
    context.fillRect(x + 18, base - 116, 60, 22);
    // Arms reaching forward, pitchfork in hand.
    context.strokeStyle = PALETTE.farmerSkin;
    context.lineWidth = 9;
    context.beginPath();
    context.moveTo(x + 66, base - 108);
    context.lineTo(x + 96, base - 88);
    context.stroke();
    context.strokeStyle = '#8a6a3b';
    context.lineWidth = 5;
    context.beginPath();
    context.moveTo(x + 92, base - 92);
    context.lineTo(x + 112, base - 150);
    context.stroke();
    context.strokeStyle = '#c9ced6';
    context.lineWidth = 3;
    for (const prong of [-6, 0, 6]) {
      context.beginPath();
      context.moveTo(x + 112 + prong, base - 150);
      context.lineTo(x + 112 + prong, base - 168);
      context.stroke();
    }
    // Head, moustache and straw hat.
    context.fillStyle = PALETTE.farmerSkin;
    context.beginPath();
    context.arc(x + 48, base - 132, 17, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#5a3d22';
    context.fillRect(x + 38, base - 124, 20, 5);
    context.fillStyle = PALETTE.farmerHat;
    context.beginPath();
    context.ellipse(x + 48, base - 146, 30, 7, 0, 0, Math.PI * 2);
    context.fill();
    context.fillRect(x + 32, base - 162, 32, 18);
    context.fillStyle = '#1d1410';
    context.beginPath();
    context.arc(x + 54, base - 134, 2.5, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }

  function drawFence(entity) {
    context.fillStyle = PALETTE.fence;
    context.fillRect(entity.x, entity.y, 8, entity.height);
    context.fillRect(entity.x + entity.width - 8, entity.y, 8, entity.height);
    context.fillRect(entity.x - 8, entity.y + 10, entity.width + 16, 8);
    context.fillRect(entity.x - 8, entity.y + 34, entity.width + 16, 8);
  }

  function drawBale(entity) {
    context.fillStyle = '#d9a441';
    context.beginPath();
    context.ellipse(entity.x + entity.width / 2, entity.y + entity.height / 2, entity.width / 2, entity.height / 2, 0, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = '#a87c22';
    context.lineWidth = 3;
    for (let index = 0; index < 3; index += 1) {
      context.beginPath();
      context.ellipse(entity.x + entity.width / 2, entity.y + entity.height / 2, entity.width / 2 - 8 - index * 7, entity.height / 2 - 6 - index * 5, 0, 0, Math.PI * 2);
      context.stroke();
    }
  }

  /** The oven: a squat iron box, door glowing orange, flames licking from its top. */
  function drawOven(entity, time) {
    const glow = 0.55 + Math.sin(time * 6 + entity.phase) * 0.2;
    const glowColor = `rgba(255, 140, 46, ${glow})`;
    context.fillStyle = glowColor;
    context.beginPath();
    context.arc(entity.x + entity.width / 2, entity.y + 8, 46, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.oven;
    context.fillRect(entity.x, entity.y, entity.width, entity.height);
    context.fillStyle = '#2a2d33';
    context.fillRect(entity.x + 6, entity.y - 10, entity.width - 12, 12);
    // Glowing door.
    const door = context.createLinearGradient(entity.x, entity.y + 14, entity.x, entity.y + entity.height - 8);
    door.addColorStop(0, '#ffd23f');
    door.addColorStop(1, '#ff5a1f');
    context.fillStyle = door;
    context.fillRect(entity.x + 16, entity.y + 14, entity.width - 32, entity.height - 22);
    context.fillStyle = '#3c3f45';
    context.fillRect(entity.x + entity.width / 2 - 4, entity.y + 30, 8, 6);
    // Flames.
    for (let index = 0; index < 3; index += 1) {
      const fx = entity.x + 22 + index * 26;
      const fh = 18 + Math.sin(time * 9 + index * 2 + entity.phase) * 6;
      context.fillStyle = PALETTE.flame[index];
      context.beginPath();
      context.moveTo(fx - 9, entity.y - 8);
      context.quadraticCurveTo(fx, entity.y - 8 - fh, fx + 9, entity.y - 8);
      context.closePath();
      context.fill();
    }
    // A wisp of smoke.
    context.fillStyle = 'rgba(220, 220, 220, 0.5)';
    context.beginPath();
    context.arc(entity.x + entity.width - 14 + Math.sin(time * 2) * 4, entity.y - 30 - ((time * 12) % 24), 7, 0, Math.PI * 2);
    context.fill();
  }

  /** A carving knife: bright blade, brown handle, point down when swooping. */
  function drawKnife(entity) {
    context.save();
    context.translate(entity.x + entity.width / 2, entity.y + entity.height / 2);
    context.rotate(entity.vy > 0 ? 0.35 : 0);
    context.fillStyle = PALETTE.knifeHandle;
    context.fillRect(-entity.width / 2, -entity.height / 2, 16, entity.height);
    context.fillStyle = PALETTE.knifeBlade;
    context.beginPath();
    context.moveTo(-entity.width / 2 + 16, -entity.height / 2);
    context.lineTo(entity.width / 2, -entity.height / 2);
    context.lineTo(entity.width / 2 - 8, entity.height / 2);
    context.lineTo(-entity.width / 2 + 16, entity.height / 2);
    context.closePath();
    context.fill();
    context.fillStyle = 'rgba(255, 255, 255, 0.7)';
    context.fillRect(-entity.width / 2 + 20, -entity.height / 2 + 3, entity.width - 34, 3);
    context.restore();
  }

  function drawCorn(entity, time) {
    const cx = entity.x + entity.width / 2;
    const cy = entity.y + entity.height / 2 + Math.sin(time * 3 + entity.phase) * 3;
    context.fillStyle = '#5a8a2a';
    context.fillRect(cx - 3, cy - entity.height / 2 - 8, 6, 10);
    context.fillStyle = PALETTE.corn;
    context.beginPath();
    context.ellipse(cx, cy, entity.width / 2.6, entity.height / 2, 0, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = '#d9a441';
    context.lineWidth = 2;
    for (let index = -1; index <= 1; index += 1) {
      context.beginPath();
      context.moveTo(cx + index * 6, cy - entity.height / 2 + 4);
      context.lineTo(cx + index * 6, cy + entity.height / 2 - 4);
      context.stroke();
    }
  }

  function drawFeather(entity, time) {
    const cx = entity.x + entity.width / 2;
    const cy = entity.y + entity.height / 2 + Math.sin(time * 3 + entity.phase) * 4;
    const glow = context.createRadialGradient(cx, cy, 4, cx, cy, 34);
    glow.addColorStop(0, 'rgba(255, 217, 77, 0.8)');
    glow.addColorStop(1, 'rgba(255, 217, 77, 0)');
    context.fillStyle = glow;
    context.fillRect(cx - 34, cy - 34, 68, 68);
    context.save();
    context.translate(cx, cy);
    context.rotate(-0.5 + Math.sin(time * 2 + entity.phase) * 0.15);
    context.fillStyle = PALETTE.feather;
    context.beginPath();
    context.ellipse(0, 0, 8, 18, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#e8a33c';
    context.beginPath();
    context.ellipse(0, -4, 4, 12, 0, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = '#fff6e0';
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(0, 16);
    context.lineTo(0, -18);
    context.stroke();
    context.restore();
  }

  function drawField(state, time) {
    const progress = Math.min(1, state.distance / GOAL_METRES);
    const sky = skyAt(progress);
    const gradient = context.createLinearGradient(0, 0, 0, FIELD.height);
    gradient.addColorStop(0, sky[0]);
    gradient.addColorStop(0.55, sky[1]);
    gradient.addColorStop(1, sky[2]);
    context.fillStyle = gradient;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    drawSun(progress, state.scrollPx);
    drawClouds(state.scrollPx, progress);
    drawBarn(state.scrollPx, progress);
    drawTrees(state.scrollPx, progress);
    // Ground and grass.
    context.fillStyle = mix(PALETTE.ground, PALETTE.groundDusk, progress);
    context.fillRect(0, FIELD.groundY, FIELD.width, FIELD.height - FIELD.groundY);
    context.fillStyle = mix(PALETTE.grass, PALETTE.grassDusk, progress);
    context.fillRect(0, FIELD.groundY, FIELD.width, 14);
    // Scattered grass tufts and pebbles scrolling past.
    context.fillStyle = mix(PALETTE.grass, PALETTE.grassDusk, progress);
    for (let index = 0; index < 24; index += 1) {
      const x = ((index * 173 + 40 - state.scrollPx) % 1400 + 1400) % 1400 - 60;
      context.beginPath();
      context.moveTo(x, FIELD.groundY + 20 + (index % 5) * 14);
      context.lineTo(x + 5, FIELD.groundY + 8 + (index % 5) * 14);
      context.lineTo(x + 10, FIELD.groundY + 20 + (index % 5) * 14);
      context.fill();
    }
    drawFenceLine(state.scrollPx);
    drawForestGate(state);

    for (const entity of state.entities) {
      if (!entity.active) continue;
      if (entity.kind === KIND_FENCE) drawFence(entity);
      else if (entity.kind === KIND_BALE) drawBale(entity);
      else if (entity.kind === KIND_OVEN) drawOven(entity, time);
      else if (entity.kind === KIND_KNIFE) drawKnife(entity);
      else if (entity.kind === KIND_CORN) drawCorn(entity, time);
      else if (entity.kind === KIND_FEATHER) drawFeather(entity, time);
    }
    drawFarmer(state);
    drawTurkey(state.turkey, state);
  }

  function drawHud(state, muted) {
    const progress = Math.min(1, state.distance / GOAL_METRES);
    context.textBaseline = 'top';
    // Top bar: score left, distance centre, lives right.
    text(scoreLabel(state.score), 24, 18, 30, PALETTE.text, 'left', '700');
    text(distanceLabel(`${Math.floor(state.distance)} m / ${GOAL_METRES} m`), FIELD.width / 2, 18, 30, PALETTE.text, 'center', '700');
    const firstLife = FIELD.width - 24 - LIVES * (LIFE_SIZE + LIFE_GAP) + LIFE_GAP;
    text('LIVES', firstLife - 16, 20, 24, PALETTE.text, 'right', '700');
    for (let life = 0; life < LIVES; life += 1) {
      const x = firstLife + life * (LIFE_SIZE + LIFE_GAP);
      const y = 24;
      // A lost life stays visible as a dark empty heart, never a ghost on the sky.
      context.fillStyle = life < state.lives ? '#ff5a6e' : 'rgba(0, 0, 0, 0.45)';
      context.beginPath();
      context.moveTo(x + LIFE_SIZE / 2, y + LIFE_SIZE * 0.75);
      context.bezierCurveTo(x, y + LIFE_SIZE * 0.35, x + 2, y, x + LIFE_SIZE / 2, y + LIFE_SIZE * 0.25);
      context.bezierCurveTo(x + LIFE_SIZE - 2, y, x + LIFE_SIZE, y + LIFE_SIZE * 0.35, x + LIFE_SIZE / 2, y + LIFE_SIZE * 0.75);
      context.fill();
      if (life >= state.lives) {
        context.strokeStyle = 'rgba(255, 246, 224, 0.8)';
        context.lineWidth = 2;
        context.stroke();
      }
    }
    // Distance progress bar under the top row.
    const barX = 24;
    const barY = 58;
    const barW = FIELD.width - 48;
    context.fillStyle = 'rgba(0, 0, 0, 0.35)';
    context.fillRect(barX, barY, barW, 10);
    context.fillStyle = PALETTE.feather;
    context.fillRect(barX, barY, barW * progress, 10);
    context.fillStyle = PALETTE.text;
    context.beginPath();
    context.arc(barX + barW * progress, barY + 5, 8, 0, Math.PI * 2);
    context.fill();
    context.textBaseline = 'top';
    text('FOREST GATE', barX + barW - 3, barY + 31, 13, 'rgba(0, 0, 0, 0.5)', 'right', '700');
    text('FOREST GATE', barX + barW - 4, barY + 30, 13, 'rgba(255, 246, 224, 0.9)', 'right', '700');
    // Farmer gap meter, bottom left: how close the farmer is.
    const gapFrac = state.gap / FARMER.startGap;
    context.fillStyle = 'rgba(0, 0, 0, 0.45)';
    context.fillRect(24, FIELD.height - 44, 260, 26);
    context.fillStyle = gapFrac > 0.5 ? PALETTE.good : gapFrac > 0.25 ? PALETTE.feather : PALETTE.danger;
    context.fillRect(28, FIELD.height - 40, 252 * gapFrac, 18);
    text(`FARMER ${Math.max(0, Math.floor(state.gap))} m BACK`, 288, FIELD.height - 40, 18, PALETTE.text, 'left', '700');
    if (state.turkey.shield > 0) {
      text(`SHIELD ${state.turkey.shield.toFixed(1)}s`, FIELD.width - 24, FIELD.height - 40, 18, PALETTE.feather, 'right', '700');
    }
    if (muted) text('MUTED (M)', FIELD.width - 24, FIELD.height - 72, 16, PALETTE.muted, 'right');
    text('Space jump ×2 · ↓ slide · ← → pace · P pause', FIELD.width / 2, FIELD.height - 34, 15, 'rgba(255, 246, 224, 0.75)', 'center');
  }

  function drawButton(label, x, y, width, height, accent) {
    context.fillStyle = accent ? PALETTE.feather : 'rgba(255, 246, 224, 0.15)';
    context.fillRect(x, y, width, height);
    context.strokeStyle = accent ? '#7a5a00' : PALETTE.text;
    context.lineWidth = 2;
    context.strokeRect(x, y, width, height);
    context.textBaseline = 'middle';
    text(label, x + width / 2, y + height / 2 + 1, 24, accent ? '#241a12' : PALETTE.text, 'center', '700');
    context.textBaseline = 'alphabetic';
    return { x, y, width, height, label };
  }

  function drawPanel(title, titleColor, lines, prompt, buttonLabel) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom + 64;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(20, 12, 6, 0.55)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 3;
    context.strokeRect(x, y, PANEL.width, height);
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 72, 46, titleColor, 'center', '800');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + 8 + index * PANEL.line, 21, PALETTE.muted, 'center');
    }
    const button = drawButton(buttonLabel, FIELD.width / 2 - 150, y + height - 108, 300, 52, true);
    text(prompt, FIELD.width / 2, y + height - 28, 18, PALETTE.corn, 'center');
    return button;
  }

  const TITLE_LINES = [
    'Thanksgiving is tomorrow. The farmer has the oven hot',
    'and the carving knife sharpened — and YOU are dinner.',
    'Sprint 1000 m across the farm to the forest gate.',
    'Jump fences, bales and the oven. Slide under low knives.',
    'Grab corn and golden feathers. Keep the farmer behind you.',
    '',
  ];
  const PAUSED_LINES = ['The farmer waits. The oven stays hot.', ''];
  const CAUGHT_LINES = ['', '', ''];
  const ESCAPED_LINES = ['', '', ''];

  /** Paint one frame: the field, then the HUD or a panel for the screen the game is on. */
  function draw(state, screen, best, muted, time) {
    buttons = [];
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawField(state, time);
    if (screen === SCREEN_TITLE) {
      TITLE_LINES[5] = bestLabel(best);
      const button = drawPanel('GOBBLE DASH', PALETTE.feather, TITLE_LINES, 'Space / click to start · M mute · R restart', 'START THE RUN');
      buttons.push(button);
      text('1000 m TO FREEDOM', FIELD.width / 2, 66, 26, PALETTE.text, 'center', '800');
      return;
    }
    drawHud(state, muted);
    if (screen === SCREEN_PAUSED) {
      PAUSED_LINES[1] = bestLabel(best);
      const button = drawPanel('PAUSED', PALETTE.text, PAUSED_LINES, 'Press P or click to resume', 'RESUME');
      buttons.push(button);
    } else if (screen === SCREEN_OVER) {
      if (state.escaped) {
        ESCAPED_LINES[0] = finalLabel(state.score);
        ESCAPED_LINES[1] = `You ran ${Math.floor(state.distance)} m — the forest is yours.`;
        ESCAPED_LINES[2] = bestLabel(best);
        const button = drawPanel('ESCAPED!', PALETTE.good, ESCAPED_LINES, 'Press R or click to run again', 'RUN AGAIN');
        buttons.push(button);
      } else {
        CAUGHT_LINES[0] = finalLabel(state.score);
        CAUGHT_LINES[1] = `Caught after ${Math.floor(state.distance)} m. The oven was already hot.`;
        CAUGHT_LINES[2] = bestLabel(best);
        const button = drawPanel('CAUGHT!', PALETTE.danger, CAUGHT_LINES, 'Press R or click to run again', 'RUN AGAIN');
        buttons.push(button);
      }
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, toLogical, buttons: () => buttons };
}

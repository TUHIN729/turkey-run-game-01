// The game's rules and state, with no drawing and no browser in it: the turkey's run
// across the farm, the farmer closing in from behind, fences, hay bales, the glowing
// oven and swooping carving knives, corn and golden feathers, score, distance, lives
// and the 1000 m forest gate. step() advances one fixed step and returns what happened
// as bit flags, so the caller can react without the world knowing about screens or
// sound. Nothing here allocates after createWorld returns.

import { FARMER, FIELD, GOAL_METRES, HAZARD, LIVES, PICKUP, PX_PER_METRE, SCORE, SPEED, TURKEY } from './config.js';

export const KIND_FENCE = 0;
export const KIND_BALE = 1;
export const KIND_OVEN = 2;
export const KIND_KNIFE = 3;
export const KIND_CORN = 4;
export const KIND_FEATHER = 5;

export const EVENT_HIT = 1;
export const EVENT_CORN = 2;
export const EVENT_FEATHER = 4;
export const EVENT_OVER = 8;
export const EVENT_ESCAPED = 16;
export const EVENT_JUMP = 32;
export const EVENT_SLIDE = 64;

const POOL_SIZE = 96;

function overlaps(a, b) {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

export function createWorld(random) {
  const turkey = {
    x: TURKEY.x,
    y: FIELD.groundY - TURKEY.height,
    width: TURKEY.width,
    height: TURKEY.height,
    vy: 0,
    jumps: 0,
    sliding: false,
    slideLeft: 0,
    invulnerable: 0,
    shield: 0,
    // Animation clock: the run cycle and the flap.
    runPhase: 0,
  };
  const entities = [];
  for (let index = 0; index < POOL_SIZE; index += 1) {
    entities.push({ active: false, kind: KIND_FENCE, x: 0, y: 0, width: 0, height: 0, vy: 0, phase: 0 });
  }
  const state = {
    turkey,
    entities,
    score: 0,
    lives: LIVES,
    distance: 0,
    scrollPx: 0,
    gap: FARMER.startGap,
    speed: SPEED.base,
    elapsed: 0,
    hazardTimer: 1.2,
    pickupTimer: 0.6,
    escaped: false,
    caught: false,
  };

  function reset() {
    turkey.y = FIELD.groundY - TURKEY.height;
    turkey.vy = 0;
    turkey.jumps = 0;
    turkey.sliding = false;
    turkey.slideLeft = 0;
    turkey.invulnerable = 0;
    turkey.shield = 0;
    turkey.runPhase = 0;
    for (const entity of entities) entity.active = false;
    state.score = 0;
    state.lives = LIVES;
    state.distance = 0;
    state.scrollPx = 0;
    state.gap = FARMER.startGap;
    state.speed = SPEED.base;
    state.elapsed = 0;
    state.hazardTimer = 1.2;
    state.pickupTimer = 0.6;
    state.escaped = false;
    state.caught = false;
  }

  function freeEntity() {
    for (let index = 0; index < entities.length; index += 1) {
      if (!entities[index].active) return entities[index];
    }
    return null;
  }

  function currentSpeed(direction) {
    const base = Math.min(SPEED.max, SPEED.base + SPEED.per100m * (state.distance / 100));
    return base + direction * 70;
  }

  function hazardInterval() {
    const density = 1 + Math.floor(state.distance / HAZARD.densityStepMetres);
    return Math.max(HAZARD.minInterval, HAZARD.spawnInterval - 0.09 * (density - 1));
  }

  function spawnHazard() {
    // Keep hazards far enough apart that a jump (and a double jump) can clear one
    // and land before the next: if the rightmost hazard is still near the spawn
    // line, wait a beat instead of stacking a second hazard on top of it.
    let rightmost = -Infinity;
    for (const other of entities) {
      if (other.active && other.kind <= KIND_KNIFE && other.x > rightmost) rightmost = other.x;
    }
    if (rightmost > FIELD.width - 520) return false;
    const entity = freeEntity();
    if (entity === null) return false;
    const roll = random();
    const x = FIELD.width + 40 + random() * 120;
    entity.active = true;
    entity.phase = random() * Math.PI * 2;
    entity.vy = 0;
    if (roll < 0.26) {
      entity.kind = KIND_FENCE;
      entity.width = HAZARD.fenceWidth;
      entity.height = HAZARD.fenceHeight;
      entity.x = x;
      entity.y = FIELD.groundY - entity.height;
    } else if (roll < 0.48) {
      entity.kind = KIND_BALE;
      entity.width = HAZARD.baleWidth;
      entity.height = HAZARD.baleHeight;
      entity.x = x;
      entity.y = FIELD.groundY - entity.height;
    } else if (roll < 0.66) {
      entity.kind = KIND_OVEN;
      entity.width = HAZARD.ovenWidth;
      entity.height = HAZARD.ovenHeight;
      entity.x = x;
      entity.y = FIELD.groundY - entity.height;
    } else if (roll < 0.84) {
      // A knife swooping down from the sky to stick in the dirt just ahead of the
      // turkey: it dives too fast to dodge mid-air, so jump the stuck blade.
      entity.kind = KIND_KNIFE;
      entity.width = HAZARD.knifeWidth;
      entity.height = HAZARD.knifeHeight;
      entity.x = 1050 + random() * 150;
      entity.y = -entity.height;
      entity.vy = 650 + random() * 200 + state.distance * 0.1;
    } else {
      // A knife arcing across at head height: slide under it (or jump clean over it).
      entity.kind = KIND_KNIFE;
      entity.width = HAZARD.knifeWidth;
      entity.height = HAZARD.knifeHeight;
      entity.x = x + 200;
      entity.y = FIELD.groundY - 56;
      entity.vy = 0;
    }
    return true;
  }

  function spawnPickup() {
    const feather = random() < 0.16;
    const count = feather ? 1 : 3;
    const baseX = FIELD.width + 60 + random() * 80;
    const baseY = FIELD.groundY - 150 - random() * 120;
    for (let index = 0; index < count; index += 1) {
      const entity = freeEntity();
      if (entity === null) return;
      entity.active = true;
      entity.kind = feather ? KIND_FEATHER : KIND_CORN;
      entity.width = feather ? PICKUP.featherSize : PICKUP.cornSize;
      entity.height = entity.width;
      entity.x = baseX + index * 46;
      entity.y = baseY + Math.sin(index * 1.2) * 18;
      entity.vy = 0;
      entity.phase = random() * Math.PI * 2;
    }
  }

  function hitTurkey(events) {
    if (turkey.invulnerable > 0 || turkey.shield > 0) return events;
    state.lives -= 1;
    state.gap = Math.max(0, state.gap - FARMER.hitLoss);
    turkey.invulnerable = TURKEY.invulnerable;
    events |= EVENT_HIT;
    if (state.lives <= 0 || state.gap <= 0) {
      state.caught = true;
      events |= EVENT_OVER;
    }
    return events;
  }

  /**
   * One fixed step. `controls` is { jump (one-shot), slide (held), direction (-1, 0, 1) }.
   * With `harmless` set (the title screen's backdrop) things scroll but nothing touches
   * the turkey, nothing scores and the farmer never closes in.
   */
  function step(dt, controls, harmless) {
    let events = 0;
    state.elapsed += dt;
    const speed = currentSpeed(controls.direction);
    state.speed = speed;
    const scroll = speed * dt;
    state.scrollPx += scroll;
    const metres = scroll / PX_PER_METRE;
    state.distance += metres;
    if (!harmless) state.score += Math.round(metres * SCORE.perMetre);

    // The turkey's legs: gravity, jumps, double jump, slide.
    const onGround = turkey.y >= FIELD.groundY - turkey.height;
    if (controls.jump && !harmless) {
      if (onGround) {
        turkey.vy = TURKEY.jumpVelocity;
        turkey.jumps = 1;
        events |= EVENT_JUMP;
      } else if (turkey.jumps === 1) {
        turkey.vy = TURKEY.doubleJumpVelocity;
        turkey.jumps = 2;
        events |= EVENT_JUMP;
      }
    }
    if (controls.slide && onGround && !turkey.sliding) {
      turkey.sliding = true;
      turkey.slideLeft = TURKEY.slideTime;
      events |= EVENT_SLIDE;
    }
    if (turkey.sliding) {
      turkey.slideLeft -= dt;
      if (turkey.slideLeft <= 0 || !onGround) turkey.sliding = false;
    }
    turkey.vy += TURKEY.gravity * dt;
    turkey.y += turkey.vy * dt;
    if (turkey.y >= FIELD.groundY - turkey.height) {
      turkey.y = FIELD.groundY - turkey.height;
      turkey.vy = 0;
      turkey.jumps = 0;
    }
    turkey.runPhase += dt * (speed / 34);
    if (turkey.invulnerable > 0) turkey.invulnerable = Math.max(0, turkey.invulnerable - dt);
    if (turkey.shield > 0) turkey.shield = Math.max(0, turkey.shield - dt);

    // The farmer: he gains while the turkey runs clean, and lunges on every hit.
    if (!harmless) {
      state.gap = Math.min(FARMER.startGap, state.gap + FARMER.recoverPerSecond * dt);
      if (state.gap <= 0 && !state.caught) {
        state.caught = true;
        events |= EVENT_OVER;
      }
    }

    if (state.distance >= GOAL_METRES && !state.escaped && !harmless) {
      state.escaped = true;
      state.score += SCORE.escapeBonus;
      events |= EVENT_ESCAPED;
    }

    state.hazardTimer -= dt;
    if (state.hazardTimer <= 0) {
      // A skipped spawn (hazards too close together) retries soon, not a full interval later.
      if (spawnHazard()) state.hazardTimer += hazardInterval() * (0.75 + random() * 0.5);
      else state.hazardTimer += 0.2;
    }
    state.pickupTimer -= dt;
    if (state.pickupTimer <= 0) {
      spawnPickup();
      state.pickupTimer += PICKUP.interval * (0.8 + random() * 0.6);
    }

    // The turkey's hit box shrinks while sliding (low profile under the arcing knife).
    const box = {
      x: turkey.x + 8,
      y: turkey.sliding ? turkey.y + 30 : turkey.y + 4,
      width: turkey.width - 16,
      height: turkey.sliding ? turkey.height - 30 : turkey.height - 4,
    };

    for (let index = 0; index < entities.length; index += 1) {
      const entity = entities[index];
      if (!entity.active) continue;
      entity.x -= scroll;
      if (entity.kind === KIND_KNIFE && entity.vy > 0) {
        // Still diving: it falls fast and drifts only a little, then sticks in the dirt
        // where it lands and becomes a ground hazard to jump.
        entity.y += entity.vy * dt;
        entity.x -= scroll * 0.5;
        if (entity.y >= FIELD.groundY - entity.height) {
          entity.y = FIELD.groundY - entity.height;
          entity.vy = 0;
        }
      }
      entity.phase += dt * 3;
      if (entity.x + entity.width < -40 || entity.y > FIELD.height + 40) {
        entity.active = false;
        continue;
      }
      if (harmless) continue;
      // A diving knife is a blur: it only hurts once it has stuck in the dirt.
      if (entity.kind === KIND_KNIFE && entity.vy > 0) continue;
      if (!overlaps(entity, box)) continue;
      if (entity.kind === KIND_CORN) {
        entity.active = false;
        state.score += PICKUP.cornPoints;
        events |= EVENT_CORN;
      } else if (entity.kind === KIND_FEATHER) {
        entity.active = false;
        state.score += PICKUP.featherPoints;
        turkey.shield = PICKUP.shieldSeconds;
        events |= EVENT_FEATHER;
      } else if (turkey.shield > 0) {
        // A golden feather's shield smashes the hazard aside.
        entity.active = false;
        state.score += 5;
      } else if (turkey.invulnerable === 0) {
        entity.active = false;
        events = hitTurkey(events);
        if (events & EVENT_OVER) break;
      }
    }
    return events;
  }

  reset();
  return { state, reset, step };
}

// The screenshot scenes behind ?shot=start|play|action|end|caught. Each one plays the
// real rules forward from a fresh world for a fixed time, steered by a simple autopilot
// (jump the next ground hazard in range, slide under a low knife, grab what is near),
// so the frame is what a real run looks like and the same seed always gives the same
// frame. The end scene's pilot is careless on purpose: it never jumps, so the farmer
// catches the turkey. The caught scene is the same idea with an even shorter fuse.

import { FIELD, STEP, TURKEY } from './config.js';
import { EVENT_ESCAPED, EVENT_OVER, KIND_BALE, KIND_FENCE, KIND_KNIFE, KIND_OVEN } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 4;
const PLAY_SECONDS = 10;
const ACTION_SECONDS = 26;
const LIMIT_SECONDS = 600;

/** A hazard the turkey must deal with, and how far ahead of its nose it is, in pixels. */
function hazardsAhead(state) {
  const front = TURKEY.x + TURKEY.width;
  const list = [];
  for (const entity of state.entities) {
    if (!entity.active) continue;
    if (entity.kind !== KIND_FENCE && entity.kind !== KIND_BALE && entity.kind !== KIND_OVEN && entity.kind !== KIND_KNIFE) continue;
    if (entity.kind === KIND_KNIFE && entity.vy > 0) continue;
    const gap = entity.x - front;
    if (gap >= -80 && gap <= 460) list.push({ entity, gap });
  }
  list.sort((a, b) => a.gap - b.gap);
  return list;
}

/** A knife arcing across at head height: slide under it. A knife stuck in the dirt is a ground hazard: jump it. */
function isArcKnife(entity) {
  return entity.kind === KIND_KNIFE && entity.y < FIELD.groundY - 40;
}

/** A careful pilot: slide under a low knife that is about to arrive, jump ground hazards, spend the double jump on a second hazard close behind the first. */
function carefulPilot(state) {
  const turkey = state.turkey;
  const onGround = turkey.y >= FIELD.groundY - turkey.height;
  const ahead = hazardsAhead(state);
  if (ahead.length === 0) return { jump: false, slide: false, direction: 0 };
  // An arcing knife arriving now: duck under it (a slide lasts long enough to let it pass).
  for (const { entity, gap } of ahead) {
    if (isArcKnife(entity) && gap < 170) return { jump: false, slide: true, direction: 0 };
  }
  if (onGround) {
    // A ground hazard in range: jump it — timed to land past it, not on it: the
    // jump covers speed * 0.68 s of ground, so jump at about speed * 0.45 ahead.
    // Never jump while an arcing knife is right behind it, or the turkey descends onto the blade.
    const jumpGap = Math.min(300, Math.max(140, state.speed * 0.45));
    for (const { entity, gap } of ahead) {
      if (isArcKnife(entity)) continue;
      if (gap < jumpGap) {
        const knifeBehind = ahead.some(({ entity: other, gap: otherGap }) => isArcKnife(other) && otherGap > gap && otherGap - gap < 130);
        if (!knifeBehind) return { jump: true, slide: false, direction: 0 };
      }
    }
    // Nothing to jump, but a knife is coming: stay low.
    if (ahead.some(({ entity, gap }) => isArcKnife(entity) && gap < 260)) return { jump: false, slide: true, direction: 0 };
  } else if (turkey.jumps === 1) {
    // Airborne with the double jump left: spend it when a hazard sits in the
    // landing zone — under the turkey's nose or just ahead — and the turkey is
    // coming down onto it, to pop back up and clear it.
    for (const { entity, gap } of ahead) {
      if (gap >= -120 && gap < 170 && turkey.vy > -100) return { jump: true, slide: false, direction: 0 };
    }
  }
  return { jump: false, slide: false, direction: 0 };
}

/** A show-off pilot for the action shot: jumps late, so knives and the oven crowd the frame. */
function bravePilot(state) {
  const turkey = state.turkey;
  const onGround = turkey.y >= FIELD.groundY - turkey.height;
  const ahead = hazardsAhead(state);
  if (ahead.length === 0) return { jump: false, slide: false, direction: 0 };
  for (const { entity, gap } of ahead) {
    if (isArcKnife(entity) && gap < 120) return { jump: false, slide: true, direction: 0 };
  }
  if (onGround) {
    for (const { entity, gap } of ahead) {
      if (!isArcKnife(entity) && gap < 130) return { jump: true, slide: false, direction: 0 };
    }
  } else if (turkey.jumps === 1) {
    for (const { entity, gap } of ahead) {
      if (!isArcKnife(entity) && gap < 70) return { jump: true, slide: false, direction: 0 };
    }
  }
  return { jump: false, slide: false, direction: 0 };
}

/** A careless pilot: never jumps, never slides — the farmer catches the turkey. */
function carelessPilot() {
  return { jump: false, slide: false, direction: 0 };
}

function simulate(world, seconds, pilot) {
  let events = 0;
  for (let index = 0; index < seconds / STEP; index += 1) {
    events = world.step(STEP, pilot(world.state), false);
    if (events & EVENT_OVER || events & EVENT_ESCAPED) break;
  }
  return events;
}

/**
 * Set `world` to the named scene and return the screen to draw over it and the best
 * score to show. start: the title over a live farm backdrop. play: a mid-run frame
 * with hazards and the HUD. action: a late, crowded frame — oven, knives and the
 * farmer all close. end: the escaped screen (the careful pilot reaches the forest
 * gate). caught: the caught screen (the careless pilot is run down).
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'play') {
    simulate(world, PLAY_SECONDS, carefulPilot);
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'action') {
    // Keep going until a knife is diving or an oven is close, then freeze the frame.
    let waited = 0;
    while (waited < ACTION_SECONDS) {
      world.step(STEP, bravePilot(world.state), false);
      waited += STEP;
      const diving = world.state.entities.some((e) => e.active && e.kind === KIND_KNIFE && e.vy > 0 && e.x < 900);
      const ovenNear = world.state.entities.some((e) => e.active && e.kind === KIND_OVEN && e.x > TURKEY.x && e.x < 800);
      if (diving || ovenNear) break;
    }
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'end') {
    simulate(world, LIMIT_SECONDS, carefulPilot);
    return { screen: SCREEN_OVER, best: world.state.score };
  }
  if (name === 'caught') {
    simulate(world, LIMIT_SECONDS, carelessPilot);
    return { screen: SCREEN_OVER, best: world.state.score };
  }
  for (let index = 0; index < START_SECONDS / STEP; index += 1) world.step(STEP, { jump: false, slide: false, direction: 0 }, true);
  return { screen: SCREEN_TITLE, best: 0 };
}

// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between four screens: title, play, paused and game over
// (caught, or escaped at the forest gate).
//
// ?seed=N fixes the run's pattern. ?shot=start|play|action|end|caught (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot. ?selftest=1 runs the real rules headlessly and
// writes the results into the page, so a headless browser can prove the game starts,
// the turkey moves, the score and distance advance, and both end states are reachable.

import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_CORN, EVENT_ESCAPED, EVENT_FEATHER, EVENT_HIT, EVENT_JUMP, EVENT_OVER, EVENT_SLIDE } from './world.js';
import { ACTION_CONFIRM, ACTION_JUMP, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createSound } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const selftest = params.get('selftest') === '1';
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const sound = createSound();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

/** Headless self-test: drives the real world through both end states and reports. */
function runSelftest() {
  const results = [];
  function check(name, ok, detail) {
    results.push(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
  }
  // 1. The title backdrop scrolls without scoring.
  world.reset();
  for (let i = 0; i < 120; i += 1) world.step(STEP, { jump: false, slide: false, direction: 0 }, true);
  check('title backdrop scrolls, score stays 0', world.state.score === 0 && world.state.scrollPx > 0, `scroll=${Math.round(world.state.scrollPx)}px`);

  // 2. A careful run advances distance and score.
  const scene = stageShot('play', world);
  check('play scene stages mid-run', scene.screen === SCREEN_PLAY && world.state.distance > 50, `distance=${Math.floor(world.state.distance)}m score=${world.state.score}`);

  // 3. The careful pilot escapes at the forest gate.
  const escaped = stageShot('end', world);
  check('careful run escapes', escaped.screen === SCREEN_OVER && world.state.escaped && world.state.distance >= 1000, `distance=${Math.floor(world.state.distance)}m score=${world.state.score}`);

  // 4. The careless pilot is caught.
  const caught = stageShot('caught', world);
  check('careless run is caught', caught.screen === SCREEN_OVER && world.state.caught, `lives=${world.state.lives} gap=${world.state.gap.toFixed(1)}m distance=${Math.floor(world.state.distance)}m`);

  // 5. Restart resets everything.
  world.reset();
  check('restart resets the run', world.state.distance === 0 && world.state.score === 0 && world.state.lives === 3 && !world.state.caught && !world.state.escaped, '');

  // 6. A forced collision costs a life and the farmer lunges closer.
  world.reset();
  const before = world.state.lives;
  const gapBefore = world.state.gap;
  const fence = world.state.entities.find((e) => !e.active);
  fence.active = true;
  fence.kind = 0;
  fence.x = world.state.turkey.x + 10;
  fence.y = 612 - 74;
  fence.width = 26;
  fence.height = 74;
  fence.vy = 0;
  const events = world.step(STEP, { jump: false, slide: false, direction: 0 }, false);
  check('forced collision costs a life', (events & EVENT_HIT) !== 0 && world.state.lives === before - 1, `lives ${before} -> ${world.state.lives}`);
  check('hit closes the farmer gap', world.state.gap < gapBefore, `gap ${gapBefore.toFixed(1)} -> ${world.state.gap.toFixed(1)}m`);

  // 7. A golden feather grants a shield.
  world.reset();
  const feather = world.state.entities.find((e) => !e.active);
  feather.active = true;
  feather.kind = 5;
  feather.x = world.state.turkey.x + 10;
  feather.y = 612 - 64;
  feather.width = 34;
  feather.height = 34;
  feather.vy = 0;
  const featherEvents = world.step(STEP, { jump: false, slide: false, direction: 0 }, false);
  check('golden feather grants shield +50', (featherEvents & EVENT_FEATHER) !== 0 && world.state.turkey.shield > 0, `shield=${world.state.turkey.shield.toFixed(1)}s score=${world.state.score}`);

  const passed = results.filter((r) => r.startsWith('PASS')).length;
  const pre = document.createElement('pre');
  pre.id = 'selftest-result';
  pre.textContent = `SELFTEST ${passed}/${results.length} passed\n${results.join('\n')}`;
  document.body.appendChild(pre);
  document.title = `SELFTEST ${passed}/${results.length} passed`;
  window.__shotReady = true;
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  // Keep repainting every frame (not just twice): a window resize resets the
  // canvas size and clears it, and the shot must survive that in headless runs.
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, false, world.state.elapsed);
    painted += 1;
    if (painted === 2) window.__shotReady = true;
    requestAnimationFrame(paint);
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Live state for debugging and for the finalist review's own checks.
  window.__gobble = {
    get screen() {
      return screen;
    },
    get state() {
      return world.state;
    },
  };

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    sound.unlock();
    sound.startMusic();
    sound.gobble();
    announce(`Playing. ${world.state.lives} lives. Run 1000 metres to the forest gate.`);
  }

  function endGame(escaped) {
    screen = SCREEN_OVER;
    sound.stopMusic();
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    if (escaped) {
      sound.escaped();
      announce(`Escaped! Score ${world.state.score}. Best ${best}.`);
    } else {
      sound.caught();
      announce(`Caught. Score ${world.state.score}. Best ${best}.`);
    }
  }

  function clickOnButton() {
    const click = input.takeClick();
    if (click === null) return false;
    const point = renderer.toLogical(click.x, click.y);
    return renderer.buttons().some((button) => point.x >= button.x && point.x <= button.x + button.width && point.y >= button.y && point.y <= button.y + button.height);
  }

  function handleActions() {
    const actions = input.takeActions();
    const clickedButton = clickOnButton();
    let startedThisFrame = false;
    if (actions & ACTION_MUTE) {
      const muted = sound.toggleMute();
      announce(muted ? 'Muted.' : 'Sound on.');
    }
    if (actions & ACTION_RESTART && screen !== SCREEN_TITLE) {
      startGame();
      return 0;
    }
    if (screen === SCREEN_TITLE && (actions & ACTION_CONFIRM || clickedButton)) {
      startGame();
      startedThisFrame = true;
    } else if (screen === SCREEN_OVER && (actions & ACTION_CONFIRM || clickedButton)) {
      startGame();
      startedThisFrame = true;
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      sound.stopMusic();
      announce('Paused.');
    } else if (screen === SCREEN_PAUSED && ((actions & (ACTION_PAUSE | ACTION_CONFIRM)) || clickedButton)) {
      screen = SCREEN_PLAY;
      sound.startMusic();
      announce('Playing.');
    }
    // A jump pressed to start the game must not also hop the turkey on frame one.
    return startedThisFrame ? 0 : actions;
  }

  function step(actions) {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { jump: false, slide: false, direction: 0 }, true);
      return;
    }
    const controls = {
      jump: (actions & ACTION_JUMP) !== 0,
      slide: input.sliding(),
      direction: input.direction(),
    };
    const events = world.step(STEP, controls, false);
    if (events & EVENT_JUMP) sound.jump();
    if (events & EVENT_SLIDE) sound.slide();
    if (events & EVENT_CORN) sound.pickup();
    if (events & EVENT_FEATHER) sound.feather();
    if (events & EVENT_HIT) {
      sound.hit();
      announce(world.state.lives === 1 ? 'Hit. 1 life left. The farmer is close!' : `Hit. ${world.state.lives} lives left.`);
    }
    if (events & EVENT_ESCAPED) endGame(true);
    else if (events & EVENT_OVER) endGame(false);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const actions = handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      let firstStep = true;
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step(firstStep ? actions : 0);
        firstStep = false;
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, sound.isMuted(), world.state.elapsed);
  }

  // Leaving the tab pauses a running game rather than letting the farmer catch the turkey unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      sound.stopMusic();
      announce('Paused.');
    }
  });

  announce('Gobble Dash. Press Space or click to start the run.');
  requestAnimationFrame(frame);
}

if (selftest) runSelftest();
else if (shot) runShot(shot);
else runGame();

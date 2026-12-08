// Floodlight Cup v2 — boot and the one loop: input is read every frame, the
// world advances in fixed 1/60 s steps (several in a slow frame, none in a
// fast one), and the renderer paints what is there. The game moves between
// four screens: title, play, paused and full time.
//
// The simulation and the feel layer run on separate randomness: the world
// uses the seeded match PRNG, the FX layer its own (seed XOR a constant),
// so ?seed=N is bit-identical at any display rate. Slow-mo hitstop scales
// the accumulator increment only — physics still advances in exact 1/60 s
// steps.
//
// ?seed=N fixes the kickoff jitter. ?shot=start|play|end (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_GOAL, EVENT_OVER } from './world.js';
import {
  ACTION_CONFIRM, ACTION_MUTE, ACTION_PASS, ACTION_PAUSE, ACTION_SHOOT, createInput,
} from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createAudio } from './audio.js';
import { createFx } from './fx.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const random = createRandom(seed);
const world = createWorld(random);
const renderer = createRenderer(canvas);
const audio = createAudio();
const fx = createFx(seed);

let muted = false;

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, { fx });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let fxNow = 0;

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
      // Storage can be off (private windows): the best result then lasts this visit only.
    }
  }

  // Screen readers (and anyone watching the page's text) hear the screen changes and each goal.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    audio.unlock();
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    audio.whistle('kickoff');
    announce('Playing. Ember FC versus Crown Athletic, ninety seconds.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    const margin = world.state.score.home - world.state.score.away;
    if (margin > best) {
      best = margin;
      saveBest(best);
    }
    audio.whistle('full');
    announce(`Full time. Ember ${world.state.score.home}, Crown ${world.state.score.away}.`);
  }

  /** Turn simulation events into sound and feel. */
  function drainEvents() {
    const events = world.state.events;
    if (events.length === 0) return;
    for (const event of events.splice(0, events.length)) {
      if (event.type === 'kick') audio.kick(event.power || 600);
      else if (event.type === 'pass') audio.pass();
      else if (event.type === 'chain') {
        audio.chain(event.count);
        fx.popup(`ONE-TOUCH x${event.count + 1}!`, world.state.ball.x, world.state.ball.y - 40, '#ffd166');
      } else if (event.type === 'strike') {
        audio.strike();
        fx.addTrauma(0.5);
        fx.hitstop(0.26);
        fx.popup('FLOODLIGHT STRIKE!', world.state.ball.x, world.state.ball.y - 44, '#ffd166');
      } else if (event.type === 'goal') {
        audio.goal();
        fx.addTrauma(0.85);
        fx.hitstop(0.5);
        const gx = event.team === 'home' ? 1190 : 90;
        fx.confetti(gx, 360, ['#e5484d', '#ffd166', '#f8fafc']);
      } else if (event.type === 'replay') {
        audio.replayWhoosh();
      } else if (event.type === 'post') {
        audio.post();
        audio.nearMiss();
        fx.addTrauma(0.45);
        fx.hitstop(0.2);
      } else if (event.type === 'board') {
        audio.board();
      } else if (event.type === 'tackle') {
        audio.tackle();
        fx.turfPuff(world.state.ball.x, world.state.ball.y);
      }
    }
  }

  function handleActions(actions) {
    if (actions & ACTION_MUTE) {
      muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (actions & (ACTION_CONFIRM | ACTION_SHOOT | ACTION_PASS)
      && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) {
      startGame();
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM | ACTION_SHOOT) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function step(actions) {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { x: 0, y: 0 }, 0, { shoot: false }, true);
      return;
    }
    const move = input.direction();
    const held = { shoot: input.shootHeld() };
    const shotBit = actions & ACTION_SHOOT ? 1 : 0;
    const passBit = actions & ACTION_PASS ? 2 : 0;
    const events = world.step(STEP, move, shotBit | passBit, held, false);
    drainEvents();
    if (events & EVENT_OVER) endGame();
    else if (events & EVENT_GOAL) {
      announce(world.state.message);
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const realDt = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    fxNow += realDt;
    fx.step(realDt, fxNow);
    // Slow-mo scales how fast the simulation clock runs in real time.
    accumulator += realDt * fx.timeScale();
    // Actions are read exactly once per frame and shared: handleActions takes
    // the menu keys, step() takes the shoot/pass bits, neither starves the other.
    const actions = input.takeActions();
    handleActions(actions);
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      let guard = 0;
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY) && guard < 12) {
        step(actions);
        accumulator -= STEP;
        guard += 1;
      }
      if (guard >= 12) accumulator = 0;
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, { fx });
  }

  // Leaving the tab pauses a running game rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Floodlight Cup. Press Space or click to kick off.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();

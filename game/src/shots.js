// The screenshot scenes behind ?shot=start|play|end. Each one plays the real rules
// forward from a fresh world, steered by a simple autopilot that runs the controlled
// striker at the ball, passes when a mate is better placed, and shoots when it is
// in range, so the frame is what a short game really looks like and the same seed
// always gives the same frame.

import { MATCH_SECONDS, STEP } from './config.js';
import { EVENT_GOAL, EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 6;
const PLAY_SECONDS = 34;
const END_SECONDS = MATCH_SECONDS + 45;

/** The autopilot's move: chase the ball, pass upfield, shoot once in range. */
function autopilot(state) {
  const me = state.controlled;
  const ball = state.ball;
  const target = ball.owner === me
    ? { x: 1180, y: 360 }
    : { x: ball.x, y: ball.y };
  const move = { x: target.x - me.x, y: target.y - me.y };
  const length = Math.hypot(move.x, move.y) || 1;
  let actions = 0;
  if (ball.owner === me) {
    if (me.x > 880) actions = 1;
    // One deterministic pass edge per three seconds while building up.
    else if (me.x > 700 && Math.floor(state.time * 60) % 180 === 0) actions = 2;
  }
  return { move: { x: move.x / length, y: move.y / length }, actions, held: { shoot: false } };
}

/**
 * Set `world` to the named scene (start, play or end; any other name is start)
 * and return the screen to draw over it and the best margin to show.
 */
export function stageShot(name, world) {
  world.reset();
  const state = world.state;
  if (name !== 'play' && name !== 'end') {
    // Title scene: a few seconds of attract play behind the title card.
    for (let i = 0; i < START_SECONDS / STEP; i += 1) {
      world.step(STEP, { x: 0, y: 0 }, 0, { shoot: false }, true);
    }
    return { screen: SCREEN_TITLE, best: 0 };
  }
  const limit = name === 'end' ? END_SECONDS : PLAY_SECONDS;
  for (let i = 0; i < limit / STEP; i += 1) {
    const { move, actions, held } = autopilot(state);
    const events = world.step(STEP, move, actions, held, false);
    if (events & EVENT_OVER) break;
    if (events & EVENT_GOAL) {
      // Let the celebration and the TV replay finish and the next kickoff
      // settle before the frame.
      for (let j = 0; j < 4 / STEP; j += 1) world.step(STEP, move, 0, { shoot: false }, false);
    }
  }
  if (name === 'end') {
    // The end frame shows the finished match exactly as the simulation played
    // it — a draw included — never a score painted on afterwards.
    state.phase = 'over';
    state.clock = 0;
    return { screen: SCREEN_OVER, best: Math.max(0, state.score.home - state.score.away) };
  }
  return { screen: SCREEN_PLAY, best: 0 };
}

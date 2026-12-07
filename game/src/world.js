// Floodlight Cup — the match itself: players, ball, goals and the clock.
// A 5-a-side arcade game. Home (Ember FC) attacks right, away (Harbor Utd) left.
// The controlled player is home's striker; everyone else runs a small formation AI:
// chase the ball when it is loose or theirs to win, hold shape when it is not, and
// the keeper shadows the ball along his line. No offside, no fouls — first to the
// final whistle wins.

import {
  BALL, CELEBRATION_SECONDS, FIELD, FORMATION, GOAL, MATCH_SECONDS, PITCH, PLAYER, STEP,
} from './config.js';
import { range } from './random.js';

export const EVENT_GOAL = 1;
export const EVENT_OVER = 2;

const HOME_NUMBERS = [1, 2, 3, 8, 9];
const AWAY_NUMBERS = [1, 4, 5, 6, 10];

/** Pitch coordinates of a formation spot, mirrored for the team attacking left. */
function spot(team, index) {
  const f = FORMATION[index];
  const fx = team === 'home' ? f.x : 1 - f.x;
  return { x: PITCH.x + fx * PITCH.width, y: PITCH.y + f.y * PITCH.height };
}

function makePlayer(team, index) {
  const at = spot(team, index);
  return {
    team,
    index,
    role: FORMATION[index].role,
    number: team === 'home' ? HOME_NUMBERS[index] : AWAY_NUMBERS[index],
    x: at.x,
    y: at.y,
    homeX: at.x,
    homeY: at.y,
    faceX: team === 'home' ? 1 : -1,
    faceY: 0,
    speed: FORMATION[index].role === 'GK' ? PLAYER.keeperSpeed : PLAYER.aiSpeed,
    tackleAt: -10,
  };
}

export function createWorld(random) {
  const state = {
    players: [],
    ball: { x: 0, y: 0, vx: 0, vy: 0, owner: null, freeAt: 0 },
    score: { home: 0, away: 0 },
    /** Match stats for the full-time screen: shots and passes, per team. */
    stats: { shots: { home: 0, away: 0 }, passes: { home: 0, away: 0 } },
    clock: MATCH_SECONDS,
    phase: 'kickoff',
    phaseTime: 1.0,
    time: 0,
    lastGoal: null,
    message: '',
  };
  for (let i = 0; i < 5; i += 1) state.players.push(makePlayer('home', i));
  for (let i = 0; i < 5; i += 1) state.players.push(makePlayer('away', i));
  /** The player the human controls: home's striker. */
  state.controlled = state.players[4];

  function centreSpot() {
    return { x: PITCH.x + PITCH.width / 2, y: PITCH.y + PITCH.height / 2 };
  }

  /** Back to formation for a kickoff; `team` takes the ball at the centre. */
  function resetForKickoff(team) {
    for (const player of state.players) {
      player.x = player.homeX;
      player.y = player.homeY;
      player.faceX = player.team === 'home' ? 1 : -1;
      player.faceY = 0;
    }
    const spot = centreSpot();
    state.ball.x = spot.x;
    state.ball.y = spot.y;
    state.ball.vx = 0;
    state.ball.vy = 0;
    state.ball.freeAt = state.time + 0.2;
    const taker = state.players.find((p) => p.team === team && p.role === 'FW');
    state.ball.owner = taker;
    state.phase = 'kickoff';
    state.phaseTime = 1.0;
    state.message = team === 'home' ? 'Ember FC kick off' : 'Harbor Utd kick off';
  }

  function goalLine(team) {
    return team === 'home' ? PITCH.x + PITCH.width : PITCH.x;
  }

  /**
   * Kick the ball toward the opponent's goal. A keeper's clearance is a kick too,
   * but it is not a shot on the scoresheet, so it passes countShot=false.
   */
  function shoot(player, countShot = true) {
    if (countShot) state.stats.shots[player.team] += 1;
    const goalX = goalLine(player.team);
    // Aim for the corner away from the keeper: he starts near the ball's line,
    // so a shot at the middle of the goal is his to gather.
    const keeper = state.players.find((p) => p.team !== player.team && p.role === 'GK');
    const midY = PITCH.y + PITCH.height / 2;
    const awaySide = keeper && keeper.y < midY ? 1 : -1;
    const goalY = midY + awaySide * range(random, GOAL.halfHeight * 0.55, GOAL.halfHeight * 0.85);
    const dx = goalX - player.x;
    const dy = goalY - player.y;
    const length = Math.hypot(dx, dy) || 1;
    state.ball.vx = (dx / length) * PLAYER.shotPower;
    state.ball.vy = (dy / length) * PLAYER.shotPower;
    state.ball.owner = null;
    state.ball.freeAt = state.time + 0.18;
  }

  function pass(player, move) {
    let best = null;
    let bestScore = -Infinity;
    const dirX = move.x !== 0 || move.y !== 0 ? move.x : player.faceX;
    const dirY = move.x !== 0 || move.y !== 0 ? move.y : player.faceY;
    for (const mate of state.players) {
      if (mate.team !== player.team || mate === player) continue;
      const dx = mate.x - player.x;
      const dy = mate.y - player.y;
      const dist = Math.hypot(dx, dy) || 1;
      // Prefer a mate roughly in the chosen direction, and one making a forward run.
      const align = (dx * dirX + dy * dirY) / dist;
      const forward = player.team === 'home' ? dx : -dx;
      const score = align * 2 + forward / 400 - dist / 900;
      if (score > bestScore) {
        bestScore = score;
        best = mate;
      }
    }
    if (!best) return;
    state.stats.passes[player.team] += 1;
    const dx = best.x - player.x;
    const dy = best.y - player.y;
    const dist = Math.hypot(dx, dy) || 1;
    state.ball.vx = (dx / dist) * PLAYER.passPower;
    state.ball.vy = (dy / dist) * PLAYER.passPower;
    state.ball.owner = null;
    state.ball.freeAt = state.time + 0.12;
  }

  function movePlayer(player, mx, my, dt) {
    const length = Math.hypot(mx, my);
    if (length < 0.01) return;
    const speed = player.speed * (state.ball.owner === player ? 0.9 : 1);
    const nx = (mx / length) * speed * dt;
    const ny = (my / length) * speed * dt;
    player.x = Math.min(PITCH.x + PITCH.width, Math.max(PITCH.x, player.x + nx));
    player.y = Math.min(PITCH.y + PITCH.height, Math.max(PITCH.y, player.y + ny));
    player.faceX = mx / length;
    player.faceY = my / length;
  }

  /** Where an AI player wants to be: chase, support, or hold its formation spot. */
  function aiMove(player) {
    const ball = state.ball;
    const ourBall = ball.owner !== null && ball.owner.team === player.team;
    const theirBall = ball.owner !== null && ball.owner.team !== player.team;
    const loose = ball.owner === null;
    const goalX = goalLine(player.team === 'home' ? 'away' : 'home');

    if (player.role === 'GK') {
      const ownLineX = player.team === 'home' ? PITCH.x : PITCH.x + PITCH.width;
      // A shot flying at his goal: cut across to where it will cross the line.
      // He reads it well, but not perfectly — and he only reacts once the ball
      // is live again, so a corner-bound shot beats a keeper who guessed a step
      // the wrong way, which is what makes shooting pay.
      if (ball.owner === null && Math.abs(ball.vx) > 200 && state.time > ball.freeAt) {
        const towardGoal = player.team === 'home' ? ball.vx < 0 : ball.vx > 0;
        if (towardGoal) {
          const seconds = (ownLineX - ball.x) / ball.vx;
          if (seconds > 0 && seconds < 0.75) {
            const midY = PITCH.y + PITCH.height / 2;
            const predictedY = Math.min(
              midY + GOAL.halfHeight,
              Math.max(midY - GOAL.halfHeight, ball.y + ball.vy * seconds),
            ) + range(random, -34, 34);
            return { x: ownLineX - player.x, y: predictedY - player.y };
          }
        }
      }
      // A loose ball close by and slow enough to gather: come and claim it.
      if (loose && Math.hypot(ball.x - player.x, ball.y - player.y) < 70
        && Math.hypot(ball.vx, ball.vy) < 320) {
        return { x: ball.x - player.x, y: ball.y - player.y };
      }
      // Otherwise shadow the ball along the line, staying near the middle: a
      // keeper glued to the ball's line would smother every shot at him.
      const midY = PITCH.y + PITCH.height / 2;
      const targetY = midY + (ball.y - midY) * 0.35;
      const nearOwnGoal = player.team === 'home'
        ? ball.x < PITCH.x + 220
        : ball.x > PITCH.x + PITCH.width - 220;
      const out = nearOwnGoal ? 34 : 10;
      const targetX = player.team === 'home' ? PITCH.x + out : PITCH.x + PITCH.width - out;
      return { x: targetX - player.x, y: targetY - player.y };
    }

    if (loose) {
      // Nearest outfield player on each side hunts the loose ball; the rest hold shape.
      let nearest = true;
      for (const mate of state.players) {
        if (mate.team !== player.team || mate.role === 'GK' || mate === player) continue;
        if (Math.hypot(ball.x - mate.x, ball.y - mate.y) < Math.hypot(ball.x - player.x, ball.y - player.y)) nearest = false;
      }
      if (nearest) return { x: ball.x - player.x, y: ball.y - player.y };
      return { x: player.homeX - player.x, y: player.homeY - player.y };
    }

    if (ourBall) {
      if (ball.owner === player) {
        // The carrier drives at the goal; a defender will have to take it off him.
        return { x: goalX - player.x, y: (PITCH.y + PITCH.height / 2) - player.y };
      }
      // Support: push upfield of the ball, spread across the pitch.
      const up = player.team === 'home' ? 90 : -90;
      return { x: player.homeX + up - player.x, y: player.homeY - player.y };
    }

    if (theirBall) {
      // The nearest player presses the carrier; the rest drop back to their shape.
      // One presser, not two: a carrier mobbed by two never reaches shooting range.
      let nearest = true;
      for (const mate of state.players) {
        if (mate.team !== player.team || mate.role === 'GK' || mate === player) continue;
        const dMate = Math.hypot(ball.owner.x - mate.x, ball.owner.y - mate.y);
        const dMine = Math.hypot(ball.owner.x - player.x, ball.owner.y - player.y);
        if (dMate < dMine) nearest = false;
      }
      if (nearest) return { x: ball.owner.x - player.x, y: ball.owner.y - player.y };
      const back = player.team === 'home' ? -60 : 60;
      return { x: player.homeX + back - player.x, y: player.homeY - player.y };
    }
    return { x: 0, y: 0 };
  }

  function stepBall(dt) {
    const ball = state.ball;
    if (ball.owner) {
      // Dribbled just ahead of the carrier's feet.
      ball.x = ball.owner.x + ball.owner.faceX * BALL.dribbleOffset;
      ball.y = ball.owner.y + ball.owner.faceY * BALL.dribbleOffset;
      ball.vx = 0;
      ball.vy = 0;
      return;
    }
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    const drag = BALL.friction ** (dt / STEP);
    ball.vx *= drag;
    ball.vy *= drag;
    if (Math.hypot(ball.vx, ball.vy) > BALL.maxSpeed) {
      const s = BALL.maxSpeed / Math.hypot(ball.vx, ball.vy);
      ball.vx *= s;
      ball.vy *= s;
    }
    const top = PITCH.y + BALL.radius;
    const bottom = PITCH.y + PITCH.height - BALL.radius;
    if (ball.y < top) {
      ball.y = top;
      ball.vy = Math.abs(ball.vy) * 0.7;
    } else if (ball.y > bottom) {
      ball.y = bottom;
      ball.vy = -Math.abs(ball.vy) * 0.7;
    }
    const left = PITCH.x + BALL.radius;
    const right = PITCH.x + PITCH.width - BALL.radius;
    const midY = PITCH.y + PITCH.height / 2;
    const inMouth = Math.abs(ball.y - midY) < GOAL.halfHeight - BALL.radius * 0.4;
    if (ball.x < left) {
      if (inMouth && ball.vx < 0) return 'away';
      ball.x = left;
      ball.vx = Math.abs(ball.vx) * 0.7;
    } else if (ball.x > right) {
      if (inMouth && ball.vx > 0) return 'home';
      ball.x = right;
      ball.vx = -Math.abs(ball.vx) * 0.7;
    }
    return null;
  }

  function tryPickups() {
    const ball = state.ball;
    if (ball.owner || state.time < ball.freeAt) return;
    let best = null;
    let bestDist = Infinity;
    for (const player of state.players) {
      const d = Math.hypot(ball.x - player.x, ball.y - player.y);
      if (d < PLAYER.radius + BALL.radius + 4 && d < bestDist) {
        best = player;
        bestDist = d;
      }
    }
    if (best) {
      ball.owner = best;
      ball.vx = 0;
      ball.vy = 0;
    }
  }

  function tryTackles() {
    const ball = state.ball;
    if (!ball.owner) return;
    const carrier = ball.owner;
    for (const player of state.players) {
      if (player.team === carrier.team) continue;
      if (state.time - player.tackleAt < 0.8) continue;
      const d = Math.hypot(carrier.x - player.x, carrier.y - player.y);
      if (d < PLAYER.tackleRange) {
        player.tackleAt = state.time;
        // The ball pops loose away from the tackler — a 50/50, not a gift, and
        // never a shot: tackles beside the goal must not score by themselves.
        const dx = carrier.x - player.x;
        const dy = carrier.y - player.y;
        const len = Math.hypot(dx, dy) || 1;
        ball.owner = null;
        ball.vx = (dx / len) * 210 + range(random, -40, 40);
        ball.vy = (dy / len) * 210 + range(random, -40, 40);
        ball.freeAt = state.time + 0.25;
        return;
      }
    }
  }

  function scoreGoal(team) {
    state.score[team] += 1;
    state.lastGoal = team;
    state.phase = 'goal';
    state.phaseTime = CELEBRATION_SECONDS;
    state.message = team === 'home' ? 'GOAL! Ember FC score!' : 'GOAL! Harbor Utd score!';
    state.ball.owner = null;
    state.ball.vx = 0;
    state.ball.vy = 0;
  }

  /**
   * Advance the match one fixed step. `move` is the controlled striker's direction,
   * `actions` a bitmask (1 shoot, 2 pass) — in demo mode the striker is AI-driven
   * and the clock never runs, for the title-screen attract game.
   */
  function step(dt, move, actions, demo) {
    state.time += dt;
    if (state.phase === 'over') return 0;
    if (state.phase === 'goal') {
      state.phaseTime -= dt;
      if (state.phaseTime <= 0) resetForKickoff(state.lastGoal === 'home' ? 'away' : 'home');
      return 0;
    }
    if (state.phase === 'kickoff') {
      state.phaseTime -= dt;
      if (state.phaseTime <= 0) {
        state.phase = 'play';
        state.message = '';
      }
    }
    if (state.phase === 'play' && !demo) {
      state.clock -= dt;
      if (state.clock <= 0) {
        state.clock = 0;
        state.phase = 'over';
        state.message = 'Full time';
        return EVENT_OVER;
      }
    }

    const controlled = state.controlled;
    let controlMove = move;
    let controlActions = actions;
    if (demo || state.phase !== 'play') {
      const auto = aiMove(controlled);
      controlMove = auto;
      controlActions = 0;
      if (demo && state.ball.owner === controlled) {
        const goalX = goalLine('home');
        if (Math.abs(goalX - controlled.x) < 320) controlActions = 1;
      }
    }
    if (state.phase === 'play') {
      if ((controlActions & 1) && state.ball.owner === controlled) shoot(controlled);
      else if ((controlActions & 2) && state.ball.owner === controlled) pass(controlled, controlMove);
    }

    // AI carriers decide before anyone moves: a keeper clears upfield the moment
    // he gathers the ball; any other carrier in range shoots, and a defender or
    // midfielder further out sometimes picks a forward pass instead of dribbling
    // on into the press — goals come from shots, not from scrums.
    if (state.phase === 'play') {
      const midY = PITCH.y + PITCH.height / 2;
      for (const player of state.players) {
        if (player === controlled && !demo) continue;
        if (state.ball.owner !== player) continue;
        const gx = goalLine(player.team);
        if (player.role === 'GK') shoot(player, false);
        else if (Math.abs(gx - player.x) < 320 && Math.abs(player.y - midY) < 200) shoot(player);
        else if ((player.role === 'DF' || player.role === 'MF') && random() < 0.35) {
          pass(player, { x: player.team === 'home' ? 1 : -1, y: 0 });
        }
      }
    }

    for (const player of state.players) {
      if (player === controlled && state.phase === 'play' && !demo) {
        movePlayer(player, controlMove.x, controlMove.y, dt);
      } else {
        const auto = aiMove(player);
        movePlayer(player, auto.x, auto.y, dt);
      }
    }

    const goal = stepBall(dt);
    if (goal) {
      scoreGoal(goal);
      return EVENT_GOAL;
    }
    tryPickups();
    tryTackles();
    return 0;
  }

  function reset() {
    state.score.home = 0;
    state.score.away = 0;
    state.stats.shots.home = 0;
    state.stats.shots.away = 0;
    state.stats.passes.home = 0;
    state.stats.passes.away = 0;
    state.clock = MATCH_SECONDS;
    state.lastGoal = null;
    state.time = 0;
    resetForKickoff('home');
  }

  reset();

  return { state, step, reset, resetForKickoff };
}

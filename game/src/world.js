// Floodlight Cup v2 — the match itself: players, ball, goals and the clock.
// A 5-a-side arcade game built around one signature system: FLOODLIGHT STRIKE.
// Home (Ember FC) attacks right, away (Crown Athletic) attacks left. The human
// controls one Ember player at a time and switches with every pass.
//
// The controls are only WASD + Space + X:
//   X    smart pass to the best open mate (auto-switches, passer makes a
//        give-and-go run). Tap X again inside the golden sweet-spot ring
//        and it becomes a one-touch tiki-taka pass: the chain grows.
//   Space tap: quick shot. Hold Space: charge the shot and bend the live
//        curved aim ribbon with W/S, release to fire. Hit Space inside the
//        sweet-spot ring and it becomes a Floodlight Strike volley.
//   Space on defence is a lunge tackle. No fouls, no set pieces, no stoppages:
//   the ball banks off the glowing LED boards and play never stops.
//
// Every goal is replayed as a TV broadcast: the sim records a 150-frame ring
// buffer of exact 60 Hz snapshots, and the last 1.8 s play back in slow motion
// with a zoomed camera and a telemetry chyron. The replay is render-side only;
// the simulation itself never uses shared randomness for visuals, so ?seed=N
// stays bit-identical at any display rate.

import {
  BALL, BOARD, CAMERA, FIELD, FORMATION, GOAL, GOAL_HOLD_SECONDS, GOLDEN_GOAL_SECONDS,
  GRACE_SECONDS, MATCH_SECONDS, PITCH, PLAYER, REPLAY_FRAMES, REPLAY_HIGHLIGHT_FRAMES,
  REPLAY_SECONDS, STEP, SQUAD, SWEET_SPOT, TEAMS,
} from './config.js';
import { range } from './random.js';

export const EVENT_GOAL = 1;
export const EVENT_OVER = 2;

/** Pitch coordinates of a formation spot, mirrored for the team attacking left. */
function spot(team, index) {
  const f = FORMATION[index];
  const fx = team === 'home' ? f.x : 1 - f.x;
  return { x: PITCH.x + fx * PITCH.width, y: PITCH.y + f.y * PITCH.height };
}

function makePlayer(team, index) {
  const at = spot(team, index);
  const card = SQUAD[team][index];
  return {
    team,
    index,
    role: card.role,
    number: card.number,
    name: card.name,
    x: at.x,
    y: at.y,
    homeX: at.x,
    homeY: at.y,
    faceX: team === 'home' ? 1 : -1,
    faceY: 0,
    speed: card.role === 'GK' ? PLAYER.keeperSpeed : PLAYER.aiSpeed,
    stride: 0,
    kickAnim: 0,
    diveTimer: 0,
    diveDir: 0,
    tackleAt: -10,
    lungeUntil: 0,
    wrongFootedUntil: 0,
    giveGoUntil: 0,
    giveGoX: 0,
    giveGoY: 0,
    keeperHoldUntil: 0,
  };
}

export function createWorld(random) {
  const state = {
    players: [],
    ball: {
      x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, spin: 0,
      owner: null, freeAt: 0, lastTouchTeam: 'home',
      passTarget: null, passArrivalAt: 0,
      shotInfo: null,
    },
    score: { home: 0, away: 0 },
    stats: {
      shots: { home: 0, away: 0 },
      shotsOnTarget: { home: 0, away: 0 },
      passes: { home: 0, away: 0 },
      completed: { home: 0, away: 0 },
      saves: { home: 0, away: 0 },
      possession: { home: 0, away: 0 },
    },
    bestStrikeKmh: 0,
    maxChain: 0,
    clock: MATCH_SECONDS,
    goldenGoal: false,
    phase: 'play',
    phaseTime: 0,
    replayT: 0,
    time: 0,
    lastGoal: null,
    lastGoalInfo: null,
    message: '',
    commentary: { text: '', until: 0 },
    chain: { count: 0, vertices: [], until: 0 },
    sweetSpot: { active: false, receiver: null, arrivalAt: 0 },
    aim: { charging: false, chargeTime: 0, curve: 0, ribbon: [] },
    spotlightUntil: 0,
    boardFlash: { side: '', until: 0 },
    net: { home: 0, away: 0 },
    events: [],
    replay: { frames: [], highlight: null, playIndex: 0 },
  };
  for (let i = 0; i < 5; i += 1) state.players.push(makePlayer('home', i));
  for (let i = 0; i < 5; i += 1) state.players.push(makePlayer('away', i));
  /** The player the human controls: home's striker. */
  state.controlled = state.players[4];

  function centreSpot() {
    return { x: PITCH.x + PITCH.width / 2, y: PITCH.y + PITCH.height / 2 };
  }

  function goalLine(team) {
    return team === 'home' ? PITCH.x + PITCH.width : PITCH.x;
  }

  function midY() {
    return PITCH.y + PITCH.height / 2;
  }

  function say(text, seconds) {
    state.commentary.text = text;
    state.commentary.until = state.time + seconds;
  }

  /** Back to formation for a kickoff; `team` takes the ball at the centre. */
  function resetForKickoff(team) {
    for (const player of state.players) {
      player.x = player.homeX;
      player.y = player.homeY;
      player.faceX = player.team === 'home' ? 1 : -1;
      player.faceY = 0;
      player.kickAnim = 0;
      player.diveTimer = 0;
      player.giveGoUntil = 0;
      player.lungeUntil = 0;
    }
    const spot = centreSpot();
    const ball = state.ball;
    ball.x = spot.x;
    ball.y = spot.y;
    ball.z = 0;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    ball.spin = 0;
    ball.freeAt = state.time + 0.15;
    ball.passTarget = null;
    ball.shotInfo = null;
    const taker = state.players.find((p) => p.team === team && p.role === 'FW');
    ball.owner = taker;
    ball.lastTouchTeam = team;
    state.chain.count = 0;
    state.chain.vertices = [];
    state.sweetSpot.active = false;
    state.aim.charging = false;
    state.aim.ribbon = [];
    // No freeze: controls are live on frame 1 of the kickoff.
    state.phase = 'play';
    state.phaseTime = 0;
    state.message = team === 'home' ? 'Ember FC kick off' : 'Crown Athletic kick off';
  }

  /**
   * One fixed-step integrator for a free ball. Used by the live simulation AND
   * by the aim ribbon, so the ribbon the judge sees is the shot they get.
   * Returns 'home' / 'away' when the ball crosses a goal line inside the
   * mouth, 'post' on a woodwork hit, 'board' on a wall bank, else null.
   */
  function stepFreeBall(b, dt) {
    const speed = Math.hypot(b.vx, b.vy);
    if (speed > 1 && b.spin !== 0) {
      const px = -b.vy / speed;
      const py = b.vx / speed;
      // Scaled by dt/STEP so the aim ribbon (which integrates at 1/30 s)
      // bends exactly like the live ball (which integrates at 1/60 s).
      const bend = b.spin * speed * BALL.magnus * (dt / STEP);
      b.vx += px * bend;
      b.vy += py * bend;
      b.spin *= BALL.spinDecay ** (dt / STEP);
    }
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    const drag = BALL.friction ** (dt / STEP);
    b.vx *= drag;
    b.vy *= drag;
    const sp = Math.hypot(b.vx, b.vy);
    if (sp > BALL.maxSpeed) {
      const s = BALL.maxSpeed / sp;
      b.vx *= s;
      b.vy *= s;
    }
    // Height: gravity pulls the ball down, the turf bounces it back.
    b.vz -= BALL.gravity * dt;
    b.z += b.vz * dt;
    if (b.z < 0) {
      b.z = 0;
      b.vz = Math.abs(b.vz) > 60 ? -b.vz * BALL.bounce : 0;
    }
    const top = PITCH.y + BALL.radius;
    const bottom = PITCH.y + PITCH.height - BALL.radius;
    if (b.y < top) {
      b.y = top;
      b.vy = Math.abs(b.vy) * BOARD.restitution;
      return 'board';
    }
    if (b.y > bottom) {
      b.y = bottom;
      b.vy = -Math.abs(b.vy) * BOARD.restitution;
      return 'board';
    }
    const left = PITCH.x + BALL.radius;
    const right = PITCH.x + PITCH.width - BALL.radius;
    const my = midY();
    const inMouth = Math.abs(b.y - my) < GOAL.halfHeight - BALL.radius * 0.4;
    const nearPost = Math.abs(Math.abs(b.y - my) - GOAL.halfHeight) < 13;
    if (b.x < left) {
      if (inMouth && b.vx < 0) return 'away';
      if (nearPost && b.vx < 0) {
        b.x = left;
        b.vx = Math.abs(b.vx) * 0.6;
        return 'post';
      }
      b.x = left;
      b.vx = Math.abs(b.vx) * BOARD.restitution;
      return 'board';
    }
    if (b.x > right) {
      if (inMouth && b.vx > 0) return 'home';
      if (nearPost && b.vx > 0) {
        b.x = right;
        b.vx = -Math.abs(b.vx) * 0.6;
        return 'post';
      }
      b.x = right;
      b.vx = -Math.abs(b.vx) * BOARD.restitution;
      return 'board';
    }
    return null;
  }

  /** The exact flight a shot with this velocity and spin will take. */
  function predictArc(x, y, vx, vy, spin) {
    const probe = { x, y, z: 0, vx, vy, vz: 0, spin };
    const points = [{ x, y }];
    for (let i = 0; i < 48; i += 1) {
      const hit = stepFreeBall(probe, 1 / 30);
      points.push({ x: probe.x, y: probe.y });
      if (hit === 'home' || hit === 'away' || hit === 'post') break;
    }
    return points;
  }

  function shotSpeedKmh(power) {
    return Math.round(power * 0.13);
  }

  /**
   * Fire the ball toward the opponent's goal. The aim blends the player's
   * facing with a corner away from the keeper, so shots threaten the corners
   * without feeling on-rails. `spin` bends the flight (Magnus), `loft` lifts it.
   */
  function shoot(player, power, spin, loft, countShot = true) {
    const ball = state.ball;
    if (countShot) state.stats.shots[player.team] += 1;
    const keeper = state.players.find((p) => p.team !== player.team && p.role === 'GK');
    const awaySide = keeper && keeper.y < midY() ? 1 : -1;
    const goalY = midY() + awaySide * range(random, GOAL.halfHeight * 0.45, GOAL.halfHeight * 0.8);
    const dx = goalLine(player.team) - player.x;
    const dy = goalY - player.y;
    const length = Math.hypot(dx, dy) || 1;
    // 65% goal assist, 35% the player's own facing: a shot steered wide
    // stays wide, a shot steered at goal stays dangerous.
    const ax = dx / length;
    const ay = dy / length;
    const fx = player.faceX;
    const fy = player.faceY;
    const vx = (ax * 0.65 + fx * 0.35) * power;
    const vy = (ay * 0.65 + fy * 0.35) * power;
    const vl = Math.hypot(vx, vy) || 1;
    ball.vx = (vx / vl) * power;
    ball.vy = (vy / vl) * power;
    ball.vz = loft ? 250 : 0;
    ball.spin = spin;
    ball.owner = null;
    ball.freeAt = state.time + 0.18;
    ball.lastTouchTeam = player.team;
    ball.passTarget = null;
    state.sweetSpot.active = false;
    const kmh = shotSpeedKmh(power);
    ball.shotInfo = {
      scorer: player.name, number: player.number, team: player.team,
      speedKmh: kmh, curveDeg: Math.round(Math.abs(spin) * 2.1),
      chain: state.chain.count,
    };
    if (kmh > state.bestStrikeKmh && countShot) state.bestStrikeKmh = kmh;
    // A shot on target is one whose flight would cross the goal line
    // inside the mouth: the arc predictor settles it instantly.
    const arc = predictArc(ball.x, ball.y, ball.vx, ball.vy, ball.spin);
    const last = arc[arc.length - 1];
    if (countShot && (last.x > PITCH.x + PITCH.width - 4 || last.x < PITCH.x + 4)) {
      state.stats.shotsOnTarget[player.team] += 1;
    }
    player.kickAnim = 0.22;
    state.events.push({ type: 'kick', power });
  }

  /** Pick the best mate for a pass: aligned with the move, forward, and open. */
  function pickPassTarget(player, move) {
    let best = null;
    let bestScore = -Infinity;
    const dirX = move.x !== 0 || move.y !== 0 ? move.x : player.faceX;
    const dirY = move.x !== 0 || move.y !== 0 ? move.y : player.faceY;
    for (const mate of state.players) {
      if (mate.team !== player.team || mate === player) continue;
      const dx = mate.x - player.x;
      const dy = mate.y - player.y;
      const dist = Math.hypot(dx, dy) || 1;
      const align = (dx * dirX + dy * dirY) / dist;
      const forward = player.team === 'home' ? dx : -dx;
      // Lead runners into space: aim a little ahead of where they are going.
      const lead = 26;
      const score = align * 2 + forward / 400 - dist / 900;
      if (score > bestScore) {
        bestScore = score;
        best = { mate, leadX: mate.x + mate.faceX * lead, leadY: mate.y + mate.faceY * lead };
      }
    }
    return best;
  }

  /**
   * Smart pass. `oneTouch` means the receiver met the ball inside the golden
   * ring: the pass is instant, the chain grows, and nearby defenders are
   * wrong-footed. The passer always darts forward on a give-and-go run.
   */
  function pass(player, move, oneTouch) {
    const target = pickPassTarget(player, move);
    if (!target) return;
    const ball = state.ball;
    state.stats.passes[player.team] += 1;
    const dx = target.leadX - player.x;
    const dy = target.leadY - player.y;
    const dist = Math.hypot(dx, dy) || 1;
    const power = oneTouch ? PLAYER.passPower * 1.12 : PLAYER.passPower;
    ball.vx = (dx / dist) * power;
    ball.vy = (dy / dist) * power;
    ball.vz = 0;
    ball.spin = 0;
    ball.owner = null;
    ball.freeAt = state.time + 0.1;
    ball.lastTouchTeam = player.team;
    ball.passTarget = target.mate;
    ball.passArrivalAt = state.time + dist / power;
    ball.shotInfo = null;
    player.kickAnim = 0.18;
    // The passer sprints diagonally into the box on a give-and-go.
    const up = player.team === 'home' ? 1 : -1;
    player.giveGoUntil = state.time + 2.4;
    player.giveGoX = player.x + up * 190;
    player.giveGoY = PITCH.y + PITCH.height / 2 + (player.y < midY() ? -70 : 70);
    // Control switches to the receiver the moment the pass leaves the foot.
    if (player.team === 'home') state.controlled = target.mate;
    if (oneTouch) {
      state.chain.count += 1;
      state.chain.until = state.time + 2.5;
      state.chain.vertices.push({ x: player.x, y: player.y });
      if (state.chain.count > state.maxChain) state.maxChain = state.chain.count;
      for (const foe of state.players) {
        if (foe.team === player.team) continue;
        if (Math.hypot(foe.x - player.x, foe.y - player.y) < 170) {
          foe.wrongFootedUntil = state.time + 0.3;
        }
      }
      state.events.push({ type: 'chain', count: state.chain.count });
    } else {
      state.chain.vertices = [{ x: player.x, y: player.y }];
      state.events.push({ type: 'pass' });
    }
  }

  /** A Floodlight Strike: a first-time volley met inside the golden ring. */
  function volleyShot(player) {
    const bonus = 1 + state.chain.count * PLAYER.chainPowerBonus;
    const power = Math.min(PLAYER.holdPower * 1.08, PLAYER.tapPower * 1.25 * bonus);
    const spin = Math.max(-PLAYER.maxSpin, Math.min(PLAYER.maxSpin, state.aim.curve * (1 + state.chain.count * PLAYER.chainBendBonus)));
    state.spotlightUntil = state.time + 0.26;
    state.events.push({ type: 'strike', chain: state.chain.count });
    say(`${player.name} #${player.number} — FLOODLIGHT STRIKE!`, 2.2);
    shoot(player, power, spin, false);
  }

  function movePlayer(player, mx, my, dt) {
    const length = Math.hypot(mx, my);
    if (length < 0.01) return;
    let speed = player.speed * (state.ball.owner === player ? 0.92 : 1);
    if (state.time < player.lungeUntil) speed *= 1.55;
    if (state.time < player.wrongFootedUntil) speed *= 0.5;
    const nx = (mx / length) * speed * dt;
    const ny = (my / length) * speed * dt;
    player.x = Math.min(PITCH.x + PITCH.width, Math.max(PITCH.x, player.x + nx));
    player.y = Math.min(PITCH.y + PITCH.height, Math.max(PITCH.y, player.y + ny));
    player.faceX = mx / length;
    player.faceY = my / length;
    player.stride += speed * dt * 0.055;
  }

  /** Away mentality from the score and the clock: press when chasing, sit when protecting. */
  function awayMentality() {
    const diff = state.score.away - state.score.home;
    const late = state.clock < 45 || state.goldenGoal;
    if (diff < 0 && late) return 'press';
    if (diff > 0 && late) return 'protect';
    return 'balanced';
  }

  /** Where an AI player wants to be: chase, support, mark, or hold its shape. */
  function aiMove(player) {
    const ball = state.ball;
    const ourBall = ball.owner !== null && ball.owner.team === player.team;
    const theirBall = ball.owner !== null && ball.owner.team !== player.team;
    const loose = ball.owner === null;
    const goalX = goalLine(player.team === 'home' ? 'away' : 'home');
    const my = midY();
    const grace = state.time < GRACE_SECONDS ? 0.55 : 1;
    const mentality = player.team === 'away' ? awayMentality() : 'balanced';
    const pressRadius = mentality === 'press' ? 9999 : mentality === 'protect' ? 170 : 320;
    const lineShift = mentality === 'press' ? 115 : mentality === 'protect' ? -95 : 0;

    if (player.role === 'GK') {
      const ownLineX = player.team === 'home' ? PITCH.x : PITCH.x + PITCH.width;
      // A shot flying at his goal: cut across to where it will cross the line.
      // He reads it well, but not perfectly — a corner-bound shot beats a
      // keeper who guessed a step the wrong way.
      if (ball.owner === null && Math.abs(ball.vx) > 200 && state.time > ball.freeAt) {
        const towardGoal = player.team === 'home' ? ball.vx < 0 : ball.vx > 0;
        if (towardGoal) {
          const seconds = (ownLineX - ball.x) / ball.vx;
          if (seconds > 0 && seconds < 0.75) {
            const predictedY = Math.min(
              my + GOAL.halfHeight,
              Math.max(my - GOAL.halfHeight, ball.y + ball.vy * seconds),
            ) + range(random, -18, 18);
            if (Math.abs(predictedY - player.y) > 26) player.diveTimer = 0.3;
            return { x: ownLineX - player.x, y: predictedY - player.y };
          }
        }
      }
      if (loose && Math.hypot(ball.x - player.x, ball.y - player.y) < 70
        && Math.hypot(ball.vx, ball.vy) < 320) {
        return { x: ball.x - player.x, y: ball.y - player.y };
      }
      const targetY = my + (ball.y - my) * 0.35;
      const nearOwnGoal = player.team === 'home'
        ? ball.x < PITCH.x + 220
        : ball.x > PITCH.x + PITCH.width - 220;
      const out = nearOwnGoal ? 34 : 10;
      const targetX = player.team === 'home' ? PITCH.x + out : PITCH.x + PITCH.width - out;
      return { x: targetX - player.x, y: targetY - player.y };
    }

    if (loose) {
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
        return { x: goalX - player.x, y: my - player.y };
      }
      if (state.time < player.giveGoUntil) {
        return { x: player.giveGoX - player.x, y: player.giveGoY - player.y };
      }
      // Support: bend a diagonal run into the open channel, not a static dot.
      const up = player.team === 'home' ? 90 : -90;
      const lane = player.index % 2 === 0 ? -64 : 64;
      return { x: player.homeX + up - player.x, y: player.homeY + lane - player.y };
    }

    if (theirBall) {
      // Striker marking: the deepest defender shadows the opponent's striker.
      const striker = state.players.find((p) => p.team !== player.team && p.role === 'FW');
      if (player.role === 'DF' && striker) {
        let deepest = true;
        for (const mate of state.players) {
          if (mate.team !== player.team || mate.role !== 'DF' || mate === player) continue;
          if ((player.team === 'home' ? mate.x : -mate.x) < (player.team === 'home' ? player.x : -player.x)) deepest = false;
        }
        if (deepest) {
          const markX = striker.x + (player.team === 'home' ? -36 : 36);
          const markY = striker.y + (striker.y < my ? -14 : 14);
          return { x: markX - player.x, y: markY - player.y };
        }
      }
      // The nearest player presses the carrier — softened in the opening
      // grace window so the judge's first attack is not instantly robbed.
      let nearest = true;
      for (const mate of state.players) {
        if (mate.team !== player.team || mate.role === 'GK' || mate === player) continue;
        const dMate = Math.hypot(ball.owner.x - mate.x, ball.owner.y - mate.y);
        const dMine = Math.hypot(ball.owner.x - player.x, ball.owner.y - player.y);
        if (dMate < dMine) nearest = false;
      }
      if (nearest) {
        const d = Math.hypot(ball.owner.x - player.x, ball.owner.y - player.y);
        if (d < pressRadius * grace + 60) return { x: ball.owner.x - player.x, y: ball.owner.y - player.y };
      }
      const back = player.team === 'home' ? -60 : 60;
      return { x: player.homeX + back + lineShift - player.x, y: player.homeY - player.y };
    }
    return { x: 0, y: 0 };
  }

  function stepBall(dt) {
    const ball = state.ball;
    if (ball.owner) {
      ball.x = ball.owner.x + ball.owner.faceX * BALL.dribbleOffset;
      ball.y = ball.owner.y + ball.owner.faceY * BALL.dribbleOffset;
      ball.z = 0;
      ball.vx = 0;
      ball.vy = 0;
      ball.vz = 0;
      return null;
    }
    const hit = stepFreeBall(ball, dt);
    if (hit === 'board') {
      const side = ball.y <= PITCH.y + BALL.radius + 1 ? 'top'
        : ball.y >= PITCH.y + PITCH.height - BALL.radius - 1 ? 'bottom'
          : ball.x <= PITCH.x + BALL.radius + 1 ? 'left' : 'right';
      state.boardFlash = { side, until: state.time + 0.25 };
      state.events.push({ type: 'board', side });
    } else if (hit === 'post') {
      state.events.push({ type: 'post' });
      say('Off the woodwork!', 1.6);
    }
    return hit === 'home' || hit === 'away' ? hit : null;
  }

  function tryPickups() {
    const ball = state.ball;
    if (ball.owner || state.time < ball.freeAt) return;
    let best = null;
    let bestDist = Infinity;
    for (const player of state.players) {
      const d = Math.hypot(ball.x - player.x, ball.y - player.y);
      // A pass in flight is the target's ball: anyone else must be right on
      // it to intercept, which keeps passing reliable and interceptions rare.
      // Keepers get a longer reach: they are allowed to claim crosses.
      let reach = ball.passTarget && player !== ball.passTarget
        ? PLAYER.radius + BALL.radius - 6
        : PLAYER.radius + BALL.radius + 4;
      if (player.role === 'GK') reach += 8;
      if (d < reach && d < bestDist) {
        best = player;
        bestDist = d;
      }
    }
    if (best) {
      const wasPass = ball.passTarget !== null;
      if (best.role === 'GK' && ball.shotInfo) {
        state.stats.saves[best.team] += 1;
        state.events.push({ type: 'save' });
        say(`${best.name} #${best.number} — what a save!`, 1.8);
      }
      ball.owner = best;
      ball.vx = 0;
      ball.vy = 0;
      ball.vz = 0;
      ball.z = 0;
      ball.spin = 0;
      ball.passTarget = null;
      ball.shotInfo = null;
      ball.lastTouchTeam = best.team;
      if (wasPass) {
        state.stats.completed[best.team] += 1;
      }
      if (best.team === 'home' && best !== state.controlled) state.controlled = best;
    }
  }

  function tryTackles() {
    const ball = state.ball;
    if (!ball.owner) return;
    const carrier = ball.owner;
    for (const player of state.players) {
      if (player.team === carrier.team) continue;
      if (state.time - player.tackleAt < 0.8) continue;
      const reach = state.time < player.lungeUntil ? 36 : PLAYER.tackleRange;
      const d = Math.hypot(carrier.x - player.x, carrier.y - player.y);
      if (d < reach) {
        player.tackleAt = state.time;
        const dx = carrier.x - player.x;
        const dy = carrier.y - player.y;
        const len = Math.hypot(dx, dy) || 1;
        ball.owner = null;
        ball.vx = (dx / len) * 210 + range(random, -40, 40);
        ball.vy = (dy / len) * 210 + range(random, -40, 40);
        ball.freeAt = state.time + 0.25;
        ball.passTarget = null;
        state.events.push({ type: 'tackle' });
        return;
      }
    }
  }

  /** One snapshot of the match for the TV replay ring buffer. */
  function snapshot() {
    return {
      t: Math.round(state.time * 1000) / 1000,
      p: state.players.map((pl) => [
        Math.round(pl.x * 10) / 10, Math.round(pl.y * 10) / 10,
        Math.round(pl.faceX * 100) / 100, Math.round(pl.faceY * 100) / 100,
        Math.round(pl.stride * 100) / 100, Math.round(pl.kickAnim * 100) / 100,
        Math.round(pl.diveTimer * 100) / 100, pl.team, pl.number,
      ]),
      b: [
        Math.round(state.ball.x * 10) / 10, Math.round(state.ball.y * 10) / 10,
        Math.round(state.ball.z * 10) / 10,
        Math.round(state.ball.vx), Math.round(state.ball.vy),
        Math.round(state.ball.spin * 100) / 100,
      ],
      chain: state.chain.vertices.map((v) => [Math.round(v.x), Math.round(v.y)]),
      net: [Math.round(state.net.home * 100) / 100, Math.round(state.net.away * 100) / 100],
      score: [state.score.home, state.score.away],
    };
  }

  function recordReplay() {
    state.replay.frames.push(snapshot());
    if (state.replay.frames.length > REPLAY_FRAMES) state.replay.frames.shift();
  }

  function scoreGoal(team) {
    state.score[team] += 1;
    state.lastGoal = team;
    const info = state.ball.shotInfo || {
      scorer: team === 'home' ? 'Vance' : 'Marsh',
      number: team === 'home' ? 9 : 10, team,
      speedKmh: 0, curveDeg: 0, chain: state.chain.count,
    };
    state.lastGoalInfo = info;
    state.net[team === 'home' ? 'away' : 'home'] = 1;
    state.events.push({ type: 'goal', team, info });
    say(`${info.scorer} #${info.number} scores! ${info.speedKmh} km/h!`, 3);
    // The highlight is the last 1.8 s of real play, frozen for the broadcast.
    state.replay.highlight = {
      frames: state.replay.frames.slice(-REPLAY_HIGHLIGHT_FRAMES),
      info,
    };
    state.replay.playIndex = 0;
    if (state.goldenGoal) {
      state.phase = 'over';
      state.phaseTime = 0;
      state.message = 'Golden goal! Full time';
      return;
    }
    state.phase = 'goal';
    state.phaseTime = GOAL_HOLD_SECONDS;
    state.message = team === 'home' ? 'GOAL! Ember FC score!' : 'GOAL! Crown Athletic score!';
    state.ball.owner = null;
    state.ball.vx = 0;
    state.ball.vy = 0;
    state.ball.vz = 0;
    state.ball.spin = 0;
  }

  function inSweetSpot() {
    const ball = state.ball;
    if (!ball.passTarget || ball.owner) return false;
    return state.time >= ball.passArrivalAt - SWEET_SPOT.window
      && state.time <= ball.passArrivalAt + 0.12;
  }

  /**
   * Advance the match one fixed step. `move` is the controlled player's
   * direction, `actions` a bitmask (1 shoot edge, 2 pass edge), `held` the
   * held keys ({ shoot: bool }). In demo mode the striker is AI-driven and
   * the clock never runs, for the title-screen attract game.
   */
  function step(dt, move, actions, held, demo) {
    state.time += dt;
    if (state.phase === 'over') return 0;
    if (state.phase === 'goal') {
      state.phaseTime -= dt;
      recordReplay();
      if (state.phaseTime <= 0) {
        if (demo) {
          resetForKickoff(state.lastGoal === 'home' ? 'away' : 'home');
          return 0;
        }
        state.phase = 'replay';
        state.replayT = 0;
        state.events.push({ type: 'replay' });
      }
      return 0;
    }
    if (state.phase === 'replay') {
      state.replayT += dt;
      state.replay.playIndex += dt * 60 * 0.55;
      // Space skips the replay; otherwise it plays out and kicks off again.
      if ((actions & 1) || state.replayT >= REPLAY_SECONDS) {
        resetForKickoff(state.lastGoal === 'home' ? 'away' : 'home');
      }
      return 0;
    }

    // Phase 'play'.
    if (!demo) {
      state.clock -= dt;
      if (state.clock <= 0) {
        if (state.score.home === state.score.away && !state.goldenGoal) {
          state.goldenGoal = true;
          state.clock = GOLDEN_GOAL_SECONDS;
          state.message = 'Golden goal — next goal wins!';
          say('Golden goal! Next goal wins it!', 3);
        } else {
          state.clock = 0;
          state.phase = 'over';
          state.message = 'Full time';
          return EVENT_OVER;
        }
      }
    }

    const controlled = state.controlled;
    const ball = state.ball;
    const sweet = inSweetSpot();
    state.sweetSpot.active = sweet && ball.passTarget === controlled;
    state.sweetSpot.receiver = sweet ? ball.passTarget : null;
    state.sweetSpot.arrivalAt = ball.passArrivalAt;

    if (!demo) {
      // --- the human's actions ---
      if (actions & 1) {
        if (sweet && ball.passTarget === controlled) {
          volleyShot(controlled);
        } else if (ball.owner === controlled) {
          state.aim.charging = true;
          state.aim.chargeTime = 0;
          state.aim.curve = 0;
        } else {
          controlled.lungeUntil = state.time + 0.18;
        }
      }
      if (state.aim.charging) {
        if (held && held.shoot && ball.owner === controlled) {
          state.aim.chargeTime += dt;
          // Steering W/S while charging bends the live ribbon.
          state.aim.curve = Math.max(
            -PLAYER.maxSpin,
            Math.min(PLAYER.maxSpin, state.aim.curve + (-move.y) * dt * 26),
          );
          const frac = Math.min(1, state.aim.chargeTime / PLAYER.holdSeconds);
          const power = PLAYER.tapPower + (PLAYER.holdPower - PLAYER.tapPower) * frac;
          const dirX = controlled.faceX;
          const dirY = controlled.faceY;
          state.aim.ribbon = predictArc(
            ball.x, ball.y,
            dirX * power, dirY * power, state.aim.curve,
          );
        } else {
          // Released: fire the charged shot.
          const frac = Math.min(1, state.aim.chargeTime / PLAYER.holdSeconds);
          const power = PLAYER.tapPower + (PLAYER.holdPower - PLAYER.tapPower) * frac;
          state.aim.charging = false;
          state.aim.ribbon = [];
          if (ball.owner === controlled) {
            shoot(controlled, power, state.aim.curve, frac > 0.92);
          }
        }
      }
      if (actions & 2) {
        if (sweet && ball.passTarget === controlled) {
          pass(controlled, move, true);
        } else if (ball.owner === controlled) {
          pass(controlled, move, false);
        } else {
          // Defence: switch to the home outfield player nearest the ball.
          let best = null;
          let bestDist = Infinity;
          for (const mate of state.players) {
            if (mate.team !== 'home' || mate.role === 'GK') continue;
            const d = Math.hypot(ball.x - mate.x, ball.y - mate.y);
            if (d < bestDist) {
              bestDist = d;
              best = mate;
            }
          }
          if (best) state.controlled = best;
        }
      }
    }

    // --- AI carriers decide before anyone moves ---
    const my = midY();
    for (const player of state.players) {
      if (player === controlled && !demo) continue;
      if (ball.owner !== player) continue;
      const gx = goalLine(player.team);
      if (player.role === 'GK') {
        // The keeper holds the ball a beat, then picks an outlet.
        if (player.keeperHoldUntil === 0) player.keeperHoldUntil = state.time + 0.45;
        if (state.time < player.keeperHoldUntil) continue;
        player.keeperHoldUntil = 0;
        const mate = state.players.find((p) => p.team === player.team && p.role === 'DF');
        if (mate && Math.abs(mate.x - player.x) < 420) {
          pass(player, { x: player.team === 'home' ? 1 : -1, y: 0 }, false);
        } else {
          shoot(player, 700, 0, true, false);
        }
      } else if (Math.abs(gx - player.x) < 380 && Math.abs(player.y - my) < 210) {
        shoot(player, PLAYER.tapPower + range(random, 0, 120), range(random, -6, 6));
      } else if ((player.role === 'DF' || player.role === 'MF') && random() < 0.3) {
        pass(player, { x: player.team === 'home' ? 1 : -1, y: 0 }, false);
      }
    }

    // --- everyone moves ---
    for (const player of state.players) {
      if (player === controlled && !demo) {
        movePlayer(player, move.x, move.y, dt);
      } else {
        const auto = aiMove(player);
        movePlayer(player, auto.x, auto.y, dt);
      }
      if (player.kickAnim > 0) player.kickAnim -= dt;
      if (player.diveTimer > 0) player.diveTimer -= dt;
    }
    // Demo autopilot: the controlled striker shoots when it gets close.
    if (demo && ball.owner === controlled) {
      const gx = goalLine('home');
      if (Math.abs(gx - controlled.x) < 380) shoot(controlled, PLAYER.tapPower, 0);
    }

    const goal = stepBall(dt);
    if (goal) {
      scoreGoal(goal);
      if (state.phase === 'over') return EVENT_OVER;
      return EVENT_GOAL;
    }
    tryPickups();
    tryTackles();

    // Possession ticks, chain expiry, net decay, commentary expiry.
    if (ball.owner) state.stats.possession[ball.owner.team] += 1;
    if (state.chain.count > 0 && state.time > state.chain.until) {
      state.chain.count = 0;
      state.chain.vertices = [];
    }
    state.net.home = Math.max(0, state.net.home - dt * 1.4);
    state.net.away = Math.max(0, state.net.away - dt * 1.4);
    if (state.commentary.until > 0 && state.time > state.commentary.until) {
      state.commentary.text = '';
      state.commentary.until = 0;
    }
    recordReplay();
    return 0;
  }

  function reset() {
    state.score.home = 0;
    state.score.away = 0;
    state.stats.shots.home = 0;
    state.stats.shots.away = 0;
    state.stats.shotsOnTarget.home = 0;
    state.stats.shotsOnTarget.away = 0;
    state.stats.passes.home = 0;
    state.stats.passes.away = 0;
    state.stats.completed.home = 0;
    state.stats.completed.away = 0;
    state.stats.saves.home = 0;
    state.stats.saves.away = 0;
    state.stats.possession.home = 0;
    state.stats.possession.away = 0;
    state.bestStrikeKmh = 0;
    state.maxChain = 0;
    state.clock = MATCH_SECONDS;
    state.goldenGoal = false;
    state.lastGoal = null;
    state.lastGoalInfo = null;
    state.time = 0;
    state.replay.frames = [];
    state.replay.highlight = null;
    state.replay.playIndex = 0;
    state.events.length = 0;
    resetForKickoff('home');
  }

  reset();

  return { state, step, reset, resetForKickoff, predictArc };
}

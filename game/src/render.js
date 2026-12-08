// Floodlight Cup v2 — everything the eye sees, drawn on one canvas.
// A broadcast camera glides and zooms (1.07x in play, 1.48x for replays),
// players are articulated footballers with swinging boots and diving
// keepers, and every goal gets a TV replay with on-pitch telemetry and a
// lower-third chyron. The title screen leaves 80% of the live pitch open.

import {
  BALL, CAMERA, FIELD, FONT, GOAL, PALETTE, PITCH, PLAYER, SWEET_SPOT, TEAMS,
} from './config.js';
import { createRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function formatClock(seconds) {
  const total = Math.max(0, Math.ceil(seconds));
  const minutes = Math.floor(total / 60);
  const secs = total % 60;
  return `${minutes}:${String(secs).padStart(2, '0')}`;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  // The crowd is fixed at boot (one seeded shuffle), so the dots never flicker
  // between frames: the same seat keeps the same shirt every frame.
  const crowd = [];
  const crowdRandom = createRandom(20261207);
  const crowdColours = ['#e5484d', '#a855f7', '#ffd166', '#f8fafc', '#f97316', '#22c55e'];
  for (let i = 0; i < 340; i += 1) {
    const top = i % 2 === 0;
    crowd.push({
      x: 24 + crowdRandom() * (FIELD.width - 48),
      y: top ? 10 + crowdRandom() * (PITCH.y - 34)
        : PITCH.y + PITCH.height + 24 + crowdRandom() * (FIELD.height - PITCH.y - PITCH.height - 34),
      colour: crowdColours[Math.floor(crowdRandom() * crowdColours.length)],
      phase: crowdRandom() * Math.PI * 2,
    });
  }

  function baseScale() {
    return Math.min(window.innerWidth / FIELD.width, window.innerHeight / FIELD.height);
  }

  function resize() {
    const scale = baseScale();
    canvas.width = Math.round(FIELD.width * scale * (window.devicePixelRatio || 1));
    canvas.height = Math.round(FIELD.height * scale * (window.devicePixelRatio || 1));
    canvas.style.width = `${Math.round(FIELD.width * scale)}px`;
    canvas.style.height = `${Math.round(FIELD.height * scale)}px`;
  }

  /** Set the transform for the world (camera) or the HUD (base, no camera). */
  function setWorldTransform(focusX, focusY, zoom, shake) {
    const scale = (canvas.width / FIELD.width) * zoom;
    const sx = shake ? shake.x : 0;
    const sy = shake ? shake.y : 0;
    ctx.setTransform(
      scale, 0, 0, scale,
      canvas.width / 2 - (focusX + sx) * scale,
      canvas.height / 2 - (focusY + sy) * scale,
    );
  }

  function setBaseTransform() {
    ctx.setTransform(canvas.width / FIELD.width, 0, 0, canvas.height / FIELD.height, 0, 0);
  }

  function drawStands(cheer) {
    ctx.fillStyle = PALETTE.night;
    ctx.fillRect(-200, -200, FIELD.width + 400, FIELD.height + 400);
    // Volumetric floodlight cones from the four corners.
    for (const [x, y, dir] of [
      [70, 40, 1], [FIELD.width - 70, 40, -1],
      [70, FIELD.height - 40, 1], [FIELD.width - 70, FIELD.height - 40, -1],
    ]) {
      const glow = ctx.createRadialGradient(x, y, 4, x, y, 150);
      glow.addColorStop(0, 'rgba(255,244,200,0.5)');
      glow.addColorStop(1, 'rgba(255,244,200,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(x - 150, y - 150, 300, 300);
      ctx.fillStyle = '#fff7d6';
      ctx.fillRect(x - 14, y - 4, 28, 8);
    }
    ctx.fillStyle = PALETTE.stand;
    ctx.fillRect(-200, -200, FIELD.width + 400, PITCH.y - 14 + 200);
    ctx.fillRect(-200, PITCH.y + PITCH.height + 14, FIELD.width + 400, FIELD.height - PITCH.y - PITCH.height + 200);
    for (const dot of crowd) {
      const bounce = cheer ? Math.abs(Math.sin(dot.phase + cheer * 6)) * 4 : 0;
      ctx.fillStyle = dot.colour;
      ctx.globalAlpha = 0.75;
      ctx.beginPath();
      ctx.arc(dot.x, dot.y - bounce, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawPitch(boardFlash) {
    for (let i = 0; i < 10; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? PALETTE.grassA : PALETTE.grassB;
      ctx.fillRect(PITCH.x + (i * PITCH.width) / 10, PITCH.y, PITCH.width / 10, PITCH.height);
    }
    ctx.strokeStyle = PALETTE.line;
    ctx.lineWidth = 3;
    ctx.strokeRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
    ctx.beginPath();
    ctx.moveTo(PITCH.x + PITCH.width / 2, PITCH.y);
    ctx.lineTo(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height / 2, 78, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height / 2, 4, 0, Math.PI * 2);
    ctx.fillStyle = PALETTE.line;
    ctx.fill();
    for (const side of [0, 1]) {
      const x = side === 0 ? PITCH.x : PITCH.x + PITCH.width - 168;
      ctx.strokeRect(x, PITCH.y + 118, 168, PITCH.height - 236);
      const sx = side === 0 ? PITCH.x : PITCH.x + PITCH.width - 64;
      ctx.strokeRect(sx, PITCH.y + 196, 64, PITCH.height - 392);
    }
    for (const [cx, cy, a0] of [
      [PITCH.x, PITCH.y, 0],
      [PITCH.x + PITCH.width, PITCH.y, Math.PI / 2],
      [PITCH.x + PITCH.width, PITCH.y + PITCH.height, Math.PI],
      [PITCH.x, PITCH.y + PITCH.height, -Math.PI / 2],
    ]) {
      ctx.beginPath();
      ctx.arc(cx, cy, 18, a0, a0 + Math.PI / 2);
      ctx.stroke();
    }
    // Glowing LED perimeter boards: the ball banks off them, and the segment
    // that was just hit flashes electric gold.
    const flash = boardFlash || { side: '', until: 0 };
    const flashOn = (side) => flash.side === side;
    ctx.lineWidth = 5;
    const boards = [
      { side: 'top', x0: PITCH.x, y0: PITCH.y, x1: PITCH.x + PITCH.width, y1: PITCH.y },
      { side: 'bottom', x0: PITCH.x, y0: PITCH.y + PITCH.height, x1: PITCH.x + PITCH.width, y1: PITCH.y + PITCH.height },
      { side: 'left', x0: PITCH.x, y0: PITCH.y, x1: PITCH.x, y1: PITCH.y + PITCH.height },
      { side: 'right', x0: PITCH.x + PITCH.width, y0: PITCH.y, x1: PITCH.x + PITCH.width, y1: PITCH.y + PITCH.height },
    ];
    for (const b of boards) {
      ctx.strokeStyle = flashOn(b.side) ? PALETTE.gold : 'rgba(103,232,249,0.55)';
      ctx.beginPath();
      ctx.moveTo(b.x0, b.y0);
      ctx.lineTo(b.x1, b.y1);
      ctx.stroke();
    }
    ctx.lineWidth = 3;
  }

  function drawGoals(net) {
    const my = PITCH.y + PITCH.height / 2;
    for (const side of [0, 1]) {
      const x = side === 0 ? PITCH.x - GOAL.depth : PITCH.x + PITCH.width;
      const bulge = (side === 0 ? net.away : net.home) * 14;
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(x - (side === 0 ? bulge : 0), my - GOAL.halfHeight, GOAL.depth + bulge, GOAL.halfHeight * 2);
      ctx.strokeStyle = PALETTE.net;
      ctx.lineWidth = 1;
      for (let i = 1; i < 5; i += 1) {
        const nx = x + (i * (GOAL.depth + bulge)) / 5;
        ctx.beginPath();
        ctx.moveTo(nx, my - GOAL.halfHeight);
        ctx.lineTo(nx, my + GOAL.halfHeight);
        ctx.stroke();
      }
      for (let i = 1; i < 8; i += 1) {
        const ny = my - GOAL.halfHeight + (i * GOAL.halfHeight * 2) / 8;
        ctx.beginPath();
        ctx.moveTo(x - (side === 0 ? bulge : 0), ny);
        ctx.lineTo(x + GOAL.depth + (side === 1 ? bulge : 0), ny);
        ctx.stroke();
      }
      ctx.fillStyle = PALETTE.post;
      ctx.fillRect(side === 0 ? PITCH.x - 4 : PITCH.x + PITCH.width, my - GOAL.halfHeight - 3, 4, GOAL.halfHeight * 2 + 6);
    }
  }

  /** An articulated top-down footballer: shirt, shoulders, head, swinging boots. */
  function drawPlayer(player, controlled, isCarrier) {
    const team = TEAMS[player.team];
    const diving = player.diveTimer > 0;
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(player.x + 3, player.y + PLAYER.radius * 0.75, PLAYER.radius * 0.9, PLAYER.radius * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
    if (controlled) {
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(player.x, player.y, PLAYER.radius + 7, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = PALETTE.gold;
      ctx.beginPath();
      ctx.moveTo(player.x, player.y - PLAYER.radius - 16);
      ctx.lineTo(player.x - 7, player.y - PLAYER.radius - 26);
      ctx.lineTo(player.x + 7, player.y - PLAYER.radius - 26);
      ctx.closePath();
      ctx.fill();
    }
    const swing = Math.sin(player.stride) * 7;
    const px = -player.faceY;
    const py = player.faceX;
    // Swinging boots: two small dark boots striding perpendicular to facing.
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(player.x - px * 4, player.y - py * 4);
    ctx.lineTo(player.x - px * 4 + player.faceX * (PLAYER.radius + swing), player.y - py * 4 + player.faceY * (PLAYER.radius + swing));
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(player.x + px * 4, player.y + py * 4);
    ctx.lineTo(player.x + px * 4 + player.faceX * (PLAYER.radius - swing), player.y + py * 4 + player.faceY * (PLAYER.radius - swing));
    ctx.stroke();
    // Shirt disc (stretched sideways when the keeper dives).
    ctx.fillStyle = team.colour;
    ctx.beginPath();
    if (diving) ctx.ellipse(player.x, player.y, PLAYER.radius + 9, PLAYER.radius * 0.62, 0, 0, Math.PI * 2);
    else ctx.arc(player.x, player.y, PLAYER.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = team.dark;
    ctx.lineWidth = 2;
    ctx.stroke();
    // Shoulders: two trim dots across the facing axis.
    ctx.fillStyle = team.trim;
    ctx.beginPath();
    ctx.arc(player.x - px * 6, player.y - py * 6, 3, 0, Math.PI * 2);
    ctx.arc(player.x + px * 6, player.y + py * 6, 3, 0, Math.PI * 2);
    ctx.fill();
    // Head + number.
    ctx.fillStyle = '#f8d7a0';
    ctx.beginPath();
    ctx.arc(player.x + player.faceX * 2, player.y + player.faceY * 2, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 11px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(player.number), player.x, player.y + PLAYER.radius + 11);
    if (player.kickAnim > 0) {
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(player.x, player.y, PLAYER.radius + 3 + (0.22 - player.kickAnim) * 40, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (isCarrier) {
      ctx.fillStyle = 'rgba(8,12,24,0.85)';
      roundRect(ctx, player.x - 34, player.y + PLAYER.radius + 18, 68, 18, 9);
      ctx.fill();
      ctx.fillStyle = PALETTE.text;
      ctx.font = `bold 11px ${FONT}`;
      ctx.fillText(`${player.name} #${player.number}`, player.x, player.y + PLAYER.radius + 27);
    }
  }

  function drawBall(ball) {
    // The shadow stays on the turf; the ball rises with its height.
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(ball.x + 2, ball.y + BALL.radius * 0.8, BALL.radius * 0.9, BALL.radius * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
    const by = ball.y - (ball.z || 0) * 0.35;
    ctx.fillStyle = PALETTE.ball;
    ctx.beginPath();
    ctx.arc(ball.x, by, BALL.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(ball.x, by, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawSweetSpot(state) {
    const spot = state.sweetSpot;
    if (!spot.active || !spot.receiver) return;
    const ball = state.ball;
    const frac = Math.max(0, Math.min(1, (spot.arrivalAt - state.time) / SWEET_SPOT.window));
    const radius = SWEET_SPOT.ringEnd + (SWEET_SPOT.ringStart - SWEET_SPOT.ringEnd) * frac;
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 3;
    ctx.globalAlpha = 0.65 + 0.35 * (1 - frac);
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `bold 13px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('VOLLEY!', ball.x, ball.y - radius - 10);
  }

  function drawAimRibbon(state) {
    const aim = state.aim;
    if (!aim.charging || aim.ribbon.length < 2) return;
    const frac = Math.min(1, aim.chargeTime / 0.55);
    ctx.strokeStyle = `rgba(255,209,102,${0.55 + 0.45 * frac})`;
    ctx.lineWidth = 3 + frac * 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(aim.ribbon[0].x, aim.ribbon[0].y);
    for (let i = 1; i < aim.ribbon.length; i += 1) ctx.lineTo(aim.ribbon[i].x, aim.ribbon[i].y);
    ctx.stroke();
    // Charge meter above the shooter's head.
    const me = state.controlled;
    const w = 54;
    ctx.fillStyle = 'rgba(8,12,24,0.8)';
    roundRect(ctx, me.x - w / 2, me.y - PLAYER.radius - 34, w, 8, 4);
    ctx.fill();
    ctx.fillStyle = frac > 0.92 ? '#f97316' : PALETTE.gold;
    roundRect(ctx, me.x - w / 2 + 1, me.y - PLAYER.radius - 33, (w - 2) * frac, 6, 3);
    ctx.fill();
  }

  function drawChain(state) {
    const chain = state.chain;
    if (chain.vertices.length < 1) return;
    ctx.strokeStyle = 'rgba(255,209,102,0.75)';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(chain.vertices[0].x, chain.vertices[0].y);
    for (let i = 1; i < chain.vertices.length; i += 1) ctx.lineTo(chain.vertices[i].x, chain.vertices[i].y);
    ctx.lineTo(state.ball.x, state.ball.y);
    ctx.stroke();
    ctx.setLineDash([]);
    if (chain.count > 0) {
      ctx.fillStyle = PALETTE.gold;
      ctx.font = `bold 15px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(`CHAIN x${chain.count + 1}`, FIELD.width / 2, 78);
    }
  }

  function drawSpotlight(state) {
    if (state.time >= state.spotlightUntil) return;
    const me = state.controlled;
    ctx.fillStyle = 'rgba(4,6,14,0.28)';
    ctx.fillRect(-200, -200, FIELD.width + 400, FIELD.height + 400);
    const cone = ctx.createRadialGradient(me.x, me.y, 10, me.x, me.y, 260);
    cone.addColorStop(0, 'rgba(255,244,200,0.55)');
    cone.addColorStop(1, 'rgba(255,244,200,0)');
    ctx.fillStyle = cone;
    ctx.beginPath();
    ctx.arc(me.x, me.y, 260, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawFx(fx) {
    if (!fx) return;
    for (const p of fx.particles) {
      ctx.globalAlpha = Math.max(0, 1 - p.age / p.life);
      ctx.fillStyle = p.colour;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;
    for (const p of fx.popups) {
      const rise = p.age * 34;
      ctx.globalAlpha = Math.max(0, 1 - p.age / p.life);
      ctx.fillStyle = p.colour;
      ctx.font = `bold 22px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(p.text, p.x, p.y - rise);
    }
    ctx.globalAlpha = 1;
  }

  function drawScoreboard(state) {
    const w = 470;
    const h = 46;
    const x = (FIELD.width - w) / 2;
    const y = 12;
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, x, y, w, h, 10);
    ctx.fill();
    ctx.font = `bold 20px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = TEAMS.home.colour;
    ctx.fillText('EMB', x + 52, y + h / 2);
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(`${state.score.home}  –  ${state.score.away}`, x + w / 2, y + h / 2);
    ctx.fillStyle = TEAMS.away.colour;
    ctx.fillText('CRW', x + w - 52, y + h / 2);
    ctx.font = `bold 13px ${FONT}`;
    ctx.fillStyle = state.goldenGoal ? PALETTE.gold : PALETTE.muted;
    ctx.fillText(state.goldenGoal ? 'GOLDEN GOAL' : formatClock(state.clock), x + w / 2, y + h - 4);
    if (state.commentary.text) {
      ctx.font = `14px ${FONT}`;
      ctx.fillStyle = 'rgba(238,241,245,0.9)';
      ctx.fillText(state.commentary.text, FIELD.width / 2, y + h + 18);
    }
  }

  function drawBanner(lines, sub) {
    const w = 580;
    const h = sub ? 132 : 96;
    const x = (FIELD.width - w) / 2;
    const y = (FIELD.height - h) / 2 - 40;
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, x, y, w, h, 14);
    ctx.fill();
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 2;
    roundRect(ctx, x, y, w, h, 14);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 34px ${FONT}`;
    ctx.textBaseline = 'middle';
    ctx.fillText(lines, x + w / 2, sub ? y + 44 : y + h / 2);
    if (sub) {
      ctx.font = `17px ${FONT}`;
      ctx.fillStyle = PALETTE.muted;
      ctx.fillText(sub, x + w / 2, y + 92);
    }
  }

  function drawHint(text) {
    ctx.font = `15px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(238,241,245,0.85)';
    ctx.fillText(text, FIELD.width / 2, FIELD.height - 18);
  }

  /** The TV replay frame: a snapshot from the highlight buffer, zoomed in. */
  function drawReplayFrame(frame, info, playIndex) {
    const players = frame.p.map((p) => ({
      x: p[0], y: p[1], faceX: p[2], faceY: p[3], stride: p[4],
      kickAnim: p[5], diveTimer: p[6], team: p[7], number: p[8],
      name: '', role: '', index: 0, homeX: p[0], homeY: p[1],
    }));
    const ball = {
      x: frame.b[0], y: frame.b[1], z: frame.b[2],
      vx: frame.b[3], vy: frame.b[4], spin: frame.b[5],
    };
    const net = { home: frame.net[0], away: frame.net[1] };
    drawStands(1);
    drawPitch({ side: '', until: 0 });
    drawGoals(net);
    // Telemetry: the golden pass-chain vectors and the curved shot arc.
    if (frame.chain.length > 0) {
      ctx.strokeStyle = 'rgba(255,209,102,0.85)';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(frame.chain[0][0], frame.chain[0][1]);
      for (let i = 1; i < frame.chain.length; i += 1) ctx.lineTo(frame.chain[i][0], frame.chain[i][1]);
      ctx.lineTo(ball.x, ball.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    for (const player of players) drawPlayer(player, false, false);
    drawBall(ball);
    // Lower-third chyron.
    const w = 560;
    const h = 52;
    const x = (FIELD.width - w) / 2;
    const y = FIELD.height - h - 26;
    ctx.fillStyle = 'rgba(8,12,24,0.88)';
    roundRect(ctx, x, y, w, h, 10);
    ctx.fill();
    ctx.fillStyle = PALETTE.gold;
    ctx.fillRect(x, y, 6, h);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 19px ${FONT}`;
    const chainText = info.chain > 0 ? ` · ${info.chain + 1}-PASS VOLLEY` : '';
    ctx.fillText(`${info.scorer.toUpperCase()} #${info.number} · ${info.speedKmh} KM/H · CURVE ${info.curveDeg}°${chainText}`, x + 20, y + h / 2);
    // REPLAY bug, top-left.
    ctx.fillStyle = 'rgba(8,12,24,0.85)';
    roundRect(ctx, 24, 24, 118, 34, 8);
    ctx.fill();
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(42, 41, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 16px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText('REPLAY', 56, 42);
    void playIndex;
  }

  function draw(state, screen, best, extras) {
    resize();
    const fx = extras && extras.fx;
    const cheer = state.phase === 'goal' || state.phase === 'replay' ? 1 : 0;
    if (screen === SCREEN_PLAY && state.phase === 'replay' && state.replay.highlight) {
      // Broadcast replay: zoomed camera on the highlight frame.
      const hl = state.replay.highlight;
      const idx = Math.min(hl.frames.length - 1, Math.floor(state.replay.playIndex));
      const frame = hl.frames[idx] || hl.frames[hl.frames.length - 1];
      const focusX = (frame.b[0] + PITCH.x + PITCH.width / 2) / 2;
      const focusY = frame.b[1];
      setWorldTransform(focusX, focusY, CAMERA.replayZoom, fx ? fx.shakeOffset() : null);
      drawReplayFrame(frame, hl.info, state.replay.playIndex);
      setBaseTransform();
      drawScoreboard(state);
      drawHint('Space to skip the replay');
      return;
    }

    // Live play camera: glide between the controlled player and the ball.
    const me = state.controlled;
    const focusX = (me.x * 0.45 + state.ball.x * 0.55);
    const focusY = (me.y * 0.45 + state.ball.y * 0.55);
    setWorldTransform(focusX, focusY, CAMERA.playZoom, fx ? fx.shakeOffset() : null);
    drawStands(cheer);
    drawPitch(state.boardFlash);
    drawGoals(state.net);
    drawChain(state);
    drawAimRibbon(state);
    for (const player of state.players) {
      if (player !== state.controlled) drawPlayer(player, false, state.ball.owner === player);
    }
    drawPlayer(state.controlled, true, state.ball.owner === state.controlled);
    drawBall(state.ball);
    drawSweetSpot(state);
    drawSpotlight(state);
    drawFx(fx);
    setBaseTransform();
    drawScoreboard(state);

    if (screen === SCREEN_TITLE) {
      // 80% open title: the live attract match stays visible behind a slim crest.
      ctx.fillStyle = 'rgba(8,12,24,0.35)';
      ctx.fillRect(0, 0, FIELD.width, 120);
      ctx.textAlign = 'center';
      ctx.fillStyle = PALETTE.gold;
      ctx.font = `bold 52px ${FONT}`;
      ctx.fillText('FLOODLIGHT CUP', FIELD.width / 2, 62);
      ctx.fillStyle = PALETTE.text;
      ctx.font = `20px ${FONT}`;
      ctx.fillText('Ember FC  vs  Crown Athletic  ·  5-a-side under the lights', FIELD.width / 2, 96);
      const pillW = 320;
      const pillH = 44;
      const px = (FIELD.width - pillW) / 2;
      const py = FIELD.height - 108;
      ctx.fillStyle = 'rgba(8,12,24,0.85)';
      roundRect(ctx, px, py, pillW, pillH, 22);
      ctx.fill();
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 2;
      roundRect(ctx, px, py, pillW, pillH, 22);
      ctx.stroke();
      ctx.fillStyle = PALETTE.text;
      ctx.font = `bold 19px ${FONT}`;
      ctx.textBaseline = 'middle';
      ctx.fillText('PRESS SPACE TO KICK OFF', FIELD.width / 2, py + pillH / 2);
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `16px ${FONT}`;
      ctx.fillText('WASD move  ·  X pass  ·  Space shoot', FIELD.width / 2, py + pillH + 26);
      if (best > 0) {
        ctx.fillStyle = PALETTE.gold;
        ctx.font = `16px ${FONT}`;
        ctx.fillText(`Best win so far: by ${best} goal${best === 1 ? '' : 's'}`, FIELD.width / 2, py + pillH + 52);
      }
    } else if (screen === SCREEN_PAUSED) {
      drawBanner('Paused', 'Press P or Space to keep playing');
    } else if (state.phase === 'goal') {
      drawBanner(state.message, `${TEAMS.home.short} ${state.score.home} – ${state.score.away} ${TEAMS.away.short}`);
    } else if (screen === SCREEN_OVER) {
      const home = state.score.home;
      const away = state.score.away;
      const result = home > away ? 'Ember FC win!' : away > home ? 'Crown Athletic win!' : 'A draw under the lights';
      drawBanner('Full time', `${result}   ${TEAMS.home.short} ${home} – ${away} ${TEAMS.away.short}`);
      ctx.textAlign = 'center';
      ctx.fillStyle = PALETTE.gold;
      ctx.font = `bold 20px ${FONT}`;
      ctx.fillText(`BEST STRIKE ${state.bestStrikeKmh} KM/H    ·    MAX CHAIN x${state.maxChain + 1}`, FIELD.width / 2, 420);
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `16px ${FONT}`;
      const possTotal = Math.max(1, state.stats.possession.home + state.stats.possession.away);
      const possHome = Math.round((state.stats.possession.home / possTotal) * 100);
      ctx.fillText(
        `Shots ${state.stats.shots.home} (${state.stats.shotsOnTarget.home} on target) – ${state.stats.shots.away} (${state.stats.shotsOnTarget.away})`
        + `    ·    Passes ${state.stats.passes.home} – ${state.stats.passes.away}`
        + `    ·    Possession ${possHome}% – ${100 - possHome}%`,
        FIELD.width / 2,
        452,
      );
      ctx.fillStyle = PALETTE.text;
      ctx.font = `17px ${FONT}`;
      ctx.fillText('Press R for a rematch', FIELD.width / 2, 486);
    }
    if (screen === SCREEN_PLAY && state.phase === 'play') {
      drawHint('WASD move  ·  X pass  ·  Space shoot  ·  P pause');
    }
  }

  return { draw, resize };
}

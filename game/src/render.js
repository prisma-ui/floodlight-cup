// Floodlight Cup — everything the eye sees, drawn on one canvas.
// Night match under floodlights: dark stands with a dotted crowd, a striped
// pitch, two goals with nets, and a scoreboard bar. Players are shirt-coloured
// discs with numbers and soft shadows; the controlled striker gets a gold ring
// and a marker, so the eye always finds its player.

import { BALL, FIELD, FONT, GOAL, PALETTE, PITCH, PLAYER, TEAMS } from './config.js';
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
  const crowdColours = ['#e5484d', '#3b82f6', '#ffd166', '#f8fafc', '#f97316', '#22c55e'];
  for (let i = 0; i < 340; i += 1) {
    const top = i % 2 === 0;
    crowd.push({
      x: 24 + crowdRandom() * (FIELD.width - 48),
      y: top ? 10 + crowdRandom() * (PITCH.y - 34)
        : PITCH.y + PITCH.height + 24 + crowdRandom() * (FIELD.height - PITCH.y - PITCH.height - 34),
      colour: crowdColours[Math.floor(crowdRandom() * crowdColours.length)],
    });
  }

  function resize() {
    const scale = Math.min(window.innerWidth / FIELD.width, window.innerHeight / FIELD.height);
    canvas.width = Math.round(FIELD.width * scale * (window.devicePixelRatio || 1));
    canvas.height = Math.round(FIELD.height * scale * (window.devicePixelRatio || 1));
    canvas.style.width = `${Math.round(FIELD.width * scale)}px`;
    canvas.style.height = `${Math.round(FIELD.height * scale)}px`;
    ctx.setTransform(canvas.width / FIELD.width, 0, 0, canvas.height / FIELD.height, 0, 0);
  }

  function drawStands() {
    ctx.fillStyle = PALETTE.night;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    // Floodlight glow in the four corners.
    for (const [x, y] of [[70, 40], [FIELD.width - 70, 40], [70, FIELD.height - 40], [FIELD.width - 70, FIELD.height - 40]]) {
      const glow = ctx.createRadialGradient(x, y, 4, x, y, 130);
      glow.addColorStop(0, 'rgba(255,244,200,0.5)');
      glow.addColorStop(1, 'rgba(255,244,200,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(x - 130, y - 130, 260, 260);
      ctx.fillStyle = '#fff7d6';
      ctx.fillRect(x - 14, y - 4, 28, 8);
    }
    // Crowd: two stands of coloured dots above and below the pitch, fixed at boot.
    ctx.fillStyle = PALETTE.stand;
    ctx.fillRect(0, 0, FIELD.width, PITCH.y - 14);
    ctx.fillRect(0, PITCH.y + PITCH.height + 14, FIELD.width, FIELD.height - PITCH.y - PITCH.height - 14);
    for (const dot of crowd) {
      ctx.fillStyle = dot.colour;
      ctx.globalAlpha = 0.75;
      ctx.beginPath();
      ctx.arc(dot.x, dot.y, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawPitch() {
    // Mowing stripes, then the white markings.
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
    // Penalty boxes and six-yard boxes, both ends.
    for (const side of [0, 1]) {
      const x = side === 0 ? PITCH.x : PITCH.x + PITCH.width - 168;
      ctx.strokeRect(x, PITCH.y + 118, 168, PITCH.height - 236);
      const sx = side === 0 ? PITCH.x : PITCH.x + PITCH.width - 64;
      ctx.strokeRect(sx, PITCH.y + 196, 64, PITCH.height - 392);
    }
    // Corner arcs.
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
  }

  function drawGoals() {
    const midY = PITCH.y + PITCH.height / 2;
    for (const side of [0, 1]) {
      const x = side === 0 ? PITCH.x - GOAL.depth : PITCH.x + PITCH.width;
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(x, midY - GOAL.halfHeight, GOAL.depth, GOAL.halfHeight * 2);
      ctx.strokeStyle = PALETTE.net;
      ctx.lineWidth = 1;
      for (let i = 1; i < 5; i += 1) {
        ctx.beginPath();
        ctx.moveTo(x + (i * GOAL.depth) / 5, midY - GOAL.halfHeight);
        ctx.lineTo(x + (i * GOAL.depth) / 5, midY + GOAL.halfHeight);
        ctx.stroke();
      }
      for (let i = 1; i < 8; i += 1) {
        ctx.beginPath();
        ctx.moveTo(x, midY - GOAL.halfHeight + (i * GOAL.halfHeight * 2) / 8);
        ctx.lineTo(x + GOAL.depth, midY - GOAL.halfHeight + (i * GOAL.halfHeight * 2) / 8);
        ctx.stroke();
      }
      ctx.fillStyle = PALETTE.post;
      ctx.fillRect(side === 0 ? PITCH.x - 4 : PITCH.x + PITCH.width, midY - GOAL.halfHeight - 3, 4, GOAL.halfHeight * 2 + 6);
    }
  }

  function drawPlayer(player, controlled) {
    const team = TEAMS[player.team];
    // Soft shadow, then the shirt disc, then the number.
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(player.x + 3, player.y + PLAYER.radius * 0.75, PLAYER.radius * 0.9, PLAYER.radius * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
    if (controlled) {
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(player.x, player.y, PLAYER.radius + 6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = PALETTE.gold;
      ctx.beginPath();
      ctx.moveTo(player.x, player.y - PLAYER.radius - 16);
      ctx.lineTo(player.x - 7, player.y - PLAYER.radius - 26);
      ctx.lineTo(player.x + 7, player.y - PLAYER.radius - 26);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = team.colour;
    ctx.beginPath();
    ctx.arc(player.x, player.y, PLAYER.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = team.dark;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 13px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(player.number), player.x, player.y + 0.5);
    // A short tick shows which way the player faces.
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(player.x, player.y);
    ctx.lineTo(player.x + player.faceX * (PLAYER.radius + 6), player.y + player.faceY * (PLAYER.radius + 6));
    ctx.stroke();
  }

  function drawBall(ball) {
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(ball.x + 2, ball.y + BALL.radius * 0.8, BALL.radius * 0.9, BALL.radius * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.ball;
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, BALL.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawScoreboard(state) {
    const w = 460;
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
    ctx.fillText('HAR', x + w - 52, y + h / 2);
    // The clock sits under the score, smaller, so the bar stays readable at a glance.
    ctx.font = `bold 13px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(formatClock(state.clock), x + w / 2, y + h - 4);
  }

  function drawBanner(lines, sub) {
    const w = 560;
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

  function draw(state, screen, best) {
    resize();
    drawStands();
    drawPitch();
    drawGoals();
    // The controlled striker is drawn last, on top of any scrum: the eye must
    // always find its player, even when two players contest the same ball.
    for (const player of state.players) {
      if (player !== state.controlled) drawPlayer(player, false);
    }
    drawPlayer(state.controlled, true);
    drawBall(state.ball);
    drawScoreboard(state);

    if (screen === SCREEN_TITLE) {
      ctx.fillStyle = 'rgba(8,12,24,0.55)';
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
      ctx.textAlign = 'center';
      ctx.fillStyle = PALETTE.gold;
      ctx.font = `bold 64px ${FONT}`;
      ctx.fillText('FLOODLIGHT CUP', FIELD.width / 2, 218);
      ctx.fillStyle = PALETTE.text;
      ctx.font = `24px ${FONT}`;
      ctx.fillText('Ember FC  vs  Harbor Utd  ·  5-a-side under the lights', FIELD.width / 2, 262);
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `18px ${FONT}`;
      ctx.fillText('You are Ember’s No. 9. Dribble, pass and shoot — most goals in 2:00 wins.', FIELD.width / 2, 300);
      ctx.fillStyle = PALETTE.text;
      ctx.font = `bold 20px ${FONT}`;
      ctx.fillText('Press SPACE or click to kick off', FIELD.width / 2, 360);
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `16px ${FONT}`;
      ctx.fillText('Move: WASD / arrows   ·   Shoot: Space   ·   Pass: X / click   ·   Pause: P   ·   Mute: M', FIELD.width / 2, 400);
      if (best > 0) {
        ctx.fillStyle = PALETTE.gold;
        ctx.font = `16px ${FONT}`;
        ctx.fillText(`Best win so far: by ${best} goal${best === 1 ? '' : 's'}`, FIELD.width / 2, 436);
      }
    } else if (screen === SCREEN_PAUSED) {
      drawBanner('Paused', 'Press P or Space to keep playing');
    } else if (state.phase === 'goal') {
      drawBanner(state.message, `${TEAMS.home.short} ${state.score.home} – ${state.score.away} ${TEAMS.away.short}`);
    } else if (state.phase === 'kickoff' && screen === SCREEN_PLAY) {
      ctx.textAlign = 'center';
      ctx.fillStyle = PALETTE.text;
      ctx.font = `bold 22px ${FONT}`;
      ctx.fillText(state.message, FIELD.width / 2, 108);
    } else if (screen === SCREEN_OVER) {
      const home = state.score.home;
      const away = state.score.away;
      const result = home > away ? 'Ember FC win!' : away > home ? 'Harbor Utd win!' : 'A draw under the lights';
      drawBanner('Full time', `${result}   ${TEAMS.home.short} ${home} – ${away} ${TEAMS.away.short}   ·   Press R for a rematch`);
      // Match stats under the banner: shots and passes, home first.
      ctx.textAlign = 'center';
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `16px ${FONT}`;
      ctx.fillText(
        `Shots ${state.stats.shots.home} – ${state.stats.shots.away}    ·    Passes ${state.stats.passes.home} – ${state.stats.passes.away}`,
        FIELD.width / 2,
        428,
      );
    }
    if (screen === SCREEN_PLAY && state.phase === 'play') {
      drawHint('WASD / arrows to move · Space to shoot · X / click to pass · P to pause');
    }
  }

  return { draw, resize };
}

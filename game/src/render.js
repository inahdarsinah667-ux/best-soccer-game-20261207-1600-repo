// Sunday League Chaos — everything the eye sees: the ground, the rain,
// the crowd, the players, the ball and the scoreboard. No game logic here.

import {
  BALL_R, CANVAS_H, CANVAS_W, GOAL_DEPTH, GOAL_MOUTH, PITCH, PLAYER_R,
  TEAMS, fmtClock, mulberry32,
} from './config.js';
import { goalMouth } from './physics.js';

// The ground dressing is seeded once, so every render of the same match
// shows the same mud patches, puddles and crowd faces.
const rng = mulberry32(20261207);
const mudPatches = Array.from({ length: 26 }, () => ({
  x: PITCH.x + rng() * PITCH.w,
  y: PITCH.y + rng() * PITCH.h,
  rx: 14 + rng() * 42,
  ry: 6 + rng() * 16,
  a: 0.10 + rng() * 0.16,
}));
const puddles = Array.from({ length: 9 }, () => ({
  x: PITCH.x + rng() * PITCH.w,
  y: PITCH.y + rng() * PITCH.h,
  rx: 10 + rng() * 22,
  ry: 4 + rng() * 7,
}));
const crowdDots = [];
{
  const colours = ['#e8b64c', '#d94f3d', '#4c7dd9', '#e8e8e8', '#7ac74f', '#c96fd0', '#e8a34c'];
  // Four stands of supporters around the pitch.
  for (let i = 0; i < 220; i++) {
    const side = i % 4;
    let x, y;
    if (side === 0) { x = 14 + rng() * (CANVAS_W - 28); y = 14 + rng() * 62; }
    else if (side === 1) { x = 14 + rng() * (CANVAS_W - 28); y = CANVAS_H - 76 + rng() * 62; }
    else if (side === 2) { x = 8 + rng() * 44; y = PITCH.y + rng() * PITCH.h; }
    else { x = CANVAS_W - 52 + rng() * 44; y = PITCH.y + rng() * PITCH.h; }
    crowdDots.push({ x, y, c: colours[Math.floor(rng() * colours.length)], r: 2.4 + rng() * 2.2 });
  }
}
const rainDrops = Array.from({ length: 130 }, () => ({
  x: rng() * CANVAS_W, y: rng() * CANVAS_H, len: 8 + rng() * 10, v: 7 + rng() * 5,
}));

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawPitch(ctx) {
  // Surroundings: dark grass and the running track beyond the stands.
  ctx.fillStyle = '#1d4a24';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  // Mowing stripes, alternating light and dark green.
  const stripes = 10;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#3d8a3a' : '#357a33';
    ctx.fillRect(PITCH.x + (PITCH.w / stripes) * i, PITCH.y, PITCH.w / stripes + 1, PITCH.h);
  }

  // Sunday-league mud and puddles.
  for (const m of mudPatches) {
    ctx.fillStyle = `rgba(101, 67, 33, ${m.a})`;
    ctx.beginPath(); ctx.ellipse(m.x, m.y, m.rx, m.ry, 0, 0, Math.PI * 2); ctx.fill();
  }
  for (const p of puddles) {
    ctx.fillStyle = 'rgba(180, 210, 235, 0.35)';
    ctx.beginPath(); ctx.ellipse(p.x, p.y, p.rx, p.ry, 0, 0, Math.PI * 2); ctx.fill();
  }

  // White markings: boundary, halfway line, centre circle and spot,
  // penalty boxes and arcs, corner arcs.
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
  ctx.beginPath();
  ctx.moveTo(PITCH.x + PITCH.w / 2, PITCH.y);
  ctx.lineTo(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h / 2, 62, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h / 2, 3, 0, Math.PI * 2); ctx.fill();
  const boxW = 96, boxH = 220, sixW = 44, sixH = 130;
  for (const side of [0, 1]) {
    const bx = side === 0 ? PITCH.x : PITCH.x + PITCH.w - boxW;
    ctx.strokeRect(bx, PITCH.y + (PITCH.h - boxH) / 2, boxW, boxH);
    const sx = side === 0 ? PITCH.x : PITCH.x + PITCH.w - sixW;
    ctx.strokeRect(sx, PITCH.y + (PITCH.h - sixH) / 2, sixW, sixH);
    ctx.beginPath();
    ctx.arc(PITCH.x + PITCH.w / 2 + (side === 0 ? -1 : 1) * 0, PITCH.y + PITCH.h / 2, 0, 0, 0);
    ctx.stroke();
    // Penalty spot.
    ctx.beginPath();
    ctx.arc(side === 0 ? PITCH.x + 68 : PITCH.x + PITCH.w - 68, PITCH.y + PITCH.h / 2, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  // Corner arcs.
  for (const [cx, cy, a0] of [
    [PITCH.x, PITCH.y, 0], [PITCH.x + PITCH.w, PITCH.y, Math.PI / 2],
    [PITCH.x + PITCH.w, PITCH.y + PITCH.h, Math.PI], [PITCH.x, PITCH.y + PITCH.h, -Math.PI / 2],
  ]) {
    ctx.beginPath(); ctx.arc(cx, cy, 12, a0, a0 + Math.PI / 2); ctx.stroke();
  }
}

function drawGoals(ctx) {
  for (const side of ['left', 'right']) {
    const m = goalMouth(side);
    // Net: a pale mesh behind the line.
    ctx.fillStyle = 'rgba(240,240,240,0.16)';
    ctx.fillRect(m.x - (side === 'left' ? GOAL_DEPTH : 0), m.y, GOAL_DEPTH, m.h);
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 1;
    for (let y = m.y; y <= m.y + m.h; y += 9) {
      ctx.beginPath();
      ctx.moveTo(m.x - (side === 'left' ? GOAL_DEPTH : 0), y);
      ctx.lineTo(m.x + (side === 'left' ? 0 : GOAL_DEPTH), y);
      ctx.stroke();
    }
    for (let x = 0; x <= GOAL_DEPTH; x += 9) {
      ctx.beginPath();
      ctx.moveTo(m.x - (side === 'left' ? GOAL_DEPTH - x : -x), m.y);
      ctx.lineTo(m.x - (side === 'left' ? GOAL_DEPTH - x : -x), m.y + m.h);
      ctx.stroke();
    }
    // Posts and crossbar, bright white so the mouth reads at a glance.
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(m.x - 3, m.y - 3, 6, 6);
    ctx.fillRect(m.x - 3, m.y + m.h - 3, 6, 6);
    ctx.fillRect(m.x - 3, m.y - 3, 6, m.h + 6);
  }
}

function drawCrowd(ctx, excitement, tick) {
  for (const d of crowdDots) {
    const jump = excitement > 0.25 ? Math.abs(Math.sin(tick * 0.25 + d.x * 0.05)) * excitement * 7 : 0;
    ctx.fillStyle = d.c;
    ctx.beginPath(); ctx.arc(d.x, d.y - jump, d.r, 0, Math.PI * 2); ctx.fill();
  }
  // A few hand-painted banners along the bottom stand.
  ctx.font = 'bold 11px "Trebuchet MS", Verdana, sans-serif';
  ctx.textAlign = 'center';
  const banners = [
    { x: 200, text: 'MUDLARKS TILL I DIE', c: '#e23b2e' },
    { x: 480, text: 'THE PIGEONS NEVER LOSE (MUCH)', c: '#2b6fe0' },
    { x: 760, text: 'SUNDAY LEAGUE CHAOS', c: '#ffd23f' },
  ];
  for (const b of banners) {
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    roundRect(ctx, b.x - 118, CANVAS_H - 44, 236, 20, 4); ctx.fill();
    ctx.fillStyle = b.c;
    ctx.fillText(b.text, b.x, CANVAS_H - 30);
  }
}

function drawPlayer(ctx, p, isControlled, tick) {
  const team = TEAMS[p.team];
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath(); ctx.ellipse(p.x + 2, p.y + 5, PLAYER_R, PLAYER_R * 0.45, 0, 0, Math.PI * 2); ctx.fill();

  // Controlled-player ring, so the eye finds who you are.
  if (isControlled) {
    ctx.strokeStyle = '#ffd23f';
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(p.x, p.y, PLAYER_R + 5, 0, Math.PI * 2); ctx.stroke();
    // Little direction arrow.
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath();
    const ax = p.x + p.faceX * (PLAYER_R + 12), ay = p.y + p.faceY * (PLAYER_R + 12);
    ctx.arc(ax, ay, 3, 0, Math.PI * 2); ctx.fill();
  }

  // Body: shirt circle, trim ring, shorts wedge, head.
  ctx.fillStyle = p.role === 'gk' ? '#f2c230' : team.shirt;
  ctx.beginPath(); ctx.arc(p.x, p.y, PLAYER_R, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = p.role === 'gk' ? '#222' : team.trim;
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(p.x, p.y, PLAYER_R - 1, 0, Math.PI * 2); ctx.stroke();
  // Head.
  ctx.fillStyle = p.skin;
  ctx.beginPath(); ctx.arc(p.x, p.y - 3, 5.5, 0, Math.PI * 2); ctx.fill();
  // Number.
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 10px "Trebuchet MS", Verdana, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(String(p.number), p.x, p.y + 5);

  // Sprint puff when a player is running hard.
  if (p.sprinting && Math.random() < 0.3) {
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath(); ctx.arc(p.x - p.faceX * 14, p.y - p.faceY * 14 + 6, 3, 0, Math.PI * 2); ctx.fill();
  }
}

function drawBall(ctx, ball) {
  // Shadow and a faint trail, so the ball reads at speed.
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.beginPath(); ctx.ellipse(ball.x + 2, ball.y + 4, BALL_R, BALL_R * 0.45, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(ball.x - ball.vx * 1.6, ball.y - ball.vy * 1.6);
  ctx.lineTo(ball.x, ball.y);
  ctx.stroke();
  // The ball: white with a spinning pentagon patch.
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(ball.x, ball.y, BALL_R, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#222'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(ball.x, ball.y, BALL_R, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#222';
  ctx.save();
  ctx.translate(ball.x, ball.y);
  ctx.rotate(ball.spin);
  ctx.beginPath();
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const px = Math.cos(a) * 4, py = Math.sin(a) * 4;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

function drawScoreboard(ctx, state) {
  const y = 8, h = 78;
  // Board panel.
  ctx.fillStyle = 'rgba(8, 20, 10, 0.88)';
  roundRect(ctx, 120, y, CANVAS_W - 240, h, 10); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, 120, y, CANVAS_W - 240, h, 10); ctx.stroke();

  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  // Home side.
  ctx.fillStyle = TEAMS.home.shirt;
  roundRect(ctx, 132, y + 10, 150, 30, 5); ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 17px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText('MUDLARKS FC', 207, y + 26);
  // Away side.
  ctx.fillStyle = TEAMS.away.shirt;
  roundRect(ctx, CANVAS_W - 282, y + 10, 150, 30, 5); ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.fillText('THE PIGEONS', CANVAS_W - 207, y + 26);

  // Score, big.
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 40px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText(`${state.score.home}  -  ${state.score.away}`, CANVAS_W / 2, y + 30);

  // Clock and half, underneath the score.
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 20px "Trebuchet MS", Verdana, sans-serif';
  const half = state.phase === 'fulltime' ? 'FULL TIME'
    : state.half === 1 ? '1ST HALF' : '2ND HALF';
  ctx.fillText(`${fmtClock(state.clock)}   ${half}`, CANVAS_W / 2, y + 62);

  // Stamina bar for the controlled player, bottom-left of the board.
  const me = state.controlled;
  if (me && state.phase === 'play') {
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = 'bold 11px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillText(`STAMINA  ${me.name.toUpperCase()}`, 132, y + 56);
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    roundRect(ctx, 132, y + 62, 120, 7, 3); ctx.fill();
    ctx.fillStyle = me.stamina > 30 ? '#7ac74f' : '#e23b2e';
    roundRect(ctx, 132, y + 62, 120 * (me.stamina / 100), 7, 3); ctx.fill();
  }
}

function drawBanner(ctx, title, sub) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 64px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText(title, CANVAS_W / 2, CANVAS_H / 2 - 30);
  if (sub) {
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 24px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillText(sub, CANVAS_W / 2, CANVAS_H / 2 + 34);
  }
}

function drawRain(ctx, tick) {
  ctx.strokeStyle = 'rgba(200,220,255,0.35)';
  ctx.lineWidth = 1;
  for (const d of rainDrops) {
    const y = (d.y + tick * d.v) % (CANVAS_H + 20);
    ctx.beginPath();
    ctx.moveTo(d.x, y);
    ctx.lineTo(d.x - 2, y + d.len);
    ctx.stroke();
  }
}

export function drawGame(ctx, state) {
  const tick = state.tick;
  drawPitch(ctx);
  drawGoals(ctx);
  drawCrowd(ctx, state.excitement, tick);

  // Players, sorted so lower ones draw on top.
  const players = [...state.players].sort((a, b) => a.y - b.y);
  for (const p of players) drawPlayer(ctx, p, p === state.controlled, tick);
  drawBall(ctx, state.ball);

  drawScoreboard(ctx, state);
  drawRain(ctx, tick);

  // Control hint, small, at the bottom of the pitch.
  if (state.phase === 'play') {
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = '12px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillText('WASD move · SHIFT sprint · SPACE shoot · X / CLICK pass', CANVAS_W / 2, PITCH.y + PITCH.h - 10);
  }

  if (state.phase === 'title') {
    ctx.fillStyle = 'rgba(0,0,0,0.62)';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffd23f';
    ctx.font = 'bold 58px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillText('SUNDAY LEAGUE CHAOS', CANVAS_W / 2, 190);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 26px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillText('MUDLARKS FC  vs  THE PIGEONS', CANVAS_W / 2, 248);
    ctx.font = '17px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillStyle = '#cfe3c8';
    ctx.fillText('3-a-side on a muddy park pitch. Two minutes, no mercy, light rain.', CANVAS_W / 2, 292);
    ctx.fillText('You are the Mudlarks — the ringed player. Chase the ball, pass, shoot.', CANVAS_W / 2, 320);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 20px "Trebuchet MS", Verdana, sans-serif';
    const blink = Math.floor(tick / 30) % 2 === 0;
    if (blink) ctx.fillText('PRESS ENTER TO KICK OFF', CANVAS_W / 2, 392);
    ctx.font = '15px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillStyle = '#cfe3c8';
    ctx.fillText('WASD / Arrows move · SHIFT sprint · SPACE shoot · X or CLICK pass · P pause', CANVAS_W / 2, 440);
  } else if (state.phase === 'goal') {
    drawBanner(ctx, 'GOAL!', state.goalText);
  } else if (state.phase === 'halftime') {
    drawBanner(ctx, 'HALF TIME', `${state.score.home} - ${state.score.away} · ends swap, Mudlarks kick off`);
  } else if (state.phase === 'fulltime') {
    const winner = state.score.home > state.score.away
      ? 'MUDLARKS WIN THE DERBY!'
      : state.score.away > state.score.home
        ? 'THE PIGEONS TAKE THE POINTS'
        : 'HONOURS EVEN IN THE RAIN';
    drawBanner(ctx, 'FULL TIME', `${state.score.home} - ${state.score.away} · ${winner}`);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 18px "Trebuchet MS", Verdana, sans-serif';
    ctx.textAlign = 'center';
    if (Math.floor(tick / 30) % 2 === 0) {
      ctx.fillText('PRESS R FOR A REMATCH', CANVAS_W / 2, CANVAS_H / 2 + 78);
    }
  } else if (state.phase === 'paused') {
    drawBanner(ctx, 'PAUSED', 'Press P to carry on');
  }
}

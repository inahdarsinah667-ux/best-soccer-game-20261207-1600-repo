// Sunday League Chaos — the ball and the bodies: movement, collisions,
// goals and kickoffs. Pure functions over the game state; no drawing here.

import {
  BALL_FRICTION, BALL_R, BALL_STOP, DRIBBLE_PUSH, GOAL_DEPTH, GOAL_MOUTH,
  PITCH, PLAYER_R, POST_R, SHOT_POWER, clamp, dist,
} from './config.js';

// Where the goal mouths are: the left goal belongs to the away team's
// keeper, the right goal to the home team's keeper. A team scores in the
// goal at the end it attacks.
export function goalMouth(side) {
  const cy = PITCH.y + PITCH.h / 2;
  if (side === 'left') {
    return { x: PITCH.x, y: cy - GOAL_MOUTH / 2, w: GOAL_DEPTH, h: GOAL_MOUTH };
  }
  return { x: PITCH.x + PITCH.w - GOAL_DEPTH, y: cy - GOAL_MOUTH / 2, w: GOAL_DEPTH, h: GOAL_MOUTH };
}

export function goalCentre(side) {
  const m = goalMouth(side);
  return { x: side === 'left' ? m.x : m.x + m.w, y: m.y + m.h / 2 };
}

export function inMouth(ball, side) {
  const m = goalMouth(side);
  return ball.y > m.y && ball.y < m.y + m.h;
}

// One physics step for the ball: roll, drag, bounce off the walls and the
// goal posts, and report a goal when it crosses a line inside the mouth.
export function stepBall(state) {
  const ball = state.ball;
  ball.x += ball.vx;
  ball.y += ball.vy;
  ball.vx *= BALL_FRICTION;
  ball.vy *= BALL_FRICTION;
  if (Math.hypot(ball.vx, ball.vy) < BALL_STOP) { ball.vx = 0; ball.vy = 0; }
  ball.spin += Math.hypot(ball.vx, ball.vy) * 0.06;

  const top = PITCH.y, bottom = PITCH.y + PITCH.h;
  const left = PITCH.x, right = PITCH.x + PITCH.w;
  const cy = PITCH.y + PITCH.h / 2;

  // Top and bottom walls always bounce.
  if (ball.y - BALL_R < top) { ball.y = top + BALL_R; ball.vy = Math.abs(ball.vy) * 0.85; state.events.push({ type: 'bounce' }); }
  if (ball.y + BALL_R > bottom) { ball.y = bottom - BALL_R; ball.vy = -Math.abs(ball.vy) * 0.85; state.events.push({ type: 'bounce' }); }

  // Goal posts: four little circles the ball pings off.
  for (const [px, py] of [
    [left, cy - GOAL_MOUTH / 2], [left, cy + GOAL_MOUTH / 2],
    [right, cy - GOAL_MOUTH / 2], [right, cy + GOAL_MOUTH / 2],
  ]) {
    const d = dist(ball.x, ball.y, px, py);
    const min = BALL_R + POST_R;
    if (d > 0 && d < min) {
      const nx = (ball.x - px) / d, ny = (ball.y - py) / d;
      ball.x = px + nx * min; ball.y = py + ny * min;
      const dot = ball.vx * nx + ball.vy * ny;
      if (dot < 0) { ball.vx -= 2 * dot * nx; ball.vy -= 2 * dot * ny; ball.vx *= 0.9; ball.vy *= 0.9; }
      state.events.push({ type: 'post' });
    }
  }

  // End walls: a goal when the ball crosses inside the mouth, otherwise a
  // bounce. A ball inside the mouth never bounces off the line — it is
  // already in, and crosses on the next frame. On a goal the ball is
  // left sitting in the net for the celebration.
  if (ball.x - BALL_R < left) {
    if (inMouth(ball, 'left')) {
      if (ball.x < left - 2) {
        ball.x = left - GOAL_DEPTH / 2; ball.vx = 0; ball.vy = 0;
        state.events.push({ type: 'goal', side: 'left' });
        return;
      }
    } else {
      ball.x = left + BALL_R; ball.vx = Math.abs(ball.vx) * 0.85;
      state.events.push({ type: 'bounce' });
    }
  }
  if (ball.x + BALL_R > right) {
    if (inMouth(ball, 'right')) {
      if (ball.x > right + 2) {
        ball.x = right + GOAL_DEPTH / 2; ball.vx = 0; ball.vy = 0;
        state.events.push({ type: 'goal', side: 'right' });
        return;
      }
    } else {
      ball.x = right - BALL_R; ball.vx = -Math.abs(ball.vx) * 0.85;
      state.events.push({ type: 'bounce' });
    }
  }
}

// Move a player by a direction vector, clamped to the pitch. Keepers stay
// in their own third, near their goal; everyone else roams the whole pitch.
export function stepPlayer(player, dx, dy, speed) {
  const len = Math.hypot(dx, dy);
  if (len < 0.001) return;
  const nx = dx / len, ny = dy / len;
  player.x += nx * speed;
  player.y += ny * speed;
  player.faceX = nx; player.faceY = ny;
  let minX = PITCH.x + PLAYER_R;
  let maxX = PITCH.x + PITCH.w - PLAYER_R;
  if (player.role === 'gk') {
    const third = PITCH.w / 3;
    if (player.team === 'home') maxX = PITCH.x + third;
    else minX = PITCH.x + PITCH.w - third;
  }
  player.x = clamp(player.x, minX, maxX);
  player.y = clamp(player.y, PITCH.y + PLAYER_R, PITCH.y + PITCH.h - PLAYER_R);
}

// Keep two players from standing inside each other.
export function separatePlayers(players) {
  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      const a = players[i], b = players[j];
      const d = dist(a.x, a.y, b.x, b.y);
      const min = PLAYER_R * 2;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = (b.x - a.x) / d, ny = (b.y - a.y) / d;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
      }
    }
  }
}

// A player touching the ball: dribble it along, or win it with a tackle.
// Returns the player who now has the ball, if anyone.
export function handleBallContact(state, player) {
  const ball = state.ball;
  const d = dist(player.x, player.y, ball.x, ball.y);
  const reach = PLAYER_R + BALL_R + 2;
  if (d >= reach) return null;
  const speed = Math.hypot(ball.vx, ball.vy);

  // A loose ball rolling slowly is simply collected.
  if (speed < 2.2 || state.possession === player) {
    state.possession = player;
    ball.vx = player.faceX * DRIBBLE_PUSH + player.vx * 0.4;
    ball.vy = player.faceY * DRIBBLE_PUSH + player.vy * 0.4;
    // Keep the ball glued just ahead of the dribbler's boots.
    const tx = player.x + player.faceX * (PLAYER_R + BALL_R - 2);
    const ty = player.y + player.faceY * (PLAYER_R + BALL_R - 2);
    ball.x += (tx - ball.x) * 0.35;
    ball.y += (ty - ball.y) * 0.35;
    return player;
  }

  // A fast ball: a defender can kill it with a tackle, on a cooldown.
  if (player.cooldown <= 0 && player.team !== state.possession?.team) {
    state.possession = player;
    ball.vx *= 0.25; ball.vy *= 0.25;
    player.cooldown = 45;
    state.events.push({ type: 'tackle' });
    return player;
  }
  return null;
}

// Boot the ball toward a point. A shot is harder and less accurate when
// taken from distance; a pass is softer and aimed at a teammate.
export function kickBall(state, from, tx, ty, power, spread = 0) {
  const ball = state.ball;
  const dx = tx - ball.x, dy = ty - ball.y;
  const d = Math.hypot(dx, dy) || 1;
  const err = (Math.random() - 0.5) * 2 * spread;
  const ang = Math.atan2(dy, dx) + err;
  ball.vx = Math.cos(ang) * power;
  ball.vy = Math.sin(ang) * power;
  state.possession = null;
  state.lastKicker = from;
  state.events.push({ type: 'kick', power });
}

export function shootAtGoal(state, shooter) {
  const goalSide = shooter.team === 'home' ? 'right' : 'left';
  const g = goalCentre(goalSide);
  // Aim inside the mouth, away from the keeper, with more error the
  // further out the shot is taken.
  const keeper = state.players.find((p) => p.role === 'gk' && p.team !== shooter.team);
  const awayFromKeeper = keeper ? Math.sign(g.y - keeper.y) || 1 : 1;
  const aimY = g.y + awayFromKeeper * GOAL_MOUTH * 0.28;
  const d = dist(shooter.x, shooter.y, g.x, g.y);
  const spread = clamp(d / 900, 0.02, 0.14);
  kickBall(state, shooter, g.x, aimY, SHOT_POWER, spread);
}

// Line the teams up for a kickoff. The team that conceded kicks off;
// at the start of a half the home team does.
export function resetKickoff(state, kickingTeam) {
  const cy = PITCH.y + PITCH.h / 2;
  state.ball.x = PITCH.x + PITCH.w / 2;
  state.ball.y = cy;
  state.ball.vx = 0; state.ball.vy = 0; state.ball.spin = 0;
  state.possession = null;
  for (const p of state.players) {
    const spot = p.formation;
    const dir = p.team === 'home' ? 1 : -1;
    // The kicking team's striker starts beside the ball.
    const kx = kickingTeam === p.team && p.role !== 'gk' ? 0.5 : spot.x;
    const ky = kickingTeam === p.team && p.role !== 'gk' && p.index === 1 ? 0.5 : spot.y;
    p.x = PITCH.x + PITCH.w * (dir === 1 ? kx : 1 - kx);
    p.y = PITCH.y + PITCH.h * ky;
    p.vx = 0; p.vy = 0;
    p.stamina = 100;
    p.cooldown = 0;
    p.faceX = dir; p.faceY = 0;
  }
  const striker = state.players.find(
    (p) => p.team === kickingTeam && p.role !== 'gk' && p.index === 1,
  );
  if (striker) {
    striker.x = PITCH.x + PITCH.w / 2 - (kickingTeam === 'home' ? 26 : -26);
    striker.y = cy + 14;
    state.possession = striker;
    state.ball.x = striker.x + striker.faceX * (PLAYER_R + BALL_R - 2);
    state.ball.y = striker.y;
  }
}

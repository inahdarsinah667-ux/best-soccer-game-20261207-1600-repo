// Sunday League Chaos — the brains: where every AI player runs, when it
// presses, when it supports, and how the keepers guard their goal.

import { PITCH, clamp, dist } from './config.js';
import { goalCentre } from './physics.js';

// Pick the outfield player on a team closest to the ball — that is the
// one who chases it. Everyone else holds a shape.
function chaserOf(state, team) {
  let best = null, bestD = Infinity;
  for (const p of state.players) {
    if (p.team !== team || p.role === 'gk') continue;
    const d = dist(p.x, p.y, state.ball.x, state.ball.y);
    if (d < bestD) { bestD = d; best = p; }
  }
  return best;
}

// A player with the ball at their feet decides: shoot if close and the
// angle is kind, pass if a teammate is better placed, else dribble upfield.
export function aiWithBall(state, player) {
  const goalSide = player.team === 'home' ? 'right' : 'left';
  const goal = goalCentre(goalSide);
  const dGoal = dist(player.x, player.y, goal.x, goal.y);
  const team = state.players.filter((p) => p.team === player.team && p !== player);

  // Close enough to have a go: shoot, more often the closer we are.
  if (dGoal < 300 && Math.random() < 0.10) return { action: 'shoot' };

  // A teammate in space ahead of us is worth a pass.
  let bestMate = null, bestScore = 0;
  for (const mate of team) {
    const ahead = player.team === 'home' ? mate.x - player.x : player.x - mate.x;
    if (ahead < 40) continue;
    const nearestFoe = Math.min(
      ...state.players.filter((p) => p.team !== player.team).map((p) => dist(mate.x, mate.y, p.x, p.y)),
    );
    const score = ahead * 0.5 + nearestFoe;
    if (score > bestScore) { bestScore = score; bestMate = mate; }
  }
  if (bestMate && Math.random() < 0.06) return { action: 'pass', to: bestMate };

  // Otherwise dribble towards goal, veering away from the nearest opponent.
  const foe = state.players
    .filter((p) => p.team !== player.team)
    .sort((a, b) => dist(player.x, player.y, a.x, a.y) - dist(player.x, player.y, b.x, b.y))[0];
  let dx = goal.x - player.x, dy = goal.y - player.y;
  if (foe && dist(player.x, player.y, foe.x, foe.y) < 70) {
    dx += (player.y - foe.y) * 0.9;
    dy += (foe.x - player.x) * 0.9;
  }
  return { action: 'move', dx, dy };
}

// Where an AI player without the ball should run this frame.
export function aiMoveTarget(state, player) {
  const ball = state.ball;
  const ownGoal = goalCentre(player.team === 'home' ? 'left' : 'right');
  const attackGoal = goalCentre(player.team === 'home' ? 'right' : 'left');

  if (player.role === 'gk') {
    // Shuffle along the goal line tracking the ball, and rush a loose
    // ball that rolls into the box.
    const boxX = player.team === 'home' ? PITCH.x + 26 : PITCH.x + PITCH.w - 26;
    const ballNear = dist(ball.x, ball.y, ownGoal.x, ownGoal.y) < 170
      && Math.hypot(ball.vx, ball.vy) < 3;
    if (ballNear) return { x: ball.x, y: ball.y };
    const ty = clamp(ball.y, ownGoal.y - 52, ownGoal.y + 52);
    return { x: boxX, y: ty };
  }

  const hasBall = state.possession && state.possession.team === player.team;
  const chaser = chaserOf(state, player.team);

  if (hasBall) {
    // Support: one mate pushes up, the other offers a wide option.
    if (player === chaser) return { x: ball.x, y: ball.y };
    const holder = state.possession;
    const wide = player.index === 1 ? -1 : 1;
    return {
      x: clamp(holder.x + (player.team === 'home' ? 130 : -130), PITCH.x + 30, PITCH.x + PITCH.w - 30),
      y: clamp(holder.y + wide * 150, PITCH.y + 30, PITCH.y + PITCH.h - 30),
    };
  }

  // Defending: the closest outfielder presses the ball, the other drops
  // between the ball and our own goal.
  if (player === chaser) {
    return { x: ball.x, y: ball.y };
  }
  const midX = (ball.x + ownGoal.x) / 2;
  const midY = (ball.y + ownGoal.y) / 2;
  return { x: midX, y: midY };
}

// How fast this player runs: full pace when chasing or sprinting after
// the ball, a jog when holding shape, a keeper's shuffle near the line.
export function aiSpeed(state, player, target) {
  const d = dist(player.x, player.y, target.x, target.y);
  if (player.role === 'gk') return d > 12 ? 2.2 : 0;
  if (d < 8) return 0;
  const chasing = state.possession?.team !== player.team
    && player === chaserOf(state, player.team);
  const urgent = chasing || (state.possession === player);
  return urgent ? 2.9 : 2.1;
}

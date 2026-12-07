// Sunday League Chaos — the match itself: state, input, the clock, goals,
// halftime and full time, and the staged moments screenshots are taken from.

import {
  BALL_R, BASE_SPEED, FORMATION, GOAL_MOUTH, HALF_SECONDS, MATCH_SECONDS,
  PITCH, PLAYER_R, SPRINT_DRAIN, SPRINT_REGEN, SPRINT_SPEED, TEAMS, clamp, dist,
} from './config.js';
import { SoundEngine } from './audio.js';
import { aiMoveTarget, aiSpeed, aiWithBall } from './ai.js';
import {
  goalCentre, handleBallContact, kickBall, resetKickoff, separatePlayers,
  shootAtGoal, stepBall, stepPlayer,
} from './physics.js';
import { drawGame } from './render.js';

const GOAL_BANNER_FRAMES = 150;    // 2.5 seconds of celebration
const HALF_BANNER_FRAMES = 150;

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.sound = new SoundEngine();
    this.keys = new Set();
    this.mouse = { x: 0, y: 0, clicked: false };
    this.tick = 0;
    this.phase = 'title';
    this.phaseFrames = 0;
    this.half = 1;
    this.clock = MATCH_SECONDS;
    this.score = { home: 0, away: 0 };
    this.goalText = '';
    this.excitement = 0;
    this.events = [];
    this.players = this.makePlayers();
    this.ball = { x: PITCH.x + PITCH.w / 2, y: PITCH.y + PITCH.h / 2, vx: 0, vy: 0, spin: 0 };
    this.possession = null;
    this.lastKicker = null;
    this.controlled = this.players[1]; // Dave, home outfielder
    resetKickoff(this, 'home');
    this.phase = 'title';
  }

  makePlayers() {
    const players = [];
    for (const teamKey of ['home', 'away']) {
      const team = TEAMS[teamKey];
      for (let i = 0; i < 3; i++) {
        players.push({
          team: teamKey,
          index: i,
          role: i === 0 ? 'gk' : 'out',
          number: i === 0 ? 1 : i === 1 ? 9 : 7,
          name: team.names[i],
          skin: team.skin[i],
          formation: FORMATION[i],
          x: 0, y: 0, vx: 0, vy: 0,
          faceX: teamKey === 'home' ? 1 : -1, faceY: 0,
          stamina: 100, sprinting: false, cooldown: 0,
        });
      }
    }
    return players;
  }

  // ---- input ----------------------------------------------------------

  onKeyDown(code) {
    this.sound.unlock();
    if (code === 'Enter' && (this.phase === 'title' || this.phase === 'fulltime')) {
      this.startMatch();
      return;
    }
    if (code === 'KeyR' && (this.phase === 'fulltime' || this.phase === 'title')) {
      this.startMatch();
      return;
    }
    if (code === 'KeyP' && (this.phase === 'play' || this.phase === 'paused')) {
      this.phase = this.phase === 'play' ? 'paused' : 'play';
      this.sound.click();
      return;
    }
    if (this.phase !== 'play') return;
    this.keys.add(code);
    if (code === 'Space') this.tryShoot();
    if (code === 'KeyX') this.tryPass();
  }

  onKeyUp(code) {
    this.keys.delete(code);
  }

  onMouse(x, y) {
    this.mouse.x = x; this.mouse.y = y;
  }

  onClick(x, y) {
    this.sound.unlock();
    this.mouse.x = x; this.mouse.y = y;
    if (this.phase === 'title' || this.phase === 'fulltime') {
      this.startMatch();
      return;
    }
    if (this.phase === 'play') this.tryPass(x, y);
  }

  // ---- match flow -----------------------------------------------------

  startMatch() {
    this.score = { home: 0, away: 0 };
    this.clock = MATCH_SECONDS;
    this.half = 1;
    this.phase = 'play';
    this.phaseFrames = 0;
    this.excitement = 0;
    resetKickoff(this, 'home');
    this.sound.whistle(1);
    this.sound.startMurmur();
    this.sound.click();
  }

  onGoal(side) {
    // side is the goal the ball entered. The left goal is the home
    // keeper's goal, so a ball in it is a goal for the away team, and
    // a ball in the right goal is a goal for the home team.
    const scorer = side === 'left' ? 'away' : 'home';
    this.score[scorer]++;
    const scorerTeam = TEAMS[scorer];
    const kicker = this.lastKicker;
    this.goalText = kicker
      ? `${kicker.name.toUpperCase()} SCORES FOR ${scorerTeam.name}!  ${this.score.home} - ${this.score.away}`
      : `${scorerTeam.name} SCORE!  ${this.score.home} - ${this.score.away}`;
    this.phase = 'goal';
    this.phaseFrames = 0;
    this.excitement = 1;
    this.sound.cheer(true);
    this.sound.whistle(1);
  }

  endHalf() {
    if (this.half === 1) {
      this.half = 2;
      this.clock = HALF_SECONDS;
      this.phase = 'halftime';
      this.phaseFrames = 0;
      this.sound.whistle(2);
    } else {
      this.phase = 'fulltime';
      this.phaseFrames = 0;
      this.sound.whistle(3);
      this.sound.cheer(this.score.home !== this.score.away);
    }
  }

  resumeAfterGoal() {
    // The team that conceded kicks off: a goal in the left goal was
    // conceded by the home team, one in the right by the away team.
    const conceded = this.lastGoalSide === 'left' ? 'home' : 'away';
    resetKickoff(this, conceded);
    this.phase = 'play';
    this.phaseFrames = 0;
  }

  // ---- player actions -------------------------------------------------

  tryShoot() {
    const me = this.controlled;
    if (!me || this.possession !== me) return;
    shootAtGoal(this, me);
    this.sound.kick(1);
  }

  // Pass to the teammate best placed in the direction of the aim point
  // (the mouse, or straight upfield when the X key is used).
  tryPass(aimX, aimY) {
    const me = this.controlled;
    if (!me || this.possession !== me) return;
    const mates = this.players.filter((p) => p.team === me.team && p !== me);
    if (mates.length === 0) return;
    const tx = aimX ?? me.x + (me.team === 'home' ? 200 : -200);
    const ty = aimY ?? me.y;
    let best = null, bestScore = -Infinity;
    for (const mate of mates) {
      const dAim = dist(mate.x, mate.y, tx, ty);
      const dMe = dist(mate.x, mate.y, me.x, me.y);
      const score = -dAim * 1.2 - dMe * 0.15;
      if (score > bestScore) { bestScore = score; best = mate; }
    }
    if (!best) return;
    const d = dist(me.x, me.y, best.x, best.y);
    const power = clamp(4 + d / 28, 4, 9);
    kickBall(this, me, best.x, best.y, power, 0.02);
    this.sound.kick(0.5);
  }

  // ---- per-frame update ------------------------------------------------

  update() {
    this.tick++;
    this.phaseFrames++;
    this.excitement = Math.max(0, this.excitement - 0.004);
    for (const p of this.players) {
      if (p.cooldown > 0) p.cooldown--;
    }

    if (this.phase === 'goal' && this.phaseFrames >= GOAL_BANNER_FRAMES) {
      this.resumeAfterGoal();
    }
    if (this.phase === 'halftime' && this.phaseFrames >= HALF_BANNER_FRAMES) {
      resetKickoff(this, 'home');
      this.phase = 'play';
      this.phaseFrames = 0;
      this.sound.whistle(1);
    }
    if (this.phase !== 'play') return;

    // The clock only runs while the ball is in play.
    this.clock -= 1 / 60;
    if (this.clock <= 0) {
      this.clock = 0;
      this.endHalf();
      return;
    }

    this.updateControlled();
    this.updateAI();
    stepBall(this);
    for (const p of this.players) handleBallContact(this, p);
    separatePlayers(this.players);
    this.handleEvents();
    this.pickControlled();
  }

  updateControlled() {
    const me = this.controlled;
    if (!me) return;
    let dx = 0, dy = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) dx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) dx += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) dy -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) dy += 1;
    const sprinting = (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'))
      && me.stamina > 1 && (dx !== 0 || dy !== 0);
    me.sprinting = sprinting;
    if (sprinting) me.stamina = Math.max(0, me.stamina - SPRINT_DRAIN);
    else me.stamina = Math.min(100, me.stamina + SPRINT_REGEN);
    const speed = sprinting ? SPRINT_SPEED : BASE_SPEED;
    const tired = me.stamina < 20 ? 0.85 : 1;
    me.vx = dx; me.vy = dy;
    stepPlayer(me, dx, dy, speed * tired);
  }

  updateAI() {
    for (const p of this.players) {
      if (p === this.controlled) continue;
      if (this.possession === p) {
        const decision = aiWithBall(this, p);
        if (decision.action === 'shoot') {
          shootAtGoal(this, p);
          this.sound.kick(1);
          continue;
        }
        if (decision.action === 'pass' && decision.to) {
          const d = dist(p.x, p.y, decision.to.x, decision.to.y);
          kickBall(this, p, decision.to.x, decision.to.y, clamp(4 + d / 28, 4, 9), 0.02);
          this.sound.kick(0.5);
          continue;
        }
        stepPlayer(p, decision.dx, decision.dy, 2.6);
        p.vx = decision.dx; p.vy = decision.dy;
        continue;
      }
      const target = aiMoveTarget(this, p);
      const speed = aiSpeed(this, p, target);
      const dx = target.x - p.x, dy = target.y - p.y;
      p.vx = dx; p.vy = dy;
      stepPlayer(p, dx, dy, speed);
    }
  }

  handleEvents() {
    for (const ev of this.events) {
      if (ev.type === 'goal') {
        this.lastGoalSide = ev.side;
        this.onGoal(ev.side);
      } else if (ev.type === 'bounce' || ev.type === 'post') {
        this.sound.bounce();
      } else if (ev.type === 'kick') {
        // The kicker's own sound already played.
      }
    }
    this.events.length = 0;
  }

  // Control follows the home outfielder nearest the ball; when the away
  // team has it, control stays with the nearest home outfielder so the
  // player can always press.
  pickControlled() {
    let best = null, bestD = Infinity;
    for (const p of this.players) {
      if (p.team !== 'home' || p.role === 'gk') continue;
      const d = dist(p.x, p.y, this.ball.x, this.ball.y);
      if (d < bestD) { bestD = d; best = p; }
    }
    if (best) {
      // Only switch when the new player is clearly closer, so control
      // does not flicker between the two outfielders.
      if (this.controlled !== best && bestD < dist(this.controlled.x, this.controlled.y, this.ball.x, this.ball.y) - 40) {
        this.controlled = best;
      }
    }
  }

  // ---- staged screenshots ----------------------------------------------

  // ?shot=kickoff | play | goal | fulltime — deterministic staged moments
  // for screenshots. The game renders one frozen frame of that moment.
  applyShot(name) {
    if (name === 'kickoff') {
      this.phase = 'title';
      resetKickoff(this, 'home');
      this.clock = MATCH_SECONDS;
      this.half = 1;
    } else if (name === 'play') {
      this.phase = 'play';
      this.clock = 72; // 1:12 left, second half underway
      this.half = 2;
      this.score = { home: 1, away: 0 };
      resetKickoff(this, 'away');
      // A live moment: the ball loose near the away box, Dave chasing it.
      this.ball.x = PITCH.x + PITCH.w * 0.68;
      this.ball.y = PITCH.y + PITCH.h * 0.42;
      this.ball.vx = 3.2; this.ball.vy = 1.1;
      this.possession = null;
      const dave = this.players[1];
      dave.x = PITCH.x + PITCH.w * 0.60; dave.y = PITCH.y + PITCH.h * 0.48;
      dave.faceX = 1; dave.faceY = -0.2; dave.sprinting = true;
      const kev = this.players[2];
      kev.x = PITCH.x + PITCH.w * 0.74; kev.y = PITCH.y + PITCH.h * 0.66;
      const stavros = this.players[3 + 1];
      stavros.x = PITCH.x + PITCH.w * 0.66; stavros.y = PITCH.y + PITCH.h * 0.30;
      const nobby = this.players[3 + 2];
      nobby.x = PITCH.x + PITCH.w * 0.80; nobby.y = PITCH.y + PITCH.h * 0.55;
      this.controlled = dave;
      this.excitement = 0.4;
    } else if (name === 'goal') {
      this.phase = 'goal';
      this.clock = 34;
      this.half = 2;
      this.score = { home: 2, away: 1 };
      this.goalText = 'DAVE SCORES FOR MUDLARKS FC!  2 - 1';
      this.ball.x = PITCH.x + PITCH.w - 6;
      this.ball.y = PITCH.y + PITCH.h / 2 - 12;
      this.ball.vx = 0; this.ball.vy = 0;
      const dave = this.players[1];
      dave.x = PITCH.x + PITCH.w * 0.72; dave.y = PITCH.y + PITCH.h / 2 - 40;
      dave.faceX = 1; dave.faceY = 0;
      const kev = this.players[2];
      kev.x = PITCH.x + PITCH.w * 0.66; kev.y = PITCH.y + PITCH.h / 2 + 60;
      this.controlled = dave;
      this.excitement = 1;
    } else if (name === 'fulltime') {
      this.phase = 'fulltime';
      this.clock = 0;
      this.half = 2;
      this.score = { home: 3, away: 2 };
      this.ball.x = PITCH.x + PITCH.w / 2;
      this.ball.y = PITCH.y + PITCH.h / 2;
      this.ball.vx = 0; this.ball.vy = 0;
      this.excitement = 0.8;
    }
  }

  render() {
    drawGame(this.ctx, this);
  }
}

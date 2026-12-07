// Sunday League Chaos — bootstrap: wire the canvas to the keyboard and
// mouse, run the frame loop, and honour ?shot= for staged screenshots.

import { Game } from './game.js';

const canvas = document.getElementById('game');
const game = new Game(canvas);

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const shotMode = shot === 'kickoff' || shot === 'play' || shot === 'goal' || shot === 'fulltime';

if (shotMode) {
  // A staged screenshot: set the moment, draw one frame, and stop. The
  // render is deterministic — the same URL always shows the same frame.
  game.applyShot(shot);
  game.render();
  document.title = `Sunday League Chaos — shot ${shot}`;
} else {
  window.addEventListener('keydown', (e) => {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
      e.preventDefault();
    }
    if (!e.repeat) game.onKeyDown(e.code);
  });
  window.addEventListener('keyup', (e) => game.onKeyUp(e.code));
  canvas.addEventListener('mousemove', (e) => {
    const r = canvas.getBoundingClientRect();
    game.onMouse((e.clientX - r.left) * (canvas.width / r.width), (e.clientY - r.top) * (canvas.height / r.height));
  });
  canvas.addEventListener('click', (e) => {
    const r = canvas.getBoundingClientRect();
    game.onClick((e.clientX - r.left) * (canvas.width / r.width), (e.clientY - r.top) * (canvas.height / r.height));
  });

  let last = performance.now();
  let acc = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    // Fixed 60 Hz steps, so the match plays the same on any machine.
    acc += Math.min(100, now - last);
    last = now;
    while (acc >= 1000 / 60) {
      game.update();
      acc -= 1000 / 60;
    }
    game.render();
  }
  requestAnimationFrame(frame);
}

// Expose the game for a quick console check while play-testing.
window.sundayLeague = game;

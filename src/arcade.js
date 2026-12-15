const highScoreKey = 'soham-record-drop-best';
const basketWidth = 64;
const basketY = 266;

export function setupArcade(dialog) {
  const trigger = document.querySelector('.desk-game');
  const canvas = dialog.querySelector('#game');
  const context = canvas.getContext('2d');
  const play = dialog.querySelector('#play');
  const overlay = dialog.querySelector('.game-overlay');
  const message = dialog.querySelector('#game-message');
  const sound = dialog.querySelector('#sound');
  const scoreDisplay = dialog.querySelector('#score');
  const bestDisplay = dialog.querySelector('#best');
  const livesDisplay = dialog.querySelector('#lives');
  const keys = new Set();
  const { width, height } = canvas;
  let best = 0;
  let score = 0;
  let lives = 3;
  let basket = width / 2;
  let records = [];
  let running = false;
  let animation = 0;
  let previousTime = 0;
  let spawnTimer = 0;
  let audio;

  try {
    best = Math.max(0, Number(localStorage.getItem(highScoreKey)) || 0);
  } catch {
    // The game can run without persistence.
  }

  function updateScore() {
    scoreDisplay.textContent = score;
    livesDisplay.textContent = lives;
    bestDisplay.textContent = best;
  }

  function moveBasket(x) {
    basket = Math.min(width - basketWidth / 2, Math.max(basketWidth / 2, x));
  }

  function draw() {
    if (!context) return;
    context.fillStyle = '#151021';
    context.fillRect(0, 0, width, height);
    context.fillStyle = '#3f3057';
    for (let y = 12; y < height; y += 18) {
      for (let x = 12; x < width; x += 18) context.fillRect(x, y, 1, 1);
    }
    for (const record of records) {
      context.beginPath();
      context.arc(record.x, record.y, 13, 0, Math.PI * 2);
      context.fillStyle = '#463561';
      context.fill();
      context.strokeStyle = '#d4b8ff';
      context.stroke();
      context.beginPath();
      context.arc(record.x, record.y, 4, 0, Math.PI * 2);
      context.fillStyle = '#ffc378';
      context.fill();
    }
    context.fillStyle = '#d2b7ff';
    context.fillRect(basket - basketWidth / 2, basketY, basketWidth, 12);
    context.fillStyle = '#9d7acf';
    context.fillRect(basket - basketWidth / 2 + 6, basketY + 12, basketWidth - 12, 6);
  }

  function chime(frequency) {
    if (!sound.checked || !audio || audio.state !== 'running') return;
    const note = audio.createOscillator();
    const volume = audio.createGain();
    const time = audio.currentTime;
    note.type = 'triangle';
    note.frequency.value = frequency;
    volume.gain.setValueAtTime(0.085, time);
    volume.gain.exponentialRampToValueAtTime(0.001, time + 0.14);
    note.connect(volume).connect(audio.destination);
    note.start();
    note.stop(time + 0.15);
  }

  function enableAudio() {
    if (!sound.checked || !window.AudioContext) return;
    audio ??= new AudioContext();
    audio.resume().catch(() => {});
  }

  function stopGame() {
    running = false;
    cancelAnimationFrame(animation);
    keys.clear();
  }

  function endGame() {
    stopGame();
    message.textContent = `Game over · Score ${score}`;
    play.textContent = 'Play again';
    overlay.hidden = false;
    play.focus();
  }

  function frame(time) {
    const elapsed = previousTime ? Math.min((time - previousTime) / 1000, 0.045) : 0;
    previousTime = time;
    moveBasket(basket + (Number(keys.has('ArrowRight')) - Number(keys.has('ArrowLeft'))) * 360 * elapsed);
    spawnTimer -= elapsed;
    if (spawnTimer <= 0) {
      records.push({ x: 24 + Math.random() * (width - 48), y: -15 });
      spawnTimer = Math.max(0.48, 1.12 - score * 0.025);
    }

    for (const record of records) {
      if (!lives) break;
      record.y += (110 + Math.min(score, 40) * 4) * elapsed;
      const atBasket = record.y + 13 >= basketY && record.y <= basketY + 12;
      if (atBasket && Math.abs(record.x - basket) <= basketWidth / 2 + 8) {
        record.done = true;
        score += 1;
        if (score > best) {
          best = score;
          try { localStorage.setItem(highScoreKey, String(best)); } catch {}
        }
        chime(520 + (score % 5) * 58);
      } else if (record.y - 13 > height) {
        record.done = true;
        lives -= 1;
        chime(144);
      }
    }
    records = records.filter(record => !record.done);
    updateScore();
    draw();
    if (lives) animation = requestAnimationFrame(frame);
    else endGame();
  }

  function reset() {
    score = 0;
    lives = 3;
    basket = width / 2;
    records = [];
    previousTime = 0;
    spawnTimer = 0.25;
    updateScore();
    draw();
  }

  trigger.addEventListener('click', () => {
    reset();
    message.textContent = 'Ready to play?';
    play.textContent = 'Start game';
    overlay.hidden = false;
    dialog.showModal();
    dialog.dispatchEvent(new Event('arcadeopen'));
    play.focus();
  });
  dialog.addEventListener('close', () => {
    stopGame();
    trigger.focus({ preventScroll: true });
  });
  play.addEventListener('click', () => {
    if (running || !context) return;
    enableAudio();
    reset();
    running = true;
    overlay.hidden = true;
    canvas.focus();
    animation = requestAnimationFrame(frame);
  });
  dialog.addEventListener('keydown', event => {
    if (!running || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    keys.add(event.key);
  });
  window.addEventListener('keyup', event => keys.delete(event.key));
  window.addEventListener('blur', () => keys.clear());
  function positionFromPointer(event) {
    const bounds = canvas.getBoundingClientRect();
    moveBasket((event.clientX - bounds.left) * width / bounds.width);
  }
  canvas.addEventListener('pointerdown', event => {
    if (!running) return;
    canvas.setPointerCapture(event.pointerId);
    positionFromPointer(event);
  });
  canvas.addEventListener('pointermove', event => {
    if (running && (event.pointerType === 'mouse' || canvas.hasPointerCapture(event.pointerId))) {
      positionFromPointer(event);
    }
  });
  sound.addEventListener('change', enableAudio);
}

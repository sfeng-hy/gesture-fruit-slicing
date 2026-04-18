const canvas = document.querySelector("#gameCanvas");
const ctx = canvas.getContext("2d");
const cameraVideo = document.querySelector("#camera");
const scoreEl = document.querySelector("#score");
const comboEl = document.querySelector("#combo");
const timerEl = document.querySelector("#timer");
const modeEl = document.querySelector("#inputMode");
const overlay = document.querySelector("#overlay");
const startButton = document.querySelector("#startButton");
const restartButton = document.querySelector("#restartButton");
const pauseButton = document.querySelector("#pauseButton");
const fullscreenButton = document.querySelector("#fullscreenButton");
const statusText = document.querySelector("#statusText");
const stageWrap = document.querySelector(".stage-wrap");
const explosionFx = document.querySelector("#explosionFx");

const state = {
  running: false,
  paused: false,
  score: 0,
  combo: 0,
  comboUntil: 0,
  timeLeft: 60,
  lastFrame: 0,
  spawnTimer: 0,
  fruits: [],
  particles: [],
  slash: [],
  pointerActive: false,
  inputMode: "鼠标",
  gameStartedAt: 0,
  cameraReady: false,
  handsReady: false,
  handsLoopStarted: false,
  hands: null,
  lastGestureSeenAt: 0,
  audioContext: null,
  lastGesturePoint: null,
  gestureVelocity: { x: 0, y: 0 },
  handsBusy: false,
};

const SLASH_TRAIL_MS = 620;
const SLASH_SPEED_WINDOW_MS = 180;
const GESTURE_LOST_GRACE_MS = 700;
const SLASH_INTERPOLATE_STEP = 18;
const SLASH_PREDICTION_MS = 90;
const MAX_PREDICTION_DISTANCE = 96;

const fruitTypes = [
  { name: "西瓜", color: "#35b55f", flesh: "#ff4562", score: 10 },
  { name: "橙子", color: "#ff9e25", flesh: "#ffd45a", score: 8 },
  { name: "蓝莓", color: "#4d62c8", flesh: "#8ca3ff", score: 12 },
  { name: "苹果", color: "#e83b45", flesh: "#fff0c8", score: 10 },
];

function resizeCanvas() {
  const rect = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(rect.width * dpr);
  canvas.height = Math.round(rect.height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function getStageSize() {
  const rect = canvas.getBoundingClientRect();
  return { width: rect.width, height: rect.height };
}

async function resetGame() {
  await ensureAudio();
  await ensureCameraAndHands();
  state.running = true;
  state.paused = false;
  state.score = 0;
  state.combo = 0;
  state.comboUntil = 0;
  state.timeLeft = 60;
  state.lastFrame = performance.now();
  state.spawnTimer = 0;
  state.fruits = [];
  state.particles = [];
  state.slash = [];
  state.gameStartedAt = performance.now();
  document.body.classList.add("playing");
  overlay.classList.add("hidden");
  updateHud();
  statusText.textContent = state.cameraReady
    ? "摄像头预览已启动。快速挥动食指或按住鼠标拖动切水果，避开炸弹。"
    : "摄像头不可用。可按住鼠标拖动切水果。";
}

function updateHud() {
  scoreEl.textContent = state.score;
  comboEl.textContent = state.combo;
  timerEl.textContent = Math.max(0, Math.ceil(state.timeLeft));
  modeEl.textContent = state.inputMode;
}

function randomBetween(min, max) {
  return min + Math.random() * (max - min);
}

async function ensureAudio() {
  if (!state.audioContext) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return null;
    state.audioContext = new AudioContextClass();
  }

  if (state.audioContext.state === "suspended") {
    await state.audioContext.resume();
  }

  return state.audioContext;
}

function playSliceSound() {
  const audio = state.audioContext;
  if (!audio) return;

  const now = audio.currentTime;
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  const filter = audio.createBiquadFilter();

  osc.type = "triangle";
  osc.frequency.setValueAtTime(randomBetween(620, 780), now);
  osc.frequency.exponentialRampToValueAtTime(randomBetween(180, 240), now + 0.11);
  filter.type = "highpass";
  filter.frequency.setValueAtTime(420, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.18, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);

  osc.connect(filter);
  filter.connect(gain);
  gain.connect(audio.destination);
  osc.start(now);
  osc.stop(now + 0.14);
}

function playBombSound() {
  const audio = state.audioContext;
  if (!audio) return;

  const now = audio.currentTime;
  const duration = 0.85;
  const sampleRate = audio.sampleRate;
  const buffer = audio.createBuffer(1, sampleRate * duration, sampleRate);
  const data = buffer.getChannelData(0);

  for (let i = 0; i < data.length; i += 1) {
    const t = i / data.length;
    data[i] = (Math.random() * 2 - 1) * (1 - t) * (1 - t * 0.35);
  }

  const noise = audio.createBufferSource();
  const noiseGain = audio.createGain();
  const lowpass = audio.createBiquadFilter();
  const boom = audio.createOscillator();
  const boomGain = audio.createGain();

  noise.buffer = buffer;
  lowpass.type = "lowpass";
  lowpass.frequency.setValueAtTime(900, now);
  lowpass.frequency.exponentialRampToValueAtTime(90, now + duration);
  noiseGain.gain.setValueAtTime(0.45, now);
  noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  boom.type = "sine";
  boom.frequency.setValueAtTime(95, now);
  boom.frequency.exponentialRampToValueAtTime(34, now + 0.45);
  boomGain.gain.setValueAtTime(0.55, now);
  boomGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.6);

  noise.connect(lowpass);
  lowpass.connect(noiseGain);
  noiseGain.connect(audio.destination);
  boom.connect(boomGain);
  boomGain.connect(audio.destination);

  noise.start(now);
  noise.stop(now + duration);
  boom.start(now);
  boom.stop(now + 0.65);
}

function spawnFruit() {
  const { width, height } = getStageSize();
  const isBomb = Math.random() < 0.16;
  const type = fruitTypes[Math.floor(Math.random() * fruitTypes.length)];
  const radius = randomBetween(82, 112);
  const gravity = randomBetween(680, 820);
  const startY = height + radius + randomBetween(10, 70);
  const apexY = randomBetween(height * 0.12, height * 0.3);
  const vy = -Math.sqrt(2 * gravity * (startY - apexY));

  state.fruits.push({
    id: crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`,
    isBomb,
    type,
    x: randomBetween(radius + 30, width - radius - 30),
    y: startY,
    vx: randomBetween(-140, 140),
    vy,
    gravity,
    radius,
    rotation: randomBetween(0, Math.PI * 2),
    spin: randomBetween(-5, 5),
    state: "flying",
  });
}

function addSlashPoint(x, y, active = true) {
  const now = performance.now();
  state.pointerActive = active;

  if (state.slash[state.slash.length - 1]?.predicted) {
    state.slash.pop();
  }

  updateGestureVelocity(x, y, now);

  const last = state.slash[state.slash.length - 1];
  if (last) {
    const distance = Math.hypot(x - last.x, y - last.y);
    const steps = Math.min(10, Math.floor(distance / SLASH_INTERPOLATE_STEP));

    for (let i = 1; i <= steps; i += 1) {
      const ratio = i / (steps + 1);
      state.slash.push({
        x: last.x + (x - last.x) * ratio,
        y: last.y + (y - last.y) * ratio,
        time: last.time + (now - last.time) * ratio,
      });
    }
  }

  state.slash.push({ x, y, time: now });
  state.slash = state.slash.filter((point) => now - point.time <= SLASH_TRAIL_MS);
}

function updateGestureVelocity(x, y, time) {
  if (!state.lastGesturePoint) {
    state.lastGesturePoint = { x, y, time };
    return;
  }

  const dt = Math.max((time - state.lastGesturePoint.time) / 1000, 0.016);
  const vx = (x - state.lastGesturePoint.x) / dt;
  const vy = (y - state.lastGesturePoint.y) / dt;
  state.gestureVelocity.x = state.gestureVelocity.x * 0.35 + vx * 0.65;
  state.gestureVelocity.y = state.gestureVelocity.y * 0.35 + vy * 0.65;
  state.lastGesturePoint = { x, y, time };
}

function addPredictedSlashPoint() {
  if (!state.lastGesturePoint) return;

  const now = performance.now();
  const age = now - state.lastGesturePoint.time;
  if (age > GESTURE_LOST_GRACE_MS) return;

  const predictSeconds = Math.min(age + SLASH_PREDICTION_MS, SLASH_PREDICTION_MS) / 1000;
  const rawDx = state.gestureVelocity.x * predictSeconds;
  const rawDy = state.gestureVelocity.y * predictSeconds;
  const distance = Math.hypot(rawDx, rawDy);
  if (distance < 12) return;

  const scale = Math.min(1, MAX_PREDICTION_DISTANCE / distance);
  const predicted = {
    x: state.lastGesturePoint.x + rawDx * scale,
    y: state.lastGesturePoint.y + rawDy * scale,
    time: now,
    predicted: true,
  };

  const last = state.slash[state.slash.length - 1];
  if (last && last.predicted) {
    last.x = predicted.x;
    last.y = predicted.y;
    last.time = predicted.time;
    return;
  }

  state.slash.push(predicted);
}

function clearGestureSlash(force = false) {
  const now = performance.now();
  if (!force && now - state.lastGestureSeenAt <= GESTURE_LOST_GRACE_MS) return;
  state.slash = state.slash.filter((point) => now - point.time <= SLASH_TRAIL_MS);
  state.pointerActive = false;
  state.lastGesturePoint = null;
  state.gestureVelocity = { x: 0, y: 0 };
}

function isFingerExtended(hand, tipIndex, pipIndex) {
  return hand[tipIndex].y < hand[pipIndex].y - 0.02;
}

function isFingerCurled(hand, tipIndex, pipIndex) {
  return hand[tipIndex].y > hand[pipIndex].y - 0.05;
}

function isThumbCurled(hand) {
  const thumbTip = hand[4];
  const thumbIp = hand[3];
  const indexMcp = hand[5];
  return Math.abs(thumbTip.x - indexMcp.x) < Math.abs(thumbIp.x - indexMcp.x) + 0.08;
}

function isIndexOnlyPose(hand) {
  const indexExtended = isFingerExtended(hand, 8, 6);
  const middleCurled = isFingerCurled(hand, 12, 10);
  const ringCurled = isFingerCurled(hand, 16, 14);
  const pinkyCurled = isFingerCurled(hand, 20, 18);
  return indexExtended && middleCurled && ringCurled && pinkyCurled && isThumbCurled(hand);
}

function getSlashSpeed() {
  if (state.slash.length < 2) return 0;
  const now = performance.now();
  const realPoints = state.slash.filter((point) => !point.predicted);
  const recent = realPoints.filter((point) => now - point.time <= SLASH_SPEED_WINDOW_MS);
  const points = recent.length >= 2 ? recent : state.slash.slice(-2);
  const first = points[0];
  const last = points[points.length - 1];
  const distance = Math.hypot(last.x - first.x, last.y - first.y);
  const seconds = Math.max((last.time - first.time) / 1000, 0.016);
  return distance / seconds;
}

function lineIntersectsCircle(a, b, circle) {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const acx = circle.x - a.x;
  const acy = circle.y - a.y;
  const lengthSq = abx * abx + aby * aby;
  const t = lengthSq === 0 ? 0 : Math.max(0, Math.min(1, (acx * abx + acy * aby) / lengthSq));
  const closestX = a.x + abx * t;
  const closestY = a.y + aby * t;
  return Math.hypot(circle.x - closestX, circle.y - closestY) <= circle.radius;
}

function slashHitsFruit(fruit) {
  if (getSlashSpeed() < 620 || state.slash.length < 2) return false;

  for (let i = 1; i < state.slash.length; i += 1) {
    if (lineIntersectsCircle(state.slash[i - 1], state.slash[i], fruit)) {
      return true;
    }
  }

  return false;
}

function sliceFruit(fruit) {
  fruit.state = "sliced";

  if (fruit.isBomb) {
    state.combo = 0;
    state.score = Math.max(0, state.score - 35);
    statusText.textContent = "切到炸弹，扣 35 分。";
    playBombSound();
    triggerExplosion();
    burst(fruit.x, fruit.y, "#2b2520", 44);
    shakeStage();
    return;
  }

  const now = performance.now();
  state.combo = now <= state.comboUntil ? state.combo + 1 : 1;
  state.comboUntil = now + 520;
  const multiplier = state.combo >= 3 ? 2 : 1;
  state.score += fruit.type.score * multiplier;
  statusText.textContent = state.combo >= 3 ? `连击 x${state.combo}，分数翻倍。` : `切中${fruit.type.name}。`;
  playSliceSound();
  burst(fruit.x, fruit.y, fruit.type.flesh, 22);
}

function burst(x, y, color, amount) {
  for (let i = 0; i < amount; i += 1) {
    state.particles.push({
      x,
      y,
      vx: randomBetween(-260, 260),
      vy: randomBetween(-320, 120),
      life: randomBetween(0.32, 0.72),
      maxLife: 0.72,
      size: randomBetween(3, 8),
      color,
    });
  }
}

function shakeStage() {
  stageWrap.animate(
    [
      { transform: "translate(0, 0)" },
      { transform: "translate(-16px, 10px)" },
      { transform: "translate(14px, -8px)" },
      { transform: "translate(-10px, -6px)" },
      { transform: "translate(8px, 5px)" },
      { transform: "translate(0, 0)" },
    ],
    { duration: 420, easing: "ease-out" },
  );
}

function triggerExplosion() {
  explosionFx.classList.remove("active");
  void explosionFx.offsetWidth;
  explosionFx.classList.add("active");

  window.setTimeout(() => {
    explosionFx.classList.remove("active");
  }, 760);
}

function update(dt) {
  if (!state.running || state.paused) return;

  state.timeLeft -= dt;
  state.spawnTimer -= dt;

  if (state.spawnTimer <= 0) {
    const batch = Math.random() < 0.28 ? 2 : 1;
    for (let i = 0; i < batch; i += 1) spawnFruit();
    state.spawnTimer = randomBetween(0.42, 0.78);
  }

  const { height } = getStageSize();
  for (const fruit of state.fruits) {
    fruit.vy += fruit.gravity * dt;
    fruit.x += fruit.vx * dt;
    fruit.y += fruit.vy * dt;
    fruit.rotation += fruit.spin * dt;

    if (fruit.state === "flying" && slashHitsFruit(fruit)) {
      sliceFruit(fruit);
    }

    if (fruit.y > height + fruit.radius * 2) {
      fruit.state = "missed";
    }
  }

  state.fruits = state.fruits.filter((fruit) => fruit.state === "flying");

  for (const particle of state.particles) {
    particle.vy += 780 * dt;
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.life -= dt;
  }

  state.particles = state.particles.filter((particle) => particle.life > 0);

  const now = performance.now();
  addPredictedSlashPoint();
  state.slash = state.slash.filter((point) => now - point.time <= SLASH_TRAIL_MS);
  if (now > state.comboUntil) state.combo = 0;

  if (state.timeLeft <= 0) {
    endGame();
  }

  updateHud();
}

function drawFruit(fruit) {
  ctx.save();
  ctx.translate(fruit.x, fruit.y);
  ctx.rotate(fruit.rotation);

  if (fruit.isBomb) {
    ctx.fillStyle = "#2b2520";
    ctx.beginPath();
    ctx.arc(0, 0, fruit.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#ffdb66";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(8, -fruit.radius + 6);
    ctx.quadraticCurveTo(20, -fruit.radius - 18, 34, -fruit.radius - 8);
    ctx.stroke();
  } else {
    ctx.fillStyle = fruit.type.color;
    ctx.beginPath();
    ctx.ellipse(0, 0, fruit.radius * 0.95, fruit.radius, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = fruit.type.flesh;
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    ctx.ellipse(-fruit.radius * 0.18, -fruit.radius * 0.12, fruit.radius * 0.34, fruit.radius * 0.46, -0.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#2c8f5a";
    ctx.fillRect(-2, -fruit.radius - 10, 5, 16);
  }

  ctx.restore();
}

function drawSlash() {
  if (state.slash.length < 2) return;

  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  for (let i = 1; i < state.slash.length; i += 1) {
    const age = performance.now() - state.slash[i].time;
    const alpha = Math.max(0, 1 - age / SLASH_TRAIL_MS);
    ctx.strokeStyle = `rgba(255, 255, 255, ${alpha})`;
    ctx.lineWidth = 18 * alpha + 2;
    ctx.beginPath();
    ctx.moveTo(state.slash[i - 1].x, state.slash[i - 1].y);
    ctx.lineTo(state.slash[i].x, state.slash[i].y);
    ctx.stroke();

    ctx.strokeStyle = `rgba(255, 209, 80, ${alpha})`;
    ctx.lineWidth = 5 * alpha + 1;
    ctx.stroke();
  }

  ctx.restore();
}

function drawParticles() {
  for (const particle of state.particles) {
    const alpha = Math.max(0, particle.life / particle.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = particle.color;
    ctx.beginPath();
    ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawBackground() {
  const { width, height } = getStageSize();
  ctx.clearRect(0, 0, width, height);
  ctx.save();
  ctx.globalAlpha = 0.18;
  ctx.fillStyle = "#ffffff";
  for (let i = 0; i < 6; i += 1) {
    ctx.beginPath();
    ctx.arc((i * width) / 5, height * 0.18 + Math.sin(i) * 30, 54, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function draw() {
  drawBackground();
  for (const fruit of state.fruits) drawFruit(fruit);
  drawParticles();
  drawSlash();
}

function frame(now) {
  const dt = Math.min((now - state.lastFrame) / 1000, 0.033);
  state.lastFrame = now;
  update(dt);
  draw();
  requestAnimationFrame(frame);
}

function endGame() {
  state.running = false;
  state.paused = false;
  document.body.classList.remove("playing");
  overlay.classList.remove("hidden");
  overlay.querySelector("h2").textContent = `本局得分 ${state.score}`;
  overlay.querySelector("p").textContent = "点击开始游戏再次挑战。";
  startButton.textContent = "再来一局";
  statusText.textContent = "游戏结束。";
}

function togglePause() {
  if (!state.running) return;
  state.paused = !state.paused;
  document.body.classList.toggle("playing", !state.paused);
  pauseButton.textContent = state.paused ? "继续" : "暂停";
  statusText.textContent = state.paused ? "已暂停。" : "继续游戏。";
}

async function toggleFullscreen() {
  if (!document.fullscreenElement) {
    await stageWrap.requestFullscreen();
    fullscreenButton.textContent = "退出全屏";
    return;
  }

  await document.exitFullscreen();
  fullscreenButton.textContent = "全屏";
}

function canvasPointFromEvent(event) {
  const rect = canvas.getBoundingClientRect();
  const source = event.touches ? event.touches[0] : event;
  return {
    x: source.clientX - rect.left,
    y: source.clientY - rect.top,
  };
}

function bindPointerFallback() {
  canvas.addEventListener("pointerdown", (event) => {
    state.inputMode = "鼠标";
    state.pointerActive = true;
    const point = canvasPointFromEvent(event);
    addSlashPoint(point.x, point.y, true);
    updateHud();
  });

  canvas.addEventListener("pointermove", (event) => {
    if (!state.pointerActive && event.pointerType !== "mouse") return;
    if (event.pointerType === "mouse" && event.buttons !== 1) return;
    const point = canvasPointFromEvent(event);
    addSlashPoint(point.x, point.y, true);
  });

  window.addEventListener("pointerup", () => {
    state.pointerActive = false;
  });
}

async function startCameraPreview() {
  if (state.cameraReady) return true;

  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    statusText.textContent = "当前浏览器不支持摄像头访问，已使用鼠标/触控模式。";
    return false;
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: {
        width: { ideal: 640 },
        height: { ideal: 360 },
        facingMode: "user",
      },
      audio: false,
    });
    cameraVideo.srcObject = stream;
    await cameraVideo.play();
    state.cameraReady = true;
    statusText.textContent = "摄像头画面已显示，正在准备手势识别。";
    return true;
  } catch (error) {
    state.cameraReady = false;
    statusText.textContent = "摄像头权限未开启或不可用，已使用鼠标/触控模式。";
    return false;
  }
}

async function initHands() {
  if (state.handsReady) return true;

  if (!window.Hands) {
    statusText.textContent = state.cameraReady
      ? "摄像头画面已显示；MediaPipe 未加载，暂用鼠标/触控切割。"
      : "MediaPipe 未加载，已使用鼠标/触控模式。";
    return false;
  }

  const hands = new window.Hands({
    locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`,
  });

  hands.setOptions({
    maxNumHands: 1,
    modelComplexity: 0,
    minDetectionConfidence: 0.55,
    minTrackingConfidence: 0.5,
  });

  hands.onResults((results) => {
    const hand = results.multiHandLandmarks && results.multiHandLandmarks[0];
    if (!hand) {
      clearGestureSlash();
      return;
    }
    if (!isIndexOnlyPose(hand)) {
      clearGestureSlash();
      return;
    }
    const { width, height } = getStageSize();
    const indexTip = hand[8];
    const x = (1 - indexTip.x) * width;
    const y = indexTip.y * height;
    state.lastGestureSeenAt = performance.now();
    state.inputMode = "手势";
    addSlashPoint(x, y, true);
  });

  state.hands = hands;
  state.handsReady = true;
  startHandsLoop();
  statusText.textContent = "摄像头画面已显示，手势识别已启动。";
  return true;
}

function startHandsLoop() {
  if (state.handsLoopStarted || !state.hands) return;
  state.handsLoopStarted = true;

  const detect = async () => {
    if (state.cameraReady && !state.handsBusy && cameraVideo.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
      try {
        state.handsBusy = true;
        await state.hands.send({ image: cameraVideo });
      } catch (error) {
        statusText.textContent = "手势识别暂时不可用，可继续用鼠标/触控切割。";
      } finally {
        state.handsBusy = false;
      }
    }
    requestAnimationFrame(detect);
  };

  requestAnimationFrame(detect);
}

async function ensureCameraAndHands() {
  const hasCamera = await startCameraPreview();
  if (hasCamera) {
    await initHands();
  }
}

startButton.addEventListener("click", async () => {
  overlay.querySelector("h2").textContent = "准备切水果";
  startButton.textContent = "开始游戏";
  await resetGame();
});

restartButton.addEventListener("click", () => {
  resetGame();
});
pauseButton.addEventListener("click", togglePause);
fullscreenButton.addEventListener("click", () => {
  toggleFullscreen().catch(() => {
    statusText.textContent = "当前浏览器不允许进入全屏，请检查页面权限。";
  });
});
document.addEventListener("fullscreenchange", () => {
  fullscreenButton.textContent = document.fullscreenElement ? "退出全屏" : "全屏";
  resizeCanvas();
});
window.addEventListener("resize", resizeCanvas);

resizeCanvas();
bindPointerFallback();
requestAnimationFrame((now) => {
  state.lastFrame = now;
  requestAnimationFrame(frame);
});

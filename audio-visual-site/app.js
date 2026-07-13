const canvas = document.getElementById("stage");
const ctx = canvas.getContext("2d");
const audio = document.getElementById("audio");
const audioFile = document.getElementById("audioFile");
const dropZone = document.getElementById("dropZone");
const playButton = document.getElementById("playButton");
const playIcon = document.getElementById("playIcon");
const playText = document.getElementById("playText");
const trackName = document.getElementById("trackName");
const trackTime = document.getElementById("trackTime");
const seekBar = document.getElementById("seekBar");
const visualMode = document.getElementById("visualMode");
const paletteSelect = document.getElementById("palette");
const themePrompt = document.getElementById("themePrompt");
const sensitivity = document.getElementById("sensitivity");
const sensitivityValue = document.getElementById("sensitivityValue");
const density = document.getElementById("density");
const densityValue = document.getElementById("densityValue");
const trailToggle = document.getElementById("trailToggle");
const beatFlashToggle = document.getElementById("beatFlashToggle");
const randomizeButton = document.getElementById("randomizeButton");
const fullscreenButton = document.getElementById("fullscreenButton");
const controlsToggle = document.getElementById("controlsToggle");
const controlsToggleIcon = document.getElementById("controlsToggleIcon");
const controlsToggleText = document.getElementById("controlsToggleText");
const immersivePlayButton = document.getElementById("immersivePlayButton");
const immersivePlayIcon = document.getElementById("immersivePlayIcon");
const immersivePlayText = document.getElementById("immersivePlayText");
const volumeMeter = document.getElementById("volumeMeter");
const bassMeter = document.getElementById("bassMeter");
const midMeter = document.getElementById("midMeter");
const trebleMeter = document.getElementById("trebleMeter");

const palettes = {
  cyber: ["#51f2d5", "#ff3df2", "#ffe45c", "#3a7cff", "#f8fbff"],
  ocean: ["#5ff0ff", "#2f8cff", "#9fffd0", "#143d5d", "#f7fbff"],
  sunset: ["#ff6b6b", "#ffcf5a", "#8ef6d1", "#5636d6", "#fff4df"],
  forest: ["#89f7a6", "#2fd3a0", "#f7d76a", "#275a4b", "#f2fff6"],
  ink: ["#f8f3e7", "#78d5ff", "#c8c2ff", "#2d3855", "#ffffff"],
};

const state = {
  width: 0,
  height: 0,
  dpr: 1,
  particles: [],
  stars: [],
  audioContext: null,
  analyser: null,
  source: null,
  freqData: null,
  timeData: null,
  lastEnergy: 0,
  beat: 0,
  pulse: 0,
  smoothed: {
    volume: 0,
    bass: 0,
    mid: 0,
    treble: 0,
  },
  palette: palettes.cyber,
  hueShift: 0,
  seeking: false,
  controlsHidden: false,
  fileUrl: "",
};

function resize() {
  state.dpr = Math.min(window.devicePixelRatio || 1, 2);
  state.width = window.innerWidth;
  state.height = window.innerHeight;
  canvas.width = Math.floor(state.width * state.dpr);
  canvas.height = Math.floor(state.height * state.dpr);
  canvas.style.width = `${state.width}px`;
  canvas.style.height = `${state.height}px`;
  ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
  seedParticles(Number(density.value));
  seedStars();
}

function seedParticles(count) {
  state.particles = Array.from({ length: count }, (_, index) => {
    const angle = Math.random() * Math.PI * 2;
    const speed = 0.25 + Math.random() * 1.35;
    const radius = Math.random() * Math.min(state.width, state.height) * 0.42;
    return {
      index,
      x: state.width / 2 + Math.cos(angle) * radius,
      y: state.height / 2 + Math.sin(angle) * radius,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      size: 0.8 + Math.random() * 2.8,
      orbit: 20 + Math.random() * 260,
      phase: Math.random() * Math.PI * 2,
      colorIndex: index % 4,
    };
  });
}

function seedStars() {
  state.stars = Array.from({ length: 160 }, () => ({
    x: Math.random() * state.width,
    y: Math.random() * state.height,
    z: 0.2 + Math.random() * 1,
  }));
}

function setupAudioGraph() {
  if (state.audioContext) return;
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) return;
  state.audioContext = new AudioContext();
  state.analyser = state.audioContext.createAnalyser();
  state.analyser.fftSize = 2048;
  state.analyser.smoothingTimeConstant = 0.76;
  state.source = state.audioContext.createMediaElementSource(audio);
  state.source.connect(state.analyser);
  state.analyser.connect(state.audioContext.destination);
  state.freqData = new Uint8Array(state.analyser.frequencyBinCount);
  state.timeData = new Uint8Array(state.analyser.fftSize);
}

async function loadAudioFile(file) {
  if (!file) return;
  if (state.fileUrl) URL.revokeObjectURL(state.fileUrl);
  const url = URL.createObjectURL(file);
  state.fileUrl = url;
  audio.src = url;
  audio.load();
  trackName.textContent = file.name.replace(/\.[^/.]+$/, "");
  playButton.disabled = false;
  immersivePlayButton.disabled = false;
  seekBar.disabled = false;
  seekBar.value = 0;
  choosePaletteFromTheme();
  setControlsHidden(true);
  await startPlayback();
}

function setControlsHidden(hidden) {
  state.controlsHidden = hidden;
  document.body.classList.toggle("controls-hidden", hidden);
  controlsToggle.setAttribute("aria-expanded", String(!hidden));
  controlsToggleIcon.textContent = hidden ? "☰" : "✕";
  controlsToggleText.textContent = hidden ? "显示面板" : "隐藏面板";
}

function clamp(value, min = 0, max = 1) {
  return Math.min(max, Math.max(min, value));
}

function averageRange(data, startRatio, endRatio) {
  if (!data) return 0;
  const start = Math.floor(data.length * startRatio);
  const end = Math.max(start + 1, Math.floor(data.length * endRatio));
  let total = 0;
  for (let i = start; i < end; i += 1) total += data[i];
  return total / ((end - start) * 255);
}

function analyzeAudio() {
  if (!state.analyser) {
    return { volume: 0, bass: 0, mid: 0, treble: 0, beat: 0 };
  }

  state.analyser.getByteFrequencyData(state.freqData);
  state.analyser.getByteTimeDomainData(state.timeData);

  let sum = 0;
  for (let i = 0; i < state.timeData.length; i += 1) {
    const centered = (state.timeData[i] - 128) / 128;
    sum += centered * centered;
  }

  const sensitivityBoost = Number(sensitivity.value);
  const volume = clamp(Math.sqrt(sum / state.timeData.length) * 2.2 * sensitivityBoost);
  const bass = clamp(averageRange(state.freqData, 0.005, 0.075) * 1.6 * sensitivityBoost);
  const mid = clamp(averageRange(state.freqData, 0.075, 0.28) * 1.4 * sensitivityBoost);
  const treble = clamp(averageRange(state.freqData, 0.28, 0.82) * 1.65 * sensitivityBoost);

  const energy = bass * 0.78 + volume * 0.22;
  const threshold = Math.max(0.14, state.lastEnergy * 1.38);
  const isBeat = energy > threshold && energy > 0.18 && state.beat < 0.22;
  state.lastEnergy = state.lastEnergy * 0.92 + energy * 0.08;
  state.beat = isBeat ? 1 : Math.max(0, state.beat - 0.055);
  state.pulse = Math.max(state.pulse * 0.9, isBeat ? 1 : 0);

  state.smoothed.volume += (volume - state.smoothed.volume) * 0.18;
  state.smoothed.bass += (bass - state.smoothed.bass) * 0.22;
  state.smoothed.mid += (mid - state.smoothed.mid) * 0.18;
  state.smoothed.treble += (treble - state.smoothed.treble) * 0.2;

  return { ...state.smoothed, beat: state.beat };
}

function setMeters(metrics) {
  volumeMeter.style.transform = `scaleY(${0.08 + metrics.volume * 0.92})`;
  bassMeter.style.transform = `scaleY(${0.08 + metrics.bass * 0.92})`;
  midMeter.style.transform = `scaleY(${0.08 + metrics.mid * 0.92})`;
  trebleMeter.style.transform = `scaleY(${0.08 + metrics.treble * 0.92})`;
}

function formatTime(seconds) {
  if (!Number.isFinite(seconds)) return "00:00";
  const minutes = Math.floor(seconds / 60);
  const rest = Math.floor(seconds % 60);
  return `${String(minutes).padStart(2, "0")}:${String(rest).padStart(2, "0")}`;
}

function updateTime() {
  trackTime.textContent = `${formatTime(audio.currentTime)} / ${formatTime(audio.duration)}`;
  if (!state.seeking && Number.isFinite(audio.duration)) {
    seekBar.value = String((audio.currentTime / audio.duration) * 1000 || 0);
  }
}

function resolvePalette() {
  if (paletteSelect.value !== "auto") return palettes[paletteSelect.value];
  return state.palette;
}

function choosePaletteFromTheme() {
  const text = `${themePrompt.value} ${trackName.textContent}`.toLowerCase();
  const rules = [
    { key: "ocean", words: ["海", "雨", "水", "蓝", "夜", "冷", "梦", "深"] },
    { key: "sunset", words: ["日落", "夕阳", "暖", "夏", "火", "橙", "热", "爱"] },
    { key: "forest", words: ["森林", "风", "草", "山", "绿", "自然", "呼吸"] },
    { key: "ink", words: ["古风", "月", "雪", "墨", "禅", "琴", "诗", "白"] },
    { key: "cyber", words: ["电", "赛博", "城市", "霓虹", "未来", "舞", "club", "tech"] },
  ];
  const found = rules.find((rule) => rule.words.some((word) => text.includes(word)));
  state.palette = palettes[found ? found.key : "cyber"];
}

function background(metrics) {
  const palette = resolvePalette();
  const fade = trailToggle.checked ? 0.14 - metrics.volume * 0.045 : 0.75;
  ctx.fillStyle = `rgba(2, 6, 9, ${clamp(fade, 0.05, 0.82)})`;
  ctx.fillRect(0, 0, state.width, state.height);

  const glow = ctx.createRadialGradient(
    state.width * (0.48 + metrics.treble * 0.06),
    state.height * (0.46 - metrics.bass * 0.08),
    0,
    state.width * 0.5,
    state.height * 0.5,
    Math.max(state.width, state.height) * (0.48 + metrics.bass * 0.22),
  );
  glow.addColorStop(0, hexToRgba(palette[0], 0.15 + metrics.volume * 0.16));
  glow.addColorStop(0.42, hexToRgba(palette[1], 0.05 + metrics.mid * 0.08));
  glow.addColorStop(1, "rgba(2, 6, 9, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, state.width, state.height);
}

function hexToRgba(hex, alpha) {
  const value = hex.replace("#", "");
  const bigint = parseInt(value, 16);
  const r = (bigint >> 16) & 255;
  const g = (bigint >> 8) & 255;
  const b = bigint & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function drawParticleField(metrics) {
  const palette = resolvePalette();
  const cx = state.width / 2;
  const cy = state.height / 2;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";

  state.particles.forEach((particle) => {
    const force = 0.6 + metrics.volume * 3.4 + metrics.bass * 4.5;
    const spin = 0.003 + metrics.treble * 0.018;
    const dx = particle.x - cx;
    const dy = particle.y - cy;
    particle.vx += -dy * spin * 0.01 + Math.sin(particle.phase + state.hueShift) * 0.015;
    particle.vy += dx * spin * 0.01 + Math.cos(particle.phase + state.hueShift) * 0.015;
    particle.x += particle.vx * force;
    particle.y += particle.vy * force;
    particle.vx *= 0.965;
    particle.vy *= 0.965;

    if (particle.x < -40 || particle.x > state.width + 40 || particle.y < -40 || particle.y > state.height + 40) {
      const angle = Math.random() * Math.PI * 2;
      particle.x = cx + Math.cos(angle) * 30;
      particle.y = cy + Math.sin(angle) * 30;
      particle.vx = Math.cos(angle) * (0.6 + metrics.bass * 3);
      particle.vy = Math.sin(angle) * (0.6 + metrics.bass * 3);
    }

    ctx.beginPath();
    ctx.fillStyle = hexToRgba(palette[particle.colorIndex], 0.35 + metrics.treble * 0.55);
    ctx.arc(particle.x, particle.y, particle.size + metrics.bass * 3.8 + state.pulse * 2.5, 0, Math.PI * 2);
    ctx.fill();
  });

  ctx.restore();
}

function drawMesh(metrics) {
  const palette = resolvePalette();
  const nodes = state.particles.filter((_, index) => index % 4 === 0);
  drawParticleField({ ...metrics, bass: metrics.bass * 0.55 });
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.lineWidth = 0.7 + metrics.bass * 1.4;

  for (let i = 0; i < nodes.length; i += 1) {
    const a = nodes[i];
    for (let j = i + 1; j < Math.min(nodes.length, i + 9); j += 1) {
      const b = nodes[j];
      const dx = a.x - b.x;
      const dy = a.y - b.y;
      const distance = Math.hypot(dx, dy);
      const maxDistance = 95 + metrics.mid * 150 + state.pulse * 80;
      if (distance < maxDistance) {
        const alpha = (1 - distance / maxDistance) * (0.18 + metrics.treble * 0.45);
        ctx.strokeStyle = hexToRgba(palette[(i + j) % 4], alpha);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }
  }
  ctx.restore();
}

function drawRings(metrics) {
  const palette = resolvePalette();
  const cx = state.width / 2;
  const cy = state.height / 2;
  const min = Math.min(state.width, state.height);
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (let i = 0; i < 9; i += 1) {
    const base = min * (0.08 + i * 0.055);
    const radius = base + metrics.bass * min * 0.18 + Math.sin(state.hueShift * 2 + i) * metrics.mid * 34;
    ctx.beginPath();
    ctx.lineWidth = 1.2 + metrics.bass * 7 + (i % 2) * metrics.treble * 4;
    ctx.strokeStyle = hexToRgba(palette[i % 4], 0.14 + metrics.volume * 0.48 + state.pulse * 0.18);
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.stroke();
  }

  const spokes = 28;
  for (let i = 0; i < spokes; i += 1) {
    const angle = (Math.PI * 2 * i) / spokes + state.hueShift * 0.35;
    const inner = min * (0.08 + metrics.mid * 0.18);
    const outer = min * (0.24 + metrics.bass * 0.36 + state.pulse * 0.18);
    ctx.strokeStyle = hexToRgba(palette[i % 4], 0.08 + metrics.treble * 0.32);
    ctx.lineWidth = 0.8 + metrics.treble * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * inner, cy + Math.sin(angle) * inner);
    ctx.lineTo(cx + Math.cos(angle) * outer, cy + Math.sin(angle) * outer);
    ctx.stroke();
  }
  ctx.restore();
}

function drawWave(metrics) {
  const palette = resolvePalette();
  if (!state.freqData) {
    drawIdleWave();
    return;
  }
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  const rows = 5;
  for (let row = 0; row < rows; row += 1) {
    ctx.beginPath();
    const yBase = state.height * (0.22 + row * 0.14);
    const amp = 22 + metrics.bass * 90 + row * metrics.mid * 18;
    for (let x = 0; x <= state.width; x += 9) {
      const ratio = x / state.width;
      const index = Math.floor(ratio * state.freqData.length * 0.72);
      const value = (state.freqData[index] || 0) / 255;
      const y = yBase + Math.sin(ratio * Math.PI * 8 + state.hueShift * 3 + row) * amp * value;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = hexToRgba(palette[row % 4], 0.25 + metrics.volume * 0.45);
    ctx.lineWidth = 1.2 + row * 0.45 + metrics.treble * 2;
    ctx.stroke();
  }
  ctx.restore();
}

function drawNebula(metrics) {
  const palette = resolvePalette();
  const cx = state.width / 2;
  const cy = state.height / 2;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  state.stars.forEach((star, index) => {
    const angle = Math.atan2(star.y - cy, star.x - cx) + 0.002 + metrics.treble * 0.012;
    const distance = Math.hypot(star.x - cx, star.y - cy) + metrics.bass * 2.5 + star.z * 0.4;
    star.x = cx + Math.cos(angle) * distance;
    star.y = cy + Math.sin(angle) * distance;
    if (star.x < -20 || star.x > state.width + 20 || star.y < -20 || star.y > state.height + 20) {
      star.x = cx + (Math.random() - 0.5) * 80;
      star.y = cy + (Math.random() - 0.5) * 80;
    }
    const size = star.z * (1.3 + metrics.volume * 5 + state.pulse * 3);
    ctx.fillStyle = hexToRgba(palette[index % 4], 0.22 + star.z * 0.45);
    ctx.beginPath();
    ctx.arc(star.x, star.y, size, 0, Math.PI * 2);
    ctx.fill();
  });

  for (let i = 0; i < 5; i += 1) {
    const radius = Math.min(state.width, state.height) * (0.1 + i * 0.07 + metrics.mid * 0.08);
    const gradient = ctx.createRadialGradient(cx, cy, radius * 0.1, cx, cy, radius);
    gradient.addColorStop(0, hexToRgba(palette[i % 4], 0.1 + metrics.bass * 0.16));
    gradient.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.ellipse(
      cx,
      cy,
      radius * (1.65 + metrics.treble),
      radius * (0.45 + metrics.bass * 0.45),
      state.hueShift * 0.2 + i,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }
  ctx.restore();
}

function drawIdleWave() {
  const palette = resolvePalette();
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (let i = 0; i < 3; i += 1) {
    ctx.beginPath();
    for (let x = 0; x <= state.width; x += 14) {
      const y = state.height * (0.42 + i * 0.1) + Math.sin(x * 0.012 + state.hueShift * (1.5 + i)) * (24 + i * 12);
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = hexToRgba(palette[i], 0.18);
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  ctx.restore();
}

function drawFlash(metrics) {
  if (!beatFlashToggle.checked || state.pulse <= 0.01) return;
  const palette = resolvePalette();
  ctx.save();
  ctx.globalCompositeOperation = "screen";
  ctx.fillStyle = hexToRgba(palette[2], state.pulse * (0.05 + metrics.bass * 0.1));
  ctx.fillRect(0, 0, state.width, state.height);
  ctx.restore();
}

function render() {
  const metrics = analyzeAudio();
  state.hueShift += 0.006 + metrics.treble * 0.025 + metrics.bass * 0.012;
  setMeters(metrics);
  background(metrics);

  const mode = visualMode.value;
  if (mode === "particles") drawParticleField(metrics);
  if (mode === "mesh") drawMesh(metrics);
  if (mode === "rings") drawRings(metrics);
  if (mode === "wave") drawWave(metrics);
  if (mode === "nebula") drawNebula(metrics);

  if (!state.analyser) drawIdleWave();
  drawFlash(metrics);
  updateTime();
  requestAnimationFrame(render);
}

async function togglePlayback() {
  if (!audio.src) return;
  if (!audio.paused) {
    audio.pause();
    return;
  }
  await startPlayback();
}

async function startPlayback() {
  if (!audio.src) return;
  setupAudioGraph();
  try {
    if (state.audioContext && state.audioContext.state === "suspended") await state.audioContext.resume();
    await audio.play();
  } catch (error) {
    syncPlayButton();
  }
}

function syncPlayButton() {
  const playing = !audio.paused;
  playIcon.textContent = playing ? "Ⅱ" : "▶";
  playText.textContent = playing ? "暂停" : "播放";
  immersivePlayIcon.textContent = playing ? "Ⅱ" : "▶";
  immersivePlayText.textContent = playing ? "暂停" : "播放";
}

function randomizeVisuals() {
  const modes = ["particles", "mesh", "rings", "wave", "nebula"];
  const paletteKeys = ["auto", "cyber", "ocean", "sunset", "forest", "ink"];
  visualMode.value = modes[Math.floor(Math.random() * modes.length)];
  paletteSelect.value = paletteKeys[Math.floor(Math.random() * paletteKeys.length)];
  sensitivity.value = (0.8 + Math.random() * 1.2).toFixed(2);
  density.value = String(180 + Math.floor(Math.random() * 21) * 20);
  sensitivityValue.textContent = sensitivity.value;
  densityValue.textContent = density.value;
  seedParticles(Number(density.value));
  choosePaletteFromTheme();
}

audioFile.addEventListener("change", (event) => {
  void loadAudioFile(event.target.files[0]);
});
playButton.addEventListener("click", togglePlayback);
immersivePlayButton.addEventListener("click", togglePlayback);
audio.addEventListener("play", syncPlayButton);
audio.addEventListener("pause", syncPlayButton);
audio.addEventListener("loadedmetadata", updateTime);
audio.addEventListener("ended", syncPlayButton);

seekBar.addEventListener("input", () => {
  state.seeking = true;
  if (Number.isFinite(audio.duration)) {
    audio.currentTime = (Number(seekBar.value) / 1000) * audio.duration;
  }
});

seekBar.addEventListener("change", () => {
  state.seeking = false;
});

sensitivity.addEventListener("input", () => {
  sensitivityValue.textContent = Number(sensitivity.value).toFixed(2);
});

density.addEventListener("input", () => {
  densityValue.textContent = density.value;
  seedParticles(Number(density.value));
});

themePrompt.addEventListener("input", choosePaletteFromTheme);
paletteSelect.addEventListener("change", choosePaletteFromTheme);
visualMode.addEventListener("change", () => seedParticles(Number(density.value)));
randomizeButton.addEventListener("click", randomizeVisuals);
controlsToggle.addEventListener("click", () => setControlsHidden(!state.controlsHidden));

fullscreenButton.addEventListener("click", async () => {
  if (!document.fullscreenElement) {
    await document.documentElement.requestFullscreen();
  } else {
    await document.exitFullscreen();
  }
});

["dragenter", "dragover"].forEach((name) => {
  dropZone.addEventListener(name, (event) => {
    event.preventDefault();
    dropZone.classList.add("is-dragging");
  });
});

["dragleave", "drop"].forEach((name) => {
  dropZone.addEventListener(name, (event) => {
    event.preventDefault();
    dropZone.classList.remove("is-dragging");
  });
});

dropZone.addEventListener("drop", (event) => {
  const file = [...event.dataTransfer.files].find((item) => item.type.startsWith("audio/"));
  loadAudioFile(file);
});

window.addEventListener("resize", resize);
resize();
setControlsHidden(false);
render();

if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./service-worker.js").catch(() => {});
  });
}

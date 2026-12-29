
const config = window.EFFECT_CONFIG || {};

const stage = document.getElementById("stage");
const noiseCanvas = document.getElementById("noise");
const fractureCanvas = document.getElementById("fracture");
const flash = document.getElementById("flash");
const mediaLayer = document.getElementById("media-layer");

const noiseCtx = noiseCanvas.getContext("2d");
const fractureCtx = fractureCanvas.getContext("2d");

let noiseActive = false;
let fractureActive = false;
let mediaActive = false;
let noiseAnimation = null;
let noiseAudio = null;
let glassAudio = null;
let mediaElement = null;

function resizeCanvas() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);

  [noiseCanvas, fractureCanvas].forEach(canvas => {
    canvas.width = window.innerWidth * dpr;
    canvas.height = window.innerHeight * dpr;
    canvas.style.width = "100%";
    canvas.style.height = "100%";

    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  });

  if (fractureActive) {
    fractureCanvas.style.opacity = "1";
  }
}

window.addEventListener("resize", resizeCanvas);
resizeCanvas();

function updateStatus() {
  document.body.classList.toggle("noise-on", noiseActive);
}

// ==============================
// F : TV 노이즈
// ==============================

function createNoiseAudio() {
  if (noiseAudio) return;

  const AudioContextClass =
    window.AudioContext || window.webkitAudioContext;

  if (!AudioContextClass) return;

  const audioContext = new AudioContextClass();
  const bufferSize = 2 * audioContext.sampleRate;

  const buffer = audioContext.createBuffer(
    1,
    bufferSize,
    audioContext.sampleRate
  );

  const data = buffer.getChannelData(0);

  for (let i = 0; i < bufferSize; i++) {
    data[i] = Math.random() * 2 - 1;
  }

  const source = audioContext.createBufferSource();
  source.buffer = buffer;
  source.loop = true;

  const gain = audioContext.createGain();
  gain.gain.value = Number(config.noiseVolume ?? 0.16);

  source.connect(gain);
  gain.connect(audioContext.destination);
  source.start();

  noiseAudio = { audioContext, source, gain };
}

function stopNoiseAudio() {
  if (!noiseAudio) return;

  try {
    noiseAudio.source.stop();
    noiseAudio.audioContext.close();
  } catch (e) {}

  noiseAudio = null;
}

function drawNoise() {
  if (!noiseActive) return;

  const w = window.innerWidth;
  const h = window.innerHeight;

  noiseCtx.clearRect(0, 0, w, h);

  const image = noiseCtx.createImageData(w, h);
  const pixels = image.data;

  for (let i = 0; i < pixels.length; i += 4) {
    const value = Math.random() * 255;

    pixels[i] = value;
    pixels[i + 1] = value;
    pixels[i + 2] = value;
    pixels[i + 3] = Math.random() * 180;
  }

  noiseCtx.putImageData(image, 0, 0);

  // 가로 수신 불량 줄
  for (let i = 0; i < 12; i++) {
    const y = Math.random() * h;
    const height = Math.random() * 5 + 1;

    noiseCtx.fillStyle = `rgba(255,255,255,${Math.random() * 0.25})`;
    noiseCtx.fillRect(0, y, w, height);
  }

  noiseAnimation = requestAnimationFrame(drawNoise);
}

function toggleNoise() {
  noiseActive = !noiseActive;

  if (noiseActive) {
    noiseCanvas.style.opacity = "0.8";
    createNoiseAudio();

    if (noiseAudio) {
      noiseAudio.audioContext.resume();
    }

    drawNoise();
  } else {
    cancelAnimationFrame(noiseAnimation);
    noiseCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    noiseCanvas.style.opacity = "0";
    stopNoiseAudio();
  }

  updateStatus();
}

// ==============================
// G : 누적 유리 파손
// ==============================

function playGlassBreak() {
  const AudioContextClass =
    window.AudioContext || window.webkitAudioContext;

  if (!AudioContextClass) return;

  if (!glassAudio) {
    glassAudio = new AudioContextClass();
  }

  const ctx = glassAudio;
  ctx.resume();

  const now = ctx.currentTime;

  // 고음 유리 파열음
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = "triangle";
  osc.frequency.setValueAtTime(2800, now);
  osc.frequency.exponentialRampToValueAtTime(250, now + 0.35);

  gain.gain.setValueAtTime(0.5, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + 0.4);

  // 유리 조각이 튀는 노이즈
  const bufferSize = ctx.sampleRate * 0.45;
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);

  for (let i = 0; i < bufferSize; i++) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
  }

  const source = ctx.createBufferSource();
  const noiseGain = ctx.createGain();
  const filter = ctx.createBiquadFilter();

  filter.type = "highpass";
  filter.frequency.value = 1200;

  noiseGain.gain.setValueAtTime(0.65, now);
  noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);

  source.buffer = buffer;
  source.connect(filter);
  filter.connect(noiseGain);
  noiseGain.connect(ctx.destination);

  source.start(now);
}

function drawCrackLine(x1, y1, x2, y2, width = 2) {
  const dx = x2 - x1;
  const dy = y2 - y1;

  fractureCtx.save();
  fractureCtx.lineCap = "round";
  fractureCtx.lineJoin = "round";

  // 어두운 균열 그림자
  fractureCtx.beginPath();
  fractureCtx.moveTo(x1, y1);
  fractureCtx.lineTo(x2, y2);
  fractureCtx.strokeStyle = "rgba(0,0,0,0.95)";
  fractureCtx.lineWidth = width + 5;
  fractureCtx.stroke();

  // 푸른 유리 테두리
  fractureCtx.beginPath();
  fractureCtx.moveTo(x1, y1);
  fractureCtx.lineTo(x2, y2);
  fractureCtx.strokeStyle = "rgba(110,205,255,0.9)";
  fractureCtx.lineWidth = width + 1;
  fractureCtx.shadowColor = "#80dfff";
  fractureCtx.shadowBlur = 9;
  fractureCtx.stroke();

  // 밝은 중심선
  fractureCtx.beginPath();
  fractureCtx.moveTo(x1, y1);
  fractureCtx.lineTo(x2, y2);
  fractureCtx.strokeStyle = "rgba(255,255,255,0.95)";
  fractureCtx.lineWidth = Math.max(0.7, width * 0.35);
  fractureCtx.shadowBlur = 4;
  fractureCtx.stroke();

  fractureCtx.restore();
}


function drawFracture() {
  const w = window.innerWidth;
  const h = window.innerHeight;

  // 화면 중앙 부근에서 충격 발생
  const cx = w * (0.3 + Math.random() * 0.4);
  const cy = h * (0.3 + Math.random() * 0.4);

  // 기존보다 훨씬 넓게 퍼지는 균열
  const maxRadius = Math.max(w, h) * 0.95;
  const rayCount = 16 + Math.floor(Math.random() * 7);

  for (let i = 0; i < rayCount; i++) {
    const angle =
      (Math.PI * 2 * i) / rayCount +
      (Math.random() - 0.5) * 0.22;

    const length = maxRadius * (0.65 + Math.random() * 0.35);

    let x = cx;
    let y = cy;

    const segments = 7 + Math.floor(Math.random() * 4);

    for (let j = 0; j < segments; j++) {
      const distance = length / segments;
      const bend = (Math.random() - 0.5) * 24;

      const nextX =
        x + Math.cos(angle) * distance +
        Math.cos(angle + Math.PI / 2) * bend;

      const nextY =
        y + Math.sin(angle) * distance +
        Math.sin(angle + Math.PI / 2) * bend;

      const width = 2.5 + Math.random() * 1.8;

      // 어두운 균열 그림자
      fractureCtx.beginPath();
      fractureCtx.moveTo(x, y);
      fractureCtx.lineTo(nextX, nextY);
      fractureCtx.strokeStyle = "rgba(0,0,0,0.9)";
      fractureCtx.lineWidth = width + 3;
      fractureCtx.lineCap = "round";
      fractureCtx.stroke();

      // 두꺼운 유리 균열
      fractureCtx.beginPath();
      fractureCtx.moveTo(x, y);
      fractureCtx.lineTo(nextX, nextY);
      fractureCtx.strokeStyle = "rgba(150,220,255,0.95)";
      fractureCtx.lineWidth = width;
      fractureCtx.shadowColor = "#9be5ff";
      fractureCtx.shadowBlur = 7;
      fractureCtx.stroke();

      // 밝은 중심선
      fractureCtx.beginPath();
      fractureCtx.moveTo(x, y);
      fractureCtx.lineTo(nextX, nextY);
      fractureCtx.strokeStyle = "rgba(255,255,255,0.9)";
      fractureCtx.lineWidth = 1;
      fractureCtx.shadowBlur = 2;
      fractureCtx.stroke();

      fractureCtx.shadowBlur = 0;

      // 짧고 자연스러운 가지 균열
      if (Math.random() > 0.45) {
        const branchAngle =
          angle + (Math.random() > 0.5 ? 1 : -1) *
          (0.4 + Math.random() * 0.45);

        const branchLength = distance * (0.6 + Math.random() * 0.7);

        const bx = nextX + Math.cos(branchAngle) * branchLength;
        const by = nextY + Math.sin(branchAngle) * branchLength;

        fractureCtx.beginPath();
        fractureCtx.moveTo(nextX, nextY);
        fractureCtx.lineTo(bx, by);
        fractureCtx.strokeStyle = "rgba(190,235,255,0.9)";
        fractureCtx.lineWidth = 1.5 + Math.random();
        fractureCtx.stroke();
      }

      x = nextX;
      y = nextY;
    }
  }

  // 중심부의 작은 충격 링
  fractureCtx.beginPath();
  fractureCtx.arc(cx, cy, 25, 0, Math.PI * 2);
  fractureCtx.strokeStyle = "rgba(210,240,255,0.85)";
  fractureCtx.lineWidth = 2;
  fractureCtx.stroke();

  fractureCtx.beginPath();
  fractureCtx.arc(cx, cy, 45, 0, Math.PI * 2);
  fractureCtx.strokeStyle = "rgba(190,230,255,0.65)";
  fractureCtx.lineWidth = 1.5;
  fractureCtx.stroke();
}

function toggleFracture() {
  // G는 토글이 아님. 누를 때마다 새로운 파손을 추가함.
  fractureActive = true;

  fractureCanvas.style.opacity = "1";

  drawFracture();
  playGlassBreak();

  // 강한 섬광
  flash.style.opacity = "0.85";

  setTimeout(() => {
    flash.style.opacity = "0";
  }, 90);

  // 화면 충격
  if (stage.animate) {
    stage.animate(
      [
        { transform: "translate(0, 0)" },
        { transform: "translate(-9px, 5px)" },
        { transform: "translate(8px, -6px)" },
        { transform: "translate(-5px, -3px)" },
        { transform: "translate(4px, 2px)" },
        { transform: "translate(0, 0)" }
      ],
      {
        duration: 260,
        easing: "ease-out"
      }
    );
  }

  updateStatus();
}

// ==============================
// S : 이미지 / 동영상
// ==============================

function stopMedia() {
  if (mediaElement) {
    try {
      mediaElement.pause();
      mediaElement.removeAttribute("src");
      mediaElement.load();
      mediaElement.remove();
    } catch (e) {}

    mediaElement = null;
  }

  mediaLayer.innerHTML = "";
  mediaLayer.classList.remove("media-pop");
  mediaLayer.style.display = "none";

  mediaActive = false;
}

function toggleMedia() {
  if (mediaActive) {
    stopMedia();
    return;
  }

  const videoPath = config.videoPath || "./assets/trigger-video.mp4";
  const imagePath = config.imagePath || "./assets/trigger-image.jpg";

  const preferVideo = config.preferVideo !== false;

  mediaLayer.innerHTML = "";
  mediaLayer.style.display = "block";

  if (preferVideo) {
    mediaElement = document.createElement("video");
    mediaElement.src = videoPath;
    mediaElement.autoplay = true;
    mediaElement.loop = true;
    mediaElement.playsInline = true;
    mediaElement.controls = false;
    mediaElement.muted = config.videoMuted === true;

    mediaLayer.appendChild(mediaElement);

    mediaElement.play().catch(() => {
      mediaLayer.innerHTML = "";
      showImage(imagePath);
    });

  } else {
    showImage(imagePath);
  }

  mediaActive = true;
  mediaLayer.classList.add("media-pop");
}

function showImage(path) {
  const img = document.createElement("img");

  img.src = path;
  img.alt = "Full screen effect";

  mediaLayer.innerHTML = "";
  mediaLayer.appendChild(img);

  mediaElement = null;
}

// ==============================
// 전체 초기화
// ==============================

function resetAll() {
  // F 초기화
  noiseActive = false;
  cancelAnimationFrame(noiseAnimation);

  noiseCtx.clearRect(
    0, 0,
    window.innerWidth,
    window.innerHeight
  );

  noiseCanvas.style.opacity = "0";
  stopNoiseAudio();

  // G 초기화
  fractureActive = false;

  fractureCtx.clearRect(
    0, 0,
    window.innerWidth,
    window.innerHeight
  );

  fractureCanvas.style.opacity = "0";

  // S 초기화
  stopMedia();

  // 섬광 초기화
  flash.style.opacity = "0";

  // 화면 흔들림 초기화
  stage.getAnimations().forEach(animation => {
    animation.cancel();
  });

  stage.style.transform = "none";

  updateStatus();
}

// ==============================
// 키보드 입력
// ==============================

window.addEventListener("keydown", event => {
  if (event.repeat) return;

  const key = event.key.toLowerCase();

  if (key === "f") {
    toggleNoise();
  }

  if (key === "g") {
    toggleFracture();
  }

  if (key === "s") {
    toggleMedia();
  }

  if (event.key === "Escape") {
    resetAll();
  }
});

// 페이지 종료 시 오디오 정리
window.addEventListener("beforeunload", () => {
  stopNoiseAudio();

  if (glassAudio) {
    glassAudio.close();
  }
});

updateStatus();

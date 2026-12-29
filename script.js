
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
    const w = innerWidth, h = innerHeight, cx = w * (.42 + Math.random() * .16), cy = h * (.42 + Math.random() * .16);
    fractureCtx.clearRect(0, 0, w, h);
    fractureCtx.fillStyle = "rgba(0,0,0,.08)";
    fractureCtx.fillRect(0, 0, w, h);

    const rays = 18;
    for (let i = 0; i < rays; i++) {
      const a = (Math.PI * 2 * i / rays) + (Math.random() - .5) * .22;
      const length = Math.hypot(w, h) * (.28 + Math.random() * .42);
      const pts = [[cx, cy]];
      let x = cx, y = cy;
      const segments = 4 + Math.floor(Math.random() * 5);
      for (let j = 1; j <= segments; j++) {
        const d = length / segments;
        const bend = (Math.random() - .5) * 34;
        x += Math.cos(a) * d + Math.cos(a + Math.PI / 2) * bend;
        y += Math.sin(a) * d + Math.sin(a + Math.PI / 2) * bend;
        pts.push([x, y]);
      }
      line(fractureCtx, pts, "rgba(255,255,255,.88)", 1.15);
      line(fractureCtx, pts.map(([px,py]) => [px + 1.5, py + 1.5]), "rgba(120,170,190,.35)", 2.2);
      // Small branching cracks.
      if (Math.random() < .8) {
        const p = pts[Math.floor(1 + Math.random() * (pts.length - 1))];
        const branchA = a + (Math.random() < .5 ? -1 : 1) * (.55 + Math.random() * .65);
        line(fractureCtx, [p, [p[0] + Math.cos(branchA) * 35, p[1] + Math.sin(branchA) * 35]], "rgba(255,255,255,.7)", .8);
      }
    }
    fractureCtx.beginPath(); fractureCtx.arc(cx, cy, 3, 0, Math.PI * 2);
    fractureCtx.fillStyle = "rgba(255,255,255,.95)"; fractureCtx.fill();
    // Brief chromatic displacement shards.
    for (let i = 0; i < 12; i++) {
      const y = Math.random() * h, x = Math.random() * w;
      fractureCtx.fillStyle = i % 2 ? "rgba(255,255,255,.15)" : "rgba(100,210,255,.12)";
      fractureCtx.fillRect(x, y, 20 + Math.random() * 100, 1 + Math.random() * 3);
    }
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

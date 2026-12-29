
(() => {
  "use strict";

  const stage = document.getElementById("stage");
  const noiseCanvas = document.getElementById("noise");
  const status = document.getElementById("status");
  const flash = document.getElementById("flash");

  if (!stage || !noiseCanvas) {
    console.error("필요한 HTML 요소를 찾을 수 없습니다.");
    return;
  }

  const noiseCtx = noiseCanvas.getContext("2d");

  let noiseActive = false;
  let fractureActive = false;
  let videoActive = false;
  let noiseFrame = 0;
  let audioContext = null;

  // =========================
  // 영상 생성
  // =========================

  const video = document.createElement("video");

  video.src = "video.mp4";
  video.loop = true;
  video.muted = false;
  video.autoplay = false;
  video.playsInline = true;
  video.preload = "auto";

  Object.assign(video.style, {
    position: "fixed",
    inset: "0",
    width: "100vw",
    height: "100vh",
    objectFit: "cover",
    zIndex: "9996",
    opacity: "0",
    pointerEvents: "none",
    transition: "opacity 0.2s ease",
    background: "#000"
  });

  document.body.appendChild(video);

  // =========================
  // 액정 파손 오버레이
  // =========================

  const fractureOverlay = document.createElement("img");

  fractureOverlay.src = "cracked-glass.png";
  fractureOverlay.alt = "";
  fractureOverlay.draggable = false;

  Object.assign(fractureOverlay.style, {
    position: "fixed",
    inset: "0",
    width: "100vw",
    height: "100vh",
    objectFit: "cover",
    objectPosition: "center",
    zIndex: "9998",
    pointerEvents: "none",
    opacity: "0.5",
    transition: "opacity 0.12s ease",
    userSelect: "none"
  });

  document.body.appendChild(fractureOverlay);

  // 노이즈 캔버스 레이어
  Object.assign(noiseCanvas.style, {
    position: "fixed",
    inset: "0",
    zIndex: "9997",
    pointerEvents: "none"
  });

  // =========================
  // 화면 크기 조절
  // =========================

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    noiseCanvas.width = Math.floor(innerWidth * dpr);
    noiseCanvas.height = Math.floor(innerHeight * dpr);

    noiseCanvas.style.width = innerWidth + "px";
    noiseCanvas.style.height = innerHeight + "px";

    noiseCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  window.addEventListener("resize", resize);
  resize();

  // =========================
  // 상태 표시
  // =========================

  function updateStatus() {
    if (!status) return;

    if (fractureActive) {
      status.textContent = "SIGNAL LOST";
    } else if (noiseActive) {
      status.textContent = "SIGNAL LOST";
    } else if (videoActive) {
      status.textContent = "SIGNAL LOST";
    } else {
      status.textContent = "SIGNAL LOST";
    }
  }

  // =========================
  // 오디오
  // =========================

  function getAudio() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;

    if (!AudioCtx) return null;

    if (!audioContext) {
      audioContext = new AudioCtx();
    }

    if (audioContext.state === "suspended") {
      audioContext.resume();
    }

    return audioContext;
  }

  function playStaticSound() {
    const ctx = getAudio();
    if (!ctx) return;

    const duration = 0.32;

    const buffer = ctx.createBuffer(
      1,
      Math.floor(ctx.sampleRate * duration),
      ctx.sampleRate
    );

    const data = buffer.getChannelData(0);

    for (let i = 0; i < data.length; i++) {
      data[i] = (Math.random() * 2 - 1) * 0.22;
    }

    const source = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    source.buffer = buffer;
    filter.type = "highpass";
    filter.frequency.value = 900;

    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.12, ctx.currentTime + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    source.start();
    source.stop(ctx.currentTime + duration);
  }

  function playGlassBreak() {
    const ctx = getAudio();
    if (!ctx) return;

    const now = ctx.currentTime;

    const master = ctx.createGain();

    master.gain.setValueAtTime(0.0001, now);
    master.gain.exponentialRampToValueAtTime(0.48, now + 0.008);
    master.gain.exponentialRampToValueAtTime(0.0001, now + 1.25);

    master.connect(ctx.destination);

    const noiseBuffer = ctx.createBuffer(
      1,
      ctx.sampleRate,
      ctx.sampleRate
    );

    const channel = noiseBuffer.getChannelData(0);

    for (let i = 0; i < channel.length; i++) {
      channel[i] = Math.random() * 2 - 1;
    }

    const burst = ctx.createBufferSource();
    burst.buffer = noiseBuffer;

    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 1700;

    const burstGain = ctx.createGain();

    burstGain.gain.setValueAtTime(0.65, now);
    burstGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

    burst.connect(hp);
    hp.connect(burstGain);
    burstGain.connect(master);

    burst.start(now);
    burst.stop(now + 0.24);

    [620, 940, 1380, 1860, 2470].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, now + i * 0.012);

      osc.frequency.exponentialRampToValueAtTime(
        freq * (0.72 + Math.random() * 0.25),
        now + 0.5 + i * 0.04
      );

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(
        0.11 / (i + 1),
        now + 0.012
      );

      gain.gain.exponentialRampToValueAtTime(
        0.0001,
        now + 0.85 + i * 0.06
      );

      osc.connect(gain);
      gain.connect(master);

      osc.start(now);
      osc.stop(now + 1.0);
    });
  }

  // =========================
  // 노이즈 효과
  // =========================

  function drawNoise() {
    if (!noiseActive) return;

    const w = innerWidth;
    const h = innerHeight;

    noiseCtx.clearRect(0, 0, w, h);

    const image = noiseCtx.createImageData(
      Math.ceil(w / 3),
      Math.ceil(h / 3)
    );

    for (let i = 0; i < image.data.length; i += 4) {
      const value = Math.random() > 0.5 ? 255 : 0;
      const alpha = 18 + Math.random() * 115;

      image.data[i] = value;
      image.data[i + 1] = value;
      image.data[i + 2] = value;
      image.data[i + 3] = alpha;
    }

    const small = document.createElement("canvas");

    small.width = Math.ceil(w / 3);
    small.height = Math.ceil(h / 3);

    small.getContext("2d").putImageData(image, 0, 0);

    noiseCtx.imageSmoothingEnabled = false;
    noiseCtx.drawImage(small, 0, 0, w, h);

    for (let i = 0; i < 9; i++) {
      const y = Math.random() * h;
      const bandH = 1 + Math.random() * 5;

      noiseCtx.fillStyle =
        `rgba(255,255,255,${Math.random() * 0.18})`;

      noiseCtx.fillRect(0, y, w, bandH);
    }

    if (Math.random() < 0.22) {
      const y = Math.random() * h;
      const bandH = 2 + Math.random() * 18;

      noiseCtx.drawImage(
        noiseCanvas,
        0, y, w, bandH,
        (Math.random() - 0.5) * 34, y, w, bandH
      );
    }

    noiseFrame = requestAnimationFrame(drawNoise);
  }

  function startNoise() {
    if (noiseActive) return;

    noiseActive = true;

    stage.classList.add("noise-on");
    stage.classList.remove("hide-ui");

    drawNoise();
    playStaticSound();

    updateStatus();
  }

  function stopNoise() {
    noiseActive = false;

    cancelAnimationFrame(noiseFrame);

    noiseCtx.clearRect(0, 0, innerWidth, innerHeight);

    stage.classList.remove("noise-on");

    updateStatus();
  }

  function toggleNoise() {
    if (noiseActive) {
      stopNoise();
    } else {
      startNoise();
    }
  }

  // =========================
  // 영상 재생 / 정지
  // =========================

  async function startVideo() {
    if (videoActive) return;

    try {
      getAudio();

      videoActive = true;

      video.style.opacity = "1";

      await video.play();

      updateStatus();
    } catch (error) {
      videoActive = false;
      video.style.opacity = "0";

      console.error("영상 재생 실패:", error);

      alert(
        "영상 재생에 실패했습니다.\nvideo.mp4 파일이 프로젝트 폴더에 있는지 확인해 주세요."
      );

      updateStatus();
    }
  }

  function stopVideo() {
    videoActive = false;

    video.pause();
    video.currentTime = 0;
    video.style.opacity = "0";

    updateStatus();
  }

  function toggleVideo() {
    if (videoActive) {
      stopVideo();
    } else {
      startVideo();
    }
  }

  video.addEventListener("error", () => {
    console.error("video.mp4 파일을 불러오지 못했습니다.");
  });

  // =========================
  // 액정 파손 효과
  // =========================

  function startFracture() {
    if (fractureActive) return;

    fractureActive = true;

    stage.classList.remove("hide-ui");

    fractureOverlay.style.opacity = "1";

    if (flash) {
      flash.animate(
        [
          { opacity: 0 },
          { opacity: 0.7, offset: 0.035 },
          { opacity: 0 }
        ],
        {
          duration: 190,
          easing: "ease-out"
        }
      );
    }

    playGlassBreak();
    updateStatus();
  }

  function stopFracture() {
    fractureActive = false;

    fractureOverlay.style.opacity = "0";

    updateStatus();
  }

  // =========================
  // 전체 초기화
  // =========================

  function reset() {
    stopNoise();
    stopFracture();
    stopVideo();

    noiseCtx.clearRect(0, 0, innerWidth, innerHeight);

    stage.classList.remove("hide-ui");
    stage.classList.remove("noise-on");

    updateStatus();
  }

  // =========================
  // 키보드
  // =========================

  window.addEventListener("keydown", (event) => {
    if (
      event.repeat ||
      event.ctrlKey ||
      event.altKey ||
      event.metaKey
    ) return;

    const key = event.key.toLowerCase();

    if (key === "f") {
      event.preventDefault();
      toggleNoise();
    }

    else if (key === "g") {
      event.preventDefault();
      startFracture();
    }

    else if (key === "s") {
      event.preventDefault();
      toggleVideo();
    }

    else if (key === "escape") {
      event.preventDefault();
      reset();
    }
  });

  stage.addEventListener("pointerdown", () => {
    getAudio();
  });

  updateStatus();

})();

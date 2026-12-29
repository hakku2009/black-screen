(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const stage = $("stage");
  const noiseCanvas = $("noise");
  const fractureCanvas = $("fracture");
  const status = $("status");
  const flash = $("flash");
  const mediaPop = $("media-pop");
  const video = $("trigger-video");
  const mediaError = $("media-error");

  if (!stage || !noiseCanvas || !fractureCanvas || !mediaPop || !video) {
    console.error("BLACKSCREEN: index.html의 필수 요소를 찾지 못했습니다.");
    return;
  }

  const noiseCtx = noiseCanvas.getContext("2d", { alpha: true });
  const fractureCtx = fractureCanvas.getContext("2d", { alpha: true });

  let noiseActive = false;
  let fractureActive = false;
  let videoActive = false;
  let noiseFrame = 0;
  let audioContext = null;
  let noiseSource = null;
  let noiseGain = null;

  const config = window.EFFECT_CONFIG || {};
  const videoPath = config.videoPath || "./video.mp4";
  const glassSound = new Audio("./glass.mp3");
  glassSound.preload = "auto";
  glassSound.volume = 1;

  video.src = videoPath;
  video.loop = true;
  video.muted = Boolean(config.videoMuted);
  video.playsInline = true;
  video.preload = "auto";

  glassSound.addEventListener("error", () => {
    console.error("BLACKSCREEN: ./glass.mp3 로드 실패", glassSound.error);
  });
  video.addEventListener("error", () => {
    console.error(`BLACKSCREEN: 영상 로드 실패: ${videoPath}`, video.error);
    showMediaError("VIDEO FILE NOT FOUND");
  });

  function setStatus(message) {
    if (status) status.textContent = message;
  }

  function updateStatus() {
    if (fractureActive) setStatus("SCREEN FRACTURED");
    else if (noiseActive) setStatus("SIGNAL INTERFERENCE");
    else if (videoActive) setStatus("VIDEO PLAYING");
    else setStatus("SIGNAL LOST");
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    for (const canvas of [noiseCanvas, fractureCanvas]) {
      canvas.width = Math.floor(innerWidth * dpr);
      canvas.height = Math.floor(innerHeight * dpr);
      canvas.style.width = `${innerWidth}px`;
      canvas.style.height = `${innerHeight}px`;
    }
    noiseCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    fractureCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (fractureActive) drawFracture();
  }
  window.addEventListener("resize", resize);
  resize();

  function getAudio() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!audioContext) audioContext = new AudioCtx();
    if (audioContext.state === "suspended") audioContext.resume().catch(() => {});
    return audioContext;
  }

  // F: 브라우저에서 직접 생성하는 반복 TV 잡음. 별도 noise.mp3가 필요 없습니다.
  function startNoiseSound() {
    const ctx = getAudio();
    if (!ctx || noiseSource) return;

    const length = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) samples[i] = (Math.random() * 2 - 1) * 0.22;

    const source = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    source.buffer = buffer;
    source.loop = true;
    filter.type = "highpass";
    filter.frequency.value = 850;
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(Number(config.noiseVolume) || 0.12, ctx.currentTime + 0.08);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start();
    noiseSource = source;
    noiseGain = gain;
  }

  function stopNoiseSound() {
    if (!noiseSource) return;
    const source = noiseSource;
    const gain = noiseGain;
    noiseSource = null;
    noiseGain = null;
    try {
      const now = audioContext.currentTime;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setTargetAtTime(0.0001, now, 0.025);
      source.stop(now + 0.12);
    } catch (_) {
      try { source.stop(); } catch (_) {}
    }
  }

  function playGlassSound() {
    glassSound.pause();
    glassSound.currentTime = 0;
    glassSound.play().catch((error) => {
      console.error("BLACKSCREEN: 유리 파손 소리 재생 실패. glass.mp3 경로와 파일 형식을 확인하세요.", error);
    });
  }

  function stopGlassSound() {
    glassSound.pause();
    glassSound.currentTime = 0;
  }

  function drawNoise() {
    if (!noiseActive) return;
    const w = innerWidth;
    const h = innerHeight;
    noiseCtx.clearRect(0, 0, w, h);

    const sw = Math.ceil(w / 3);
    const sh = Math.ceil(h / 3);
    const image = noiseCtx.createImageData(sw, sh);
    for (let i = 0; i < image.data.length; i += 4) {
      const value = Math.random() > 0.5 ? 255 : 0;
      image.data[i] = value;
      image.data[i + 1] = value;
      image.data[i + 2] = value;
      image.data[i + 3] = 25 + Math.random() * 125;
    }

    const small = document.createElement("canvas");
    small.width = sw;
    small.height = sh;
    small.getContext("2d").putImageData(image, 0, 0);
    noiseCtx.imageSmoothingEnabled = false;
    noiseCtx.drawImage(small, 0, 0, w, h);

    for (let i = 0; i < 10; i++) {
      const y = Math.random() * h;
      noiseCtx.fillStyle = `rgba(255,255,255,${Math.random() * 0.2})`;
      noiseCtx.fillRect(0, y, w, 1 + Math.random() * 5);
    }
    if (Math.random() < 0.24) {
      const y = Math.random() * h;
      const bandH = 2 + Math.random() * 18;
      noiseCtx.drawImage(noiseCanvas, 0, y, w, bandH, (Math.random() - 0.5) * 36, y, w, bandH);
    }
    noiseFrame = requestAnimationFrame(drawNoise);
  }

  function startNoise() {
    if (noiseActive) return;
    noiseActive = true;
    stage.classList.add("noise-on");
    drawNoise();
    startNoiseSound();
    updateStatus();
  }

  function stopNoise() {
    noiseActive = false;
    cancelAnimationFrame(noiseFrame);
    noiseCtx.clearRect(0, 0, innerWidth, innerHeight);
    stage.classList.remove("noise-on");
    stopNoiseSound();
    updateStatus();
  }

  function line(ctx, points, color, width = 1) {
    if (!points.length) return;
    ctx.beginPath();
    ctx.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }

  // G: 깨진 액정 균열을 그린 뒤 ESC를 누를 때까지 유지합니다.
  function drawFracture() {
    const w = innerWidth;
    const h = innerHeight;
    const cx = w * 0.5;
    const cy = h * 0.48;
    fractureCtx.clearRect(0, 0, w, h);
    fractureCtx.fillStyle = "rgba(0,0,0,0.035)";
    fractureCtx.fillRect(0, 0, w, h);

    const rays = 25;
    for (let i = 0; i < rays; i++) {
      const angle = (Math.PI * 2 * i / rays) + (Math.random() - 0.5) * 0.2;
      const length = Math.hypot(w, h) * (0.35 + Math.random() * 0.38);
      const points = [[cx, cy]];
      let x = cx;
      let y = cy;
      const segments = 5 + Math.floor(Math.random() * 4);
      for (let j = 1; j <= segments; j++) {
        const distance = length / segments;
        const bend = (Math.random() - 0.5) * 28;
        x += Math.cos(angle) * distance + Math.cos(angle + Math.PI / 2) * bend;
        y += Math.sin(angle) * distance + Math.sin(angle + Math.PI / 2) * bend;
        points.push([x, y]);
      }
      line(fractureCtx, points, "rgba(255,255,255,.9)", 1.25);
      line(fractureCtx, points.map(([px, py]) => [px + 1.2, py + 1.2]), "rgba(115,175,195,.38)", 2.1);

      if (Math.random() < 0.9) {
        const p = points[1 + Math.floor(Math.random() * (points.length - 1))];
        const branch = angle + (Math.random() < 0.5 ? -1 : 1) * (0.5 + Math.random() * 0.8);
        const end = [p[0] + Math.cos(branch) * (35 + Math.random() * 90), p[1] + Math.sin(branch) * (35 + Math.random() * 90)];
        line(fractureCtx, [p, end], "rgba(255,255,255,.78)", 0.85);
      }
    }

    fractureCtx.beginPath();
    fractureCtx.arc(cx, cy, 3, 0, Math.PI * 2);
    fractureCtx.fillStyle = "rgba(255,255,255,.95)";
    fractureCtx.fill();
  }

  function startFracture() {
    if (fractureActive) return;
    fractureActive = true;
    drawFracture();
    fractureCanvas.style.opacity = "1";
    if (flash && typeof flash.animate === "function") {
      flash.animate([{ opacity: 0 }, { opacity: 0.85, offset: 0.04 }, { opacity: 0 }], {
        duration: 180,
        easing: "ease-out"
      });
    }
    playGlassSound();
    updateStatus();
  }

  function stopFracture() {
    fractureActive = false;
    fractureCanvas.style.opacity = "0";
    fractureCtx.clearRect(0, 0, innerWidth, innerHeight);
    stopGlassSound();
    updateStatus();
  }

  function showMediaError(message) {
    mediaPop.classList.remove("video-mode", "image-mode");
    mediaPop.classList.add("show", "error");
    if (mediaError) mediaError.innerHTML = `${message}<br><small>GitHub 저장소 최상위 폴더에 실제 영상 파일을 올려주세요.</small>`;
  }

  async function startVideo() {
    if (videoActive) return;
    mediaPop.classList.remove("error", "image-mode");
    mediaPop.classList.add("show", "video-mode");
    videoActive = true;
    updateStatus();

    try {
      // 상대 경로를 현재 사이트 기준으로 해석하고, 파일 로딩을 확인합니다.
      if (video.readyState === 0) video.load();
      await video.play();
    } catch (error) {
      console.error(`BLACKSCREEN: ${videoPath} 재생 실패`, error);
      videoActive = false;
      video.pause();
      mediaPop.classList.remove("show", "video-mode");
      showMediaError("VIDEO COULD NOT PLAY");
      updateStatus();
    }
  }

  function stopVideo() {
    videoActive = false;
    video.pause();
    try { video.currentTime = 0; } catch (_) {}
    mediaPop.classList.remove("show", "video-mode", "error");
    updateStatus();
  }

  function resetAll() {
    stopNoise();
    stopFracture();
    stopVideo();
    stage.classList.remove("hide-ui", "noise-on");
    updateStatus();
  }

  window.addEventListener("keydown", (event) => {
    if (event.repeat || event.ctrlKey || event.altKey || event.metaKey) return;
    const key = event.key.toLowerCase();
    if (key === "f") {
      event.preventDefault();
      noiseActive ? stopNoise() : startNoise();
    } else if (key === "g") {
      event.preventDefault();
      startFracture();
    } else if (key === "s") {
      event.preventDefault();
      videoActive ? stopVideo() : startVideo();
    } else if (key === "escape") {
      event.preventDefault();
      resetAll();
    }
  });

  // 첫 사용자 입력에서 브라우저 오디오 재생 제한을 해제합니다.
  stage.addEventListener("pointerdown", () => { getAudio(); }, { passive: true });

  updateStatus();
})();

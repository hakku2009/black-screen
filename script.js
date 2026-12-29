(() => {
  "use strict";

  const stage = document.getElementById("stage");
  const noiseCanvas = document.getElementById("noise");
  const status = document.getElementById("status");
  const flash = document.getElementById("flash");

  if (!stage || !noiseCanvas) {
    console.error("stage 또는 noise 요소를 찾을 수 없습니다.");
    return;
  }

  const noiseCtx = noiseCanvas.getContext("2d");

  let noiseActive = false;
  let fractureActive = false;
  let videoActive = false;
  let noiseFrame = null;

  let audioContext = null;
  let noiseSource = null;
  let noiseGain = null;

  // =================================
  // 유리 파손 사운드
  // =================================

  const glassSound = new Audio("./glass.mp3");
  glassSound.preload = "auto";
  glassSound.volume = 1;

  // =================================
  // 영상 요소
  // =================================

  const video = document.createElement("video");

  video.src = "./video.mp4";
  video.loop = true;
  video.muted = false;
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
    background: "#000",
    transition: "opacity 0.2s"
  });

  document.body.appendChild(video);

  // =================================
  // cracked-glass 이미지 오버레이
  // =================================

  const fractureOverlay = document.createElement("img");

  fractureOverlay.src = "./cracked-glass.png";
  fractureOverlay.alt = "";
  fractureOverlay.draggable = false;

  Object.assign(fractureOverlay.style, {
    position: "fixed",
    inset: "0",
    width: "100vw",
    height: "100vh",
    objectFit: "fill",
    zIndex: "9999",
    pointerEvents: "none",
    opacity: "0",
    transition: "opacity 0.12s",
    userSelect: "none"
  });

  document.body.appendChild(fractureOverlay);

  fractureOverlay.onerror = () => {
    console.error("cracked-glass.png 파일을 불러오지 못했습니다.");
  };

  glassSound.onerror = () => {
    console.error("glass.mp3 파일을 불러오지 못했습니다.");
  };

  video.onerror = () => {
    console.error("video.mp4 파일을 불러오지 못했습니다.", video.error);
  };

  // =================================
  // 화면 크기
  // =================================

  Object.assign(noiseCanvas.style, {
    position: "fixed",
    inset: "0",
    zIndex: "9997",
    pointerEvents: "none"
  });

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

  // =================================
  // 상태 표시
  // =================================

  function updateStatus() {
    if (!status) return;

    if (fractureActive) {
      status.textContent = "SYSTEM BREACH";
    } else if (noiseActive) {
      status.textContent = "SIGNAL INTERFERENCE";
    } else if (videoActive) {
      status.textContent = "VIDEO PLAYING";
    } else {
      status.textContent = "SIGNAL LOST";
    }
  }

  // =================================
  // 오디오 초기화
  // =================================

  function getAudio() {
    const AudioCtx =
      window.AudioContext || window.webkitAudioContext;

    if (!AudioCtx) return null;

    if (!audioContext) {
      audioContext = new AudioCtx();
    }

    if (audioContext.state === "suspended") {
      audioContext.resume().catch(console.error);
    }

    return audioContext;
  }

  // =================================
  // 자체 생성 TV 노이즈 소리
  // =================================

  function startNoiseSound() {
    const ctx = getAudio();

    if (!ctx || noiseSource) return;

    const bufferSize = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(
      1,
      bufferSize,
      ctx.sampleRate
    );

    const data = buffer.getChannelData(0);

    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * 0.22;
    }

    const source = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    source.buffer = buffer;
    source.loop = true;

    filter.type = "highpass";
    filter.frequency.value = 900;

    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(
      0.12,
      ctx.currentTime + 0.08
    );

    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    source.start();

    noiseSource = source;
    noiseGain = gain;
  }

  function stopNoiseSound() {
    if (!noiseSource) return;

    const ctx = audioContext;
    const source = noiseSource;
    const gain = noiseGain;

    noiseSource = null;
    noiseGain = null;

    if (ctx && gain) {
      const now = ctx.currentTime;

      gain.gain.cancelScheduledValues(now);
      gain.gain.setTargetAtTime(0.0001, now, 0.025);

      try {
        source.stop(now + 0.15);
      } catch (e) {}
    }
  }

  // =================================
  // 노이즈 화면
  // =================================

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

      image.data[i] = value;
      image.data[i + 1] = value;
      image.data[i + 2] = value;
      image.data[i + 3] = 18 + Math.random() * 115;
    }

    const small = document.createElement("canvas");

    small.width = Math.ceil(w / 3);
    small.height = Math.ceil(h / 3);

    small.getContext("2d").putImageData(image, 0, 0);

    noiseCtx.imageSmoothingEnabled = false;
    noiseCtx.drawImage(small, 0, 0, w, h);

    // 가로 간섭
    for (let i = 0; i < 9; i++) {
      const y = Math.random() * h;
      const bandH = 1 + Math.random() * 5;

      noiseCtx.fillStyle =
        `rgba(255,255,255,${Math.random() * 0.18})`;

      noiseCtx.fillRect(0, y, w, bandH);
    }

    // 화면 신호 찢어짐
    if (Math.random() < 0.22) {
      const y = Math.random() * h;
      const bandH = 2 + Math.random() * 18;

      noiseCtx.drawImage(
        noiseCanvas,
        0, y, w, bandH,
        (Math.random() - 0.5) * 34,
        y,
        w,
        bandH
      );
    }

    noiseFrame = requestAnimationFrame(drawNoise);
  }

  function startNoise() {
    if (noiseActive) {
      stopNoise();
      return;
    }

    noiseActive = true;

    stage.classList.add("noise-on");

    drawNoise();
    startNoiseSound();

    updateStatus();
  }

  function stopNoise() {
    noiseActive = false;

    if (noiseFrame !== null) {
      cancelAnimationFrame(noiseFrame);
      noiseFrame = null;
    }

    noiseCtx.clearRect(0, 0, innerWidth, innerHeight);

    stage.classList.remove("noise-on");

    stopNoiseSound();

    updateStatus();
  }

  // =================================
  // 유리 파손 사운드
  // =================================

  function playGlassSound() {
    glassSound.pause();
    glassSound.currentTime = 0;

    glassSound.play().catch(error => {
      console.error("유리 파손 사운드 재생 실패:", error);
    });
  }

  function stopGlassSound() {
    glassSound.pause();
    glassSound.currentTime = 0;
  }

  // =================================
  // 액정 파손 오버레이
  // =================================

  function startFracture() {
    if (fractureActive) return;

    fractureActive = true;

    // 투명한 깨진 유리 이미지를 화면 전체에 표시
    fractureOverlay.style.opacity = "1";

    if (flash) {
      flash.animate(
        [
          { opacity: 0 },
          { opacity: 0.9, offset: 0.035 },
          { opacity: 0 }
        ],
        {
          duration: 190,
          easing: "ease-out"
        }
      );
    }

    playGlassSound();

    updateStatus();
  }

  function stopFracture() {
    fractureActive = false;

    fractureOverlay.style.opacity = "0";

    stopGlassSound();

    updateStatus();
  }

  // =================================
  // 영상 재생 / 정지
  // =================================

  async function startVideo() {
    if (videoActive) {
      stopVideo();
      return;
    }

    videoActive = true;
    video.style.opacity = "1";

    try {
      await video.play();
      updateStatus();
    } catch (error) {
      videoActive = false;
      video.style.opacity = "0";

      console.error("영상 재생 실패:", error);

      updateStatus();

      alert(
        "video.mp4를 재생할 수 없습니다. 파일 경로와 영상 형식을 확인해 주세요."
      );
    }
  }

  function stopVideo() {
    videoActive = false;

    video.pause();

    try {
      video.currentTime = 0;
    } catch (e) {}

    video.style.opacity = "0";

    updateStatus();
  }

  // =================================
  // 전체 초기화
  // =================================

  function resetAll() {
    stopNoise();
    stopFracture();
    stopVideo();

    noiseCtx.clearRect(0, 0, innerWidth, innerHeight);

    stage.classList.remove("hide-ui");
    stage.classList.remove("noise-on");

    updateStatus();
  }

  // =================================
  // 키보드 조작
  // =================================

  window.addEventListener("keydown", event => {
    if (
      event.repeat ||
      event.ctrlKey ||
      event.altKey ||
      event.metaKey
    ) {
      return;
    }

    const key = event.key.toLowerCase();

    if (key === "f") {
      event.preventDefault();
      startNoise();
    }

    else if (key === "g") {
      event.preventDefault();
      startFracture();
    }

    else if (key === "s") {
      event.preventDefault();
      startVideo();
    }

    else if (key === "escape") {
      event.preventDefault();
      resetAll();
    }
  });

  // 오디오 재생 권한 확보
  stage.addEventListener("pointerdown", () => {
    getAudio();
  });

  updateStatus();

})();

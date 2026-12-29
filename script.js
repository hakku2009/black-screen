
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
  let noiseFrame = 0;
  let audioContext = null;

  // 액정 파손 이미지 오버레이 생성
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
    opacity: "0.3",
    transition: "opacity 0.12s ease",
    userSelect: "none"
  });

  document.body.appendChild(fractureOverlay);

  // 화면 크기 조절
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

  function updateStatus() {
    if (!status) return;

    if (fractureActive) {
      status.textContent = "SYSTEM BREACH";
    } else if (noiseActive) {
      status.textContent = "SIGNAL INTERFERENCE";
    } else {
      status.textContent = "SIGNAL LOST";
    }
  }

  // 오디오 초기화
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

  // TV 노이즈 소리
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

  // 유리 깨지는 소리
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

  // 노이즈 화면 생성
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

    // 가로 노이즈 줄
    for (let i = 0; i < 9; i++) {
      const y = Math.random() * h;
      const bandH = 1 + Math.random() * 5;

      noiseCtx.fillStyle =
        `rgba(255,255,255,${Math.random() * 0.18})`;

      noiseCtx.fillRect(0, y, w, bandH);
    }

    // 화면 신호 깨짐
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

  // 노이즈 켜기
  function startNoise() {
    if (noiseActive) return;

    noiseActive = true;

    stage.classList.add("noise-on");
    stage.classList.remove("hide-ui");

    drawNoise();
    playStaticSound();

    updateStatus();
  }

  // 노이즈 끄기
  function stopNoise() {
    noiseActive = false;

    cancelAnimationFrame(noiseFrame);

    noiseCtx.clearRect(0, 0, innerWidth, innerHeight);

    stage.classList.remove("noise-on");

    updateStatus();
  }

  // F 키 토글
  function toggleNoise() {
    if (noiseActive) {
      stopNoise();
    } else {
      startNoise();
    }
  }

  // 액정 파손 효과
  function startFracture() {
    if (fractureActive) return;

    fractureActive = true;

    stage.classList.remove("hide-ui");

    // 투명한 파손 이미지 표시
    fractureOverlay.style.opacity = "1";

    // 깨지는 순간 플래시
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

    playGlassBreak();
    updateStatus();
  }

  // 액정 파손 해제
  function stopFracture() {
    fractureActive = false;

    fractureOverlay.style.opacity = "0";

    updateStatus();
  }

  // 전체 초기화
  function reset() {
    stopNoise();
    stopFracture();

    noiseCtx.clearRect(0, 0, innerWidth, innerHeight);

    stage.classList.remove("hide-ui");
    stage.classList.remove("noise-on");

    updateStatus();
  }

  // 키보드 조작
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

    else if (key === "escape") {
      event.preventDefault();
      reset();
    }
  });

  // 브라우저 오디오 잠금 해제
  stage.addEventListener("pointerdown", () => {
    getAudio();
  });

  updateStatus();

})();

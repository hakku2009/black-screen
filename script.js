(() => {
  "use strict";

  const stage = document.getElementById("stage");
  const noiseCanvas = document.getElementById("noise");
  const fractureCanvas = document.getElementById("fracture");
  const noiseCtx = noiseCanvas.getContext("2d");
  const fractureCtx = fractureCanvas.getContext("2d");

  const status = document.getElementById("status");
  const flash = document.getElementById("flash");

  const mediaPop = document.getElementById("media-pop");
  const triggerImage = document.getElementById("trigger-image");
  const triggerVideo = document.getElementById("trigger-video");

  const config = window.EFFECT_CONFIG || {};

  // 각 효과의 독립 상태
  let noiseActive = false;
  let fractureActive = false;
  let mediaActive = false;

  let noiseFrame = 0;
  let audioContext = null;
  let staticSource = null;
  let staticGain = null;

  const noiseBufferCanvas = document.createElement("canvas");
  const noiseBufferCtx = noiseBufferCanvas.getContext("2d");

  // 화면 크기 조정
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    for (const canvas of [noiseCanvas, fractureCanvas]) {
      canvas.width = Math.floor(innerWidth * dpr);
      canvas.height = Math.floor(innerHeight * dpr);
      canvas.style.width = innerWidth + "px";
      canvas.style.height = innerHeight + "px";
    }

    noiseCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    fractureCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (fractureActive) drawFracture();
  }

  addEventListener("resize", resize);
  resize();

  // 상태 표시
  function updateStatus() {
    const active = [];

    if (noiseActive) active.push("SIGNAL INTERFERENCE");
    if (fractureActive) active.push("SYSTEM BREACH");
    if (mediaActive) active.push("VISUAL BREACH");

    status.textContent = active.length
      ? active.join(" + ")
      : "SIGNAL LOST";

    stage.classList.toggle("noise-on", noiseActive);
  }

  // 오디오
  function getAudio() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;

    if (!audioContext) audioContext = new AudioCtx();

    if (audioContext.state === "suspended") {
      audioContext.resume();
    }

    return audioContext;
  }

  // F: TV 노이즈 소리
  function startStaticSound() {
    const ctx = getAudio();
    if (!ctx || staticSource) return;

    const bufferSize = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    staticSource = ctx.createBufferSource();
    staticSource.buffer = buffer;
    staticSource.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 2400;
    filter.Q.value = 0.7;

    staticGain = ctx.createGain();
    staticGain.gain.setValueAtTime(0.0001, ctx.currentTime);
    staticGain.gain.exponentialRampToValueAtTime(
      Math.max(0.001, Number(config.noiseVolume) || 0.16),
      ctx.currentTime + 0.08
    );

    staticSource.connect(filter);
    filter.connect(staticGain);
    staticGain.connect(ctx.destination);
    staticSource.start();
  }

  function stopStaticSound() {
    if (!staticSource || !audioContext) return;

    const source = staticSource;
    const gain = staticGain;
    const now = audioContext.currentTime;

    if (gain) {
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(Math.max(gain.gain.value, 0.0001), now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
    }

    staticSource = null;
    staticGain = null;

    setTimeout(() => {
      try { source.stop(); } catch (_) {}
    }, 100);
  }

  // F: TV 노이즈 화면
  function drawNoise() {
    if (!noiseActive) return;

    const w = innerWidth;
    const h = innerHeight;

    const bw = Math.max(1, Math.ceil(w / 2));
    const bh = Math.max(1, Math.ceil(h / 2));

    if (
      noiseBufferCanvas.width !== bw ||
      noiseBufferCanvas.height !== bh
    ) {
      noiseBufferCanvas.width = bw;
      noiseBufferCanvas.height = bh;
    }

    const image = noiseBufferCtx.createImageData(bw, bh);
    const pixels = image.data;

    for (let i = 0; i < pixels.length; i += 4) {
      const value = Math.random() < 0.5
        ? 8
        : 145 + Math.floor(Math.random() * 110);

      pixels[i] = value;
      pixels[i + 1] = value;
      pixels[i + 2] = value;
      pixels[i + 3] = 255;
    }

    noiseBufferCtx.putImageData(image, 0, 0);

    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    noiseCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    noiseCtx.globalAlpha = 1;
    noiseCtx.globalCompositeOperation = "source-over";
    noiseCtx.fillStyle = "#080808";
    noiseCtx.fillRect(0, 0, w, h);

    noiseCtx.imageSmoothingEnabled = false;
    noiseCtx.drawImage(noiseBufferCanvas, 0, 0, w, h);

    // 수평 간섭 줄
    for (let i = 0; i < 18; i++) {
      const y = Math.random() * h;

      noiseCtx.fillStyle =
        `rgba(255,255,255,${0.08 + Math.random() * 0.36})`;

      noiseCtx.fillRect(0, y, w, 1 + Math.random() * 8);
    }

    // 화면 찢어짐
    if (Math.random() < 0.42) {
      const y = Math.random() * h;
      const bandH = 3 + Math.random() * 26;
      const shift = (Math.random() - 0.5) * 70;

      noiseCtx.drawImage(
        noiseBufferCanvas,
        0,
        y / h * bh,
        bw,
        Math.max(1, bandH / h * bh),
        shift,
        y,
        w,
        bandH
      );
    }

    noiseFrame = requestAnimationFrame(drawNoise);
  }

  function toggleNoise() {
    noiseActive = !noiseActive;

    if (noiseActive) {
      drawNoise();
      startStaticSound();
    } else {
      cancelAnimationFrame(noiseFrame);
      stopStaticSound();
      noiseCtx.clearRect(0, 0, innerWidth, innerHeight);
    }

    updateStatus();
  }

  // G: 유리 파손 소리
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
      osc.stop(now + 1);
    });
  }

  // 선 그리기
  function line(ctx, points, color, width = 1) {
    ctx.beginPath();
    ctx.moveTo(points[0][0], points[0][1]);

    for (let i = 1; i < points.length; i++) {
      ctx.lineTo(points[i][0], points[i][1]);
    }

    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }

  // G: 유리 파손 화면
  function drawFracture() {
    const w = innerWidth;
    const h = innerHeight;

    const cx = w * (0.42 + Math.random() * 0.16);
    const cy = h * (0.42 + Math.random() * 0.16);

    fractureCtx.clearRect(0, 0, w, h);

    const rays = 22;

    for (let i = 0; i < rays; i++) {
      const a =
        (Math.PI * 2 * i / rays) +
        (Math.random() - 0.5) * 0.22;

      const length =
        Math.hypot(w, h) * (0.28 + Math.random() * 0.42);

      const pts = [[cx, cy]];

      let x = cx;
      let y = cy;

      const segments = 4 + Math.floor(Math.random() * 5);

      for (let j = 1; j <= segments; j++) {
        const d = length / segments;
        const bend = (Math.random() - 0.5) * 34;

        x += Math.cos(a) * d +
          Math.cos(a + Math.PI / 2) * bend;

        y += Math.sin(a) * d +
          Math.sin(a + Math.PI / 2) * bend;

        pts.push([x, y]);
      }

      line(
        fractureCtx,
        pts,
        "rgba(255,255,255,.92)",
        1.2
      );

      line(
        fractureCtx,
        pts.map(([px, py]) => [px + 1.5, py + 1.5]),
        "rgba(120,170,190,.35)",
        2.2
      );

      // 작은 가지 균열
      if (Math.random() < 0.8) {
        const p = pts[
          Math.floor(1 + Math.random() * (pts.length - 1))
        ];

        const branchA =
          a +
          (Math.random() < 0.5 ? -1 : 1) *
          (0.55 + Math.random() * 0.65);

        line(
          fractureCtx,
          [
            p,
            [
              p[0] + Math.cos(branchA) * 35,
              p[1] + Math.sin(branchA) * 35
            ]
          ],
          "rgba(255,255,255,.7)",
          0.8
        );
      }
    }

    // 중앙 파손점
    fractureCtx.beginPath();
    fractureCtx.arc(cx, cy, 3, 0, Math.PI * 2);
    fractureCtx.fillStyle = "rgba(255,255,255,.95)";
    fractureCtx.fill();

    // 파편 효과
    for (let i = 0; i < 12; i++) {
      const y = Math.random() * h;
      const x = Math.random() * w;

      fractureCtx.fillStyle = i % 2
        ? "rgba(255,255,255,.15)"
        : "rgba(100,210,255,.12)";

      fractureCtx.fillRect(
        x,
        y,
        20 + Math.random() * 100,
        1 + Math.random() * 3
      );
    }
  }

  function toggleFracture() {
    fractureActive = !fractureActive;

    if (fractureActive) {
      drawFracture();
      playGlassBreak();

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
    } else {
      fractureCtx.clearRect(
        0,
        0,
        innerWidth,
        innerHeight
      );

      fractureCanvas.style.opacity = "0";
    }

    fractureCanvas.style.opacity =
      fractureActive ? "1" : "0";

    updateStatus();
  }

  // S: 이미지 / 동영상 실행
  function toggleMedia() {
    if (mediaActive) {
      stopMedia();
      return;
    }

    mediaActive = true;

    mediaPop.classList.remove(
      "error",
      "image-mode",
      "video-mode"
    );

    mediaPop.classList.add("show");
    mediaPop.setAttribute("aria-hidden", "false");

    const videoPath = String(config.videoPath || "");
    const imagePath = String(
      config.imagePath || "./assets/trigger-image.jpg"
    );

    const useVideo =
      videoPath &&
      config.preferVideo !== false;

    if (useVideo) {
      triggerImage.style.display = "none";

      triggerVideo.muted = config.videoMuted === true;
      triggerVideo.controls = false;
      triggerVideo.loop = false;

      mediaPop.classList.add("video-mode");

      triggerVideo.onended = () => {
        stopMedia();
      };

      triggerVideo.onerror = () => {
        mediaPop.classList.add("error");
      };

      triggerVideo.src = videoPath;
      triggerVideo.load();

      const playPromise = triggerVideo.play();

      if (playPromise && playPromise.catch) {
        playPromise.catch(() => {
          mediaPop.classList.add("error");
        });
      }
    } else {
      mediaPop.classList.add("image-mode");

      triggerImage.onload = () => {
        mediaPop.classList.remove("error");
      };

      triggerImage.onerror = () => {
        mediaPop.classList.add("error");
      };

      triggerImage.src = imagePath;
    }

    updateStatus();
  }

  function stopMedia() {
    mediaActive = false;

    mediaPop.classList.remove(
      "show",
      "image-mode",
      "video-mode",
      "error"
    );

    mediaPop.setAttribute("aria-hidden", "true");

    triggerVideo.pause();

    // 다음 실행을 위해 영상 위치 초기화
    try {
      triggerVideo.currentTime = 0;
    } catch (_) {}

    updateStatus();
  }

  // ESC: 모든 효과 초기화
  function resetAll() {
    noiseActive = false;
    fractureActive = false;

    cancelAnimationFrame(noiseFrame);

    stopStaticSound();
    stopMedia();

    noiseCtx.clearRect(
      0,
      0,
      innerWidth,
      innerHeight
    );

    fractureCtx.clearRect(
      0,
      0,
      innerWidth,
      innerHeight
    );

    noiseCanvas.style.opacity = "0";
    fractureCanvas.style.opacity = "0";

    stage.classList.remove("noise-on", "hide-ui");

    updateStatus();
  }

  // 키보드 조작
  addEventListener("keydown", (event) => {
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
      toggleNoise();
    }

    else if (key === "g") {
      event.preventDefault();
      toggleFracture();
    }

    else if (key === "s") {
      event.preventDefault();
      toggleMedia();
    }

    else if (key === "escape") {
      event.preventDefault();
      resetAll();
    }
  });

  // 브라우저 오디오 잠금 해제
  stage.addEventListener("pointerdown", () => {
    getAudio();
  });

  updateStatus();
})();

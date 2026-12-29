
(() => {
  "use strict";

  const stage = document.getElementById("stage");
  const ecgCanvas = document.getElementById("ecg");
  const noiseCanvas = document.getElementById("noise");
  const monitor = document.getElementById("monitor");
  const bpmValue = document.getElementById("bpm-value");
  const status = document.getElementById("status");
  const flash = document.getElementById("flash");

  if (!stage || !ecgCanvas || !noiseCanvas || !bpmValue || !status) {
    console.error("필수 ECG 화면 요소를 찾지 못했습니다.");
    return;
  }

  const ecg = ecgCanvas.getContext("2d");
  const noiseCtx = noiseCanvas.getContext("2d");

  const BPM = 72;
  const CYCLE = 300;
  const SPEED = 190;

  let state = "normal";
  let xHead = 0;
  let previous = null;
  let lastTime = 0;
  let lastBeat = -1;
  let noiseRAF = 0;
  let noiseActive = false;

  let audioContext = null;
  let beepBufferPromise = null;

  let continuousBeepSource = null;
  let continuousBeepGain = null;

  let staticNoiseSource = null;
  let staticNoiseGain = null;
  let staticNoiseFilter = null;
  let staticNoiseStarting = false;

  // Video toggle state
  let videoVisible = false;

  // Add beep.mp3 beside index.html.
  const beepAudio = new Audio("./beep.mp3");
  beepAudio.preload = "auto";
  beepAudio.volume = 0.8;

  const glassAudio = new Audio("./glass.mp3");
  glassAudio.preload = "auto";
  glassAudio.volume = 1;

  // Video
  const video = document.createElement("video");
  video.src = "./video.mp4";
  video.loop = true;
  video.playsInline = true;
  video.preload = "auto";
  video.muted = false;

  Object.assign(video.style, {
    position: "fixed",
    inset: "0",
    width: "100vw",
    height: "100vh",
    objectFit: "cover",
    zIndex: "60",
    opacity: "0",
    display: "none",
    pointerEvents: "none",
    background: "#000",
    transition: "opacity 1.5s ease-in-out"
  });

  document.body.appendChild(video);

  // Cracked glass
  const fracture = document.createElement("img");
  fracture.src = "./cracked-glass.png";
  fracture.alt = "";

  Object.assign(fracture.style, {
    position: "fixed",
    inset: "0",
    width: "100vw",
    height: "100vh",
    objectFit: "fill",
    zIndex: "40",
    opacity: "0",
    pointerEvents: "none",
    transition: "opacity .08s"
  });

  document.body.appendChild(fracture);

  // Resize
  function resize() {
    const dpr = Math.min(devicePixelRatio || 1, 2);

    [ecgCanvas, noiseCanvas].forEach(canvas => {
      canvas.width = Math.round(innerWidth * dpr);
      canvas.height = Math.round(innerHeight * dpr);
      canvas.style.width = innerWidth + "px";
      canvas.style.height = innerHeight + "px";

      const ctx = canvas.getContext("2d");
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    });

    ecg.clearRect(0, 0, innerWidth, innerHeight);
    xHead = 0;
    previous = null;
  }

  addEventListener("resize", resize);
  resize();

  // Normal heartbeat
  function playBeep() {
    const sound = beepAudio.cloneNode();
    sound.volume = 0.8;

    sound.play().catch(err =>
      console.warn("beep.mp3 재생 실패:", err)
    );
  }

  // Continuous heartbeat
  async function startContinuousBeep() {
    try {
      const AudioContextClass =
        window.AudioContext || window.webkitAudioContext;

      if (!AudioContextClass) {
        throw new Error("Web Audio API 미지원");
      }

      if (!audioContext) {
        audioContext = new AudioContextClass();
      }

      await audioContext.resume();

      if (!beepBufferPromise) {
        beepBufferPromise = fetch("./beep.mp3")
          .then(response => {
            if (!response.ok) {
              throw new Error("beep.mp3 로딩 실패");
            }
            return response.arrayBuffer();
          })
          .then(data => audioContext.decodeAudioData(data));
      }

      const buffer = await beepBufferPromise;

      if (state !== "arrest") return;

      stopContinuousBeep();

      const source = audioContext.createBufferSource();
      const gain = audioContext.createGain();

      source.buffer = buffer;
      source.loop = true;
      source.loopStart = 0;
      source.loopEnd = buffer.duration;

      gain.gain.setValueAtTime(
        0.25,
        audioContext.currentTime
      );

      gain.gain.linearRampToValueAtTime(
        1,
        audioContext.currentTime + 5
      );

      source.connect(gain);
      gain.connect(audioContext.destination);

      source.start();

      continuousBeepSource = source;
      continuousBeepGain = gain;

    } catch (err) {
      console.warn("연속 beep.mp3 재생 실패:", err);
    }
  }

  function stopContinuousBeep() {
    if (continuousBeepSource) {
      try {
        continuousBeepSource.stop();
      } catch (_) {}

      continuousBeepSource.disconnect();
      continuousBeepSource = null;
    }

    if (continuousBeepGain) {
      continuousBeepGain.disconnect();
      continuousBeepGain = null;
    }
  }

  // Glass sound
  function playGlass() {
    glassAudio.pause();
    glassAudio.currentTime = 0;
    glassAudio.play().catch(() => {});
  }

  // Static noise audio
  async function startStaticNoiseAudio() {
    if (staticNoiseStarting || staticNoiseSource) return;

    if (state !== "arrest" && state !== "lost") return;

    staticNoiseStarting = true;

    try {
      const AudioContextClass =
        window.AudioContext || window.webkitAudioContext;

      if (!AudioContextClass) return;

      if (!audioContext) {
        audioContext = new AudioContextClass();
      }

      await audioContext.resume();

      if (
        (state !== "arrest" && state !== "lost") ||
        staticNoiseSource
      ) {
        return;
      }

      // Generate continuous radio/static noise
      const duration = 2;

      const buffer = audioContext.createBuffer(
        1,
        audioContext.sampleRate * duration,
        audioContext.sampleRate
      );

      const channel = buffer.getChannelData(0);

      for (let i = 0; i < channel.length; i++) {
        channel[i] =
          (Math.random() * 2 - 1) *
          (Math.random() < 0.16 ? 1 : 0.42);
      }

      const source = audioContext.createBufferSource();
      const filter = audioContext.createBiquadFilter();
      const gain = audioContext.createGain();

      source.buffer = buffer;
      source.loop = true;

      filter.type = "highpass";
      filter.frequency.value = 650;
      filter.Q.value = 0.7;

      gain.gain.value = 0.22;

      source.connect(filter);
      filter.connect(gain);
      gain.connect(audioContext.destination);

      source.start();

      staticNoiseSource = source;
      staticNoiseFilter = filter;
      staticNoiseGain = gain;

    } catch (err) {
      console.warn("치지직 노이즈 사운드 재생 실패:", err);
    } finally {
      staticNoiseStarting = false;
    }
  }

  function stopStaticNoiseAudio() {
    if (staticNoiseSource) {
      try {
        staticNoiseSource.stop();
      } catch (_) {}

      staticNoiseSource.disconnect();
      staticNoiseSource = null;
    }

    if (staticNoiseFilter) {
      staticNoiseFilter.disconnect();
      staticNoiseFilter = null;
    }

    if (staticNoiseGain) {
      staticNoiseGain.disconnect();
      staticNoiseGain = null;
    }
  }

  // Video toggle: S key
  async function startVideo() {
    if (videoVisible) {
      // Second S: Fade out completely
      videoVisible = false;
      video.style.opacity = "0";
      return;
    }

    // First / third S: Show video
    videoVisible = true;

    video.style.display = "block";
    video.style.opacity = "0";

    video.currentTime = 0;

    try {
      await video.play();

      requestAnimationFrame(() => {
        if (videoVisible) {
          // Fade in over 1.5 seconds
          // Final opacity = 0.5
          video.style.opacity = "0.5";
        }
      });

    } catch (error) {
      console.error("video.mp4 재생 실패:", error);

      videoVisible = false;
      video.style.opacity = "0";
      video.style.display = "none";
    }
  }

  // Completely hide video after fade-out
  video.addEventListener("transitionend", event => {
    if (
      event.propertyName === "opacity" &&
      !videoVisible &&
      video.style.opacity === "0"
    ) {
      video.pause();
      video.currentTime = 0;
      video.style.display = "none";
    }
  });

  // ECG profile
  function waveform(x) {
    const p =
      ((x % CYCLE) + CYCLE) % CYCLE / CYCLE;

    const points = [
      [0.00, 0], [0.16, 0], [0.195, -7],
      [0.225, 0], [0.285, 0], [0.305, 19],
      [0.328, -96], [0.352, 34], [0.375, 0],
      [0.47, 0], [0.515, -12], [0.56, -21],
      [0.605, -12], [0.65, 0], [1, 0]
    ];

    let i = 0;

    while (
      i < points.length - 2 &&
      p > points[i + 1][0]
    ) {
      i++;
    }

    const a = points[i];
    const b = points[i + 1];
    const t = (p - a[0]) / (b[0] - a[0]);

    return innerHeight * 0.53 +
      (a[1] + (b[1] - a[1]) * t) *
      (innerHeight < 520 ? 0.75 : 1);
  }

  function line(
    x1, y1, x2, y2,
    color,
    alpha = 1,
    width = 1.35,
    blur = 8
  ) {
    ecg.save();
    ecg.globalAlpha = alpha;
    ecg.beginPath();
    ecg.moveTo(x1, y1);
    ecg.lineTo(x2, y2);
    ecg.strokeStyle = color;
    ecg.lineWidth = width;
    ecg.lineCap = "butt";
    ecg.lineJoin = "miter";
    ecg.shadowColor = color;
    ecg.shadowBlur = blur;
    ecg.stroke();
    ecg.restore();
  }

  function drawNormal(dt) {
    ecg.save();
    ecg.globalCompositeOperation = "destination-out";
    ecg.fillStyle = "rgba(0,0,0,0.025)";
    ecg.fillRect(0, 0, innerWidth, innerHeight);
    ecg.restore();

    const nextX = xHead + SPEED * dt / 1000;

    for (let x = xHead; x <= nextX; x += 2) {
      const y = waveform(x);

      if (previous) {
        line(
          previous.x,
          previous.y,
          x,
          y,
          "#39ff70",
          1,
          1.6,
          9
        );
      }

      previous = { x, y };

      const beat = Math.floor(
        (x + CYCLE * 0.328) / CYCLE
      );

      const phase =
        ((x % CYCLE) + CYCLE) % CYCLE / CYCLE;

      if (
        beat !== lastBeat &&
        phase >= 0.326 &&
        phase < 0.36
      ) {
        lastBeat = beat;
        playBeep();
      }
    }

    xHead = nextX;

    if (xHead >= innerWidth + 3) {
      ecg.clearRect(0, 0, innerWidth, innerHeight);
      xHead = 0;
      previous = null;
      lastBeat = -1;
    }
  }

  function drawFlatline() {
    const y = innerHeight * 0.53;

    ecg.clearRect(0, 0, innerWidth, innerHeight);

    ecg.save();
    ecg.beginPath();
    ecg.moveTo(0, y);

    for (let x = 4; x <= innerWidth; x += 4) {
      const noise =
        state === "lost"
          ? (Math.random() - 0.5) * 2.5
          : 0;

      ecg.lineTo(x, y + noise);
    }

    ecg.strokeStyle = "#ff2935";
    ecg.lineWidth = 1.35;
    ecg.shadowColor = "#ff1425";
    ecg.shadowBlur = state === "lost" ? 10 : 8;
    ecg.stroke();
    ecg.restore();
  }

  function animationFrame(now) {
    const dt = lastTime
      ? Math.min(50, now - lastTime)
      : 16;

    lastTime = now;

    if (state === "normal") {
      drawNormal(dt);
    } else {
      drawFlatline();
    }

    requestAnimationFrame(animationFrame);
  }

  requestAnimationFrame(animationFrame);

  // Visual static noise
  function drawNoise() {
    if (!noiseActive) return;

    const w = innerWidth;
    const h = innerHeight;

    const sw = Math.max(1, Math.ceil(w / 3));
    const sh = Math.max(1, Math.ceil(h / 3));

    const image = noiseCtx.createImageData(sw, sh);

    for (let i = 0; i < image.data.length; i += 4) {
      const v = Math.random() > 0.5 ? 255 : 0;

      image.data[i] = v;
      image.data[i + 1] = v;
      image.data[i + 2] = v;
      image.data[i + 3] = 22 + Math.random() * 100;
    }

    const small = document.createElement("canvas");
    small.width = sw;
    small.height = sh;

    small.getContext("2d").putImageData(image, 0, 0);

    noiseCtx.clearRect(0, 0, w, h);
    noiseCtx.imageSmoothingEnabled = false;
    noiseCtx.drawImage(small, 0, 0, w, h);

    for (let i = 0; i < 12; i++) {
      const y = Math.random() * h;

      noiseCtx.fillStyle =
        `rgba(255,255,255,${Math.random() * 0.2})`;

      noiseCtx.fillRect(
        0,
        y,
        w,
        1 + Math.random() * 3
      );
    }

    if (state === "lost" && Math.random() < 0.28) {
      const y = Math.random() * h;
      const bh = 2 + Math.random() * 18;

      noiseCtx.drawImage(
        noiseCanvas,
        0, y, w, bh,
        (Math.random() - 0.5) * 34, y, w, bh
      );
    }

    noiseRAF = requestAnimationFrame(drawNoise);
  }

  function startNoise() {
    if (noiseActive) return;

    noiseActive = true;
    stage.classList.add("noise-on");
    drawNoise();
  }

  function stopNoise() {
    noiseActive = false;

    if (noiseRAF) {
      cancelAnimationFrame(noiseRAF);
    }

    noiseRAF = 0;

    noiseCtx.clearRect(
      0, 0, innerWidth, innerHeight
    );

    stage.classList.remove("noise-on");
  }

  // F: Cardiac arrest + static noise
  function startArrest() {
    if (state !== "normal") return;

    state = "arrest";
    bpmValue.textContent = "0";

    if (monitor) {
      monitor.classList.add("arrest");
    }

    startNoise();

    startContinuousBeep();

    // F also plays static noise
    startStaticNoiseAudio();
  }

  // G: Signal lost + cracked glass + static noise
  async function startSignalLost() {
    if (state === "lost") return;

    if (state === "normal") {
      startArrest();
    }

    state = "lost";

    stopContinuousBeep();

    stage.classList.add("signal-lost");

    if (monitor) {
      monitor.style.display = "none";
    }

    status.textContent = "SIGNAL LOST";

    fracture.style.opacity = "0.78";

    playGlass();
    startStaticNoiseAudio();
  }

  // ESC: Reset everything
  function resetAll() {
    state = "normal";

    stopContinuousBeep();
    stopStaticNoiseAudio();
    stopNoise();

    stage.classList.remove("signal-lost");

    if (monitor) {
      monitor.style.display = "";
      monitor.classList.remove("arrest");
    }

    bpmValue.textContent = String(BPM);
    status.textContent = "";

    fracture.style.opacity = "0";

    glassAudio.pause();
    glassAudio.currentTime = 0;

    // Immediately hide video
    videoVisible = false;
    video.pause();
    video.currentTime = 0;
    video.style.opacity = "0";
    video.style.display = "none";

    ecg.clearRect(
      0, 0, innerWidth, innerHeight
    );

    xHead = 0;
    previous = null;
    lastBeat = -1;
    lastTime = 0;
  }

  // Keyboard controls
  addEventListener("keydown", event => {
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
      startArrest();

    } else if (key === "g") {
      event.preventDefault();
      startSignalLost();

    } else if (key === "s") {
      event.preventDefault();
      startVideo();

    } else if (key === "escape") {
      event.preventDefault();
      resetAll();
    }
  });

  beepAudio.addEventListener("error", () => {
    console.error(
      "beep.mp3를 찾을 수 없습니다. index.html과 같은 폴더에 넣어주세요."
    );
  });

})();

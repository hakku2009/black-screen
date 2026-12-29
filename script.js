(() => {
  "use strict";
  const stage = document.getElementById("stage");
  const noiseCanvas = document.getElementById("noise");
  const fractureCanvas = document.getElementById("fracture");
  const noiseCtx = noiseCanvas.getContext("2d", { alpha: true });
  const fractureCtx = fractureCanvas.getContext("2d");
  const status = document.getElementById("status");
  const flash = document.getElementById("flash");

  let noiseFrame = 0;
  let noiseActive = false;
  let fractureTimer = null;
  let audioContext = null;
  let animationId = 0;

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
  }
  addEventListener("resize", resize);
  resize();

  function setStatus(message) { status.textContent = message; }

  function drawNoise() {
    if (!noiseActive) return;
    const w = innerWidth, h = innerHeight;
    noiseCtx.clearRect(0, 0, w, h);
    // Coarse static plus fine grain for a convincing analog signal.
    const image = noiseCtx.createImageData(Math.ceil(w / 3), Math.ceil(h / 3));
    for (let i = 0; i < image.data.length; i += 4) {
      const value = Math.random() > 0.5 ? 255 : 0;
      const alpha = 18 + Math.random() * 115;
      image.data[i] = value; image.data[i + 1] = value; image.data[i + 2] = value;
      image.data[i + 3] = alpha;
    }
    const small = document.createElement("canvas");
    small.width = Math.ceil(w / 3); small.height = Math.ceil(h / 3);
    small.getContext("2d").putImageData(image, 0, 0);
    noiseCtx.imageSmoothingEnabled = false;
    noiseCtx.drawImage(small, 0, 0, w, h);

    // Horizontal interference bands and brief signal tears.
    for (let i = 0; i < 9; i++) {
      const y = Math.random() * h;
      const bandH = 1 + Math.random() * 5;
      noiseCtx.fillStyle = `rgba(255,255,255,${Math.random() * 0.18})`;
      noiseCtx.fillRect(0, y, w, bandH);
    }
    if (Math.random() < 0.22) {
      const y = Math.random() * h, bandH = 2 + Math.random() * 18;
      noiseCtx.drawImage(noiseCanvas, 0, y, w, bandH, (Math.random() - .5) * 34, y, w, bandH);
    }
    noiseFrame = requestAnimationFrame(drawNoise);
  }

  function startNoise() {
    stopFracture();
    if (noiseActive) return;
    noiseActive = true;
    stage.classList.add("noise-on");
    stage.classList.remove("hide-ui");
    setStatus("SIGNAL INTERFERENCE");
    drawNoise();
    playStaticSound();
  }
  function stopNoise() {
    noiseActive = false;
    cancelAnimationFrame(noiseFrame);
    noiseCtx.clearRect(0, 0, innerWidth, innerHeight);
    stage.classList.remove("noise-on");
  }

  function getAudio() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!audioContext) audioContext = new AudioCtx();
    if (audioContext.state === "suspended") audioContext.resume();
    return audioContext;
  }
  function playStaticSound() {
    const ctx = getAudio();
    if (!ctx) return;
    const duration = 0.32;
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * duration), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * 0.22;
    const source = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    source.buffer = buffer; filter.type = "highpass"; filter.frequency.value = 900;
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.12, ctx.currentTime + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
    source.connect(filter); filter.connect(gain); gain.connect(ctx.destination);
    source.start(); source.stop(ctx.currentTime + duration);
  }

  function playGlassBreak() {
    const ctx = getAudio();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Layered synthesized glassy transient; no external sound file required.
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, now);
    master.gain.exponentialRampToValueAtTime(0.48, now + 0.008);
    master.gain.exponentialRampToValueAtTime(0.0001, now + 1.25);
    master.connect(ctx.destination);

    const noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const channel = noiseBuffer.getChannelData(0);
    for (let i = 0; i < channel.length; i++) channel[i] = (Math.random() * 2 - 1);
    const burst = ctx.createBufferSource(); burst.buffer = noiseBuffer;
    const hp = ctx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 1700;
    const burstGain = ctx.createGain();
    burstGain.gain.setValueAtTime(0.65, now); burstGain.gain.exponentialRampToValueAtTime(0.001, now + .22);
    burst.connect(hp); hp.connect(burstGain); burstGain.connect(master); burst.start(now); burst.stop(now + .24);

    [620, 940, 1380, 1860, 2470].forEach((freq, i) => {
      const osc = ctx.createOscillator(), g = ctx.createGain();
      osc.type = "triangle"; osc.frequency.setValueAtTime(freq, now + i * .012);
      osc.frequency.exponentialRampToValueAtTime(freq * (0.72 + Math.random() * .25), now + .5 + i * .04);
      g.gain.setValueAtTime(.0001, now); g.gain.exponentialRampToValueAtTime(.11 / (i + 1), now + .012);
      g.gain.exponentialRampToValueAtTime(.0001, now + .85 + i * .06);
      osc.connect(g); g.connect(master); osc.start(now); osc.stop(now + 1.0);
    });
  }

  function line(ctx, points, color, width = 1) {
    ctx.beginPath(); ctx.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke();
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

  function startFracture() {
    stopNoise();
    clearTimeout(fractureTimer);
    stage.classList.remove("hide-ui");
    setStatus("SYSTEM BREACH");
    fractureCanvas.style.opacity = "1";
    drawFracture();
    playGlassBreak();
    flash.animate([{opacity: 0}, {opacity: .9, offset: .035}, {opacity: 0}], {duration: 190, easing: "ease-out"});
    fractureCanvas.animate([{opacity: 0}, {opacity: 1, offset: .08}, {opacity: .92}, {opacity: 0}], {
      duration: 2600, easing: "ease-out"
    });
    fractureTimer = setTimeout(() => {
      fractureCtx.clearRect(0, 0, innerWidth, innerHeight);
      fractureCanvas.style.opacity = "0";
      setStatus("SIGNAL LOST");
    }, 2650);
  }

  function reset() {
    stopNoise();
    clearTimeout(fractureTimer);
    fractureCtx.clearRect(0, 0, innerWidth, innerHeight);
    fractureCanvas.style.opacity = "0";
    stage.classList.remove("hide-ui");
    setStatus("SIGNAL LOST");
  }

  addEventListener("keydown", (event) => {
    if (event.repeat || event.ctrlKey || event.altKey || event.metaKey) return;
    const key = event.key.toLowerCase();
    if (key === "f") { event.preventDefault(); startNoise(); }
    else if (key === "g") { event.preventDefault(); startFracture(); }
    else if (key === "escape") { event.preventDefault(); reset(); }
  });

  // Clicking the stage also unlocks audio on browsers that require a gesture.
  stage.addEventListener("pointerdown", () => { getAudio(); });
})();

(() => {
  "use strict";
  const stage = document.getElementById("stage");
  const ecgCanvas = document.getElementById("ecg");
  const noiseCanvas = document.getElementById("noise");
  const bpmValue = document.getElementById("bpm-value");
  const status = document.getElementById("status");
  const flash = document.getElementById("flash");
  const ecg = ecgCanvas.getContext("2d");
  const noiseCtx = noiseCanvas.getContext("2d");
  const normalBpm = 72;
  let arrested = false;
  let signalLost = false;
  let noiseActive = false;
  let noiseFrame = 0;
  let animationFrame = 0;
  let arrestStartedAt = 0;
  let lastTime = performance.now();
  let audioContext = null;
  let noiseSource = null;
  let noiseGain = null;
  let fractureActive = false;
  let videoActive = false;

  const glassSound = new Audio("./glass.mp3");
  glassSound.preload = "auto";
  glassSound.volume = 1;

  const video = document.createElement("video");
  video.src = "./video.mp4"; video.loop = true; video.muted = false; video.playsInline = true; video.preload = "auto";
  Object.assign(video.style,{position:"fixed",inset:"0",width:"100vw",height:"100vh",objectFit:"cover",zIndex:"9996",opacity:"0",pointerEvents:"none",background:"#000",transition:"opacity .2s"});
  document.body.appendChild(video);

  const fractureOverlay = document.createElement("img");
  fractureOverlay.src = "./cracked-glass.png"; fractureOverlay.alt = ""; fractureOverlay.draggable = false;
  Object.assign(fractureOverlay.style,{position:"fixed",inset:"0",width:"100vw",height:"100vh",objectFit:"fill",zIndex:"9999",pointerEvents:"none",opacity:"0",transition:"opacity .12s",userSelect:"none"});
  document.body.appendChild(fractureOverlay);

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    for (const canvas of [ecgCanvas, noiseCanvas]) {
      canvas.width = Math.floor(innerWidth*dpr); canvas.height = Math.floor(innerHeight*dpr);
      canvas.style.width = innerWidth+"px"; canvas.style.height = innerHeight+"px";
      canvas.getContext("2d").setTransform(dpr,0,0,dpr,0,0);
    }
  }
  addEventListener("resize",resize); resize();

  function drawEcg(now) {
    const w=innerWidth, h=innerHeight, mid=h*.53;
    ecg.clearRect(0,0,w,h);
    const red=arrested;
    const color=red ? "#ff3038" : "#39ff75";
    const glow=red ? "rgba(255,25,35,.75)" : "rgba(35,255,105,.72)";
    ecg.save(); ecg.lineJoin="miter"; ecg.lineCap="butt";
    ecg.beginPath();
    const beatMs=60000/normalBpm;
    const pxPerSecond=230;
    const phaseOffset=(now/beatMs)%1;
    const totalSeconds=w/pxPerSecond;
    for(let x=0;x<=w;x+=1.5){
      let y=mid;
      if(!red){
        const secondsBehind=(w-x)/pxPerSecond;
        const phase=((phaseOffset-secondsBehind/(beatMs/1000))%1+1)%1;
        // 얇고 각진 P-QRS-T 파형. 구간을 직선으로 연결해 의료 모니터처럼 샤프하게 표현.
        const points=[[0,0],[.12,0],[.16,-4],[.195,0],[.225,0],[.245,9],[.265,-48],[.292,19],[.315,0],[.40,0],[.46,-9],[.50,-12],[.55,-8],[.59,0],[1,0]];
        let i=0; while(i<points.length-1 && phase>points[i+1][0]) i++;
        const a=points[i], b=points[Math.min(i+1,points.length-1)];
        const t=b[0]===a[0]?0:(phase-a[0])/(b[0]-a[0]);
        y=mid+(a[1]+(b[1]-a[1])*t)*(h<500?.72:1);
      }
      if(x===0) ecg.moveTo(x,y); else ecg.lineTo(x,y);
    }
    ecg.strokeStyle=glow; ecg.lineWidth=3.1; ecg.shadowColor=glow; ecg.shadowBlur=11; ecg.stroke();
    ecg.shadowBlur=0; ecg.strokeStyle=color; ecg.lineWidth=1.25; ecg.stroke();
    ecg.restore();
    animationFrame=requestAnimationFrame(drawEcg);
  }

  function getAudio(){
    const AC=window.AudioContext||window.webkitAudioContext; if(!AC)return null;
    if(!audioContext) audioContext=new AC();
    if(audioContext.state==="suspended") audioContext.resume().catch(()=>{});
    return audioContext;
  }
  function startNoiseSound(){
    const ctx=getAudio(); if(!ctx||noiseSource)return;
    const len=ctx.sampleRate*3, buffer=ctx.createBuffer(1,len,ctx.sampleRate), data=buffer.getChannelData(0);
    for(let i=0;i<len;i++) data[i]=(Math.random()*2-1)*.32;
    const src=ctx.createBufferSource(), filter=ctx.createBiquadFilter(), gain=ctx.createGain();
    src.buffer=buffer; src.loop=true; filter.type="highpass"; filter.frequency.value=700;
    gain.gain.setValueAtTime(.0001,ctx.currentTime); gain.gain.linearRampToValueAtTime(.075,ctx.currentTime+.04);
    src.connect(filter); filter.connect(gain); gain.connect(ctx.destination); src.start(); noiseSource=src; noiseGain=gain;
  }
  function stopNoiseSound(){
    if(!noiseSource)return; const now=audioContext.currentTime;
    noiseGain.gain.cancelScheduledValues(now); noiseGain.gain.setTargetAtTime(.0001,now,.025);
    try{noiseSource.stop(now+.14)}catch(e){} noiseSource=null; noiseGain=null;
  }
  function drawNoise(){
    if(!noiseActive)return;
    const w=innerWidth,h=innerHeight,sw=Math.ceil(w/3),sh=Math.ceil(h/3);
    const img=noiseCtx.createImageData(sw,sh);
    for(let i=0;i<img.data.length;i+=4){const v=Math.random()>.5?255:0;img.data[i]=v;img.data[i+1]=v;img.data[i+2]=v;img.data[i+3]=25+Math.random()*125;}
    const small=document.createElement("canvas"); small.width=sw;small.height=sh;small.getContext("2d").putImageData(img,0,0);
    noiseCtx.clearRect(0,0,w,h);noiseCtx.imageSmoothingEnabled=false;noiseCtx.drawImage(small,0,0,w,h);
    for(let i=0;i<10;i++){const y=Math.random()*h;noiseCtx.fillStyle=`rgba(255,255,255,${Math.random()*.2})`;noiseCtx.fillRect(0,y,w,1+Math.random()*5);}
    noiseFrame=requestAnimationFrame(drawNoise);
  }
  function startNoise(){if(noiseActive)return;noiseActive=true;stage.classList.add("noise-on");drawNoise();startNoiseSound();}
  function stopNoise(){noiseActive=false;if(noiseFrame)cancelAnimationFrame(noiseFrame);noiseFrame=0;noiseCtx.clearRect(0,0,innerWidth,innerHeight);stage.classList.remove("noise-on");stopNoiseSound();}

  function startCardiacArrest(){
    if(arrested||signalLost)return;
    arrested=true; arrestStartedAt=performance.now(); bpmValue.textContent="0";
    stage.classList.add("arrest"); startNoise();
    // 정적 노이즈는 짧게 치고 사라지며, 빨간 평평한 ECG는 계속 유지.
    setTimeout(()=>{if(arrested&&!signalLost)stopNoise();},950);
  }
  function playGlassSound(){glassSound.pause();glassSound.currentTime=0;glassSound.play().catch(()=>{});}
  function startFracture(){
    if(fractureActive||signalLost)return;
    fractureActive=true;signalLost=true;
    // G 입력 시 ECG/BPM을 모두 없애고 파손 + SIGNAL LOST로 전환.
    stage.classList.add("signal-lost"); stage.classList.remove("arrest"); stopNoise();
    if(flash){flash.animate([{opacity:0},{opacity:.92,offset:.035},{opacity:0}],{duration:190,easing:"ease-out"});}
    fractureOverlay.style.opacity=".78"; playGlassSound();
  }
  function resetAll(){
    stopNoise(); arrested=false; signalLost=false; fractureActive=false;
    stage.classList.remove("arrest","signal-lost","noise-on");
    fractureOverlay.style.opacity="0"; glassSound.pause();glassSound.currentTime=0;
    bpmValue.textContent=String(normalBpm);
    if(videoActive){video.pause();video.currentTime=0;video.style.opacity="0";videoActive=false;}
  }
  async function startVideo(){if(videoActive){video.pause();video.currentTime=0;video.style.opacity="0";videoActive=false;return;}videoActive=true;try{await video.play();video.style.opacity=".5";}catch(e){videoActive=false;}}

  addEventListener("keydown",event=>{
    if(event.repeat||event.ctrlKey||event.altKey||event.metaKey)return;
    const key=event.key.toLowerCase();
    if(key==="f"){event.preventDefault();startCardiacArrest();}
    else if(key==="g"){event.preventDefault();startFracture();}
    else if(key==="s"){event.preventDefault();startVideo();}
    else if(key==="escape"){event.preventDefault();resetAll();}
  });
  stage.addEventListener("pointerdown",()=>getAudio());
  requestAnimationFrame(drawEcg);
})();

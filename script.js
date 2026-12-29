(() => {
  "use strict";
  const stage=document.getElementById('stage'), ecgCanvas=document.getElementById('ecg'), noiseCanvas=document.getElementById('noise'), bpm=document.getElementById('bpm-value');
  const ecg=ecgCanvas.getContext('2d'), nctx=noiseCanvas.getContext('2d');
  const BPM=72, BEAT=60000/BPM; let mode='normal', noiseOn=false, noiseRAF=0, noiseSource=null, audioCtx=null, traceX=0, prev=null, lastTime=0, beatNo=-1;
  const beatFile=new Audio('./glass.mp3'); beatFile.preload='auto'; beatFile.volume=.42;
  const glass=new Audio('./glass.mp3'); glass.preload='auto'; glass.volume=.9;
  const video=document.createElement('video'); video.src='./video.mp4'; video.loop=true; video.playsInline=true; video.preload='auto'; video.muted=false;
  Object.assign(video.style,{position:'fixed',inset:'0',width:'100vw',height:'100vh',objectFit:'cover',zIndex:3,opacity:0,pointerEvents:'none',background:'#000',transition:'opacity .18s'}); document.body.appendChild(video);
  const crack=document.createElement('img'); crack.src='./cracked-glass.png'; crack.alt=''; crack.draggable=false;
  Object.assign(crack.style,{position:'fixed',inset:0,width:'100vw',height:'100vh',objectFit:'fill',zIndex:8,pointerEvents:'none',opacity:0,transition:'opacity .12s'}); document.body.appendChild(crack);
  function resize(){const d=Math.min(devicePixelRatio||1,2); for(const c of [ecgCanvas,noiseCanvas]){c.width=Math.floor(innerWidth*d);c.height=Math.floor(innerHeight*d);c.style.width=innerWidth+'px';c.style.height=innerHeight+'px';c.getContext('2d').setTransform(d,0,0,d,0,0);} traceX=0;prev=null;}
  addEventListener('resize',resize); resize();
  function audio(){const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return null;if(!audioCtx)audioCtx=new AC();if(audioCtx.state==='suspended')audioCtx.resume().catch(()=>{});return audioCtx;}
  function beat(){const a=beatFile.cloneNode();a.volume=beatFile.volume;a.play().catch(()=>{});}
  function startNoiseSound(){const c=audio();if(!c||noiseSource)return;const b=c.createBuffer(1,c.sampleRate*2,c.sampleRate),d=b.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=(Math.random()*2-1)*.28;const s=c.createBufferSource(),f=c.createBiquadFilter(),g=c.createGain();s.buffer=b;s.loop=true;f.type='highpass';f.frequency.value=850;g.gain.value=.055;s.connect(f);f.connect(g);g.connect(c.destination);s.start();noiseSource=s;}
  function stopNoiseSound(){if(noiseSource){try{noiseSource.stop()}catch(_){}noiseSource.disconnect();noiseSource=null;}}
  function noiseDraw(){if(!noiseOn)return;const w=innerWidth,h=innerHeight,sw=Math.ceil(w/3),sh=Math.ceil(h/3),im=nctx.createImageData(sw,sh);for(let i=0;i<im.data.length;i+=4){const v=Math.random()>0.5?255:0;im.data[i]=im.data[i+1]=im.data[i+2]=v;im.data[i+3]=18+Math.random()*105;}const c=document.createElement('canvas');c.width=sw;c.height=sh;c.getContext('2d').putImageData(im,0,0);nctx.clearRect(0,0,w,h);nctx.imageSmoothingEnabled=false;nctx.drawImage(c,0,0,w,h);for(let i=0;i<13;i++){nctx.fillStyle=`rgba(255,255,255,${Math.random()*.18})`;nctx.fillRect(0,Math.random()*h,w,1+Math.random()*3);}noiseRAF=requestAnimationFrame(noiseDraw);}
  function startNoise(){if(noiseOn)return;noiseOn=true;stage.classList.add('noise-on');noiseDraw();startNoiseSound();}
  function stopNoise(){noiseOn=false;if(noiseRAF)cancelAnimationFrame(noiseRAF);noiseRAF=0;nctx.clearRect(0,0,innerWidth,innerHeight);stage.classList.remove('noise-on');stopNoiseSound();}
  function wave(x,mid,scale){const cw=Math.max(260,Math.min(390,innerWidth*.29)),p=((x%cw)+cw)%cw/cw,pts=[[0,0],[.16,0],[.195,-4],[.225,0],[.285,0],[.305,11],[.328,-51],[.352,20],[.375,0],[.47,0],[.515,-8],[.56,-11],[.605,-7],[.65,0],[1,0]];let i=0;while(i<pts.length-2&&p>pts[i+1][0])i++;const a=pts[i],b=pts[i+1],t=(p-a[0])/(b[0]-a[0]);return mid+(a[1]+(b[1]-a[1])*t)*scale;}
  function segment(x1,y1,x2,y2,alpha){ecg.save();ecg.globalAlpha=alpha;ecg.beginPath();ecg.moveTo(x1,y1);ecg.lineTo(x2,y2);ecg.lineJoin='miter';ecg.lineCap='butt';ecg.strokeStyle='#39ff75';ecg.lineWidth=1.15;ecg.shadowColor='rgba(35,255,105,.8)';ecg.shadowBlur=8;ecg.stroke();ecg.restore();}
  function draw(t){const w=innerWidth,h=innerHeight,mid=h*.53,scale=h<500?.72:1,dt=lastTime?Math.min(40,t-lastTime):16;lastTime=t;
    ecg.save();ecg.globalCompositeOperation='destination-out';ecg.fillStyle='rgba(0,0,0,.055)';ecg.fillRect(0,0,w,h);ecg.restore();
    if(mode==='normal'){const speed=Math.max(95,w*.24),end=traceX+speed*dt/1000,cw=Math.max(260,Math.min(390,w*.29));for(let x=traceX;x<=end;x+=2.2){const y=wave(x,mid,scale);if(prev){const alpha=Math.max(.08,1-Math.max(0,traceX-(x-w*.82))/(w*.82));segment(prev.x,prev.y,x,y,alpha);}prev={x,y};const phase=(x%cw)/cw,idx=Math.floor(x/cw);if(phase>=.328&&beatNo!==idx){beatNo=idx;beat();}}traceX=end;if(traceX>=w+2){ecg.clearRect(0,0,w,h);traceX=0;prev=null;beatNo=-1;}}
    else {ecg.save();ecg.beginPath();ecg.moveTo(0,mid);for(let x=4;x<=w;x+=4)ecg.lineTo(x,mid+(mode==='lost'?(Math.random()-.5)*3:0));ecg.strokeStyle='rgba(255,35,45,.35)';ecg.lineWidth=3.2;ecg.shadowColor='rgba(255,20,30,.9)';ecg.shadowBlur=9;ecg.stroke();ecg.shadowBlur=0;ecg.strokeStyle='#ff3038';ecg.lineWidth=1.2;ecg.stroke();ecg.restore();}
    requestAnimationFrame(draw);
  }
  function arrest(){if(mode!=='normal')return;mode='arrest';bpm.textContent='0';stage.classList.add('arrest');startNoise();}
  async function lost(){if(mode==='lost')return;if(mode==='normal')arrest();mode='lost';stage.classList.add('signal-lost','arrest');startNoise();crack.style.opacity='.82';glass.pause();glass.currentTime=0;glass.play().catch(()=>{});try{await video.play();video.style.opacity='.72';}catch(e){console.warn('video.mp4 playback blocked until user interaction',e);}}
  function reset(){mode='normal';stopNoise();stage.classList.remove('arrest','signal-lost','noise-on');crack.style.opacity='0';glass.pause();glass.currentTime=0;video.pause();video.currentTime=0;video.style.opacity='0';bpm.textContent='72';ecg.clearRect(0,0,innerWidth,innerHeight);traceX=0;prev=null;beatNo=-1;lastTime=0;}
  addEventListener('keydown',e=>{if(e.repeat||e.ctrlKey||e.altKey||e.metaKey)return;const k=e.key.toLowerCase();if(k==='f'){e.preventDefault();arrest();}else if(k==='g'){e.preventDefault();lost();}else if(k==='escape'){e.preventDefault();reset();}});
  addEventListener('pointerdown',audio,{passive:true});requestAnimationFrame(draw);
})();

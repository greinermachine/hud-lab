const fs = require('fs');
const path = require('path');
const {ImageData, createCanvas, GlobalFonts, Path2D} = require('@napi-rs/canvas');
const {spawn} = require('child_process');
const {once} = require('events');
const lab = path.resolve(__dirname,'..');
const source = name => fs.readFileSync(path.join(lab,name),'utf8');
const data = JSON.parse(source('drive.js').split('const data = ')[1].trim().slice(0,-1));
const code = source('render.js')+'\n'+source('hud.js').replace('ctx.canvas.clientWidth','960');
const hud = new Function('Path2D', code+'\nreturn {projector,drawExperiment,drawPreview,paintPath,visiblePath,drift}')(Path2D);
for(const [family,weight,name] of [['space-grotesk',700,'SpaceBold'],['space-grotesk',500,'SpaceMedium'],['ibm-plex-mono',500,'Plex']]){
  const file=family+'-latin-'+weight+'-normal.woff';
  GlobalFonts.registerFromPath(path.join(path.dirname(require.resolve('@fontsource/'+family+'/package.json')),'files',file),name);
}
const width=1920,height=1080,fps=60;
const canvas=createCanvas(width,height), g=canvas.getContext('2d');
const overlay=createCanvas(width,height), pen=overlay.getContext('2d');
pen.scale(2,2);

const {getFrame,scene,line,rect,layer,gradient,polygon,circle,clamp,lerp,ramp,text,mint,white,slate}
  =require('../sunset.js')(createCanvas,hud.projector,data);
const footage=createCanvas(960,540), cameraContext=footage.getContext('2d');
const pixels=new Uint8ClampedArray(960*540*4);
const cameraFile=path.join(__dirname,'mixed.rgba');
const useFootage=fs.existsSync(cameraFile);
if(useFootage && fs.statSync(cameraFile).size!==pixels.length*data.length) {
  throw Error('Expected 1200 frames of 960 × 540 RGBA.');
}
const fd=useFootage ? fs.openSync(cameraFile,'r') : null;
let lastFrame=-1;
function recording(index) {
  const n=Math.round(index);
  if(n!==lastFrame) {
    const bytes=fs.readSync(fd,pixels,0,pixels.length,n*pixels.length);
    if(bytes!==pixels.length) throw Error('Incomplete camera frame '+n);
    cameraContext.putImageData(new ImageData(pixels,960,540),0,0);
    lastFrame=n;
  }
  g.imageSmoothingQuality='high';
  g.drawImage(footage,0,0,960,540);
  return data[n];
}
function filmed(t) {
  return useFootage && ((t>=4 && t<24) || (t>=32 && t<46));
}
function drawPath(ctx,f,mode,head=0,vid=2.5,alpha=1) {
  hud.drawExperiment(pen,f,mode,head,vid,false);
  layer(ctx,alpha,()=>ctx.drawImage(overlay,0,0,960,540));
}
function preview(ctx,f,x,y,scale){
  ctx.save();ctx.translate(x,y);ctx.scale(scale,scale);ctx.translate(-480,-456);
  hud.drawPreview(ctx,f,false);
  ctx.restore();
}

const duration=52;
function mark(x,y,scale=1){
  g.save();
  g.translate(x,y);g.scale(scale,scale);
  g.lineWidth=3.6;g.lineCap='round';g.strokeStyle=mint;
  g.beginPath();
  g.moveTo(0,23);g.bezierCurveTo(0,12,24,11,13,0);
  g.moveTo(10,23);g.bezierCurveTo(10,14,28,9,18,0);
  g.stroke();g.restore();
}
function chrome(t,summary=false){

  const live=filmed(t);
  const shade=gradient(g,0,207,live ?
    ['#050d1dea','#060e1ecc','#061023b5','#05091700'] :
    ['#090923dc','#100d2cb0','#1f113747','#30174700']);
  rect(g,0,0,960,207,shade);
  if(!live) {
    g.save();
    g.scale(1,.36);
    const veil=g.createRadialGradient(216,243,80,216,243,460);
    veil.addColorStop(0,'#0d0a27b8');veil.addColorStop(.68,'#110a267a');veil.addColorStop(1,'#110a2600');
    rect(g,0,0,690,740,veil);
    g.restore();
  }
  rect(g,0,420,960,120,gradient(g,420,540,['#020b1400','#030b16ef']));
  mark(56,33,1.05);
  text(g,'HUD Lab',92,53,23);
  text(g,'SIMULATED HUD',904,50,12,'Plex','#cedce6','right');
  if(!summary && (t<35.6 || t>=42)){
    text(g,live?'openpilot   /   camera replay':'openpilot   /   animated road',56,506,14,'SpaceMedium',slate);
  }
}
function caption(t,start,end,title,detail){
  const arrival=ramp(start,start+.48,t);
  const opacity=arrival*(1-ramp(end-.4,end,t));
  layer(g,opacity,()=>{
    const x=55,y=110+9*(1-arrival);
    text(g,title,x,y,35);
    text(g,detail,x+1,y+28,18,'SpaceMedium','#e1edf6');
  });
}
function speed(f){
  text(g,Math.round(f.mph).toString(),851,509,36,'SpaceBold',white,'right');
  text(g,'MPH',862,507,15,'Plex',mint);
}
function projectionTest(t,f) {
  const a=ramp(16,16.45,t), b=ramp(17,18.5,t);
  const plane=2.5+7.5*ramp(20.35,21.75,t);
  const shift=5*b;
  const delta=Math.abs(hud.drift(30,shift,plane)*100);
  // Dashed reference can be compared directly to the moving overlay.
  drawPath(g,f,'ribbon',Math.max(.00001,shift),plane);
  chrome(t,true);
  layer(g,a,()=>{
    text(g,'What if you lean to the right?',55,108,35);
    const swap = ramp(19.68,20.2,t);
    layer(g,1-swap,()=>text(g,'The ribbon shifts left of the dashed line as you lean.',56,138,18,'SpaceMedium','#e1edf6'));
    layer(g,swap,()=>text(g,'Placing the virtual image farther away reduces the drift.',56,138,18,'SpaceMedium','#e1edf6'));
    rect(g,46,402,868,103,'#091421f5',21);
    const labels=['HEAD SHIFT','VIRTUAL IMAGE DISTANCE','DRIFT AT 30 M'];
    const vals=[shift.toFixed(1)+' cm right',plane.toFixed(1)+' m',Math.round(delta)+' cm left'];
    [74,342,665].forEach((x,i)=>{
      if(i>0)rect(g,x-27,424,1,55,'#314456');
      text(g,labels[i],x,435,12,'Plex',slate);
      text(g,vals[i],x,471,27,'SpaceBold',i===2?mint:white);
    });
    const rail=(x,length,value)=>{
      rect(g,x,484,length,3,'#2d3c50',1.5);
      rect(g,x,484,length*value,3,mint,1.5);
      circle(g,x+length*value,485.5,4.25,mint);
    };
    rail(75,200,shift/8);
    rail(342,238,plane/15);
  });
}
function chapterOne(t){
  const index=Math.min(378,58+t*20);
  const f=filmed(t)?recording(index):getFrame(index);
  if(!filmed(t))scene(g,f,0,0);
  if(t>=16) {
    projectionTest(t,f);
    return;
  }
  const change=ramp(9.5,10.15,t);
  drawPath(g,f,'ribbon',0,2.5,(1-change)*ramp(0,.85,t));
  if(change>0)drawPath(g,f,'dots',0,2.5,change);
  chrome(t);
  if(t<4) {
    const arrive=ramp(.05,.66,t);
    layer(g,arrive*(1-ramp(3.5,4,t)),()=>{
      text(g,'Three seconds ahead',53,121+12*(1-arrive),54);
      text(g,'What if openpilot drew a path on your windshield?',56,154,20,'SpaceMedium',mint);
    });
  }
  caption(t,4.25,8.25,'Path ribbon','The ribbon follows openpilot’s prediction through the bend.');
  caption(t,9.85,14.25,'Time dots','Each dot marks another half second of predicted travel.');
  layer(g,ramp(3.8,4.4,t),()=>speed(f));
}
function diagram(t){
  const f=getFrame((t-24)*20+74);
  scene(g,f,0,0);
  const zoom=1-ramp(27.4,29.45,t);
  rect(g,0,0,960,540,'rgba(4,13,26,'+zoom*.42+')');
  chrome(t);
  const arrive=ramp(24,24.6,t);
  const s=lerp(1,1.83,zoom)*(.92+.08*arrive);
  layer(g,arrive,()=>preview(g,f,480,lerp(412,297,zoom)+10*(1-arrive),s));
  caption(t,24,28.25,'Three-second preview','Current speed on the left. Predicted speed on the right.');
  caption(t,28.35,32,'A fixed display','This view shows the bend without tracking your eyes.');
}
function slowdown(t){
  const index=Math.min(1199,920+(t-32)*20);
  const f=filmed(t)?recording(index):getFrame(index);
  if(!filmed(t))scene(g,f,1,2);
  const compare=ramp(35.6,36,t)*(1-ramp(41.25,42,t));
  chrome(t);
  caption(t,32,35.9,'Traffic slows','Watch the forecast change as the gap closes.');
  if(t<36 || t>41.25){
    layer(g,1-compare,()=>preview(g,f,480,412,1));
  }
  if(t>=35.6 && t<42){
    const initial=getFrame(1000),later=getFrame(1060);
    const elapsed=clamp((t-36)/3);
    layer(g,compare,()=>{
      const resolved=t>=39;
      text(g,resolved?'Three seconds later':'Will the forecast match?',55,109,36);
      text(g,resolved?'The recorded speed was within 1 mph of the forecast.':'Hold this prediction and compare it with the recording.',56,139,17,'SpaceMedium','#deebee');
      rect(g,102,385,756,94,'#081521f7',22);
      const values=[initial.mph,initial.futureMph,resolved?later.mph:f.mph];
      [232,480,728].forEach((x,i)=>{
        if(i)rect(g,x-124,404,1,55,'#324154');
        text(g,['START','3 S FORECAST',resolved?'AFTER 3 S':'CURRENT SPEED'][i],x,413,12,'Plex',slate,'center');
        text(g,Math.round(values[i])+' mph',x,452,31,'SpaceBold',i===1?mint:white,'center');
      });
      rect(g,225,493,510,3,'#384a5c',1.5);
      rect(g,225,493,510*elapsed,3,mint,1.5);
      circle(g,225+510*elapsed,494.5,4.5,mint);
      text(g,(3*elapsed).toFixed(1)+' s',755,500,15,'Plex',mint);
    });
  }
  caption(t,42.03,46,'The trail shrinks','The dots bunch up as the car slows to a crawl.');
}
function ending(t){
  const f=getFrame(505+(t-46)*20);
  scene(g,f,1,1);
  drawPath(g,f,'ribbon',0,2.5,.7);
  rect(g,0,0,960,540,'#040e1ea9');
  const reveal=ramp(46.05,46.65,t);
  layer(g,reveal,()=>{
    g.save();g.translate(0,9*(1-reveal));
    mark(401,78,1.45);
    text(g,'HUD Lab',449,109,33);
    text(g,'Which view would you choose?',480,195,41,'SpaceBold',white,'center');
    for(let i=0;i<3;i++){
      const x=227+i*253;
      const alpha=ramp(46.5+i*.16,47.1+i*.16,t);
      layer(g,alpha,()=>{
        g.save();g.translate(x,282+(1-alpha)*10);
        if(i===0){
          g.beginPath();g.moveTo(-48,33);g.bezierCurveTo(-49,-4,-5,-7,15,-33);
          g.lineTo(34,-33);g.bezierCurveTo(20,-3,-3,0,10,33);g.closePath();
          g.fillStyle=gradient(g,-33,33,['#75ffda22','#75ffda99']);g.fill();
          g.lineWidth=2;g.strokeStyle=mint;g.stroke();
        }else if(i===1){
          for(const [j,[a,b]] of [[-27,30],[-18,4],[-4,-14],[12,-25],[28,-34]].entries())circle(g,a,b,7-j*.97,mint);
        }else preview(g,getFrame(182),0,0,.58);
        text(g,['Ribbon','Time dots','3s preview'][i],0,84,23,'SpaceMedium',white,'center');
        g.restore();
      });
    }
    text(g,(useFootage?'Footage and predictions':'Predictions')+' from comma.ai’s openpilot 0.10.4 demo drive',480,461,15,'SpaceMedium',slate,'center');
    text(g,'A side project by Nick G   /   Simulated windshield display',480,485,14,'SpaceMedium',slate,'center');
    g.restore();
  });
}
function render(t){
  g.save();
  g.scale(2,2);
  rect(g,0,0,960,540,'#060e1b');
  if(t<24)chapterOne(t);
  else if(t<32)diagram(t);
  else if(t<46)slowdown(t);
  else ending(t);
  for(const cut of [4,24,32,46]){
    if(t>cut-.32 && t<cut+.32){
      const u=ramp(cut-.32,cut+.32,t);
      const x=2300*u-1180;
      polygon(g,[[x,0],[x+1130,0],[x+1030,540],[x-100,540]],'#071524');
      line(g,[[x+105,0],[x+5,540]],'#fa649c',8);
      line(g,[[x+1075,0],[x+975,540]],mint,8);
    }
  }
  const black=1-ramp(0,.27,t)+ramp(51.13,51.94,t);
  if(black>0)rect(g,0,0,960,540,'rgba(2,6,12,'+black+')');
  g.restore();
}


async function film(){
  if(process.argv[2]==='preview'){
    for(const t of process.argv.slice(3)){
      render(+t);
      fs.writeFileSync(path.join(__dirname,'preview'+t+'.jpg'),canvas.toBuffer('image/jpeg',94));
    }
    return;
  }
  const begin=+process.argv[2]||0,end=+process.argv[3]||duration;
  const encoder=spawn('ffmpeg',['-hide_banner','-v','error','-y',
    '-f','rawvideo','-pix_fmt','rgba','-s',width+'x'+height,'-r',String(fps),'-i','pipe:0','-an',
    '-vf','scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p',
    '-c:v','libx264','-threads','5','-preset','veryfast','-profile:v','high','-crf','15','-g','120','-bf','2',
    '-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709',
    path.join(__dirname,'part'+begin+'.mp4')],{stdio:['pipe','ignore','inherit'],windowsHide:true});
  const exited=once(encoder,'close');
  const start=Date.now();
  for(let n=Math.round(begin*fps);n<Math.round(end*fps);n++){
    render(n/fps);
    if(!encoder.stdin.write(canvas.data()))await once(encoder.stdin,'drain');
    if(n%120===0) console.log('Rendered through',n/fps,'s in',Math.round((Date.now()-start)/1000),'s');
  }
  encoder.stdin.end();
  const [status]=await exited;
  if(status!==0) throw Error('Encoding failed: '+status);
  console.log('Finished range',begin,end);
}
film().catch(e=>{console.error(e);process.exitCode=1});

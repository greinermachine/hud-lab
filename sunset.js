// Shared by the browser replay and the offline video renderer.
function createSunset(createCanvas,projector,frames) {
const data=frames.map(f=>({...f}));
const PI=Math.PI;
const mint='#75ffda', white='#f1f8fc', slate='#b3c7d8';
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const lerp=(a,b,t)=>a+(b-a)*t;
const ease=t=>{t=clamp(t);return t*t*(3-2*t)};
const ramp=(a,b,t)=>ease((t-a)/(b-a));
const mod=(a,b)=>((a%b)+b)%b;
const noise=n=>mod(Math.sin(n*432.834+11.431)*45469.541,1);
function gradient(ctx,y1,y2,colors){
  const paint=ctx.createLinearGradient(0,y1,0,y2);
  colors.forEach((c,i)=>paint.addColorStop(i/(colors.length-1),c));
  return paint;
}
function line(ctx,points,style,size=1){
  ctx.beginPath();ctx.moveTo(...points[0]);
  for(let i=1;i<points.length;i++)ctx.lineTo(...points[i]);
  ctx.lineWidth=size;ctx.strokeStyle=style;ctx.stroke();
}
function polygon(ctx,points,style){
  ctx.beginPath();ctx.moveTo(...points[0]);
  for(let i=1;i<points.length;i++)ctx.lineTo(...points[i]);
  ctx.closePath();ctx.fillStyle=style;ctx.fill();
}
function rect(ctx,x,y,w,h,style,r=0){
  ctx.fillStyle=style;
  if(!r)ctx.fillRect(x,y,w,h);
  else {ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill()}
}
function circle(ctx,x,y,r,style){
  ctx.beginPath();ctx.arc(x,y,r,0,2*PI);ctx.fillStyle=style;ctx.fill();
}
function glow(ctx,x,y,r,color,flatten=1){
  ctx.save();ctx.translate(x,y);ctx.scale(1,flatten);
  ctx.globalCompositeOperation='lighter';
  const p=ctx.createRadialGradient(0,0,0,0,0,r);
  p.addColorStop(0,color);p.addColorStop(1,'transparent');
  rect(ctx,-r,-r,r*2,r*2,p);ctx.restore();
}
function text(ctx,str,x,y,size,font='SpaceBold',fill=white,align='left'){
  ctx.font=size+'px '+font;
  ctx.fillStyle=fill;ctx.textAlign=align;ctx.textBaseline='alphabetic';ctx.fillText(str,x,y);
}
function layer(ctx,alpha,render){
  if(alpha<=0)return;
  ctx.save();ctx.globalAlpha*=clamp(alpha);render();ctx.restore();
}
// Draw palm silhouettes once, then move their bases in road coordinates.
function palmSprite(seed) {
  const sprite=createCanvas(560,830), s=sprite.getContext('2d');
  s.translate(280,278);
  const bark='#151329', lean=seed%2?58:-41;
  s.fillStyle=bark;
  s.beginPath();s.moveTo(-5,0);s.quadraticCurveTo(lean*.4,170,lean-13,560);
  s.lineTo(lean+14,560);s.quadraticCurveTo(lean*.4+14,170,6,0);s.fill();
  s.strokeStyle='#f67f864d';s.lineWidth=3;
  s.beginPath();s.moveTo(5,3);s.quadraticCurveTo(lean*.4+14,170,lean+13,560);s.stroke();
  for(const side of [-1,1]) {
    for(let j=0;j<7;j++) {
      const k=seed*113+side*53+j*79;
      const reach=side*(217-6*(j-3)**2)*(0.83+.24*noise(k));
      const tip=(j-2.5)*56+30*noise(k+3);
      const curve=t=>[reach*t,tip*t-335*t*(1-t)];
      const ink=j%2?bark:'#20162f';
      for(let i=0;i<35;i++) {
        const t=i/35, [x,y]=curve(t), next=curve(t+.04);
        const len=(20+42*Math.sin(t*PI))*(.66+.46*noise(k+i));
        const a=side*len*(1.05-t*.55);
        polygon(s,[[x,y],next,[x+a,y+len*(.28+.72*t)]],ink);
        polygon(s,[[x,y],next,[x+a*.89,y-len*(.61-.57*t)]],ink);
      }
      line(s,Array.from({length:23},(_,i)=>curve(i/22)),ink,4);
    }
  }
  return sprite;
}
const palms=Array.from({length:4},(_,i)=>palmSprite(i));
function palmAvenue(ctx,world,f) {
  const spacing=14;
  for(let j=Math.floor((f.s+148)/spacing);j>=Math.ceil((f.s+7)/spacing);j--){
    for(const side of [-1,1]) {
      const d=j*spacing-f.s+side*1.6;
      const [x,y]=world(d,side*7.6);
      const size=(9+noise(j+side)*3)*1140/d;
      if(x+size*.38<0 || x-size*.38>960)continue;
      ctx.drawImage(palms[mod(j+side,4)],x-size*.337,y-size,size*.674,size);
    }
  }
}

const camera=[0,.127,0,1.35];
const project=projector(camera);
const cuts=[0,420,780,1200];
function atDistance(points,x){
  let i=1;
  while(i<points.length-1 && points[i][0]<x)i++;
  const a=points[i-1],b=points[i];
  const weight=clamp((x-a[0])/Math.max(.00001,b[0]-a[0]));
  return [x,lerp(a[1],b[1],weight),lerp(a[2],b[2],weight)];
}
// Smooth the scenery only. HUD values come directly from the logged forecasts.
for(let part=0;part<3;part++){
  const start=cuts[part],end=cuts[part+1];
  let odometer=0, angle=0;
  for(let n=start;n<end;n++){
    let ys=0,zs=0,zfar=0,total=0;
    for(let d=-15;d<=15;d++){
      const row=data[clamp(n+d,start,end-1)],p=atDistance(row.xyz,30);
      const w=16-Math.abs(d);
      ys+=w*p[1];zs+=w*p[2];zfar+=w*atDistance(row.xyz,45)[2];total+=w;
    }
    const f=data[n];
    f.k=ys/total/900;f.z30=zs/total;f.z45=zfar/total;
    f.s=odometer;f.angle=angle;
    odometer+=f.mph*.44704/20;angle+=2*f.k*f.mph*.44704/20;
  }
}
function getFrame(index){
  const n=Math.floor(index),a=data[n],b=cuts.includes(n+1)?a:data[n+1];
  const u=index-n;
  const val=key=>lerp(a[key],b[key],u);
  const pts=k=>a[k].map((p,i)=>p.map((v,j)=>lerp(v,b[k][i][j],u)));
  return {forecast:pts('forecast'),xyz:pts('xyz'),cal:camera,lead:a.lead===null || b.lead===null?a.lead:val('lead'),
          mph:val('mph'),futureMph:val('futureMph'),s:val('s'),angle:val('angle'),k:val('k'),z30:val('z30'),z45:val('z45')};
}
function makeSky(night) {
  const c=createCanvas(4800,620),s=c.getContext('2d');
  s.scale(2,2);
  const sun=night?1160:1385;
  rect(s,0,0,2400,310,gradient(s,0,250,night?
    ['#0a0f2b','#141846','#4a3478','#b73b86','#ff8272']:
    ['#111432','#402566','#c44489','#ff856c','#ffc57b']));
  glow(s,sun,198,400,night?'#cd5c352b':'#ff67178a',.54);
  for(let i=0;i<480;i++){
    const x=noise(i)*2400,y=noise(i+2)*158;
    circle(s,x,y,noise(i+5)*.68,'#ebfaff66');
  }
  for(let i=0;i<95;i++){
    const x=noise(i*31)*2400,y=100+noise(i*2)*119,w=noise(i+143)*190+5;
    polygon(s,[[x,y],[x+.7*w,y-1.6],[x+w,y-3],[x+w*.56,y+1.1],[x+.1*w,y+1]],night?'#b7ebfe12':'#ffac7e25');
  }
  if(!night){
    glow(s,sun,165,104,'#ff8b3e95');
    s.save();
    s.beginPath();s.arc(sun,158,47,0,2*PI);s.clip();
    const gold=gradient(s,111,207,['#fff6b4','#ffbd78','#ff537b']);
    rect(s,sun-49,109,98,48,gold);
    for(let j=0;j<7;j++)rect(s,sun-49,158+j*8,98,7-j*.7,gold);
    s.restore();
  }else{
    glow(s,sun,111,73,'#75d3ff33');
    circle(s,sun,111,14,'#ccefff');
  }
  for(let j=0;j<3;j++){
    const points=[[0,310]];
    for(let x=0;x<2410;x+=5){
      const y=193+j*13+9*Math.sin(x*.015+j)+6*Math.sin(x*.033+j*2)+3*Math.sin(x*.09)+noise(x*3+j)*1.7;
      points.push([x,y]);
    }
    points.push([2400,310]);
    polygon(s,points,(night?['#2c4c69','#20405b','#152f44']:['#a15c74','#764c69','#4c3955'])[j]);
  }
  // Layered, hand-lit skyline with window grids at several depths.
  for(let j=0;j<3;j++){
    let x=0,i=0;
    while(x<2400){
      const k=300*j+i*13;
      const w=5+noise(k)*13+j*5;
      const tower=Math.pow(noise(k+1),6)*75;
      const h=(19+noise(k+2)*26+tower)*(night?1.1:.84);
      const top=256-h+j*3;
      const fill=(night?['#203b58','#122942','#0a192e']:['#704459','#392d49','#211d35'])[j];
      rect(s,x,top,w,h+50,fill);
      rect(s,x,top,w*.2,h+40,'#070f222e');
      rect(s,x,top,w,.65,night?'#69b8d5':'#e58a7e');
      if(tower>29){
        rect(s,x+w*.2,top-4,w*.53,4,fill);
        rect(s,x+w*.5,top-11,.65,8,fill);
        circle(s,x+w*.5,top-11,.8,'#ff7569');
        rect(s,x+w-1,top,1,h,night?'#80d9f8aa':'#ff9b8888');
      }
      const color=noise(k+8)>.45?'#ffd4a577':'#81dfed83';
      for(let yy=top+4;yy<243;yy+=3.4)for(let xx=x+1.6;xx<x+w-1;xx+=3.2)
        if(noise(xx*yy+1)>.64)rect(s,xx,yy,1.55,1.13,color);
      x+=w+noise(k+9)*5;i++;
    }
  }
  rect(s,0,217,2400,100,gradient(s,217,255,['#10192d00','#10192d']));
  return c;
}
const skies=[makeSky(false),makeSky(true)];
function roadModel(f) {
  const slope=(f.z45-f.z30)/15;
  const linear=(f.z30*2.25-f.z45)/22.5;
  const quadratic=(f.z30-30*linear)/900;
  return (x,y=0,up=0)=>{
    const d=Math.min(x,45);
    const dx=Math.max(0,x-45);
    const lateral=f.k*d*d+90*f.k*dx/(1+dx/170);
    const z=linear*d+quadratic*d*d+slope*dx/(1+dx/40);
    return project([x,lateral+y,z-up],0);
  };
}
function strip(ctx,world,from,to,lo,hi,fill,up=0) {
  const a=[],b=[];
  for(let d=from;d<to;d+=Math.max(.58,d*.057)){
    a.push(world(d,lo,up));b.push(world(d,hi,up));
  }
  a.push(world(to,lo,up));b.push(world(to,hi,up));
  polygon(ctx,a.concat(b.reverse()),fill);
}
function road(ctx,f,night) {
  const world=roadModel(f);
  const srcX=clamp(680+f.angle*900,0,1439);
  ctx.drawImage(skies[night],2*srcX,0,1920,620,0,0,960,310);
  rect(ctx,0,260,960,280,'#10192d');
  const asphalt=gradient(ctx,213,500,night?['#365370','#233651','#172236','#0e182a']:['#9a5764','#4e3a51','#28283d','#131d30']);
  strip(ctx,world,3.5,177,-6.8,6.8,asphalt);
  for(let side of [-1,1]){
    strip(ctx,world,3.5,165,side*1.80,side*1.94,'#c3cad4');
    strip(ctx,world,3.5,165,side*5.52,side*5.66,'#ffd0a4');
    strip(ctx,world,3.5,165,side*5.79,side*6.6,'#121b2b');
    for(let offset of [0.92,2.72,4.73]){
      strip(ctx,world,3.5,115,side*(offset-.19),side*(offset+.18),'#0a112114');
    }
    // Specular streaks and reflectors follow the traveled distance.
    for(let i=0;i<115;i++){
      const distance=4.2+mod(noise(i+43*side)*62-f.s,62);
      const lateral=(noise(i+27)*5.4+.14)*side;
      line(ctx,[world(distance,lateral),world(distance+noise(i+5)*1.55,lateral)],'#c6eaff16',.8);
    }
    for(let d=4+mod(-f.s-4,10);d<120;d+=10){
      strip(ctx,world,d,d+.14,side*1.71,side*1.81,'#ffedd3');
    }
  }
  palmAvenue(ctx,world,f);
  // Guard rails have a dark face, bright upper lip and a moving row of studs.
  for(const side of [-1,1]){
    const band=(u,v,col)=>{
      const edge=[],bottom=[];
      for(let d=3.6;d<165;d+=Math.max(.6,d*.046)){
        edge.push(world(d,side*6.28,u)); bottom.push(world(d,side*6.28,v));
      }
      polygon(ctx,edge.concat(bottom.reverse()),col);
    };
    band(.03,1.05,'#152137'); band(.17,.29,'#233a4c');
    band(.68,.73,night?'#51e9ff':'#ff73af');band(.92,1.02,'#43536a');
    band(1.01,1.05,'#b4bec5');
    for(let d=7+mod(-f.s-7,5);d<157;d+=5){
      const q=world(d,side*6.25,.68);
      circle(ctx,...q,Math.max(.8,27/d),night?'#9ce4ff':'#ffceb0');
    }
  }
  // Roadside lamps converge in perspective; use distance indices for stable lights.
  const lead=39;
  for(let r=Math.floor((f.s+150)/lead);r>=Math.ceil((f.s+5)/lead);r--){
    const d=r*lead-f.s;
    for(const side of [-1,1]){
      const foot=world(d,side*6.63,1), elbow=world(d,side*6.63,5.2);
      const arm=world(d,side*5.65,5.95), tip=world(d,side*4.4,5.95);
      if(Math.max(foot[0],tip[0])< -100 || Math.min(foot[0],tip[0])>1060)continue;
      const weight=clamp(121/d,1,10);
      line(ctx,[foot,elbow,arm,tip],'#14203a',weight);
      line(ctx,[arm,tip],night?'#b2efff':'#ffebc9',weight*1.04);
      glow(ctx,tip[0],tip[1],Math.min(75,1100/d),night?'#65ceff69':'#ffb35955',.72);
      const patch=world(d,side*4.4);
      glow(ctx,patch[0],patch[1],Math.min(250,4300/d),night?'#68d7ff21':'#ffb17820',.25);
    }
  }
  return world;
}
function car(ctx,world,distance,lateral,tone,stop){
  const [x,y]=world(distance,lateral);
  const unit=1140/distance;
  const size=unit/100;
  if(x+unit*1.4<0 || x-unit*1.4>960)return;
  ctx.save();
  ctx.translate(x,y);ctx.scale(size,size);
  ctx.save();ctx.scale(1,.14);circle(ctx,0,0,131,'#070c1dc9');ctx.restore();
  const main=['#bac9d3','#597394','#973949'][tone];
  const middle=['#778a9b','#293950','#5a1e39'][tone];
  const low=['#3e4e63','#132235','#311629'][tone];
  for(const side of [-1,1]){
    rect(ctx,side*78-13,-31,26,31,'#080c18',4);
    rect(ctx,side*96-12,-88,23,9,low,4);
    glow(ctx,side*61,16,22,stop?'#ff293836':'#ff372024',3);
  }
  polygon(ctx,[[-98,-47],[-95,-81],[-82,-93],[-66,-128],[-55,-136],[-39,-139],[39,-139],[55,-136],[66,-128],[82,-93],[95,-81],[98,-47],[93,-14],[-93,-14]],gradient(ctx,-140,-14,[main,middle,low]));
  polygon(ctx,[[-75,-91],[-60,-126],[-48,-132],[48,-132],[60,-126],[75,-91]],gradient(ctx,-133,-91,['#28415a','#0c172a']));
  line(ctx,[[-64,-108],[64,-108]],'#afdcff20',1.6);
  polygon(ctx,[[-95,-80],[-73,-89],[73,-89],[95,-80],[65,-71],[-65,-71]],main);
  line(ctx,[[-93,-77],[-67,-69],[67,-69],[93,-77]],'#bcd6e866',2);
  polygon(ctx,[[-95,-73],[-50,-63],[50,-63],[95,-73],[89,-52],[48,-48],[-48,-48],[-89,-52]],'#131726');
  line(ctx,[[-84,-66],[-56,-59],[56,-59],[84,-66]],'#ff4846',2.3);
  rect(ctx,-88,-24,176,13,'#0d1725',4);
  rect(ctx,-25,-46,50,17,'#142236',3);
  rect(ctx,-17,-44,34,11,'#95acb9',1.5);
  for(const side of [-1,1]){
    const lights=[[side*88,-67],[side*56,-59],[side*43,-59]];
    line(ctx,lights,stop?'#ff4638':'#df233c',7);
    line(ctx,lights,stop?'#ffe4bd':'#ff887d',2.4);
    glow(ctx,side*71,-63,stop?58:32,stop?'#ff2d1acf':'#ff30328f',.51);
    line(ctx,[[side*85,-30],[side*65,-29]],'#ed3a48',3);
  }
  if(stop){
    rect(ctx,-20,-128,40,3,'#ff6350');
    glow(ctx,0,-127,36,'#ff3534be',.35);
  }
  ctx.restore();
}

function scene(ctx,f,night,traffic){
  const world=road(ctx,f,night);
  if(traffic){
    const d=f.lead||40;
    const cars=[[d+22,3.72,0],[d+13,-3.72,1],[d,0,0],[d+1.6,3.72,1],[Math.max(6.9,d-6.3),-3.72,2]];
    cars.sort((a,b)=>b[0]-a[0]);
    for(const [dist,lateral,tone] of cars)car(ctx,world,dist,lateral,tone,traffic===2);
  } else {
    car(ctx,world,56,3.68,1,false);
  }
  // A silhouetted dashboard and windshield frame, below the projected roadway.
  ctx.save();ctx.beginPath();
  ctx.moveTo(-2,439);ctx.bezierCurveTo(115,459,267,454,360,457);
  ctx.quadraticCurveTo(480,454,600,457);
  ctx.bezierCurveTo(693,454,845,459,962,439);ctx.lineTo(962,540);ctx.lineTo(-2,540);ctx.closePath();
  ctx.fillStyle=gradient(ctx,442,525,['#34435a','#172536','#081323','#060e1b']);ctx.fill();
  ctx.clip();
  glow(ctx,470,447,215,night?'#64dedf28':'#ff886540',.25);
  for(const side of [-1,1]){
    const a=side<0?0:960;
    polygon(ctx,[[a,444],[a-side*190,454],[a-side*149,466],[a-side*100,483],[a,487]],'#1e2e45');
    line(ctx,[[a-side*198,452],[a-side*147,464],[a-side*63,496]],'#7a99ae75',1.25);
    glow(ctx,a-side*115,456,78,night?'#68ceee40':'#eb946437',.35);
  }
  ctx.restore();
  ctx.beginPath();ctx.moveTo(0,494);ctx.quadraticCurveTo(480,460,960,494);
  ctx.lineTo(960,540);ctx.lineTo(0,540);ctx.closePath();ctx.fillStyle='#09111e';ctx.fill();
  for(const side of [-1,1]){
    const a=side<0?0:960;
    polygon(ctx,[[a,0],[a-side*58,0],[a,132]],'#0b1425');
    polygon(ctx,[[a,336],[a-side*49,451],[a,477]],'#0a1121');
  }
  const shade=ctx.createRadialGradient(480,257,130,480,257,577);
  shade.addColorStop(0,'#03071400');shade.addColorStop(.6,'#03071411');shade.addColorStop(1,'#03071498');
  rect(ctx,0,0,960,540,shade);
}


return {getFrame,scene,line,rect,layer,gradient,polygon,circle,clamp,lerp,ramp,text,mint,white,slate};
}
if(typeof module!=='undefined') module.exports=createSunset;

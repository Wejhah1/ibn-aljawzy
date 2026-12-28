/* eslint-disable */
// أدوات رسم إطارات الهوية على canvas كما هي في ملفات المجمع. الصور لا تغادر الجهاز.
import GEO from "./geom.json";
import { qrTile } from "./qr.js";
// Altarbaq drawing kit: plain canvas helpers shared by the frames, the videos and the logo animation
const K={deep:'#12392B',sage:'#C3DAC6',sand:'#F6EFE2',gold:'#DDB465',leaf:'#307036',mid:'#1D4938',rim:'#B98B35'};
const TAU=Math.PI*2,cl=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),mix=(a,b,t)=>a+(b-a)*t;
const seg=(t,a,b)=>cl((t-a)/(b-a)),io=t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2,out=t=>1-Math.pow(1-t,4),back=(t,s=1.5)=>1+(s+1)*Math.pow(t-1,3)+s*Math.pow(t-1,2);
const P2={};const p2=d=>P2[d]||(P2[d]=new Path2D(d));
function shape(x,list,cx,cy,size,col,rot=0,a=1){if(size<=0||a<=0)return;x.save();x.globalAlpha*=a;x.translate(cx,cy);x.rotate(rot);x.scale(size/100,size/100);x.translate(-50,-50);x.fillStyle=col;for(const[e,d]of list)x.fill(p2(d),e?'evenodd':'nonzero');x.restore()}
const full=(x,i,cx,cy,s,c,r,a)=>shape(x,GEO.full[i],cx,cy,s,c,r,a),line=(x,i,cx,cy,s,c,r,a)=>shape(x,i<0?GEO.line12:GEO.line[i],cx,cy,s,c,r,a);
function pattern(x,i,X,Y,W,H,cell,col,a,dx=0,dy=0){x.save();x.beginPath();x.rect(X,Y,W,H);x.clip();for(let r=-1;r<=H/cell+1;r++)for(let c=-1;c<=W/cell+1;c++)line(x,i,X+(c+.5)*cell+dx,Y+(r+.5)*cell+dy,cell,col,0,a);x.restore()}
function arch(x,X,Y,W,H,s=W*.62){s=Math.min(s,H*.8);x.moveTo(X,Y+H);x.lineTo(X,Y+s);x.bezierCurveTo(X,Y+s*.42,X+W*.3,Y+s*.2,X+W/2,Y);x.bezierCurveTo(X+W*.7,Y+s*.2,X+W,Y+s*.42,X+W,Y+s);x.lineTo(X+W,Y+H);x.closePath()}
const mark=(x,cx,cy,w,col)=>{x.save();x.translate(cx,cy);x.scale(w/1137,w/1137);x.translate(-975.5,-846);x.fillStyle=col;x.fill(p2(GEO.logo.leaf),'evenodd');x.fill(p2(GEO.logo.stand),'evenodd');x.restore()};
const logoFull=(x,cx,cy,w,col)=>{x.save();x.translate(cx-w/2,cy-w/2);x.scale(w/2000,w/2000);x.fillStyle=col;for(const k of['ring','leaf','stand','text'])x.fill(p2(GEO.logo[k]),'evenodd');x.restore()};
const logoH=(x,cx,cy,w,col)=>{const s=w/2110;x.save();x.translate(cx-w/2,cy-195*s);x.scale(s,s);x.fillStyle=col;x.save();x.translate(-426,-1143);x.fill(p2(GEO.logo.text),'evenodd');x.restore();x.translate(1190,5);x.scale(.8,.8);x.translate(-407,-616);x.fill(p2(GEO.logo.leaf),'evenodd');x.fill(p2(GEO.logo.stand),'evenodd');x.restore()};
let FF='"IBM Plex Sans Arabic",Tahoma,sans-serif';
export const setFont=f=>{FF=f};
function text(x,s,X,Y,size,col,o={}){if(!s)return 0;x.save();x.direction='rtl';x.textAlign=o.al||'center';x.textBaseline='alphabetic';x.fillStyle=col;x.globalAlpha*=o.a??1;let f=size;const set=()=>x.font=`${o.w||700} ${f}px ${o.f||FF}`;set();while(o.max&&x.measureText(s).width>o.max&&f>8){f*=.96;set()}x.fillText(s,X,Y);x.restore();return f}
// crescent drawn by its own tapered profile; h = 0..1 how far it has swept
function crescent(x,h,col,extra){const R=GEO.ring,n=R.length,m=h*n;if(m<2)return null;const P=new Path2D(),I=[];for(let k=0;k<=Math.min(n-1,Math.floor(m));k++){const[a,r0,r1]=R[k],w=h>=1?1:Math.sin(cl((m-k)/70)*Math.PI/2),mid=(r0+r1)/2,q=(r1-r0)/2*w;const s=Math.sin(a),c=-Math.cos(a);P[k?'lineTo':'moveTo'](1000+(mid+q)*s,1000+(mid+q)*c);I.push([1000+(mid-q)*s,1000+(mid-q)*c])}for(const p of I.reverse())P.lineTo(...p);P.closePath();if(col){x.fillStyle=col;x.fill(P)}return P}

// photo frames. Each returns its windows; drawFrame paints everything around them (t animates it)
const TH=[{n:'المجمع',b:K.deep,f:K.sand,a:K.gold,i:-1},{n:'أخضر فاتح',b:K.sage,f:K.deep,a:K.leaf,i:-1},{n:'ذهبي',b:K.gold,f:K.deep,a:K.deep,i:-1},{n:'أبيض',b:'#FFFFFF',f:K.deep,a:K.leaf,i:-1},...GEO.C.map((c,i)=>({n:GEO.names[i].replace('الشيخ ',''),b:c,f:'#FFFFFF',a:GEO.T[i],i}))];
const rr=(x,X,Y,W,H,r)=>x.roundRect(X,Y,W,H,r);
function wrap(x,s,w,f,o={}){x.save();x.font=`${o.w||700} ${f}px ${FF}`;const L=[];let l='';for(const p of String(s).split(/\s+/)){const q=l?l+' '+p:p;if(x.measureText(q).width>w&&l){L.push(l);l=p}else l=q}if(l)L.push(l);x.restore();return L}
function block(x,s,X,Y,w,f,col,o={}){if(!s)return Y;let L=wrap(x,s,w,f,o);while(L.length>(o.n||3)&&f>20){f*=.92;L=wrap(x,s,w,f,o)}const h=f*(o.lh||1.35);L.forEach((l,k)=>text(x,l,X,Y+(o.mid?-(L.length-1)*h/2:0)+k*h,f,col,{...o,max:w}));return Y+(L.length-1)*h}
const medal=(x,T,cx,cy,s,rot=0)=>{x.fillStyle=T.b;x.beginPath();x.arc(cx,cy,s*.6,0,TAU);x.fill();T.i<0?(line(x,-1,cx,cy,s,T.a,rot),x.fillStyle=T.b,x.beginPath(),x.arc(cx,cy,s*.3,0,TAU),x.fill(),mark(x,cx,cy,s*.5,T.f)):full(x,T.i,cx,cy,s,T.f,rot)};
const back_=(x,T,W,H,t)=>{x.fillStyle=T.b;x.fillRect(0,0,W,H);pattern(x,T.i,0,0,W,H,W/9,T.f,.09)};
const FR=[
{id:'arch',n:'محراب',w:1080,h:1350,win:x=>[(arch(x,90,70,900,1010),[90,70,900,1010])],top(x,T,o,t){x.lineWidth=5;x.strokeStyle=T.a;x.beginPath();arch(x,66,36,948,1064);x.stroke();medal(x,T,540,1096,180,t*TAU/12);block(x,o.a,540,o.b?1246:1262,900,58,T.f,{n:1});text(x,o.b,540,1300,34,T.a,{w:500,max:880});logoH(x,190,96,250,T.f)}},
{id:'ring',n:'هلال',w:1080,h:1080,win:x=>[(x.arc(540,448,368,0,TAU),[172,80,736,736])],top(x,T,o,t){x.save();x.translate(540,448);x.rotate(.35*Math.sin(t*TAU));x.scale(.482,.482);x.translate(-1000,-1000);crescent(x,1,T.a);x.restore();block(x,o.a,540,o.b?950:968,900,58,T.f,{n:1});text(x,o.b,540,1000,32,T.a,{w:500,max:880});logoH(x,540,1044,170,T.f)}},
{id:'band',n:'شريط',w:1080,h:1350,win:x=>[(x.rect(0,0,1080,1200),[0,0,1080,1200])],top(x,T,o,t){const n=9,w=1080/n;x.fillStyle=T.b;for(let k=0;k<n;k++){x.beginPath();arch(x,k*w,1052,w+1,120,60);x.fill()}x.fillRect(0,1150,1080,200);x.fillStyle=T.a;for(let k=0;k<n;k++){x.beginPath();x.arc((k+.5)*w,1112,5,0,TAU);x.fill()}block(x,o.a,1020,o.b?1228:1256,640,56,T.f,{n:1,al:'right'});text(x,o.b,1020,1290,32,T.a,{w:500,max:640,al:'right'});logoH(x,210,1240,290,T.f)}},
{id:'grid',n:'أربع صور',w:1080,h:1350,win:x=>[[552,50],[50,50],[552,592],[50,592]].map(([X,Y])=>(rr(x,X,Y,478,518,34),[X,Y,478,518])),top(x,T,o,t){medal(x,T,540,580,250,t*TAU/12);block(x,o.a,1020,o.b?1216:1240,620,56,T.f,{n:1,al:'right'});text(x,o.b,1020,1278,32,T.a,{w:500,max:620,al:'right'});logoH(x,210,1226,290,T.f)}},
{id:'news',n:'خبر',w:1080,h:1350,win:x=>[(x.rect(0,0,1080,960),[0,0,1080,960])],top(x,T,o,t){x.fillStyle=T.a;x.beginPath();arch(x,-160,716,1400,760,260);x.fill();x.save();x.beginPath();arch(x,-160,734,1400,760,260);x.clip();back_(x,T,1080,1350);x.restore();medal(x,T,540,800,150,t*TAU/12);const y=block(x,o.a,540,o.b?990:1010,900,66,T.f,{n:3});text(x,o.b,540,y+62,34,T.a,{w:500,max:900});logoH(x,540,1286,240,T.f)}},
{id:'corner',n:'زوايا',w:1080,h:1080,win:x=>[(x.rect(0,0,1080,1080),[0,0,1080,1080])],top(x,T,o,t){x.fillStyle=T.b;x.beginPath();x.arc(0,1080,300,0,TAU);x.fill();line(x,T.i,0,1080,560,T.i<0?T.a:T.f,t*TAU/(T.i<0?12:GEO.N[T.i]));x.beginPath();x.arc(1080,0,150,0,TAU);x.fillStyle=T.b;x.fill();line(x,T.i,1080,0,280,T.a,-t*TAU/(T.i<0?12:GEO.N[T.i]));if(o.a||1){x.fillStyle=T.b;x.beginPath();rr(x,o.a?440:700,o.b?884:924,o.a?690:430,o.b?160:120,[60,0,0,60]);x.fill();if(o.a){block(x,o.a,1036,o.b?954:1000,330,44,T.f,{n:1,al:'right'});text(x,o.b,1036,1008,28,T.a,{w:500,al:'right',max:330});logoH(x,580,o.b?964:984,190,T.f)}else logoH(x,890,984,260,T.f)}}},
{id:'story',n:'ستوري',w:1080,h:1920,win:x=>[(arch(x,90,330,900,1090),[90,330,900,1090])],top(x,T,o,t){x.lineWidth=6;x.strokeStyle=T.a;x.beginPath();arch(x,62,292,956,1156);x.stroke();logoH(x,540,190,400,T.f);medal(x,T,540,1440,220,t*TAU/12);const y=block(x,o.a,540,1640,900,78,T.f,{n:2});text(x,o.b,540,y+72,42,T.a,{w:500,max:880})}},
{id:'wide',n:'جماعية',w:1600,h:900,win:x=>[(rr(x,40,40,1130,820,34),[40,40,1130,820])],top(x,T,o,t){medal(x,T,1385,210,270,t*TAU/12);const y=block(x,o.a,1385,480,360,56,T.f,{n:3});text(x,o.b,1385,y+62,30,T.a,{w:500,max:350});logoH(x,1385,800,300,T.f)}},
];
const winsOf=F=>{const c=document.createElement('canvas').getContext('2d');c.beginPath();return F.win(c)};
// o:{a,b,key,t}. key: paint the windows with one flat colour instead of leaving them clear
function drawFrame(x,F,T,o={}){const c=document.createElement('canvas');c.width=F.w;c.height=F.h;const g=c.getContext('2d');back_(g,T,F.w,F.h);
 g.globalCompositeOperation='destination-out';g.beginPath();F.win(g);const P=winsOf(F);g.fillStyle='#000';if(P.length>1){for(const[X,Y,W,H]of P){g.beginPath();rr(g,X,Y,W,H,34);g.fill()}}else{g.beginPath();F.win(g);g.fill()}
 if(o.key){g.globalCompositeOperation='destination-over';g.fillStyle=o.key;g.fillRect(0,0,F.w,F.h)}g.globalCompositeOperation='source-over';F.top(g,T,o,o.t||0);x.drawImage(c,0,0,x.canvas.width,x.canvas.height)}
// support code: small. On the frame where there is room, otherwise in a corner of the photo. [x,y,on photo]
const QRP={arch:[912,40],ring:[34,34],band:[36,36,1],grid:[68,68,1],news:[48,1172],corner:[36,36,1],story:[908,318],wide:[62,674,1]};
function badge(x,F,T){const[X,Y,ph]=QRP[F.id],w=ph?142:120,L=T.b===K.sage||T.b===K.gold||T.b==='#FFFFFF';if(ph){x.save();x.fillStyle='#FFFFFF';x.beginPath();x.roundRect(X,Y,w,w+22,14);x.fill();x.restore();qrTile(x,X+3,Y+1,w-6);text(x,'لدعم الحلقات',X+w/2,Y+w+10,19,K.deep,{w:500})}
 else{qrTile(x,X,Y,w,L?T.f:T.b,L?T.b:T.f);text(x,'لدعم الحلقات',X+w/2,Y+w+22,19,T.f,{w:500})}}

// stand-in picture for previews: a drawn halaqah room, never a real person
function sample(x,W,H,v=0){const g=x.createLinearGradient(0,0,0,H);g.addColorStop(0,['#E8D9B8','#D8E3D2','#E6D3C0','#D3DEE6'][v]);g.addColorStop(1,['#C9AE7C','#9DB89F','#C79F80','#8FA9BC'][v]);x.fillStyle=g;x.fillRect(0,0,W,H);const n=3;for(let k=0;k<n;k++){x.fillStyle='rgba(255,255,255,.55)';x.beginPath();arch(x,W*(.08+k*.31),H*.14,W*.22,H*.42);x.fill()}x.fillStyle=['#7C2F22','#1F5A47','#5B3A22','#26405E'][v];x.beginPath();x.ellipse(W/2,H*.92,W*.62,H*.27,0,0,TAU);x.fill();x.save();x.translate(W/2,H*.8);x.scale(1,.45);line(x,-1,0,0,W*.8,'#E9CF9A',0,.6);x.restore();mark(x,W/2,H*.7,W*.24,'#4A2A12')}
function composed(x,F,T,o,v=0){winsOf(F).forEach(([X,Y,W,H],k)=>{x.save();x.beginPath();x.rect(X,Y,W,H);x.clip();x.translate(X,Y);sample(x,W,H,(v+k)%4);x.restore()});drawFrame(x,F,T,o)}

export {FR,TH,winsOf,drawFrame,badge,sample,composed,cl};

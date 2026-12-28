// Altarbaq posts: every layout draws at any size. Text comes from the post, never from the layout.
const QF='"Uthmanic Hafs"',HF='"Altarbaq Hadith",serif';
const TH=[{n:'أخضر غامق',b:K.deep,f:K.sand,a:K.gold,i:-1},{n:'أخضر فاتح',b:K.sage,f:K.deep,a:K.leaf,i:-1},{n:'كريمي',b:K.sand,f:K.deep,a:K.leaf,i:-1},{n:'ذهبي',b:K.gold,f:K.deep,a:K.deep,i:-1},{n:'أبيض',b:'#FFFFFF',f:K.deep,a:K.leaf,i:-1},...GEO.C.map((c,i)=>({n:'حلقة '+GEO.names[i].replace('الشيخ ',''),b:c,f:'#FFFFFF',a:GEO.T[i],i}))];
const SZ={post:{n:'منشور',w:1080,h:1350},square:{n:'مربع',w:1080,h:1080},story:{n:'ستوري',w:1080,h:1920}};
const lum=c=>parseInt(c.slice(1,3),16)*.3+parseInt(c.slice(3,5),16)*.59+parseInt(c.slice(5),16)*.11;
const isL=c=>lum(c)>140;
// ---------- logos: ours and Maknoon, always together ----------
function maknoon(x,cx,cy,h,word,frame){const s=h/617;x.save();x.translate(cx,cy);x.scale(s,s);x.translate(-500.5,-500);x.fillStyle=frame;x.fill(p2(MK.frame),'evenodd');x.fillStyle=word;x.fill(p2(MK.word),'evenodd');x.restore()}
// support code: small, opposite the logos on the same line. SUP is its size, 0 when it is off
let SUP=0;
function support(x,cy,col,ground){const L=isL(ground),X=72,f=SUP*.185;qrTile(x,X,cy-SUP/2,SUP,L?col:ground,L?ground:col);x.save();x.globalAlpha=.85;text(x,'لدعم',X+SUP+12,cy-f*.18,f,col,{al:'left',w:500});text(x,'الحلقات',X+SUP+12,cy+f*1.08,f,col,{al:'left',w:500});x.restore()}
function logos(x,cx,cy,w,col,ground,mk='match'){if(SUP){cx=1080-72-w/2;support(x,cy,col,ground)}const h=w*.205,mw=h*801/617,g=w*.075,lw=w-mw-g*2,L=cx-w/2;
 const orig=mk==='original'&&isL(ground);
 maknoon(x,L+mw/2,cy,h,orig?'#2A8068':col,orig?'#BC9B6A':mk==='one'?col:isL(ground)?(ground===K.gold?col:K.rim):K.gold);
 x.save();x.globalAlpha=.45;x.fillStyle=col;x.fillRect(L+mw+g-1.5,cy-h*.36,3,h*.72);x.restore();
 logoH(x,cx+w/2-lw/2,cy,lw,col)}
// ---------- text ----------
const fnt=(f,sz)=>`${f===QF?400:700} ${sz}px ${f}`;
function lines(x,s,w,f,sz,wt){x.font=wt?`${wt} ${sz}px ${f}`:fnt(f,sz);const out=[];for(const para of String(s).split('\n')){let l='';for(const p of para.trim().split(/ +/)){const q=l?l+' '+p:p;if(l&&x.measureText(q).width>w){out.push(l);l=p}else l=q}out.push(l)}return out}
// largest size that fits the box, then even out the line lengths so no word is left alone
function fit(x,s,w,h,o){x.save();x.direction='rtl';let sz=o.max;const lh=o.lh||1.3;let L;for(;sz>18;sz*=.965){L=lines(x,s,w,o.f,sz,o.wt);if(L.length*sz*lh<=h&&L.every(l=>x.measureText(l).width<=w+1))break}
 let a=w*.45,b=w;for(let k=0;k<12;k++){const m=(a+b)/2,q=lines(x,s,m,o.f,sz,o.wt);if(q.length<=L.length&&q.every(l=>x.measureText(l).width<=m+1))b=m;else a=m}
 L=lines(x,s,b,o.f,sz,o.wt);x.restore();return{L,sz,lh:sz*lh,h:L.length*sz*lh}}
function put(x,F,cx,top,col,o){x.save();x.direction='rtl';x.textAlign=o.al||'center';x.textBaseline='alphabetic';x.fillStyle=col;x.font=o.wt?`${o.wt} ${F.sz}px ${o.f}`:fnt(o.f,F.sz);F.L.forEach((l,k)=>x.fillText(l,cx,top+F.lh*(k+.5)+F.sz*(o.dy??.33)));x.restore();return top+F.h}
const KIND={ayah:{f:QF,lh:1.78,max:118,dy:.26},hadith:{f:HF,lh:1.28,max:138,dy:.25},say:{f:FF,lh:1.36,max:150,dy:.34}};
// small heading + main words + source, centred together inside box B
function stack(x,p,B,c,al='center'){const k=KIND[p.kind],cx=al==='right'?B.x+B.w:B.x+B.w/2,u=B.u||1;
 const top=p.top?fit(x,p.top,B.w,70*u,{f:FF,wt:700,max:40*u,lh:1.4}):null,src=p.src?fit(x,p.src,B.w*.96,(p.kind==='say'?170:90)*u,{f:FF,wt:500,max:(p.kind==='say'?44:36)*u,lh:1.5}):null;
 const g1=top?22*u:0,g2=src?(p.kind==='say'?18:26)*u:0,room=B.h-(top?.h||0)-(src?.h||0)-g1-g2;
 const words=p.kind==='ayah'?'﴿'+p.main+'﴾':p.kind==='hadith'?'«'+p.main.replace(/لل\u0651?\u064E?\u0651?ه/g,'لله')+'»':p.main;
 const m=p.main?fit(x,words,B.w,room,{...k,max:(B.max||k.max)*u*(p.big||1)}):{h:0,L:[],sz:1,lh:1};
 stack.sz=m.sz;let y=B.y+(B.h-(m.h+(top?.h||0)+(src?.h||0)+g1+g2))/2;
 if(top)y=put(x,top,cx,y,c.a,{f:FF,wt:700,al})+g1;y=put(x,m,cx,y,c.f,{...k,al})+g2;if(src)put(x,src,cx,y,p.kind==='say'?c.f:c.a,{f:FF,wt:500,al})}
// ---------- pieces ----------
const fillB=(x,W,H,c)=>{x.fillStyle=c;x.fillRect(0,0,W,H)};
const weave=(x,W,H,T,a=.08)=>pattern(x,T.i,0,0,W,H,W/8,T.f,a);
const panelOf=T=>T.b===K.sand||T.b==='#FFFFFF'?{b:K.deep,f:K.sand,a:K.gold}:T.i>=0?{b:'#FFFFFF',f:T.b,a:T.b}:{b:K.sand,f:K.deep,a:T.b===K.gold?'#7A5410':K.leaf};
const spark=(x,cx,cy,r,c,a)=>{x.save();x.globalAlpha*=a;x.fillStyle=c;x.beginPath();x.moveTo(cx,cy-r);x.quadraticCurveTo(cx,cy,cx+r,cy);x.quadraticCurveTo(cx,cy,cx,cy+r);x.quadraticCurveTo(cx,cy,cx-r,cy);x.quadraticCurveTo(cx,cy,cx,cy-r);x.fill();x.restore()};
function tree(x,X,Y,s,c=['#5A3418','#1C5138','#2F7A4C']){const F=['M6 -116Q-26 -152 -66 -122Q-34 -132 6 -110Z','M6 -116Q38 -152 78 -122Q46 -132 6 -110Z','M6 -118Q-20 -176 -62 -168Q-26 -156 4 -112Z','M6 -118Q32 -176 74 -168Q38 -156 8 -112Z','M4 -116Q-2 -170 8 -192Q20 -168 9 -114Z'],G=['M6 -114Q-34 -120 -54 -80Q-28 -104 6 -106Z','M6 -114Q46 -120 66 -80Q40 -104 6 -106Z'];x.save();x.translate(X,Y);x.scale(s,s);x.fillStyle=c[0];x.fill(p2('M-5 0Q-1 -60 3 -118L10 -118Q9 -60 9 0Z'));x.fillStyle=c[1];F.forEach(d=>x.fill(p2(d)));x.fillStyle=c[2];G.forEach(d=>x.fill(p2(d)));x.restore()}
const land=(x,W,H,R)=>R.forEach(([y,a,c],i)=>{x.fillStyle=c;x.beginPath();x.moveTo(0,H);for(let X=0;X<=W;X+=10)x.lineTo(X,H-y+a*Math.sin(X/W*TAU+i*2.1));x.lineTo(W,H);x.fill()});
const pillAt=(x,s,cx,cy,sz,b,f,max)=>{x.save();x.direction='rtl';x.font=`700 ${sz}px ${FF}`;while(x.measureText(s).width>max-sz*2&&sz>18){sz*=.95;x.font=`700 ${sz}px ${FF}`}const w=x.measureText(s).width+sz*2;x.fillStyle=b;x.beginPath();x.roundRect(cx-w/2,cy-sz*1.05,w,sz*2.1,sz*1.05);x.fill();x.restore();text(x,s,cx,cy+sz*.35,sz,f)};
const IC={date:'M8 10h32v30H8ZM8 19h32M16 5v9M32 5v9',time:'M24 6a18 18 0 1 0 .01 0ZM24 14v11l7 5',place:'M24 43C14 32 10 26 10 19a14 14 0 0 1 28 0c0 7-4 13-14 24ZM24 14a5 5 0 1 0 .01 0Z',check:'M24 6a18 18 0 1 0 .01 0ZM15 25l6 6 12-13'};
const icon=(x,n,cx,cy,s,c)=>{x.save();x.translate(cx-s/2,cy-s/2);x.scale(s/48,s/48);x.strokeStyle=c;x.lineWidth=3.4;x.lineCap=x.lineJoin='round';x.stroke(p2(IC[n]));x.restore()};
const fillArch=(x,X,Y,W,H,c)=>{x.beginPath();arch(x,X,Y,W,H);x.fillStyle=c;x.fill()};
// ---------- layouts ----------
const LAY={
arch:{n:'محراب',d(x,W,H,T,p){const P=panelOf(T),st=H>1700,top=st?190:H>1200?64:44,foot=st?330:SUP?(H>1200?232:190):H>1200?176:150,aw=W-(st?120:H>1200?130:200),ah=H-top-foot;fillB(x,W,H,T.b);weave(x,W,H,T,.09);
  x.strokeStyle=T.i<0&&T.b===K.deep?K.gold:T.f;x.lineWidth=4;x.beginPath();arch(x,(W-aw)/2-20,top-26,aw+40,ah+46);x.stroke();fillArch(x,(W-aw)/2,top,aw,ah,P.b);
  mark(x,W/2,top+ah*.2,W*.13,P.a);const y=top+ah*.27;stack(x,p,{x:(W-aw)/2+70,y,w:aw-140,h:ah*.73-50},P);logos(x,W/2,SUP?H-(st?186:(foot-20)/2):H-foot/2-(st?60:-10),W*.52,T.f,T.b,p.mk)}},
ring:{n:'هلال',d(x,W,H,T,p){fillB(x,W,H,T.b);weave(x,W,H,T,.06);const S=Math.min(W*.9,H-(H>1200?300:220)),cy=H>1700?H*.45:(H>1200?70:24)+S/2;x.save();x.translate(W/2,cy);x.scale(S/1880,S/1880);x.translate(-1000,-1000);crescent(x,1,T.a);x.restore();const q=S*.64;stack(x,p,{x:W/2-q*.53,y:cy-q*.5,w:q*1.06,h:q,u:S/980},{f:T.f,a:T.a});logos(x,W/2,H>1700?H-230:H-(H>1200?130:SUP?88:84),W*.52,T.f,T.b,p.mk)}},
weave:{n:'نقشة',d(x,W,H,T,p){fillB(x,W,H,T.b);line(x,T.i,W/2,H*.44,W*1.35,T.f,0,.09);const st=H>1700;mark(x,W/2,st?300:H>1200?150:110,W*.15,T.a);const y=st?430:H>1200?235:165;stack(x,p,{x:90,y,w:W-180,h:H-y-(st?430:H>1200?235:175),max:p.kind==='ayah'?128:undefined},{f:T.f,a:T.a});logos(x,W/2,st?H-240:H-(H>1200?120:88),W*.52,T.f,T.b,p.mk)}},
corner:{n:'زاوية',d(x,W,H,T,p){fillB(x,W,H,T.b);const st=H>1700,r=W*(st?1.25:.95);line(x,T.i,W*.02,H-W*.04,r,T.a,0,.32);line(x,T.i,W*.02,H-W*.04,r*.52,T.f,0,.16);logos(x,W-90-W*.24,st?290:H>1200?130:104,W*.48,T.f,T.b,p.mk);const y=st?420:H>1200?240:190;stack(x,p,{x:90,y,w:W-180,h:H-y-(st?430:H>1200?200:120)},{f:T.f,a:T.a},'right')}},
scene:{n:'منظر',v:3,d(x,W,H0,T,p){const up=SUP?(H0>1700?0:H0<1200?56:74):0,H=H0-up,v=(p.v||0)%3,u=W/1080,st=H>1700,sq=H<1200,gh=st?520:sq?250:360;const G=[['#9CC5AC','#F9E9C8'],['#D98A4E','#FBE3B4'],['#0F2F25','#1F5A47']][v],g=x.createLinearGradient(0,0,0,H-gh*.6);g.addColorStop(0,G[0]);g.addColorStop(1,G[1]);x.fillStyle=g;x.fillRect(0,0,W,H);const c=v===2?{f:K.sand,a:K.gold}:{f:v?'#4A230B':K.deep,a:v?'#6B2F0C':'#1F5A33'};
  if(v===2){for(let i=0;i<30;i++){const a=(i*.61803)%1,b=(i*.7548)%1;spark(x,a*W,b*(H-gh),5+9*((i*.377)%1),i%4?K.sage:K.gold,.35)}const mx=W*.17,my=H-gh*.98,mr=62*u;x.save();x.fillStyle=K.gold;x.beginPath();x.rect(mx-mr*2,my-mr*2,mr*4,mr*4);x.arc(mx+mr*.45,my-mr*.2,mr*.84,0,TAU);x.clip('evenodd');x.beginPath();x.arc(mx,my,mr,0,TAU);x.fill();x.restore()}
  else{for(let r=3;r>=0;r--){x.globalAlpha=r?.17:1;x.fillStyle=v?'#F3B24A':K.gold;x.beginPath();x.arc(W*.24,H-gh*.78,(sq?64:92)*u+r*34*u,0,TAU);x.fill()}x.globalAlpha=1}
  const R=[['#B9CFA8','#86B08A',K.leaf,K.deep],['#D99B5B','#A85B2A','#7A3A18','#3A1C0C'],['#1B4F3F','#174536','#12392B','#0B261C']][v];land(x,W,H,[[gh*.62,16,R[0]],[gh*.5,18,R[1]]]);const ty=H-Math.max(gh*.24,(st?300:0)-8);tree(x,W*.82,ty,(sq?1.35:2)*u,v?['#3A2412','#1C4A36','#2B6A45']:undefined);tree(x,W*.67,ty-gh*.03,(sq?.85:1.25)*u,v?['#3A2412','#1C4A36','#2B6A45']:undefined);land(x,W,H,[[gh*.35,14,R[2]],[(st?300:sq?120:150),10,R[3]]]);if(up){x.fillStyle=R[3];x.fillRect(0,H-2,W,up+2)}
  const y=st?250:sq?50:80;stack(x,p,{x:90,y,w:W-180,h:H-y-gh*(sq?.98:1.12)},c);logos(x,W/2,up?H0-(sq?84:108):H-(st?SUP?168:200:sq?58:72),W*.5,K.sand,'#12392B',p.mk==='original'?'match':p.mk)}},
band:{n:'أقواس',d(x,W,H,T,p){fillB(x,W,H,T.b);weave(x,W,H,T,.05);const st=H>1700,sq=H<1200,n=7,w=W/n,bh=st?470:sq?230:330;for(let k=0;k<n;k++){const j=6-k,h=bh*(.72+.28*Math.sin((k+.5)/n*Math.PI));fillArch(x,k*w+5,H-h,w-10,h,T.i>=0&&j===T.i?'#FFFFFF':GEO.C[j]);full(x,j,(k+.5)*w,H-h*.56,w*.64,T.i>=0&&j===T.i?T.b:'#FFFFFF')}logos(x,W/2,st?300:sq?92:120,W*.52,T.f,T.b,p.mk);const y=st?430:sq?170:225;stack(x,p,{x:90,y,w:W-180,h:H-y-bh-40},{f:T.f,a:T.a})}},
news:{n:'إعلان',d(x,W,H,T,p){const P=panelOf(T),st=H>1700,sq=H<1200,rows=(p.rows||[]).filter(r=>r[1]),hh=st?760:sq?380:520;fillB(x,W,H,P.b);x.save();x.beginPath();x.rect(0,0,W,hh);x.clip();fillB(x,W,H,T.b);line(x,T.i,W*.06,hh*.95,W*.95,T.a,0,.28);x.restore();
  logos(x,W-90-W*.24,st?300:sq?84:112,W*.48,T.f,T.b,p.mk);const ty=st?410:sq?145:195;const F=fit(x,p.main,W-180,hh-ty-40,{f:FF,wt:700,max:sq?116:140,lh:1.3});put(x,F,W-90,ty+(hh-ty-40-F.h)/2,T.f,{f:FF,wt:700,al:'right',dy:.34});
  const cta=p.cta?(sq?120:st?190:140):0,by=hh+(sq?30:50),bot=H-(st?230:sq?26:44)-cta,rh=sq?84:st?124:104,rs=rows.length*rh,bh=bot-by-rs-(rows.length?24:0);let y=by;if(p.src){const B=fit(x,p.src,W-180,bh,{f:FF,wt:500,max:sq?42:st?56:50,lh:1.55});const free=bh-B.h;y=put(x,B,W-90,by+(rows.length?Math.min(free*.3,40):free/2),P.f,{f:FF,wt:500,al:'right'})}
  if(rows.length){let ry=y+24+Math.max(0,(bot-y-24-rs)/2);rows.forEach(([ic,s])=>{x.fillStyle=T.b===K.sand||T.b==='#FFFFFF'?K.gold:T.b;x.beginPath();x.arc(W-90-rh*.36,ry+rh/2,rh*.36,0,TAU);x.fill();icon(x,ic,W-90-rh*.36,ry+rh/2,rh*.42,T.b===K.sand||T.b==='#FFFFFF'?K.deep:T.f);text(x,s,W-90-rh*.95,ry+rh/2+rh*.13,sq?38:46,P.f,{al:'right',max:W-180-rh});ry+=rh})}
  if(p.cta)pillAt(x,p.cta,W/2,bot+cta*.46,sq?38:46,T.b===K.sand||T.b==='#FFFFFF'?K.gold:T.b,T.b===K.sand||T.b==='#FFFFFF'?K.deep:T.f,W-180)}},
honor:{n:'تكريم',photo:1,d(x,W,H,T,p){fillB(x,W,H,T.b);weave(x,W,H,T,.07);const st=H>1700,sq=H<1200,S=st?760:sq?470:620,cy=st?690:sq?300:400;const r=S*.415;x.save();x.beginPath();x.arc(W/2,cy,r,0,TAU);x.clip();if(p.img){const im=p.img,k=Math.max(2*r/im.width,2*r/im.height)*(p.z||1),w=im.width*k,h=im.height*k;x.drawImage(im,W/2-w/2+cl(p.px||0,-1,1)*(w-2*r)/2,cy-h/2+cl(p.py||0,-1,1)*(h-2*r)/2,w,h)}else{fillB(x,W,H,T.b===K.deep?K.mid:isL(T.b)?K.deep:'#FFFFFF');x.globalAlpha=T.i>=0?1:.9;T.i>=0?full(x,T.i,W/2,cy,r*1.5,T.b):(line(x,-1,W/2,cy,r*1.75,K.gold),mark(x,W/2,cy,r*.62,K.sand))}x.restore();
  x.save();x.translate(W/2,cy);x.scale(S/1880,S/1880);x.translate(-1000,-1000);crescent(x,1,T.a);x.restore();const y=cy+S/2+(sq?6:20),fy=st?H-230:H-(sq?SUP?86:74:SUP?116:100);stack(x,p,{x:90,y,w:W-180,h:fy-y-(st?110:sq?66:84),max:sq?84:112,u:sq?.86:1},{f:T.f,a:T.a});logos(x,W/2,fy,W*.5,T.f,T.b,p.mk)}}};
function drawPost(x,p){const z=SZ[p.size];x.save();x.clearRect(0,0,z.w,z.h);SUP=p.qr?(p.size==='story'?144:p.size==='square'?94:112):0;LAY[p.lay].d(x,z.w,z.h,TH[p.t],p);SUP=0;x.restore()}
// ---------- ready posts. ayah posts point at the mushaf text: [surah, from ayah, to ayah, first word, last word] ----------
const H_={
 yawm:['خَيْرُ يَوْمٍ طَلَعَتْ عَلَيْهِ الشَّمْسُ يَوْمُ الْجُمُعَةِ','رواه مسلم'],salat:['مَنْ صَلَّى عَلَيَّ وَاحِدَةً صَلَّى اللَّهُ عَلَيْهِ عَشْرًا','رواه مسلم'],
 saah:['فِيهِ سَاعَةٌ لَا يُوَافِقُهَا عَبْدٌ مُسْلِمٌ وَهُوَ قَائِمٌ يُصَلِّي يَسْأَلُ اللَّهَ تَعَالَى شَيْئًا إِلَّا أَعْطَاهُ إِيَّاهُ','متفق عليه، واللفظ للبخاري'],
 wudu:['مَنْ تَوَضَّأَ فَأَحْسَنَ الْوُضُوءَ ثُمَّ أَتَى الْجُمُعَةَ فَاسْتَمَعَ وَأَنْصَتَ غُفِرَ لَهُ مَا بَيْنَهُ وَبَيْنَ الْجُمُعَةِ وَزِيَادَةُ ثَلَاثَةِ أَيَّامٍ','رواه مسلم'],
 khayr:['خَيْرُكُمْ مَنْ تَعَلَّمَ الْقُرْآنَ وَعَلَّمَهُ','رواه البخاري'],shafi:['اقْرَءُوا الْقُرْآنَ فَإِنَّهُ يَأْتِي يَوْمَ الْقِيَامَةِ شَفِيعًا لِأَصْحَابِهِ','رواه مسلم'],
 rafa:['إِنَّ اللَّهَ يَرْفَعُ بِهَذَا الْكِتَابِ أَقْوَامًا وَيَضَعُ بِهِ آخَرِينَ','رواه مسلم'],mahir:['الْمَاهِرُ بِالْقُرْآنِ مَعَ السَّفَرَةِ الْكِرَامِ الْبَرَرَةِ','رواه مسلم'],
 tariq:['وَمَنْ سَلَكَ طَرِيقًا يَلْتَمِسُ فِيهِ عِلْمًا سَهَّلَ اللَّهُ لَهُ بِهِ طَرِيقًا إِلَى الْجَنَّةِ','رواه مسلم']};
const had=(id,k,lay,t,o={})=>({id,g:o.g||'أحاديث',n:o.n,kind:'hadith',lay,t,top:o.top??'قال رسول الله ﷺ',main:H_[k][0],src:H_[k][1],...o}),aya=(id,n,q,lay,t,o={})=>({id,g:'آيات',n,kind:'ayah',lay,t,q,...o}),say=(id,g,n,lay,t,main,src,o={})=>({id,g,n,kind:'say',lay,t,main,src,...o});
const FRI='الجمعة',ANN='إعلانات',OCC='مناسبات وتذكير';
const POSTS=[
 had('fri-day','yawm','scene',0,{g:FRI,n:'خير يوم',v:0}),
 say('fri-kahf',FRI,'سورة الكهف','ring',0,'سورة\nالكهف','لا تنسَ قراءتها اليوم',{top:'يوم الجمعة'}),
 had('fri-salat','salat','ring',1,{g:FRI,n:'الصلاة على النبي'}),
 aya('fri-ahzab','إن الله وملائكته',[33,56,56],'arch',0,{g:FRI}),
 aya('fri-saa','فاسعوا إلى ذكر الله',[62,9,9],'weave',2,{g:FRI}),
 had('fri-dua','saah','scene',0,{g:FRI,n:'ساعة الإجابة',v:1}),
 had('fri-wudu','wudu','corner',3,{g:FRI,n:'الإنصات للخطبة'}),
 say('fri-sunan',FRI,'سنن الجمعة','news',0,'سنن يوم الجمعة','',{rows:[['check','الاغتسال والطيب'],['check','التبكير إلى المسجد'],['check','الإنصات للخطبة'],['check','كثرة الصلاة على النبي ﷺ'],['check','الدعاء']]}),
 aya('ay-yahdi','يهدي للتي هي أقوم',[17,9,9,0,6],'arch',1),aya('ay-yassarna','ولقد يسرنا القرآن',[54,17,17],'ring',0),aya('ay-kitab','كتاب أنزلناه إليك',[38,29,29],'weave',0),
 aya('ay-qulub','تطمئن القلوب',[13,28,28,6,11],'scene',0,{v:0}),aya('ay-ilm','رب زدني علمًا',[20,114,114,-4,-1],'corner',1),aya('ay-maknun','في كتاب مكنون',[56,77,78],'arch',3),aya('ay-tartil','ورتل القرآن',[73,4,4,3,5],'ring',2),aya('ay-yusr','إن مع العسر يسرًا',[94,5,6],'scene',0,{v:2}),
 had('h-khayr','khayr','weave',0,{n:'خيركم من تعلم القرآن'}),had('h-shafi','shafi','arch',0,{n:'شفيعًا لأصحابه'}),had('h-rafa','rafa','corner',2,{n:'يرفع بهذا الكتاب'}),had('h-mahir','mahir','ring',3,{n:'الماهر بالقرآن'}),had('h-tariq','tariq','scene',0,{n:'طريق العلم',v:1}),
 say('an-reg',ANN,'التسجيل مفتوح','band',2,'التسجيل مفتوح','حلقات تحفيظ القرآن الكريم للطلاب\nبعد صلاة العصر'),
 say('an-reg2',ANN,'تفاصيل التسجيل','news',0,'سجّل ولدك في حلقته','حلقات تحفيظ القرآن الكريم ومراجعته للطلاب.',{rows:[['date','من الأحد إلى الخميس'],['time','بعد صلاة العصر'],['place','مسجد الطرباق']],cta:'[رابط التسجيل]'}),
 say('an-time',ANN,'تغيير الموعد','news',10,'تغيّر موعد الحلقة','ننتظر الطلاب في الموعد الجديد.',{rows:[['date','[اليوم والتاريخ]'],['time','[الوقت الجديد]']]}),
 say('an-off',ANN,'إجازة','scene',0,'إجازة','تتوقف الحلقات من [التاريخ] إلى [التاريخ]',{v:2}),
 say('an-back',ANN,'عودة الحلقات','scene',0,'نبدأ من جديد','تعود الحلقات يوم [اليوم والتاريخ]\nبعد صلاة العصر',{v:0}),
 say('an-exam',ANN,'اختبار الأجزاء','news',8,'اختبار الأجزاء','يراجع الطالب جزأه مع معلمه قبل موعد الاختبار.',{rows:[['date','[اليوم والتاريخ]'],['time','بعد صلاة العصر']]}),
 say('an-parents',ANN,'لقاء أولياء الأمور','news',3,'لقاء أولياء الأمور','نتحدث عن مستوى أبنائكم في الحفظ، ونستمع إلى ملاحظاتكم.',{rows:[['date','[اليوم والتاريخ]'],['time','[الوقت]'],['place','[المكان]']]}),
 say('an-trip',ANN,'رحلة','news',11,'رحلة الحلقات','نخرج مع الطلاب إلى [المكان]. نحتاج موافقة ولي الأمر.',{rows:[['date','[اليوم والتاريخ]'],['time','[وقت التجمع]']],cta:'آخر موعد للتسجيل [التاريخ]'}),
 say('an-note',ANN,'تنبيه','corner',3,'[اكتب التنبيه هنا]','[اليوم والتاريخ]',{top:'تنبيه'}),
 say('ho-hafiz',OCC,'مبارك الختمة','honor',0,'[اسم الحافظ]','أتم حفظ القرآن الكريم كاملًا',{top:'مبارك الختمة'}),
 say('ho-week',OCC,'طالب الأسبوع','honor',3,'[اسم الطالب]','حلقة [اسم الحلقة]',{top:'طالب الأسبوع'}),
 say('oc-wird',OCC,'تذكير الورد','scene',0,'راجعت\nوردك اليوم؟','صفحة واحدة كل يوم تثبّت حفظك',{v:0}),
 say('oc-ram',OCC,'رمضان','ring',0,'رمضان\nمبارك','بلّغنا الله وإياكم صيامه وقيامه',{font:HF,kind:'say'}),
 say('oc-eid',OCC,'العيد','band',1,'عيدكم مبارك','تقبّل الله منا ومنكم صالح الأعمال')];
const surahName=n=>QURAN[n-1][0];
function ayahText([s,a,b,w0,w1]){const W=[];for(let k=a;k<=b;k++)(k>a)&&W.push('\u0001'+(k-1)),W.push(...QURAN[s-1][1][k-1].split(' '));
 const real=W.filter(w=>w[0]!=='\u0001'),n=real.length,i0=w0==null?0:w0<0?n+w0:w0,i1=w1==null?n-1:w1<0?n+w1:w1;let c=-1,out=[];for(const w of W){if(w[0]==='\u0001'){if(c>=i0&&c<i1&&out.length)out[out.length-1]+='\u00A0\u06DD'+num(w.slice(1));continue}c++;if(c>=i0&&c<=i1)out.push(w)}
 let s_=out.join(' ');return s_.replace(/[\u06D6-\u06DB\u06DC]+$/,'')}
const num=n=>String(n).replace(/\d/g,d=>'٠١٢٣٤٥٦٧٨٩'[d]);
const ayahSrc=([s,a,b])=>`سورة ${surahName(s)}، ${a===b?'الآية '+a:`الآيتان ${a} و${b}`}`.replace(/الآيتان (\d+) و(\d+)/,(m,p,q)=>q-p>1?`الآيات ${p} إلى ${q}`:m);
const wordsOf=([s,a,b])=>{const W=[];for(let k=a;k<=b;k++)W.push(...QURAN[s-1][1][k-1].split(' '));return W};
const make=(q,size='post')=>{const p={size,mk:'match',...JSON.parse(JSON.stringify(q))};if(p.kind==='ayah'){p.main=ayahText(p.q);p.src=ayahSrc(p.q)}return p};

// Altarbaq drawing kit: plain canvas helpers shared by the frames, the videos and the logo animation
const K={deep:'#12392B',sage:'#C3DAC6',sand:'#F6EFE2',gold:'#DDB465',leaf:'#307036',mid:'#1D4938',rim:'#B98B35'};
const TAU=Math.PI*2,cl=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),mix=(a,b,t)=>a+(b-a)*t;
const seg=(t,a,b)=>cl((t-a)/(b-a)),io=t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2,out=t=>1-Math.pow(1-t,4),back=(t,s=1.5)=>1+(s+1)*Math.pow(t-1,3)+s*Math.pow(t-1,2);
const P2={};const p2=d=>P2[d]||(P2[d]=new Path2D(d));
function shape(x,list,cx,cy,size,col,rot=0,a=1){if(size<=0||a<=0)return;x.save();x.globalAlpha*=a;x.translate(cx,cy);x.rotate(rot);x.scale(size/100,size/100);x.translate(-50,-50);x.fillStyle=col;for(const[e,d]of list)x.fill(p2(d),e?'evenodd':'nonzero');x.restore()}
const full=(x,i,cx,cy,s,c,r,a)=>shape(x,GEO.full[i],cx,cy,s,c,r,a),mini=(x,i,cx,cy,s,c,r,a)=>shape(x,GEO.mini[i],cx,cy,s,c,r,a),line=(x,i,cx,cy,s,c,r,a)=>shape(x,i<0?GEO.line12:GEO.line[i],cx,cy,s,c,r,a);
function pattern(x,i,X,Y,W,H,cell,col,a,dx=0,dy=0){x.save();x.beginPath();x.rect(X,Y,W,H);x.clip();for(let r=-1;r<=H/cell+1;r++)for(let c=-1;c<=W/cell+1;c++)line(x,i,X+(c+.5)*cell+dx,Y+(r+.5)*cell+dy,cell,col,0,a);x.restore()}
function arch(x,X,Y,W,H,s=W*.62){s=Math.min(s,H*.8);x.moveTo(X,Y+H);x.lineTo(X,Y+s);x.bezierCurveTo(X,Y+s*.42,X+W*.3,Y+s*.2,X+W/2,Y);x.bezierCurveTo(X+W*.7,Y+s*.2,X+W,Y+s*.42,X+W,Y+s);x.lineTo(X+W,Y+H);x.closePath()}
const mark=(x,cx,cy,w,col)=>{x.save();x.translate(cx,cy);x.scale(w/1137,w/1137);x.translate(-975.5,-846);x.fillStyle=col;x.fill(p2(GEO.logo.leaf),'evenodd');x.fill(p2(GEO.logo.stand),'evenodd');x.restore()};
const logoFull=(x,cx,cy,w,col)=>{x.save();x.translate(cx-w/2,cy-w/2);x.scale(w/2000,w/2000);x.fillStyle=col;for(const k of['ring','leaf','stand','text'])x.fill(p2(GEO.logo[k]),'evenodd');x.restore()};
const logoH=(x,cx,cy,w,col)=>{const s=w/2110;x.save();x.translate(cx-w/2,cy-195*s);x.scale(s,s);x.fillStyle=col;x.save();x.translate(-426,-1143);x.fill(p2(GEO.logo.text),'evenodd');x.restore();x.translate(1190,5);x.scale(.8,.8);x.translate(-407,-616);x.fill(p2(GEO.logo.leaf),'evenodd');x.fill(p2(GEO.logo.stand),'evenodd');x.restore()};
const FF='"IBM Plex Sans Arabic",Tahoma,sans-serif';
function text(x,s,X,Y,size,col,o={}){if(!s)return 0;x.save();x.direction='rtl';x.textAlign=o.al||'center';x.textBaseline='alphabetic';x.fillStyle=col;x.globalAlpha*=o.a??1;let f=size;const set=()=>x.font=`${o.w||700} ${f}px ${o.f||FF}`;set();while(o.max&&x.measureText(s).width>o.max&&f>8){f*=.96;set()}x.fillText(s,X,Y);x.restore();return f}
// crescent drawn by its own tapered profile; h = 0..1 how far it has swept
function crescent(x,h,col,extra){const R=GEO.ring,n=R.length,m=h*n;if(m<2)return null;const P=new Path2D(),I=[];for(let k=0;k<=Math.min(n-1,Math.floor(m));k++){const[a,r0,r1]=R[k],w=h>=1?1:Math.sin(cl((m-k)/70)*Math.PI/2),mid=(r0+r1)/2,q=(r1-r0)/2*w;const s=Math.sin(a),c=-Math.cos(a);P[k?'lineTo':'moveTo'](1000+(mid+q)*s,1000+(mid+q)*c);I.push([1000+(mid-q)*s,1000+(mid-q)*c])}for(const p of I.reverse())P.lineTo(...p);P.closePath();if(col){x.fillStyle=col;x.fill(P)}return P}

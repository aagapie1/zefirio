var e=`
float hash(vec2 p){ uvec2 q = uvec2(ivec2(floor(p)))*uvec2(1597334673u, 3812015801u); return float((q.x^q.y)*1597334673u)/4294967295.; }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ float s=0., a=.5; for(int i=0;i<4;i++){ s+=a*noise(p); p=p*2.03+7.1; a*=.5; } return s; }
// How far the flood has passed this point (0 = not yet, 1 = passed). uv.x goes 0..1 from left to right.
float flooded(vec2 uv, float k, float t){
  float edge = uv.x + (noise(vec2(uv.y*1.9 + 3., t*.25))-.5)*.62 + (noise(vec2(uv.y*17., uv.x*1.5))-.5)*.10 + (noise(vec2(uv.y*120., uv.x*2.5))-.5)*.16 + (noise(vec2(uv.y*330., uv.x*3.))-.5)*.10;
  // The edge wanders between -.49 and 1.49: at k = 0 nothing may show on the left, at k = 1 nothing may be left on the right.
  return smoothstep(-.09, .07, k*2.25 - .62 - edge);
}`,t=`#version 300 es
precision highp float; in vec2 uv; out vec4 o;
uniform float uT, uFlood, uDawn, uAspect;
${e}
void main(){
  vec2 q = vec2(uv.x*uAspect, uv.y);
  float band = fbm(vec2(q.x*.7 - uT*.10, q.y*3.4 + sin(q.x*1.2 + uT*.12)*.35));
  vec3 night = mix(vec3(.016,.043,.036), vec3(.022,.075,.060), band);
  float horizon = exp(-uv.y*mix(7., 2.4, uDawn));
  night += vec3(.10,.46,.35)*horizon*uDawn*(.45+.5*band);
  vec3 day = mix(vec3(.17,.80,.62), vec3(.36,.93,.76), smoothstep(.28,.72,band));
  day = mix(day, vec3(.72,1.,.90), smoothstep(.62,.86,band)*.55);
  float f = flooded(uv, uFlood, uT);
  float rim = f*(1.-f)*4.;
  vec3 c = mix(night, day, f) + vec3(.30,.42,.37)*rim;
  c += (hash(gl_FragCoord.xy)-.5)*.012;
  o = vec4(c,1);
}`,n=`#version 300 es
precision highp float;
in vec2 corner;            // x: 0 tail, 1 head; y: -1..1 side
in vec4 seed; in vec3 A; in vec3 B;
uniform float uT, uClock, uMix, uWindA, uWindB, uRotA, uRotB, uAspect, uStreak, uFlood, uStrength, uPx, uCalm;
uniform vec2 uRes, uCenter, uPointer, uPush; uniform float uScale;
out float vA; out float vF; out float vTone; out vec2 vC;
${e}
vec3 wind(float back){
  float w = uAspect*1.25 + .2;
  float speed = .05 + .13*seed.z;
  float x = (fract(seed.x + uT*speed*.5)*2.-1.)*w - back*speed*2.6;
  float y = (seed.y*2.-1.)*1.25;
  y += .20*sin(x*1.25 + y*2.1 + uClock*.22) + .08*sin(x*3.3 - uClock*.35 + y*5.) + .03*sin(x*8. + seed.w*6.28);
  return vec3(x, y, (seed.w-.5)*.6);
}
vec3 place(vec3 p, float r){
  float c=cos(r), s=sin(r);
  p = vec3(p.x*c + p.z*s, p.y, -p.x*s + p.z*c);
  return vec3(p.xy*uScale/(1.-p.z*.28) + uCenter, p.z);
}
vec3 at(float back){
  vec3 a = uWindA>.5 ? wind(back) : place(A, uRotA - back*.05);
  vec3 b = uWindB>.5 ? wind(back) : place(B, uRotB - back*.05);
  // The gust goes left to right: what stands on the left leaves first.
  float delay = clamp((a.x/uAspect)*.5+.5, 0., 1.)*.42 + seed.w*.22;
  float m = clamp(uMix*1.64 - delay, 0., 1.);
  m = max(0., m - back*.05*step(m, .999)); // no tail once it has arrived
  float e = m*m*(3.-2.*m);
  vec3 p = mix(a, b, e);
  float air = sin(3.14159*m);
  p.x += air*(.22+.5*seed.z);
  p.y += air*(.30*sin(p.x*2.6 + seed.y*6.28 + uClock*.6) + .16*(seed.x-.5));
  vec2 d = p.xy - uPointer;
  float near = exp(-dot(d,d)*7.);
  p.xy += (uPush*(1.-back*.45) + normalize(d+1e-4)*length(uPush)*.5)*near;
  return p;
}
void main(){
  vec3 h = at(0.), k = at(uStreak);
  vec2 hs = h.xy/vec2(uAspect,1.)*uRes*.5, ks = k.xy/vec2(uAspect,1.)*uRes*.5;
  vec2 v = hs-ks; float len = length(v);
  vec2 dir = len>.01 ? v/len : vec2(1,0);
  float L = clamp(len, 1.6*uPx, 150.*uPx);
  float wdt = (.62+.55*seed.z)*uPx;
  vec2 pos = hs - dir*L*(1.-corner.x) + vec2(-dir.y,dir.x)*corner.y*wdt;
  gl_Position = vec4(pos/(uRes*.5), 0, 1);
  vF = flooded(gl_Position.xy*.5+.5, uFlood, uClock);
  vA = (.35+.65*seed.z)*uStrength*mix(1., .55, smoothstep(10.,120.,L/uPx));
  // Keep the air thin where the small text stands (lower left; the whole lower part on tall screens).
  vec2 g = gl_Position.xy;
  float text = (1.-smoothstep(-.45,-.12,g.y))*(uAspect > 1. ? 1.-smoothstep(-.15,.35,g.x) : 1.);
  vA *= 1.-.88*text*uCalm;
  vTone = seed.w; vC = corner;
}`,r=`#version 300 es
precision highp float; in float vA, vF, vTone; in vec2 vC; out vec4 o;
void main(){
  vec3 night = mix(vec3(.24,.88,.69), vec3(.90,1.,.96), step(.72,vTone));
  vec3 day = mix(vec3(.02,.20,.15), vec3(1.), step(.80,vTone));
  float a = vA*mix(.15,1.,vC.x)*(1.-abs(vC.y)*.5);
  o = vec4(mix(night,day,vF)*a, a);
}`,i=Math.random,a=e=>e[Math.floor(i()*e.length)];function o(e,t,n,r){let a=i()*2*(n+r);return a<n?[e+a,t,0]:a<2*n?[e+a-n,t+r,0]:a<2*n+r?[e,t+a-2*n,0]:[e+n,t+a-2*n-r,0]}var s=(e,t,n,r)=>[e+i()*n,t+i()*r,0],c=(e,t,n,r,a=.006)=>{let o=i();return[e+(n-e)*o+(i()-.5)*a,t+(r-t)*o+(i()-.5)*a,0]},l=26,u=9,d=new Set;for(let e=0;e<l;e++)for(let t=0;t<1+e*7%3;t++)d.add(e*u+(e*5+t*4+e%4)%u);function f(){if(i()<.8){let e=i(),t=i();return e+t>1&&(e=1-e,t=1-t),[.42+t*.36,-.02-e*.52-t*.37,.25]}let e=i();return[.53+e*.1+i()*.07,-.36-e*.24,.25]}var p=Array.from({length:16},()=>{let e=i()*2-1,t=i()*6.283,n=Math.sqrt(1-e*e);return[Math.cos(t)*n,e,Math.sin(t)*n]}),m=[[-1,.3],[-.25,.3],[.5,.62],[.5,-.02],[-.25,-.62],[-1,-.62]],h=[[-.5,.45,-.25,.45],[.25,.5,.5,.74],[.25,.4,.5,.14],[.75,-.02,.25,-.44],[-.25,-.47,-.5,-.47]],g={card:function(){if(i()<.12)return a([()=>c(-.82,.56,1,.56),()=>c(1,.56,1,-.56),()=>c(1,-.56,-1,-.56),()=>c(-1,-.56,-1,.36),()=>c(-1,.36,-.82,.56)])();for(;;){let e=i()*2-1,t=i()*1.12-.56;if(e<-.82&&t>.36+(e+1)*1.11)continue;let n=(e+.92)/1.84*l,r=(t+.48)/.96*u,a=Math.floor(n),o=Math.floor(r);if(!(a>=0&&a<l&&o>=0&&o<u&&d.has(a*u+o)&&Math.abs(n-a-.5)<.33&&Math.abs(r-o-.5)<.38))return[e,t,0]}},window:function(){let e=i();if(e<.2)return o(-1,-.7,2,1.4);if(e<.38)return s(-1,.56,2,.14);if(e<.44)return o(-.9,-.55,.45,.95);if(e<.62){let e=Math.floor(i()*6);return s(-.82,.26-e*.14,[.28,.2,.25,.16,.28,.21][e],.04)}if(e<.7)return o(-.32,-.55,1.2,.95);if(e<.8){let e=Math.floor(i()*4);return s(-.22,.24-e*.13,[.7,.55,.62,.35][e],.035)}return f()},globe:function(){let e=.76,t=i(),n=i()*Math.PI*2;if(t<.42){let t=Math.floor(i()*9)/9*Math.PI;return[Math.cos(n)*Math.cos(t)*e,Math.sin(n)*e,Math.cos(n)*Math.sin(t)*e]}if(t<.74){let t=(Math.floor(i()*7)+1)/8*Math.PI,r=Math.sin(t);return[Math.cos(n)*r*e,Math.cos(t)*e,Math.sin(n)*r*e]}let r=Math.floor(i()*15),a=p[r],o=p[r+1],s=i(),c=[a[0]+(o[0]-a[0])*s,a[1]+(o[1]-a[1])*s,a[2]+(o[2]-a[2])*s],l=Math.hypot(...c)||1,u=e*(1+.28*Math.sin(Math.PI*s));return[c[0]/l*u,c[1]/l*u,c[2]/l*u]},blocks:function(){let e=i();if(e<.5){let e=a(m);return o(e[0],e[1],.5,.3)}if(e<.76){let e=a(m);return i()<.4?s(e[0]+.05,e[1]+.18,.09,.07):s(e[0]+.05,e[1]+.07,.34,.04)}let t=a(h);if(e<.92)return c(t[0],t[1],t[2],t[3],.012);let n=Math.atan2(t[3]-t[1],t[2]-t[0])+(i()<.5?2.6:-2.6);return c(t[2],t[3],t[2]+Math.cos(n)*.08,t[3]+Math.sin(n)*.08)},mark:function(){let e=i(),t=(i()-.5)*.17,n=(i()-.5)*.24;if(e<.3)return[-.62+i()*1.24,.52+t,n];if(e<.6)return[-.62+i()*1.24,-.52+t,n];let r=i();return[.62-r*1.24+t*.64,.52-r*1.04-t*.77,n]}},_=document.documentElement,v=e=>document.querySelector(e),y=(e,t=document)=>Array.from(t.querySelectorAll(e)),b=matchMedia(`(prefers-reduced-motion: reduce)`).matches,x=(e,t=0,n=1)=>Math.min(n,Math.max(t,e)),S=(e,t,n)=>{let r=x((e-t)/(n-t));return r*r*(3-2*r)},C=y(`.demo [role="tab"]`),w=y(`.demo .panel`),T=e=>{};function E(e,t=!1){C.forEach((t,n)=>{t.setAttribute(`aria-selected`,String(n===e)),t.tabIndex=n===e?0:-1,w[n].hidden=n!==e,w[n].classList.remove(`play`,`wait`)}),t&&C[e].focus(),w[e].offsetWidth,w[e].classList.add(`play`),T(.7)}if(C.forEach((e,t)=>{e.addEventListener(`click`,()=>E(t)),e.addEventListener(`keydown`,e=>{let n={ArrowRight:t+1,ArrowLeft:t-1,Home:0,End:C.length-1}[e.key];n!==void 0&&(e.preventDefault(),E((n+C.length)%C.length,!0))})}),!b){w[0].classList.add(`wait`);let e=new IntersectionObserver(t=>{t.some(e=>e.isIntersecting)&&(e.disconnect(),w[0].classList.contains(`wait`)&&E(0))},{threshold:.25});e.observe(w[0])}var D=y(`.keel [role="switch"]`),O=v(`.log ul`),k=()=>{let e=new Set(D.filter(e=>e.checked).map(e=>e.value));for(let t of y(`li`,O)){let n=t.dataset.needs.split(` `).every(t=>e.has(t));t.className=n?`ok`:`no`;let r=n?O.dataset.done:O.dataset.refused,i=t.querySelector(`b`);i.textContent!==r&&(i.textContent=r)}};D.forEach(e=>e.addEventListener(`change`,k)),k();var A=v(`#field`),j=function(e){let a=e.getContext(`webgl2`,{antialias:!1,alpha:!1,powerPreference:`high-performance`});if(!a)return null;let o=(e,t)=>{let n=a.createProgram();for(let[r,i]of[[a.VERTEX_SHADER,e],[a.FRAGMENT_SHADER,t]]){let e=a.createShader(r);if(a.shaderSource(e,i),a.compileShader(e),!a.getShaderParameter(e,a.COMPILE_STATUS))throw Error(a.getShaderInfoLog(e)??`shader`);a.attachShader(n,e)}a.linkProgram(n);let r={};return{p:n,u:e=>e in r?r[e]:r[e]=a.getUniformLocation(n,e)}},s,c;try{s=o(`#version 300 es
in vec2 a; out vec2 uv; void main(){ uv=a*.5+.5; gl_Position=vec4(a,0,1); }`,t),c=o(n,r)}catch(e){return console.warn(`wind scene unavailable`,e),null}let l=Math.min(innerWidth,innerHeight)<600,u=l?9e3:24e3,d=e=>{let t=new Float32Array(u*3);for(let n=0;n<u;n++)t.set(e(),n*3);return t},f={};f.wind=new Float32Array(u*3);for(let e of Object.keys(g))f[e]=d(g[e]);let p=(e,t=a.STATIC_DRAW)=>{let n=a.createBuffer();return a.bindBuffer(a.ARRAY_BUFFER,n),a.bufferData(a.ARRAY_BUFFER,e,t),n},m=(e,t,n,r)=>{let i=a.getAttribLocation(e,t);a.enableVertexAttribArray(i),a.vertexAttribPointer(i,n,a.FLOAT,!1,0,0),a.vertexAttribDivisor(i,r)},h=a.createVertexArray();a.bindVertexArray(h),p(new Float32Array([-1,-1,3,-1,-1,3])),m(s.p,`a`,2,0);let _=a.createVertexArray();a.bindVertexArray(_),p(new Float32Array([0,-1,1,-1,0,1,1,1])),m(c.p,`corner`,2,0),p(Float32Array.from({length:u*4},i)),m(c.p,`seed`,4,1);let v=p(f.wind,a.DYNAMIC_DRAW);m(c.p,`A`,3,1);let y=p(f.wind,a.DYNAMIC_DRAW);m(c.p,`B`,3,1);let b=`wind`,x=`wind`,S=(e,t)=>{a.bindBuffer(a.ARRAY_BUFFER,e),a.bufferSubData(a.ARRAY_BUFFER,0,f[t])};a.enable(a.BLEND),a.blendFunc(a.ONE,a.ONE_MINUS_SRC_ALPHA);let C=1,w=1,T=1,E=()=>{C=Math.min(devicePixelRatio||1,l?2:1.5)*(.5+.5*T);let t=Math.round(e.clientWidth*C),n=Math.round(e.clientHeight*C);(e.width!==t||e.height!==n)&&(e.width=t,e.height=n),w=t/Math.max(n,1),a.viewport(0,0,t,n)};E();let D={x:9,y:9,tx:9,ty:9,px:0,py:0},O=0,k=0;return{resize:E,ease(){return T<.35?!1:(T*=.72,E(),!0)},point(t,n){let r=(t/e.clientWidth*2-1)*w,i=1-n/e.clientHeight*2;D.tx<9?(D.px+=(r-D.tx)*.9,D.py+=(i-D.ty)*.9):(D.x=r,D.y=i),D.tx=r,D.ty=i},blow(e){k=Math.min(1,k+e)},draw(t,n,r){k*=Math.exp(-n*2.2),O+=n*(1+k*7);let i=1-Math.exp(-n*9),o=Math.exp(-n*2.6);D.x+=(D.tx-D.x)*i,D.y+=(D.ty-D.y)*i,D.px*=o,D.py*=o;let l=Math.min(1,.7/(Math.hypot(D.px,D.py)||1));a.useProgram(s.p),a.bindVertexArray(h),a.uniform1f(s.u(`uT`),t),a.uniform1f(s.u(`uFlood`),r.flood),a.uniform1f(s.u(`uDawn`),r.dawn),a.uniform1f(s.u(`uAspect`),w),a.drawArrays(a.TRIANGLES,0,3),b!==r.from&&(S(v,r.from),b=r.from),x!==r.to&&(S(y,r.to),x=r.to);let d=e=>e===`globe`?t*.22:Math.sin(t*.35)*.22-.12,f=w>1;a.useProgram(c.p),a.bindVertexArray(_);let p=(e,t)=>a.uniform1f(c.u(e),t);p(`uT`,O),p(`uClock`,t),p(`uMix`,r.mix),p(`uWindA`,+(r.from===`wind`)),p(`uWindB`,+(r.to===`wind`)),p(`uRotA`,d(r.from)),p(`uRotB`,d(r.to)),p(`uAspect`,w),p(`uStreak`,.42+k*1.3),p(`uFlood`,r.flood),p(`uStrength`,Math.min(1.15,r.strength/Math.sqrt(T))),p(`uCalm`,r.calm),p(`uPx`,C),a.uniform2f(c.u(`uRes`),e.width,e.height),a.uniform2f(c.u(`uCenter`),f?w*.46:0,f?.12:.36),p(`uScale`,f?Math.min(.72,w*.44):w*.84),a.uniform2f(c.u(`uPointer`),D.x,D.y),a.uniform2f(c.u(`uPush`),D.px*l,D.py*l),a.drawArraysInstanced(a.TRIANGLE_STRIP,0,4,Math.round(u*T))}}}(A);if(!j)A.remove();else if(b){let e=()=>{j.resize(),j.draw(20,0,{from:`wind`,to:`wind`,mix:0,flood:0,dawn:.5,strength:.8,calm:1})};e(),addEventListener(`resize`,e)}else{_.classList.add(`live`),T=j.blow;let e=v(`#shift`),t=v(`#demo`),n=v(`#keel`),r=v(`#end`),i=y(`.era`,e),a=v(`.distance`),o=y(`.ch`).map(e=>({el:e,x:0,y:0,lean:0,speed:0})),s=[`wind`,`card`,`window`,`globe`,`blocks`,`wind`],c=[1,.72,.5,.26,0],l=innerHeight,u={shift:0,step:1,demo:0,keel:0,keelEnd:0,end:0},d=()=>{j.resize(),l=innerHeight;let i=scrollY,a=e=>e.getBoundingClientRect().top+i;u={shift:a(e),step:(e.offsetHeight-l)/4.95,demo:a(t),keel:a(n),keelEnd:a(n)+n.offsetHeight,end:a(r)};for(let e of o){e.el.style.transform=``;let t=e.el.getBoundingClientRect();e.x=t.left+t.width/2,e.y=t.top+i+t.height/2}};d(),addEventListener(`resize`,d),document.fonts.ready.then(d),new ResizeObserver(d).observe(document.body);let f={x:-1e4,y:-1e4,push:0};addEventListener(`pointermove`,e=>{f.push=x(f.push+(e.clientX-f.x)*(f.x<-9e3?0:.02),-1.6,1.6),f.x=e.clientX,f.y=e.clientY,j.point(e.clientX,e.clientY)},{passive:!0});let p=performance.now(),m=12,h=scrollY,g=-30,b=0,C=e=>{requestAnimationFrame(C);let t=(e-p)/1e3,n=Math.min(.05,t);p=e,t<.25&&++g>0&&(b+=t),g===45&&(b/45>.021&&j.ease(),g=0,b=0),m+=n;let r=scrollY;r!==h&&(_.toggleAttribute(`data-away`,r>u.demo-60&&r>h&&!v(`.top`).contains(document.activeElement)),_.toggleAttribute(`data-bar`,r>u.demo-60&&(r<u.end-60||r>u.end+60)),j.blow(Math.min(.12,Math.abs(r-h)/1800)),h=r);let d=(r-u.shift)/u.step,y=S(d,3.78,4.42);if(r<l){let e=m*.17%1*2.2-.6;for(let t of o){let i=t.x/innerWidth-e,a=Math.hypot(t.x-f.x,t.y-r-f.y)/(innerWidth*.13),o=Math.exp(-i*i*26)*11+Math.exp(-a*a)*f.push*26+r/l*26;t.speed+=((o-t.lean)*70-t.speed*8)*n,t.lean+=t.speed*n,t.el.style.transform=`translateX(${(t.lean*.012).toFixed(4)}em) skewX(${(-t.lean).toFixed(2)}deg)`}}if(f.push*=Math.exp(-n*3),d>-1.2&&d<6.4){i.forEach((e,t)=>{let n=t===4,r=n?S(d,4.28,4.5):S(d,t-.02,t+.18),i=n?0:S(d,t+.68,t+.84);e.style.opacity=(r*(1-i)).toFixed(3),e.style.transform=`translateX(${((r-1)*90+i*120).toFixed(1)}px) skewX(${((1-r)*9-i*12).toFixed(2)}deg)`});let e=x(d,0,4),t=Math.min(3,Math.floor(e)),n=t===3?S(d,3.7,4.45):S(e-t,.72,1.1),r=t>0?S(e-t,-.28,.1):1,o=(c[t-1]??c[0])*(1-r)+c[t]*r;a.style.setProperty(`--d`,(o+(c[t+1]-o)*n).toFixed(4)),a.style.opacity=S(d,-.1,.1).toFixed(3)}let w=r+40,T=w>u.keel&&w<u.keelEnd,E=e=>e?`night`:`day`,D=E(w<u.demo?y<.3:T),O=E(w<u.demo?y<.66:T);if(_.dataset.tone!==D&&(_.dataset.tone=D),_.dataset.toneRight!==O&&(_.dataset.toneRight=O),r>u.keel&&r+l<u.keelEnd||r>u.end+l*1.05)return;let k={from:`wind`,to:`wind`,mix:0,flood:y,dawn:x((d+1)/4),strength:.95,calm:1};if(r>u.keel)k.from=`wind`,k.to=`mark`,k.mix=S((r-u.end)/l,-.75,-.05);else{let e=x(Math.round(d),0,4);k.from=s[e],k.to=s[e+1],k.mix=e===0?S(d,-.55,.12):e===4?S(d,3.7,4.35):S(d,e-.3,e+.2),k.strength=.95-.5*S(r,u.demo-l,u.demo),k.calm=e===0?1:S(d,4.2,4.5)}j.draw(m,n,k)};requestAnimationFrame(C)}
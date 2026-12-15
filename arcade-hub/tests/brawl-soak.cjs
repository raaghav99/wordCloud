// Manual soak test (not part of npm run test:arcade): plays Brawl in real time on an emulated phone through the real joysticks,
// match after match, and prints GPU geometries / shaders / DOM nodes / heap / long frames every 10 s.
// Usage: sh arcade-hub/build-pages.sh /tmp/soak/site && NODE_PATH=$(npm root -g) node arcade-hub/tests/brawl-soak.cjs /tmp/soak 200
// real-time end-to-end Brawl match on an emulated phone, driven through the real touch joysticks; samples resources every 5 s
const {chromium}=require('playwright');const http=require('http'),fs=require('fs'),path=require('path');
const root=process.argv[2]+'/site', SECS=+process.argv[3]||200;const srv=http.createServer((q,s)=>{let p=path.join(root,decodeURIComponent(q.url.split('?')[0]));if(p.endsWith('/'))p+='index.html';try{const d=fs.readFileSync(p);s.writeHead(200,{'content-type':p.endsWith('.js')?'text/javascript':'text/html'});s.end(d)}catch{s.writeHead(404);s.end()}}).listen(8936);
(async()=>{const b=await chromium.launch({args:['--use-gl=swiftshader','--enable-unsafe-swiftshader']});const ctx=await b.newContext({viewport:{width:844,height:390},isMobile:true,hasTouch:true});const pg=await ctx.newPage();const errs=[];pg.on('pageerror',e=>errs.push(e.message));
await pg.addInitScript(()=>{localStorage.setItem('ba-how','1');window.__fr={n:0,max:0,long:0};let l=performance.now();const f=t=>{const d=t-l;l=t;__fr.n++;__fr.max=Math.max(__fr.max,d);if(d>150)__fr.long++;requestAnimationFrame(f)};requestAnimationFrame(f);});
await pg.goto('http://localhost:8936/brawl/');await pg.waitForFunction(()=>window.__ba);await pg.tap('#play');
const cdp=await ctx.newCDPSession(pg);await cdp.send('Performance.enable');
const homes=await pg.evaluate(()=>{const c=id=>{const r=document.getElementById(id).getBoundingClientRect();return[r.left+r.width/2,r.top+r.height/2]};return{l:c('sl'),r:c('sr')}});
let started=false,matches=0;const t0=Date.now();let lastS=0;
while((Date.now()-t0)/1000<SECS){
 const st=await pg.evaluate(()=>{const B=__ba,me=B.G.me;if(me.alive&&me.hp<60)me.hp=100;if(B.G.mode!=='play'||!me.alive)return{mode:B.G.mode,alive:me.alive};let best=null,bd=1e9;for(const u of B.units)if(u!==me&&u.alive){const d=Math.hypot(u.x-me.x,u.z-me.z);if(d<bd){bd=d;best=u}}
  const toC=Math.hypot(me.x,me.z);let mx=0,my=0;if(toC>B.G.zone-4){mx=-me.x/toC;my=-me.z/toC}else if(best){mx=(best.x-me.x)/bd;my=(best.z-me.z)/bd;if(bd<7){mx=-my;my=mx}}
  const ax=best?(best.x-me.x)/bd:0,ay=best?(best.z-me.z)/bd:0;return{mode:B.G.mode,alive:true,mx,my,ax,ay,fire:best&&bd<13,t:B.G.t}});
 if(st.mode!=='play'||!st.alive){ if(st.mode==='end'){ matches++; await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]}); started=false; await pg.tap('#again'); } await pg.waitForTimeout(300); continue; }
 const R=60,pts=[{x:homes.l[0]+st.mx*R*0.9,y:homes.l[1]+st.my*R*0.9,id:1},{x:homes.r[0]+st.ax*R*(st.fire?1.3:0.5),y:homes.r[1]+st.ay*R*(st.fire?1.3:0.5),id:2}];
 if(!started){await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:homes.l[0],y:homes.l[1],id:1},{x:homes.r[0],y:homes.r[1],id:2}]});started=true;}
 await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:pts});
 await pg.waitForTimeout(150);
 const el=(Date.now()-t0)/1000;if(el-lastS>=10){lastS=el;const m=Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(x=>[x.name,x.value]));
  const g=await pg.evaluate(()=>{const B=__ba,i=B.renderer.info;let objs=0;B.scene.traverse(()=>objs++);const fr={...__fr};__fr.n=0;__fr.max=0;__fr.long=0;return{gt:Math.round(B.G.t),zone:+B.G.zone.toFixed(1),alive:B.units.filter(u=>u.alive).length,objs,geo:i.memory.geometries,tex:i.memory.textures,prog:i.programs.length,calls:i.render.calls,bul:B.bullets.length,puffs:B.puffs.length,pops:B.pops.length,frames:fr.n,maxMs:Math.round(fr.max),long:fr.long}});
  console.log(Math.round(el)+'s m'+matches,JSON.stringify(g),'heapMB',(m.JSHeapUsedSize/1e6).toFixed(1),'nodes',m.Nodes,'listeners',m.JSEventListeners,'recalc',m.RecalcStyleCount,'layout',m.LayoutCount);}
}
console.log('errors',JSON.stringify(errs));await b.close();srv.close();})();

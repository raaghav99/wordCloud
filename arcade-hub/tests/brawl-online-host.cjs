// Brawl ONLINE (manual, same setup as brawl-online.cjs): invite link, phone player, two matches in a row, host leaves mid-match -> the other player runs the bots.
const {chromium}=require('playwright');const http=require('http'),fs=require('fs'),path=require('path');
const root=process.argv[2]+'/site';const srv=http.createServer((q,s)=>{let p=path.join(root,decodeURIComponent(q.url.split('?')[0]));if(p.endsWith('/'))p+='index.html';try{const d=fs.readFileSync(p);s.writeHead(200,{'content-type':p.endsWith('.js')?'text/javascript':'text/html'});s.end(d)}catch{s.writeHead(404);s.end()}}).listen(8949);
(async()=>{const b=await chromium.launch({args:['--use-gl=swiftshader','--enable-unsafe-swiftshader']});
const mk=async(name,touch)=>{const ctx=await b.newContext(touch?{viewport:{width:844,height:390},isMobile:true,hasTouch:true}:{viewport:{width:900,height:500}});const pg=await ctx.newPage();const errs=[];pg.on('pageerror',e=>errs.push(e.message));await pg.addInitScript(()=>localStorage.setItem('ba-how','1'));await pg.goto('http://localhost:8949/brawl/?server=127.0.0.1:8790');await pg.waitForFunction(()=>window.__ba);await pg.fill('#name',name);return {pg,errs,ctx};};
const A=await mk('Host'),B=await mk('Phone',true);
await A.pg.click('#onl');await A.pg.click('#ocreate');await A.pg.waitForFunction(()=>__ba.mp&&__ba.mp.id);const code=await A.pg.evaluate(()=>__ba.mp.code);
// Bob joins by invite link
await B.pg.goto('http://localhost:8949/brawl/?server=127.0.0.1:8790&room='+code);await B.pg.waitForFunction(()=>window.__ba);console.log('invite link opens panel',await B.pg.isVisible('#online'),await B.pg.inputValue('#ocodein'));await B.pg.tap('#ojoinb');
await A.pg.waitForFunction(()=>__ba.mp.lobby&&__ba.mp.lobby.players.length===2);
for(let round=1;round<=2;round++){
 await A.pg.selectOption('#obots','4');await A.pg.click('#ostart');await B.pg.waitForFunction(()=>__ba.G.mode==='play');await A.pg.waitForFunction(()=>__ba.G.mode==='play');
 console.log('round',round,'units',await B.pg.evaluate(()=>__ba.units.length),'touch sticks visible',await B.pg.isVisible('#sr'));
 if(round===1){ // end quickly: everyone but Phone dies
   await A.pg.waitForTimeout(3000);
   await A.pg.evaluate(()=>{for(const u of __ba.units)if(u.own&&u.alive)__ba.hurt(u,999,null)});
   await B.pg.waitForFunction(()=>__ba.G.mode==='end',null,{timeout:8000});console.log('phone result',await B.pg.textContent('#endt'));
   await B.pg.waitForFunction(()=>__ba.mp.lobby.phase==='lobby');await A.pg.waitForFunction(()=>__ba.mp.lobby.phase==='lobby');
   await A.pg.click('#again');console.log('host back to room panel',await A.pg.isVisible('#online'),'start btn',await A.pg.isVisible('#ostart'));
 } else {
   await A.pg.waitForTimeout(3500);
   await A.ctx.close();   // host leaves mid-match
   await B.pg.waitForTimeout(2500);
   const r=await B.pg.evaluate(()=>({host:__ba.mp.host===__ba.mp.id,botsOwned:__ba.units.filter(u=>u.bot&&u.alive).every(u=>u.own),hostAlive:__ba.units.find(u=>u.name==='Host').alive,botsAlive:__ba.units.filter(u=>u.bot&&u.alive).length}));
   const p0=await B.pg.evaluate(()=>__ba.units.filter(u=>u.bot&&u.alive).map(u=>u.x.toFixed(1)).join());await B.pg.waitForTimeout(1500);const p1=await B.pg.evaluate(()=>__ba.units.filter(u=>u.bot&&u.alive).map(u=>u.x.toFixed(1)).join());
   console.log('after host left:',JSON.stringify(r),'bots moving',p0!==p1);
 }
}
console.log('errors',A.errs,B.errs);await b.close();srv.close();})();

// Brawl ONLINE (manual, same setup as brawl-online.cjs): bot colours, ping, short drop -> auto-reconnect, page reload -> rebuild the running match, away > 25 s -> knocked out.
const {chromium}=require('playwright');const http=require('http'),fs=require('fs'),path=require('path');
const root=process.argv[2]+'/site';const srv=http.createServer((q,s)=>{let p=path.join(root,decodeURIComponent(q.url.split('?')[0]));if(p.endsWith('/'))p+='index.html';try{const d=fs.readFileSync(p);s.writeHead(200,{'content-type':p.endsWith('.js')?'text/javascript':'text/html'});s.end(d)}catch{s.writeHead(404);s.end()}}).listen(8950);
const U='http://localhost:8950/brawl/?server=127.0.0.1:8790';
(async()=>{const b=await chromium.launch({args:['--use-gl=swiftshader','--enable-unsafe-swiftshader']});
const mk=async(name)=>{const ctx=await b.newContext({viewport:{width:900,height:500}});const pg=await ctx.newPage();const errs=[];pg.on('pageerror',e=>errs.push(e.message));await pg.addInitScript(()=>localStorage.setItem('ba-how','1'));await pg.goto(U);await pg.waitForFunction(()=>window.__ba);await pg.fill('#name',name);return {pg,errs,ctx};};
const A=await mk('Host'),B=await mk('Bob'),C=await mk('Cara');
await A.pg.click('#onl');await A.pg.click('#ocreate');await A.pg.waitForFunction(()=>__ba.mp&&__ba.mp.id);const code=await A.pg.evaluate(()=>__ba.mp.code);
for(const X of [B,C]){await X.pg.click('#onl');await X.pg.fill('#ocodein',code);await X.pg.click('#ojoinb');}
await A.pg.waitForFunction(()=>__ba.mp.lobby&&__ba.mp.lobby.players.length===3);
console.log('colours',await A.pg.evaluate(()=>__ba.mp.lobby.players.map(p=>p.color).join()));
await A.pg.selectOption('#obots','4');await A.pg.click('#ostart');await B.pg.waitForFunction(()=>__ba.G.mode==='play');
console.log('roster colours',await A.pg.evaluate(()=>__ba.units.map(u=>u.name+':'+u.mesh.children[0].material.color.getHexString()).join(' ')));
await A.pg.waitForFunction(()=>__ba.G.t>3,null,{timeout:30000});
// break a crate + kill a bot (host side) so the room has history
await A.pg.evaluate(()=>{const me=__ba.G.me;const c=__ba.crates[0];for(let k=0;k<3;k++){me.cd=0;me.ammo=6;me.x=c.x-3;me.z=c.z;__ba.shoot(me,Math.PI/2);__ba.sim(12);} const bot=__ba.units.find(u=>u.bot);__ba.hurt(bot,999,me);});
await A.pg.waitForTimeout(1500);
console.log('ping shown',await A.pg.textContent('#top'));
// 1) short drop for Bob
await B.pg.evaluate(()=>__ba.mp.ws.close());await B.pg.waitForTimeout(11000);
console.log('Bob after drop: live',await B.pg.evaluate(()=>__ba.mp.live),'mode',await B.pg.evaluate(()=>__ba.G.mode),'alive',await B.pg.evaluate(()=>__ba.G.me.alive),'msg',await B.pg.textContent('#msg'));
const bx0=await A.pg.evaluate(()=>{const id=__ba.units.find(u=>u.name==='Bob').uid;return id});
console.log('before move: Bob own',await B.pg.evaluate(()=>[__ba.G.me.x.toFixed(1),__ba.G.me.own,__ba.mp.ws.readyState,__ba.mp.live,__ba.G.t.toFixed(1)].join()),'host sees',await A.pg.evaluate(id=>__ba.units.find(u=>u.uid===id).x.toFixed(1),bx0));await B.pg.keyboard.down('KeyA');await B.pg.waitForTimeout(1000);await B.pg.keyboard.up('KeyA');await B.pg.waitForTimeout(2000);
const pb=await B.pg.evaluate(()=>__ba.G.me.x.toFixed(1)),sa=await A.pg.evaluate(id=>__ba.units.find(u=>u.uid===id).x.toFixed(1),bx0);console.log('Bob moves after reconnect: own',pb,'host sees',sa);
// 2) Cara reloads the page mid-match and joins again
await C.pg.goto(U+'&room='+code);await C.pg.waitForFunction(()=>window.__ba);await C.pg.click('#ojoinb');await C.pg.waitForFunction(()=>__ba.G.mode==='play',null,{timeout:10000});
const cmp=async pg=>pg.evaluate(()=>({crates:__ba.crates.filter(c=>c.k==='gone').length,alive:__ba.units.filter(u=>u.alive).length,t:Math.round(__ba.G.t)}));
console.log('after reload: Cara',JSON.stringify(await cmp(C.pg)),'Host',JSON.stringify(await cmp(A.pg)));
// 3) Bob goes away for good (no bye): knocked out after 25 s
await B.ctx.setOffline(true).catch(()=>{});await B.pg.evaluate(()=>{__ba.mp.tries=99;__ba.mp.ws.close()});
await A.pg.waitForTimeout(29000);
console.log('Bob alive on host after 29 s away',await A.pg.evaluate(id=>__ba.units.find(u=>u.uid===id).alive,bx0));
console.log('errors',A.errs,B.errs,C.errs);await b.close();srv.close();})();

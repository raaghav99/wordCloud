// Brawl ONLINE end-to-end (manual): two real browsers play one room through a local copy of the room server.
// Run:  (cd brawl && npx wrangler dev -c wrangler.jsonc --port 8790 --ip 127.0.0.1) &
//       sh arcade-hub/build-pages.sh /tmp/bo/site && NODE_PATH=$(npm root -g) node arcade-hub/tests/brawl-online.cjs /tmp/bo
// Checks: same map from the seed, moves/hits/knock-outs seen on both sides, host-run bots, winner screen, back to lobby.
const {chromium}=require('playwright');const http=require('http'),fs=require('fs'),path=require('path');
const root=process.argv[2]+'/site';const srv=http.createServer((q,s)=>{let p=path.join(root,decodeURIComponent(q.url.split('?')[0]));if(p.endsWith('/'))p+='index.html';try{const d=fs.readFileSync(p);s.writeHead(200,{'content-type':p.endsWith('.js')?'text/javascript':'text/html'});s.end(d)}catch{s.writeHead(404);s.end()}}).listen(8948);
(async()=>{const b=await chromium.launch({args:['--use-gl=swiftshader','--enable-unsafe-swiftshader']});
const mk=async(name)=>{const ctx=await b.newContext({viewport:{width:900,height:500}});const pg=await ctx.newPage();const errs=[];pg.on('pageerror',e=>errs.push(e.message));pg.on('console',m=>{if(m.type()==='error')errs.push(m.text())});await pg.addInitScript(()=>localStorage.setItem('ba-how','1'));await pg.goto('http://localhost:8948/brawl/?server=127.0.0.1:8790');await pg.waitForFunction(()=>window.__ba);await pg.fill('#name',name);return {pg,errs};};
const A=await mk('Alice'),B=await mk('Bob');
await A.pg.click('#onl');await A.pg.click('#ocreate');await A.pg.waitForFunction(()=>__ba.mp&&__ba.mp.id);const code=await A.pg.evaluate(()=>__ba.mp.code);console.log('room',code);
await B.pg.click('#onl');await B.pg.fill('#ocodein',code);await B.pg.click('#ojoinb');await B.pg.waitForFunction(()=>__ba.mp&&__ba.mp.lobby&&__ba.mp.lobby.players.length===2);
console.log('A players',await A.pg.textContent('#oplayers'),'| B note',await B.pg.textContent('#onote'),'| B start visible',await B.pg.isVisible('#ostart'));
await A.pg.selectOption('#obots','2');await A.pg.click('#ostart');
await A.pg.waitForFunction(()=>__ba.G.mode==='play');await B.pg.waitForFunction(()=>__ba.G.mode==='play');
const map=pg=>pg.evaluate(()=>__ba.crates.map(c=>c.x.toFixed(2)+','+c.z.toFixed(2)).join(' '));console.log('same map',(await map(A.pg))===(await map(B.pg)),(await A.pg.evaluate(()=>__ba.crates.length)));
await A.pg.waitForTimeout(3500);
// Alice walks right for 1.5 s
await A.pg.keyboard.down('KeyD');await A.pg.waitForTimeout(1500);await A.pg.keyboard.up('KeyD');await A.pg.waitForTimeout(500);
const posA=await A.pg.evaluate(()=>{const u=__ba.G.me;return [u.uid,u.x,u.z]});const seenB=await B.pg.evaluate(id=>{const u=__ba.units.find(x=>x.uid===id);return [u.x,u.z]},posA[0]);
console.log('Alice at',posA.slice(1).map(v=>v.toFixed(2)),'Bob sees',seenB.map(v=>v.toFixed(2)));
const bots=pg=>pg.evaluate(()=>__ba.units.filter(u=>u.bot).map(u=>u.x.toFixed(1)+','+u.z.toFixed(1)).join(' '));console.log('bots A',await bots(A.pg),'| B',await bots(B.pg));
// Bob shoots Alice point blank: teleport Bob next to Alice (own unit) and fire at her
const hp0=await A.pg.evaluate(()=>__ba.G.me.hp);
await B.pg.evaluate(id=>{const me=__ba.G.me,a=__ba.units.find(x=>x.uid===id);me.x=a.x-3;me.z=a.z;me.cd=0;me.ammo=6;__ba.shoot(me,Math.PI/2)},posA[0]);
await A.pg.waitForTimeout(1200);const hp1=await A.pg.evaluate(()=>__ba.G.me.hp);console.log('Alice hp',hp0,'->',hp1.toFixed(0));
const seenHp=await B.pg.evaluate(id=>__ba.units.find(x=>x.uid===id).hp,posA[0]);console.log('Bob sees Alice hp',seenHp);
// Alice dies -> both see it
await A.pg.evaluate(()=>{const me=__ba.G.me;me.hp=5;});await B.pg.evaluate(id=>{const me=__ba.G.me,a=__ba.units.find(x=>x.uid===id);me.x=a.x-3;me.z=a.z;me.cd=0;me.ammo=6;__ba.shoot(me,Math.PI/2)},posA[0]);
await A.pg.waitForTimeout(2500);
console.log('Alice alive (A)',await A.pg.evaluate(()=>__ba.G.me.alive),'(B)',await B.pg.evaluate(id=>__ba.units.find(x=>x.uid===id).alive,posA[0]),'A end screen',await A.pg.isVisible('#end'),'Bob kills',await B.pg.evaluate(()=>__ba.G.me.kills),'cubes A/B',await A.pg.evaluate(()=>__ba.cubes.length),await B.pg.evaluate(()=>__ba.cubes.length));
// Bob kills both bots (host Alice owns them; bob shoots each)
for(let k=0;k<40;k++){await B.pg.evaluate(()=>{const me=__ba.G.me;const t=__ba.units.find(u=>u.bot&&u.alive);if(!t)return;me.x=t.x-2.2;me.z=t.z;me.cd=0;me.ammo=6;me.hp=500;__ba.shoot(me,Math.PI/2)});await B.pg.waitForTimeout(400); if(k%8===0) console.log('k',k, await A.pg.evaluate(()=>__ba.units.filter(u=>u.bot).map(u=>[u.name,u.alive,Math.round(u.hp),u.x.toFixed(1),u.z.toFixed(1),u.own,!!u.dying].join(':')).join(' ')), await B.pg.evaluate(()=>{const t=__ba.units.find(u=>u.bot&&u.alive);return t?[t.x.toFixed(1),t.z.toFixed(1),t.hp].join(':'):'-'}));}
await B.pg.waitForTimeout(2000);
console.log('bots alive A',await A.pg.evaluate(()=>__ba.units.filter(u=>u.bot&&u.alive).length),'B',await B.pg.evaluate(()=>__ba.units.filter(u=>u.bot&&u.alive).length),'B mode',await B.pg.evaluate(()=>__ba.G.mode),'B title',await B.pg.textContent('#endt').catch(()=>''),'lobby phase',await A.pg.evaluate(()=>__ba.mp.lobby.phase));
console.log('errors A',A.errs,'B',B.errs);await b.close();srv.close();})();

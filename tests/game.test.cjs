'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {arena}=require('../arena.cjs');
const g=require('../game.js');
const {install,files}=require('../tools/install.cjs');
const {id}=require('../canvastty.plugin.json');
function temp(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wheel-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  return dir;
}
test('55,000 landings reach the chosen slice with a margin on both sides',()=>{
  let a=0;
  for(let n=2;n<=12;n++)for(let i=0;i<5000;i++){
    const k=i%n, next=g.landing(a,k,n);
    assert.ok(next-a>3*360);
    a=next%360;
    assert.equal(g.underPin(a,n),k);
    const diff=((a+360*k/n+180)%360)-180;
    assert.ok(Math.abs(diff)<.35*360/n);
  }
  assert.equal(g.motion(0),0);
  assert.equal(g.motion(1),1);
  for(let i=0;i<1000;i++)assert.ok(g.motion(i/1000)<=g.motion((i+1)/1000));
});
test('10,000 mixed outcomes remain bounded, including after elimination',()=>{
  let board=g.fresh();
  for(let i=0;i<10000;i++){
    const {id}=g.sectors[g.pick(12)];
    const p=g.plan(board,id);
    board=g.play(board,id,Array.from({length:p.times},()=>!!g.pick(2)));
    assert.ok(board.players.length<=g.capacity);
    assert.ok(board.charges>=0&&board.charges<=2);
    assert.ok(board.text.length>0);
    if(id==='ten'&&!p.blocked)assert.ok(board.players.length>=p.times*10);
  }
});
test('all harmful sectors respect the shield, even with a pending double',()=>{
  for(const id of ['ko','ten','masks','trash','duel','clone','bomb','boss','bugs']){
    const b=g.play(g.play(g.fresh(),'double'),'shield');
    assert.equal(b.charges,2);
    const saved=g.play(g.play(b,'double'),id);
    assert.equal(saved.blocked,true,id);
    assert.deepEqual(saved.players,b.players);
    assert.equal(saved.charges,1);
    assert.equal(saved.boost,false);
  }
});
test('double never starts a spin and doubles exactly the next effect',()=>{
  const b=g.play(g.play(g.fresh(),'double'),'double');
  assert.equal(b.boost,true);
  assert.equal(g.play(b,'bomb',[false,false]).players.length,0);
  assert.equal(g.play(b,'ko').players.length,2);
  assert.equal(g.play(b,'ten').players.length,20);
  assert.equal(g.play(b,'boss').text.split(' • ').length,2);
  assert.equal(g.play(b,'clone').players.length,12);
  assert.equal(g.play(g.play(b,'ko'),'ko').players.length,1);
  assert.equal(new Set(g.dares).size,30);
});
function host(t) {
  const dir=temp(t);
  const calls=[];
  const rows=[
    {id:'work',title:'Workbench',provider:'terminal',owned:false,cwd:path.join(dir,'arena')},
    {id:'bot',title:'Assistant',provider:'codex',owned:true,cwd:path.join(dir,'arena')},
    {id:'elsewhere',title:'Other',provider:'terminal',owned:true,cwd:dir}
  ];
  let count=0;
  const command=async(method,params)=>{
    calls.push({method,...params});
    switch(method){
      case 'sessions.list':assert.equal(typeof params.ownedOnly,'boolean');return {sessions:rows.slice()};
      case 'sessions.create':{
        assert.equal(params.provider,'terminal');
        assert.equal(params.profile,'normal');
        const id='new'+(++count);
        rows.push({owned:true,id,...params});return {sessionId:id};
      }
      case 'sessions.stop':{
        const i=rows.findIndex(x=>x.id===params.sessionId);
        assert.ok(i>=3);rows.splice(i,1);return {stopped:true};
      }
      case 'sessions.send':return {sent:true};
      case 'cards.setBadge':assert.ok(params.sessionId.startsWith('new'));return null;
      default:throw Error(method);
    }
  };
  return {rows,calls,run:arena(dir,command,async dirPassed=>{assert.equal(dirPassed,dir);return 'mock prop';})};
}
test('clones include every original title, no command replay, no partial set at the limit',async t=>{
  const {run,rows,calls}=host(t);
  const old=rows.map(s=>s.title);
  const first=await run('play',{action:'clone'});
  assert.deepEqual(first.players.map(s=>s.title),old);
  assert.equal(first.required.length,3);
  assert.equal((await run('play',{action:'clone'})).players.length,9);
  await assert.rejects(run('play',{action:'clone'}),/Лимит/);
  assert.equal(rows.length,12);
  assert.equal(calls.filter(v=>v.method==='sessions.send').length,0);
});
test('live instant knockout, two bomb casualties, doubled loss, one-hit guard and masks',async t=>{
  const {run,calls}=host(t);
  const play=(action,wins=[])=>run('play',{action,wins});
  assert.equal((await play('ten')).players.length,10);
  assert.equal((await play('ten')).players.length,10);
  assert.equal(new Set((await play('masks')).players.map(p=>p.label)).size,10);
  const pair=(await run('duel')).players.slice(0,2).map(p=>p.key);
  const victory=await run('play',{action:'duel',pair,wins:[true]});
  assert.equal(victory.players.filter(v=>v.label==='MVP').length,1);
  assert.equal((await play('jackpot')).shield,true);
  assert.equal((await play('ko')).blocked,true);
  assert.equal(calls.filter(v=>v.method==='sessions.stop').length,0);
  assert.equal((await play('ko')).players.length,9);
  assert.equal((await play('bomb',[false])).players.length,7);
  assert.equal((await play('double')).boost,true);
  assert.equal((await play('bomb',[false,false])).players.length,3);
  assert.equal(calls.filter(v=>v.method==='sessions.stop').length,7);
  assert.equal(calls.filter(v=>v.method==='sessions.create').length,10);
  assert.equal(calls.filter(v=>v.method==='sessions.send').length,0);
});
test('live shields prevent all host side effects and project consumption',async t=>{
  const {run,calls}=host(t);
  for(const action of ['ko','ten','masks','trash','duel','clone','bomb','boss','bugs']){
    await run('play',{action:'shield'});
    const result=await run('play',{action,projectHost:true});
    assert.equal(result.blocked,true);
    assert.equal(result.shield,false);
  }
  assert.ok(calls.every(c=>c.method==='sessions.list'));
});
test('rejects arbitrary, expired, changed and foreign stop targets',async t=>{
  const {run,calls,rows}=host(t);
  await assert.rejects(run('confirm',{sessionId:'work'}));
  await assert.rejects(run('select',{key:'work'}));
  const result=await run('play',{action:'clone'});
  const key=result.players[0].key;
  const a=await run('select',{key});
  const player=rows.find(p=>p.id===key);
  player.title='renamed';
  await assert.rejects(run('confirm',a));
  const b=await run('select',{key});
  const bTimestamp=Date.parse('2100-01-01');
  t.mock.method(Date,'now',()=>bTimestamp);
  await assert.rejects(run('confirm',b));
  const c=await run('select',{key});
  player.owned=false;
  await assert.rejects(run('confirm',c));
  assert.equal(calls.filter(v=>v.method==='sessions.stop').length,0);
});
test('game launcher is a separate PTY with one fixed command and no external target',async t=>{
  const {run,calls}=host(t);
  await run('terminal',{text:'other',sessionId:'work'});
  const send=calls.find(v=>v.method==='sessions.send');
  assert.deepEqual(send,{method:'sessions.send',sessionId:'new1',text:'node ./terminal.cjs',submit:true});
  assert.equal((await run('status')).players.length,0);
  await assert.rejects(run('terminal'));
  assert.equal((await run('play',{action:'trash',path:'/other'})).text,'mock prop');
  await assert.rejects(run('sessions.send',{sessionId:'work'}));
});
test('prevents two concurrent launches',async t=>{
  const {run}=host(t);
  const first=run('play',{action:'ten'});
  await assert.rejects(run('play',{action:'ten'}));
  assert.equal((await first).players.length,10);
});
test('local installation preserves other extensions and leaves native trust unset',t=>{
  const dir=temp(t),registry=path.join(dir,'plugins.json');
  fs.writeFileSync(registry,'{"existing":{"enabled":true}}');
  install(dir,false);install(dir,false);
  const data=JSON.parse(fs.readFileSync(registry));
  assert.deepEqual(data.existing,{enabled:true});assert.equal(data[id].trustedServices,undefined);
  assert.equal(fs.existsSync(path.join(dir,'settings.json')),false);
  for(const name of files)assert.ok(fs.readFileSync(path.join(dir,'plugins',id,name)).equals(fs.readFileSync(path.join(__dirname,'..',name))));
  fs.appendFileSync(path.join(dir,'plugins',id,'app.js'),'//user');
  assert.throws(()=>install(dir,false));
});
test('the terminal grid request is single-use and returns only a count to the linked PTY',async t=>{
  const net=require('node:net');
  let emit;
  const event=new Promise(ok=>emit=ok);
  const channel=require('../arena.cjs').gridLink(emit);
  const endpoint=await channel.launch();
  const client=net.createConnection(process.platform==='win32'?'\\\\.\\pipe\\'+endpoint:endpoint);
  t.after(()=>client.destroy());
  const reply=new Promise((ok,no)=>{client.once('data',data=>ok(data.toString()));client.on('error',no);});
  client.write('G');
  const round=await event;
  assert.equal(channel.handle('grid.claim',{round:'other'}),false);
  assert.equal(channel.handle('grid.claim',{round}),true);
  assert.equal(channel.handle('grid.claim',{round}),false);
  assert.equal(channel.handle('grid.done',{round,count:16}),true);
  assert.equal(channel.handle('grid.done',{round,count:10}),false);
  assert.equal(await reply,'16\n');
});
test('packaged manifest respects CanvasTTY 2.0 service description limits',()=>{
  const manifest=require('../canvastty.plugin.json');
  assert.ok(manifest.services[0].description.length<=240);
});
test('a knockout on an empty board never resurrects players, with or without a shield',()=>{
  let state=g.fresh();
  for(let n=3;n>=0;n--){
    state=g.play(state,'ko');
    assert.equal(state.players.length,n);
  }
  state=g.play(g.play(state,'shield'),'shield');
  assert.equal(state.shield,true);
  state=g.play(state,'ko');
  assert.equal(state.shield,false);
  assert.deepEqual(state.players,[]);
  assert.deepEqual(g.play(state,'ko').players,[]);
  assert.equal(g.play(state,'clone').players.length,0);
});
test('a doubled trash round consumes one project and one prop; a shield preserves the selection',async t=>{
  const dir=temp(t);
  let armed=true,requests=0,props=0;
  const run=arena(dir,async(method,p)=>{
    if(method==='sessions.list')return {sessions:[]};
    assert.equal(method,'sessions.rouletteProject');
    assert.equal(p.operation,'consume');
    requests++;
    const moved=armed;armed=false;
    return {moved};
  },async()=>{props++;return 'prop';});
  await run('play',{action:'shield'});
  const play=()=>run('play',{action:'trash',projectHost:true});
  assert.equal((await play()).blocked,true);
  assert.equal(requests,0);
  assert.equal(armed,true);
  await run('play',{action:'double'});
  const result=await play();
  assert.equal(requests,2);
  assert.equal(props,1);
  assert.match(result.text,/папка/);
  assert.equal(result.boost,false);
  await play();
  assert.equal(props,2);
});

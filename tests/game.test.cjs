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
test('all twelve outcomes keep at most 10 unique players, including after elimination',()=>{
  let board=g.fresh();
  for(let i=0;i<10000;i++){
    const {id}=g.sectors[g.pick(12)];
    board=g.play(board,id);
    assert.ok(board.players.length<=10);
    assert.equal(new Set(board.players).size,board.players.length);
    assert.ok(board.text.length>0);
    if(id==='ten')assert.equal(board.players.length,10);
  }
});
function host(t) {
  const dir=temp(t);
  const calls=[];
  const rows=[
    {id:'work',provider:'terminal',owned:false,cwd:path.join(dir,'arena')},
    {id:'bot',provider:'codex',owned:true,cwd:path.join(dir,'arena')},
    {id:'elsewhere',provider:'terminal',owned:true,cwd:dir}
  ];
  let count=0;
  const command=async(method,params)=>{
    calls.push({method,...params});
    switch(method){
      case 'sessions.list':assert.deepEqual(params,{ownedOnly:true});return {sessions:rows.slice()};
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
test('only new game terminals are controlled, repeated tens respect capacity',async t=>{
  const {run,calls}=host(t);
  const play=action=>run('play',{action});
  assert.equal((await run('status')).players.length,0);
  assert.equal((await play('clone')).players.length,2);
  assert.equal((await play('ten')).players.length,10);
  assert.equal((await play('ten')).players.length,10);
  assert.equal(new Set((await play('masks')).players.map(p=>p.label)).size,10);
  assert.equal((await play('duel')).players.filter(v=>v.label==='MVP').length,1);
  assert.equal((await play('jackpot')).shield,true);
  const protectedRound=await play('ko');
  assert.equal(protectedRound.shield,false);assert.equal(protectedRound.target,undefined);
  const result=await play('ko');
  assert.ok(result.target.title.startsWith('Хаос · '));
  assert.equal(calls.filter(v=>v.method==='sessions.stop').length,0);
  assert.equal((await run('confirm',result.target)).players.length,9);
  await assert.rejects(run('confirm',result.target));
  assert.equal(calls.filter(v=>v.method==='sessions.create').length,10);
  assert.equal(calls.filter(v=>v.method==='sessions.stop').length,1);
  assert.equal(calls.filter(v=>v.method==='sessions.send').length,0);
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
  const client=net.createConnection(endpoint);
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
  assert.equal(g.play(state,'clone').players.length,2);
});

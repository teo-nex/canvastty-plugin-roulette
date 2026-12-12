'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {config,ledger,donations}=require('../arena.cjs');
const tick=()=>new Promise(r=>setImmediate(r));
test('sum in cents, ignores old IDs, wrong currencies, donation text and excessive backlog',()=>{
  const b=ledger(config({amount:100.5,currency:'RUB'}));
  for(const [id,amount,currency] of [[1,40],[1,40],[2,100,'USD'],[3,60.49],[4,-1]])b.ingest({id,amount,currency:currency||'RUB',message:'test'});
  assert.equal(b.state.pending,0);assert.equal(b.state.progress,10049);
  b.ingest({id:5,currency:'RUB',amount:102});
  assert.equal(b.state.pending,2);assert.equal(b.state.progress,149);
  b.ingest({id:6,currency:'RUB',amount:100000});
  assert.equal(b.state.pending,20);assert.ok(b.state.overflow>0);
  assert.throws(()=>config({amount:0}));assert.throws(()=>config({mode:'goal',goal:'x'}));
});
test('goal event at or above target runs once, handles replay after reconnect and distinct campaigns',()=>{
  const cfg=config({mode:'goal',goal:14}),b=ledger(cfg);
  const event={id:14,started_at:'2026-01-03',raised_amount:100,goal_amount:100,currency:'RUB'};
  b.ingest({...event,id:17});b.ingest({...event,raised_amount:99});
  assert.equal(b.state.pending,0);
  b.ingest(event);b.ingest({...event,raised_amount:104});
  assert.equal(b.state.pending,1);
  const again=ledger(cfg,b.completed());
  again.ingest(event);assert.equal(again.state.pending,0);
  again.ingest({...event,started_at:'2026-01-04'});assert.equal(again.state.pending,1);
});
function mock(){
  const network=[],store=new Map();
  let ws;
  const service=donations(async(method,{key,value})=>{
    if(method==='secrets.get')return 'fake-test-value';
    if(method==='storage.get')return store.get(key);
    if(method==='storage.set'){store.set(key,value);return;}
    throw Error('unhandled '+method);
  },{
    fetch:async(url,opts)=>{
      network.push({url,opts});
      assert.equal(opts.headers.Authorization,'Bearer fake-test-value');
      return {ok:true,status:200,json:async()=>url.endsWith('user/oauth')?
        {data:{id:45,socket_connection_token:'connection'}}:
        {channels:[{channel:JSON.parse(opts.body).channels[0],token:'channel'}]}};
    },
    WebSocket:class {
      messages=[];
      constructor(url){ws=this;this.url=url;}
      close(){this.closed=true;}
      send(msg){this.messages.push(JSON.parse(msg));}
      recv(data){return this.onmessage({data:JSON.stringify(data)});}
    }
  });
  return {service,network,store,get ws(){return ws;}};
}
test('real protocol with mock transport: OAuth token, subscribe, received goal, claim once, stop',async()=>{
  const h=mock(),api=h.service;
  await api('da.token',{mode:'goal',goal:'21'});await tick();
  const ws=h.ws;ws.onopen();assert.equal(ws.messages[0].params.token,'connection');
  const channel='$goals:goal_45';
  await ws.recv({id:1,result:{client:'client-id'}});
  assert.equal(ws.messages[1].params.channel,channel);
  await ws.recv({id:2,result:{}});
  assert.equal((await api('da.status')).phase,'connected');
  const goal={id:21,started_at:'December',raised_amount:'1000',goal_amount:1000,currency:'RUB'};
  const event={result:{channel,data:{data:goal}}};
  await ws.recv(event);await ws.recv(event);
  assert.equal((await api('da.take')).take,true);
  assert.equal((await api('da.take')).take,false);
  assert.ok(!JSON.stringify(await api('da.status')).includes('fake-test-value'));
  await api('da.off');await ws.recv(event);assert.equal(ws.closed,true);
  assert.equal((await api('da.status')).pending,0);
});
test('OAuth public client uses the registered callback, rejects malformed state, drops listener on stop',async()=>{
  const h=mock(),api=h.service;
  try{
    const reply=await api('da.oauth',{mode:'sum',amount:500,client:123});
    const url=new URL(reply.url);
    assert.equal(url.origin,'https://www.donationalerts.com');
    assert.equal(url.searchParams.get('scope'),'oauth-user-show oauth-donation-subscribe');
    const href=url.searchParams.get('redirect_uri');
    assert.equal(href,'http://127.0.0.1:18473/roulette');
    const page=await fetch(href);assert.ok((await page.text()).includes('location.hash'));
    const send=(state)=>fetch(new URL('/finish',href),{method:'POST',
      headers:{'content-type':'application/json',origin:new URL(href).origin},
      body:JSON.stringify({state,token:'fake-test-value'})});
    assert.equal((await send('invalid')).status,400);
    assert.equal(h.network.length,0);
    assert.equal((await send(url.searchParams.get('state'))).status,200);
    await tick();
    const ws=h.ws;ws.onopen();await ws.recv({id:1,result:{client:'client-id'}});
    assert.equal(ws.messages[1].params.channel,'$alerts:donation_45');
    await ws.recv({id:2,result:{}});
    for(const id of [1,1,2])await ws.recv({result:{channel:'$alerts:donation_45',data:{data:{id,amount:250,currency:'RUB'}}}});
    assert.equal((await api('da.status')).pending,1);
  }finally{await api('da.off');}
});
test('goal demo works offline with no outbound requests',async()=>{
  const h=mock(),api=h.service;
  await api('da.demo',{mode:'goal',amount:500});
  assert.equal((await api('da.take')).take,true);
  assert.equal((await api('da.take')).take,false);
  assert.equal(h.network.length,0);
  await api('da.off');
});

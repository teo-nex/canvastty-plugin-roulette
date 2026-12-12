'use strict';
// CanvasTTY v2 service. The UI cannot supply a path, shell input or a provider.
const {randomInt,randomUUID,randomBytes} = require('node:crypto');
const fs=require('node:fs/promises');
const {join}=require('node:path');
const {promisify}=require('node:util');
const execFile=promisify(require('node:child_process').execFile);
function shuffled(items) {
  const values=items.slice();
  for(let i=values.length-1;i>0;i--) {
    const j=randomInt(i+1);
    [values[i],values[j]]=[values[j],values[i]];
  }
  return values;
}
const rules=require('./game.js');
const os=require('node:os');
const song=join(os.homedir(),'.canvas-roulette','jackpot.mp3');
async function music(){
  try{
    const stat=await fs.lstat(song);
    if(!stat.isFile()||stat.size>600000)return '';
    return (await fs.readFile(song)).toString('base64');
  }catch{return '';}
}
async function trashProp(dataDir) {
  const file=await fs.mkdtemp(join(dataDir,'final_final_v7-'));
  await fs.writeFile(join(file,'README.txt'),'Это реквизит «Колеса хаоса». Здесь никогда не было кода проекта.\n',{flag:'wx'});
  const opts={timeout:4500,windowsHide:true};
  if(process.platform==='darwin')await execFile('/usr/bin/trash',[file],opts);
  else if(process.platform==='win32'){
    const ps=join(process.env.SystemRoot||'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe');
    await execFile(ps,['-NoProfile','-NonInteractive','-Command',
      "$ErrorActionPreference='Stop'; Add-Type -AssemblyName Microsoft.VisualBasic; [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteDirectory($env:WHEEL_PROP, 'OnlyErrorDialogs', 'SendToRecycleBin')"],
      {...opts,env:{...process.env,WHEEL_PROP:file}});
  }else await execFile('gio',['trash','--',file],opts);
  return 'В Корзину отправлен муляж final_final_v7.';
}

// A terminal opened from the live card can ask that card for exactly one effect.
// One Unix socket or Windows named pipe per launch. No shell text, paths or session data from the PTY.
function gridLink(emit) {
  let pending;
  async function launch() {
    const dir=process.platform==='win32'?'':await fs.mkdtemp('/tmp/ct-wheel-');
    const endpoint=dir?join(dir,'grid.sock'):'ctwheel-'+randomBytes(16).toString('hex');
    const file=dir?endpoint:'\\\\.\\pipe\\'+endpoint;
    const server=require('node:net').createServer({pauseOnConnect:true});
    const clean=()=>dir&&fs.rmdir(dir).catch(()=>{});
    server.on('close',clean);
    try {
      await new Promise((ok,no)=>{server.once('error',no);server.listen(file,ok);});
    }catch(error){await clean();throw error;}
    const expiry=setTimeout(()=>server.close(),30000);
    expiry.unref();
    server.once('connection',client=>{
      clearTimeout(expiry);server.close();
      client.on('error',()=>client.destroy());
      client.on('close',()=>{
        if(pending?.client===client){clearTimeout(pending.timer);pending=undefined;}
      });
      client.on('data',data=>{
        if(data.length!==1||![71,72,67,75].includes(data[0])||pending){client.write('0\n');return;}
        const round=randomUUID();
        const timer=setTimeout(()=>{if(pending?.round===round){pending=undefined;client.write('0\n');}},18000);
        pending={round,client,timer,claimed:false};
        emit(round,{action:[67,75].includes(data[0])?'clone':'ten',doubled:[72,75].includes(data[0])});
      });
      client.resume();
    });
    return endpoint;
  }
  function handle(method,p){
    if(!pending || pending.round!==p?.round)return false;
    if(method==='grid.claim'&&!pending.claimed){pending.claimed=true;return true;}
    if(method==='grid.done'&&pending.claimed) {
      clearTimeout(pending.timer);
      pending.client.write((Number.isInteger(p.count)&&p.count>0?p.count:0)+'\n');
      pending=undefined;
      return true;
    }
    return false;
  }
  return {launch,handle};
}

function arena(dataDir,call,trash=trashProp,link) {
  const field=join(dataDir,'arena');
  let busy=false, shield=false,charges=0,boost=false;
  const badges=new Map(), tickets=new Map();
  async function list() {
    const {sessions}=await call('sessions.list',{ownedOnly:true});
    const rows=sessions.filter(s=>s.owned===true && s.provider==='terminal' && s.cwd===field);
    for(const id of badges.keys()) if(!rows.some(s=>s.id===id)) badges.delete(id);
    return rows;
  }
  const label=s=>s.title.slice(0,55);
  const number=s=>s.title.match(/· (\d+)$/)?.[1] || s.title.slice(0,6);
  const info=(rows,text='',extra={})=>({
    players:rows.map(s=>({label:badges.get(s.id) || number(s),title:label(s),key:s.id})),shield,charges,boost,text,...extra
  });
  async function create(rows,titles) {
    if(!titles.length)return [];
    await fs.mkdir(field,{recursive:true});
    const created=[];
    for(const title of titles) {
      const {sessionId:id}=await call('sessions.create',{provider:'terminal',profile:'normal',cwd:field,title});
      const row={id,title};rows.push(row);created.push(row);
    }
    return created;
  }
  async function fill(rows,count) {
    const taken=new Set(rows.map(number)),titles=[];
    for(let i=1;rows.length+titles.length<count;i++){
      const n=String(i).padStart(2,'0');
      if(!taken.has(n))titles.push('Хаос · '+n);
    }
    return create(rows,shuffled(titles));
  }
  async function knock(rows,amount,first) {
    const candidates=shuffled(rows);
    if(first)candidates.sort((a,b)=>Number(b.id===first)-Number(a.id===first));
    const removed=[];
    for(const item of candidates.slice(0,amount)){
      const answer=await call('sessions.stop',{sessionId:item.id});
      if(!answer?.stopped)throw Error('CanvasTTY не подтвердил закрытие игрового окна.');
      removed.push(label(item));badges.delete(item.id);rows.splice(rows.indexOf(item),1);
    }
    return removed.length?'Вылетели: '+removed.join(', ')+'.':'Пустая арена. Никто не вылетел!';
  }
  async function tag(s,text,tone='info') {
    await call('cards.setBadge',{sessionId:s.id,badge:{text,tone}});
    badges.set(s.id,text);
  }
  function ticket(s) {
    for(const [key,t] of tickets) if(t.expiry<=Date.now())tickets.delete(key);
    if(tickets.size>=25) tickets.delete(tickets.keys().next().value);
    const key=randomUUID();
    tickets.set(key,{id:s.id,title:s.title,expiry:Date.now()+60000});
    return {ticket:key,title:label(s)};
  }
  async function handle(method,p) {
    if(['project.choose','project.status','project.clear'].includes(method)){
      return call('sessions.rouletteProject',{operation:method.slice(8)});
    }
    if(method==='terminal') {

      const {sessions}=await call('sessions.list',{ownedOnly:true});
      if(sessions.some(s=>s.owned && s.cwd===__dirname && s.provider==='terminal' && s.exitCode==null))
        throw new Error('Игровой терминал уже открыт. В нём можно повторить node ./terminal.cjs');
      const endpoint=p.grid===true && link?await link.launch():'';
      if(endpoint&&!/^\/tmp\/ct-wheel-[a-zA-Z0-9]{6}\/grid\.sock$/.test(endpoint)&&!/^ctwheel-[a-f0-9]{32}$/.test(endpoint))throw Error('Ошибка запуска игровой сетки.');
      const {sessionId}=await call('sessions.create',{provider:'terminal',profile:'normal',cwd:__dirname,title:'Колесо хаоса · Аркада'});
      // Only a service-generated socket path can accompany the fixed command.
      const reply=await call('sessions.send',{sessionId,text:'node ./terminal.cjs'+(endpoint?' --grid '+endpoint:''),submit:true});
      if(!reply.sent) throw new Error('Окно создано. Запусти в нём node ./terminal.cjs');
      return {text:'В новый терминал отправлена команда запуска аркады.'};
    }
    const rows=await list();
    if(method==='status')return info(rows);
    if(method==='duel'){
      if(!shield)await fill(rows,2);
      return info(rows);
    }
    if(method==='select'){
      const player=rows.find(s=>s.id===p.key);
      if(!player)throw new Error('Игрок уже выбыл.');
      return ticket(player);
    }
    if(method==='confirm') {
      const t=tickets.get(p.ticket);
      tickets.delete(p.ticket);
      const s=t && rows.find(v=>v.id===t.id && v.title===t.title);
      if(!s || Date.now()>=t.expiry)throw new Error('Окно изменилось или прошла минута. Закрытие отменено.');
      const result=await call('sessions.stop',{sessionId:s.id});
      if(!result.stopped)throw new Error('Хост не подтвердил закрытие.');
      return info(rows.filter(v=>v.id!==s.id),'«'+label(s)+'» выбывает.');
    }
    if(method!=='play')throw new Error('Нет такого действия.');
    const result=rules.resolve({shield,charges,boost:boost||!!p.doubled},p.action,p.wins);
    const {times,blocked,losses}=result;
    let {text}=result;
    let required=[];
    const extra={blocked,times};
    if(blocked){
      ({shield,charges,boost}=result);
      return info(rows,text,extra);
    }
    if(p.action==='clone'||p.action==='ten'){
      const {sessions}=await call('sessions.list',{ownedOnly:false});
      const cap=p.capacity===rules.capacity?rules.capacity:16;
      const owned=sessions.filter(s=>s.owned).length;
      const total=p.action==='clone'?sessions.length*times:Math.max(0,10*times-rows.length);
      if(owned+total>cap)throw Error('Для всех копий не хватит места. Лимит игровых терминалов — '+cap+'.');
      if(p.action==='clone'){
        if(!total){
          ({shield,charges,boost}=result);
          return info(rows,'Нет открытых терминалов для копирования.',extra);
        }
        const titles=sessions.map(s=>String(s.title||'Терминал').slice(0,80));
        const copies=await create(rows,Array.from({length:times},()=>titles).flat());
        required=copies.map(s=>s.id);
        text='Одноимённых копий: '+copies.length+'.';
      }else{
        await fill(rows,10*times);
        for(const [i,s] of shuffled(rows).entries())await tag(s,String(i+1).padStart(2,'0'));
        required=rows.map(s=>s.id);
        text='Игровых окон: '+rows.length+'.';
      }
      extra.required=required;
    }
    ({shield,charges,boost}=result);
    if(p.action==='duel'){
      const opponents=rows.filter(s=>p.pair?.includes(s.id));
      for(const row of opponents) {
        const winner=(p.pair[0]===row.id)===p.wins.at(-1);
        await tag(row,winner?'MVP':'Ой!',winner?'warn':'error');
      }
    }
    if(losses)text+=await knock(rows,losses,p.action==='duel'?p.pair?.[0]:null);
    switch(p.action){
      case 'trash': {
        const notes=[];
        for(let i=0;i<times;i++){
          const outcome=p.projectHost?await call('sessions.rouletteProject',{operation:'consume'}):null;
          notes.push(outcome?.moved?'Выбранная папка отправлена в Корзину.':await trash(dataDir));
        }
        text=notes.join(' ');break;
      }
      case 'masks': {
        if(!rows.length)await fill(rows,2);
        for(let n=0;n<times;n++){
          const order=shuffled(rules.names);
          for(const [i,s] of rows.entries())await tag(s,rules.nickname(i,order));
        }
        text='Окна получили новые прозвища.';break;
      }
      case 'jackpot':
        if(!rows.length)await fill(rows,2);
        for(const s of rows)await tag(s,'♛ '+number(s).slice(0,4),'warn');
        break;
    }
    return info(rows,text,extra);
  }
  return async(method,p={})=>{
    if(method==='music')return music();
    if(busy)throw new Error('Дождись завершения раунда.');
    busy=true;
    try{return await handle(method,p);} finally{busy=false;}
  };
}
// DonationAlerts uses Centrifugo v2. Never forward a donor's text or the token to the game.
const DA_ORIGIN='https://www.donationalerts.com';
const CALLBACK='http://127.0.0.1:18473/roulette';
const scopeFor=m=>'oauth-user-show '+(m==='goal'?'oauth-goal-subscribe':'oauth-donation-subscribe');
function config(p) {
  const mode=p.mode==='goal'?'goal':'sum', goal=String(p.goal||'').trim();
  const amount=Math.round(Number(p.amount)*100);
  if(mode==='goal' && goal && !/^\d{1,20}$/.test(goal))throw Error('Проверь ID цели.');
  if(mode==='sum' && (!Number.isSafeInteger(amount)||amount<100||amount>1e11))throw Error('Укажи цель от 1 до 1 000 000 000.');
  return {mode,goal:mode==='goal'?goal:'',currency:['USD','EUR','KZT','UAH','BYN','RUB'].includes(p.currency)?p.currency:'RUB',amount:mode==='sum'?amount:0};
}
function ledger(settings,completed=[]) {
  const seen=new Set(), reached=new Set(completed);
  const state={progress:0,total:settings.amount,currency:settings.currency,pending:0,overflow:0};
  const add=n=>{
    const room=20-state.pending;
    state.pending+=Math.min(room,n);state.overflow+=Math.max(n-room,0);
  };
  function ingest(d) {
    if(!d || !/^\d{1,20}$/.test(String(d.id)))return false;
    const cents=x=>Math.round(Number(x)*100);
    if(settings.mode==='goal'){
      if(settings.goal && String(d.id)!==settings.goal)return false;
      const progress=cents(d.raised_amount),total=cents(d.goal_amount);
      if(!Number.isSafeInteger(progress)||progress<0||!Number.isSafeInteger(total)||total<=0)return false;
      state.progress=progress;state.total=total;
      if(/^[A-Z]{3}$/.test(d.currency))state.currency=d.currency;
      const key=String(d.id)+'/'+String(d.started_at||'').slice(0,20)+'/'+total;
      if(progress<total || reached.has(key))return false;
      reached.add(key);add(1);
      return true;
    }
    const value=cents(d.amount),key=String(d.id);
    if(d.currency!==settings.currency || !Number.isSafeInteger(value)||value<1||value>1e12||seen.has(key))return false;
    seen.add(key);
    if(seen.size>5000)seen.delete(seen.values().next().value);
    const sum=state.progress+value;
    state.progress=sum%settings.amount;
    add(Math.floor(sum/settings.amount));
    return true;
  }
  return {state,ingest,completed:()=>Array.from(reached).slice(-100)};
}
function donations(call,net={fetch:globalThis.fetch,WebSocket:globalThis.WebSocket}) {
  let phase='off',message='',source='',socket,timer,deadline,listener,authTimeout,rev=0,attempt=0;
  let cfg=config({amount:1000}),book=ledger(cfg),token='',account='';
  const snapshot=()=>({phase,message,source,mode:cfg.mode,goal:cfg.goal,...book.state});
  function stopListener(){
    clearTimeout(authTimeout);if(listener){listener.close();listener=undefined;}
  }
  function stop() {
    rev++;stopListener();clearTimeout(timer);clearTimeout(deadline);
    if(socket){socket.onclose=socket.onerror=null;socket.close();socket=null;}
    phase='off';message='';token='';source='';account='';attempt=0;book=ledger(cfg);
  }
  function fail(text){stop();phase='error';message=text;}
  async function connect(revision) {
    if(revision!==rev)return;
    const current=++rev;
    const api=async(path,body)=>{
      const r=await net.fetch(DA_ORIGIN+'/api/v1/'+path,{
        method:body?'POST':'GET',redirect:'error',signal:AbortSignal.timeout(9000),
        headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
        ...(body?{body:JSON.stringify(body)}:{})
      });
      if(r.status===401 || r.status===403)throw Error('auth');
      if(!r.ok)throw Error('http');
      return r.json();
    };
    function reconnect(error) {
      if(current!==rev)return;
      if(error?.message==='auth'){fail('Вход отклонён. Проверь токен и права для выбранного режима.');return;}
      const next=++rev;
      clearTimeout(deadline);
      if(socket){socket.onclose=socket.onerror=null;socket.close();socket=null;}
      phase='retry';message='Связь прервана. Повторяем подключение…';
      timer=setTimeout(()=>connect(next),Math.min(60000,2000*2**Math.min(5,attempt++)));
    }
    phase='connecting';message='Соединяемся…';
    try{
      const data=(await api('user/oauth')).data;
      if(current!==rev)return;
      if(!data?.socket_connection_token || !/^\d+$/.test(String(data.id)))throw Error('auth');
      const channel=(cfg.mode==='goal'?'$goals:goal_':'$alerts:donation_')+data.id;
      if(!account){
        const key='da-goals-'+data.id;
        const old=cfg.mode==='goal'?await call('storage.get',{key}):null;
        if(current!==rev)return;
        book=ledger(cfg,Array.isArray(old)?old:[]);account=key;
      }
      const ws=socket=new net.WebSocket('wss://centrifugo.donationalerts.com/connection/websocket');
      const send=x=>ws.send(JSON.stringify(x));
      deadline=setTimeout(reconnect,16000);
      ws.onopen=()=>{if(current===rev)send({id:1,params:{token:data.socket_connection_token}});};
      ws.onclose=ws.onerror=()=>reconnect();
      ws.onmessage=async e=>{
        try{
          for(const line of String(e.data).split('\n').filter(Boolean)){
            if(current!==rev)return;
            const msg=JSON.parse(line);
            if(!Object.keys(msg).length){send({});continue;}
            if(msg.error)throw Error([103,109].includes(msg.error.code)?'auth':'socket');
            const r=msg.result;
            if(msg.id===1 && r?.client){
              const reply=await api('centrifuge/subscribe',{client:r.client,channels:[channel]});
              if(current!==rev)return;
              const ticket=reply.channels?.find(c=>c.channel===channel)?.token;
              if(!ticket)throw Error('auth');
              send({id:2,method:1,params:{channel,token:ticket}});
            } else if(msg.id===2 || (r?.type===1 && r.channel===channel)){
              clearTimeout(deadline);phase='connected';message='Подключено';attempt=0;
            } else {
              const ch=r?.channel||msg.push?.channel;
              if(ch!==channel || phase!=='connected')continue;
              let item=r?.data?.data??msg.push?.pub?.data??r?.data;
              if(typeof item==='string')item=JSON.parse(item);
              if(book.ingest(item) && cfg.mode==='goal'){
                await call('storage.set',{key:account,value:book.completed()});
              }
            }
          }
        }catch(error){reconnect(error);}
      };
    }catch(error){reconnect(error);}
  }
  // The fragment never enters HTTP logs. Accept one response bound to this local sign-in.
  async function oauth(client) {
    if(!/^\d{1,12}$/.test(client))throw Error('Укажи Client ID из кабинета DonationAlerts.');
    const state=randomUUID(),mine=rev;
    const js="const p=new URLSearchParams(location.hash.slice(1));history.replaceState(null,'','/roulette');fetch('/finish',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({state:p.get('state'),token:p.get('access_token')})}).then(r=>document.body.textContent=r.ok?'Готово. Вернись в Колесо хаоса.':'Вход не завершён. Повтори из колеса.');";
    const nonce=randomUUID();
    const server=listener=require('node:http').createServer(async(req,res)=>{
      res.setHeader('Cache-Control','no-store');res.setHeader('Referrer-Policy','no-referrer');
      res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'nonce-"+nonce+"'; connect-src 'self'; frame-ancestors 'none'");
      const reject=()=>{res.writeHead(400);res.end();};
      if(req.headers.host!=='127.0.0.1:18473'||mine!==rev)return reject();
      if(req.method==='GET' && req.url==='/roulette'){
        res.setHeader('Content-Type','text/html; charset=utf-8');
        return res.end('<!doctype html><meta charset="utf-8"><title>Колесо хаоса</title><body>Подключаем DonationAlerts…<script nonce="'+nonce+'">'+js+'</script></body>');
      }
      if(req.method!=='POST'||req.url!=='/finish'||req.headers.origin!=='http://127.0.0.1:18473'||req.headers['content-type']!=='application/json')return reject();
      try{
        let body='';
        for await(const chunk of req){body+=chunk;if(body.length>16000)return reject();}
        const p=JSON.parse(body);
        if(mine!==rev||p.state!==state||!validToken(p.token))return reject();
        token=p.token;res.end('OK');stopListener();void connect(mine);
      }catch{reject();}
    });
    try{await new Promise((ok,no)=>{server.once('error',no);server.listen(18473,'127.0.0.1',ok);});}
    catch{stop();throw Error('Локальный порт 18473 занят. Войди по токену или повтори позже.');}
    if(mine!==rev){server.close();throw Error('Вход отменён.');}
    phase='auth';message='Ждём разрешение в браузере…';
    authTimeout=setTimeout(()=>{if(mine===rev)fail('Время входа истекло. Попробуй снова.');},180000);
    const query=new URLSearchParams({client_id:client,redirect_uri:CALLBACK,response_type:'token',scope:scopeFor(cfg.mode),state});
    return {...snapshot(),url:DA_ORIGIN+'/oauth/authorize?'+query};
  }
  const validToken=value=>typeof value==='string' && value.length>=12 && value.length<=12000 && !/\s/.test(value);
  return async(method,p={})=>{
    if(method==='da.status')return snapshot();
    if(method==='da.take'){
      const take=book.state.pending>0;
      if(take)book.state.pending--;
      return {...snapshot(),take};
    }
    if(method==='da.endDemo'){if(source==='demo'&&!book.state.pending)stop();return snapshot();}
    if(method==='da.off'){stop();return snapshot();}
    if(method==='da.demo'){
      if(phase!=='off' && source!=='demo' && phase!=='error')throw Error('Отключи эфир перед проверкой.');
      if(source!=='demo'){stop();cfg=config(p);book=ledger(cfg);phase='connected';source='demo';message='Проверка';}
      const id=cfg.goal||String(randomInt(100000000));
      book.ingest({id,amount:p.amount,currency:cfg.currency,goal_amount:p.amount,raised_amount:p.amount,started_at:Date.now()});
      return snapshot();
    }
    if(method!=='da.oauth' && method!=='da.token')throw Error('Нет такого действия.');
    const next=config(p);
    stop();cfg=next;book=ledger(cfg);source='da';
    if(method==='da.oauth')return oauth(String(p.client||''));
    const mine=rev;
    const saved=await call('secrets.get',{key:'donationalerts'});
    if(mine!==rev)return snapshot();
    if(!validToken(saved)){stop();throw Error('Введи OAuth-токен DonationAlerts.');}
    token=saved;void connect(rev);
    return snapshot();
  };
}

module.exports={arena,gridLink,donations,config,ledger};
if(require.main===module) {
  const pending=new Map();
  let next=0,handle;
  const send=data=>process.stdout.write(JSON.stringify({jsonrpc:'2.0',...data})+'\n');
  function call(method,params) {
    const id=++next;
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>{pending.delete(id);reject(new Error('CanvasTTY не ответил вовремя. Проверь окна.'));},6000);
      pending.set(id,{resolve,reject,timer});
      send({id,method,params});
    });
  }
  require('node:readline').createInterface({input:process.stdin}).on('line',async line=>{
    let msg;
    try{msg=JSON.parse(line);}catch{return;}
    const {method,id,params}=msg;
    if(method==='canvastty.initialize'){
      const link=gridLink((round,info)=>send({method:'event',params:{event:'grid',data:{round,...info}}}));
      const game=arena(params.dataDir,call,trashProp,link),da=donations(call);
      handle=(method,p)=>method.startsWith('grid.')?link.handle(method,p):method.startsWith('da.')?da(method,p):game(method,p);return;}
    if(method==='canvastty.shutdown')process.exit(0);
    if(method && id!==undefined){
      try{send({id,result:await handle(method,params)});}
      catch(e){send({id,error:{code:-32000,message:e.message}});}
    } else if(!method && pending.has(id)){
      const request=pending.get(id);pending.delete(id);clearTimeout(request.timer);
      if(msg.error)request.reject(new Error(msg.error.message));else request.resolve(msg.result);
    }
  }).on('close',()=>process.exit(0));
}

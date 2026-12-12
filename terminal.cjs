#!/usr/bin/env node
'use strict';
// Standalone terminal arcade. Optional DonationAlerts connection lasts until disconnect or exit.
const g=require('./game.js');
const {stdin:input,stdout:output}=process;
const esc='\x1b[', clear=esc+'0m', bold=esc+'1m', dim=esc+'2m';
function color(hex,bg=false) {
  return esc+(bg?48:38)+';2;'+hex.slice(1).match(/../g).map(x=>parseInt(x,16)).join(';')+'m';
}
const ink='#191921', cream='#fff0d4', gold='#ffbe42';
const arcade=g.sectors;
const palette=arcade.map(s=>s.color);
const pos=(x,y)=>esc+y+';'+x+'H';
function render(width,height,angle,board,round,winner,busy,ui={}) {
  if(width<32 || height<12)return pos(1,1)+'Нужно окно хотя бы 32 × 12.'+esc+'K';
  const wide=width>=64;
  const legend=wide?height>=20:height>=21;
  const r=Math.min(32,Math.floor(((wide?width-30:width-4)-1)/2),height-(wide||!legend?8:14));
  const size=2*r+1;
  const left=1+Math.floor((width-size-(wide?27:0))/2);
  const mid=left+r;
  const center=(y,s,tint=cream)=>pos(Math.max(1,1+Math.floor((width-s.length)/2)),y)+esc+'2K'+bold+color(tint)+s+clear;
  let str=center(1,'⚡ КОЛЕСО ХАОСА  /  '+String(round+1).padStart(2,'0'),gold)+pos(mid,2)+color('#ff6347')+'▼'+clear;
  function pixel(x,y) {
    const d=Math.hypot(x,y);
    if(d>r+.5)return '';
    if(d>r-.8)return cream;
    if(d<r*.23)return ink;
    const a=Math.atan2(x,-y)*180/Math.PI-angle;
    if(Math.abs(Math.cos(a*arcade.length/2*Math.PI/180))*d<1.6)return ink;
    return palette[g.underPin(-a,arcade.length)];
  }
  for(let row=0;row<=r;row++) {
    str+=pos(left,3+row);
    let last='';
    for(let x=-r;x<=r;x++){
      const high=pixel(x,row*2-r),low=pixel(x,row*2-r+1);
      const style=(high?color(high):esc+'39m')+(low?color(low,true):esc+'49m');
      if(last!==style){str+=style;last=style;}
      str+=high?'▀':' ';
    }
    str+=clear;
  }
  const picked=g.underPin(angle,arcade.length);
  for(const [i,s] of arcade.entries()) {
    const t=(angle+i*360/arcade.length)*Math.PI/180;
    if(r>=8)str+=pos(mid+Math.round(.7*r*Math.sin(t)),3+Math.floor((r-.7*r*Math.cos(t))/2))+bold+color(ink)+color(s.color,true)+(i+1)+clear;
    if(legend){
      const x=wide?left+size+4:1+Math.floor(i/6)*Math.floor(width/2);
      const y=wide?3+Math.floor((r-11)/2)+i:4+r+i%6;
      str+=pos(Math.max(1,x),y)+color(s.color)+(i===picked?bold+'› ':dim+'  ')+(i+1)+' '+s.name+clear;
    }
  }
  str+=pos(mid,3+Math.floor(r/2))+bold+color(cream)+color(ink,true)+'ϟ'+clear;
  const title=ui.title||(busy?'КРУТИМ…':winner?winner.name.toUpperCase():'ИСПЫТАЙ УДАЧУ!');
  const line=ui.text||board.text||'Аркада • все окна виртуальные';
  str+=center(height-4,title,winner?.color||gold);
  str+=center(height-3,line.length>=width?line.slice(0,width-2)+'…':line);
  str+=center(height-2,('Окна '+board.players.length+'  '+(board.boost?'×2 ':'')+(board.shield?'◆ Щит '+board.charges+'  ':'')+board.players.join(' ')).slice(0,width-1),'#79dfbd');
  str+=center(height-1,(ui.note||'').slice(0,width-1),gold);
  str+=center(height,(ui.help||(width<58?'Пробел  D донаты  R сброс  Q':'Пробел — крутить   D — донаты   R — сброс   Q — выход')).slice(0,width-1));
  return str;
}
module.exports={render};
if(require.main===module) {
  if(!output.isTTY || !input.isTTY) {
    console.error('Открой игру в интерактивном терминале.');
    process.exitCode=1;
  } else {
    let board=g.fresh(), angle=0, round=0, winner, timer, task, player;
    let dare, form, stream, source='', notice='', checking=false;
    let grid,waiting=false;
    const linkPath=process.argv[2]==='--grid'?process.argv[3]:'';
    const pipe=/^ctwheel-[a-f0-9]{32}$/.test(linkPath) && process.platform==='win32';
    if(pipe||/^\/tmp\/ct-wheel-[a-zA-Z0-9]{6}\/grid\.sock$/.test(linkPath)){
      grid=require('node:net').createConnection(pipe?'\\\\.\\pipe\\'+linkPath:linkPath);
      grid.setEncoding('utf8');
      grid.on('connect',()=>{notice='Клоны и спавн перемешают ВСЕ терминалы холста';draw();});
      grid.on('data',line=>{
        if(!waiting)return;
        waiting=false;
        const count=Number(line.trim());
        board.text=count>0?'Перемешаны все терминалы · '+count:'Сетка не применена. Открой карточку → Терминалы.';
        draw();
      });
      grid.on('error',()=>grid?.destroy());
      grid.on('close',()=>{
        grid=null;notice='Нет связи с карточкой. Виртуальная аркада.';
        if(waiting){waiting=false;}
        draw();
      });
    }
    const {donations}=require('./arena.cjs');
    const store=new Map();
    const da=donations(async(cmd,{key,value})=>{
      if(cmd==='storage.get')return store.get(key);
      if(cmd==='storage.set'){store.set(key,value);return;}
      throw Error('Терминал поддерживает только вход по Client ID.');
    });
    const textOf=s=>s.phase==='connected'?'DA · '+(s.total?s.progress/100+' / '+s.total/100+' '+s.currency:'Ждём цель')+'  +'+s.pending:s.message;
    const remaining=t=>Math.max(0,Math.ceil((t-performance.now())/1000));
    function draw(){
      const ui={note:notice || (stream?textOf(stream):'')};
      if(dare && remaining(dare.end))ui.note=remaining(dare.end)+' c · '+dare.text.replace('90 секунд ','');
      if(timer&&source)ui.title=source+' · КРУТИМ…';

      if(task){
        ui.title=(task.duel?'ДУЭЛЬ':task.bomb?'БОМБА':'БАГИ')+' · '+remaining(task.end)+' с';
        ui.text=task.duel?'Нажимай пробел! '+task.taps+' / 7  ·  '+task.pair.join(' vs '):task.bomb?'Код '+task.code+' → '+task.typed.padEnd(6,'_'):'Багов '+task.code.length+' · нажми '+task.code[0]+'!';
        ui.help=(task.duel?'Пробел':'Цифры')+'  X сдаться  R сброс  Q';
      }
      if(form){
        ui.title='DonationAlerts';
        ui.text=form.step===0?'Client ID → '+form.value:form.step===1?'ID цели → '+(form.value||'любая'):'Открываем браузер…';
        ui.help='Enter — далее   Esc — отмена';
        ui.note=form.error||'Redirect URI http://127.0.0.1:18473/roulette';
      }
      output.write(render(output.columns,output.rows,angle,board,round,winner,!!timer,ui));
    }
    const blocked=()=>waiting||timer||task||form;
    function music(){
      const path=require('node:path').join(require('node:os').homedir(),'.canvas-roulette','jackpot.mp3');
      if(!require('node:fs').existsSync(path))return;
      player?.kill();
      const mac=process.platform==='darwin';
      player=require('node:child_process').spawn(mac?'/usr/bin/afplay':'ffplay',mac?['-t','14',path]:['-nodisp','-autoexit','-loglevel','quiet','-t','14',path],{stdio:'ignore',windowsHide:true});
      player.on('error',()=>{notice='Нужен ffplay для музыки.';});
    }
    function challenge(id,wins=[],pair=[]){
      const duel=id==='duel',bomb=id==='bomb';
      task={id,duel,bomb,pair,taps:0,wins,code:Array.from({length:6},()=>g.pick(10)).join(''),typed:'',end:performance.now()+(duel?5000:bomb?10000:12000)};
    }
    function finish(ok){
      if(!task)return;
      const {id,wins,pair,end}=task;
      wins.push(!!ok&&performance.now()<end);
      task=null;
      if(wins.length<g.plan(board,id).times)challenge(id,wins,pair);
      else board=g.play(board,id,wins,pair);
      draw();
    }
    function outcome(id){
      const rule=g.plan(board,id);
      if(g.challenges.includes(id)&&!rule.blocked){
        if(id==='duel' && board.players.length<2)board.players.push(...(board.players.length?['Соперник']:['Игрок','Бот']));
        challenge(id,[],g.shuffle(board.players).slice(0,2));return;
      }
      board=g.play(board,id);
      if(rule.blocked)return;
      if((id==='ten'||id==='clone')&&grid){
        waiting=true;board.text='Собираем все терминалы в сетку…';
        grid.write(id==='ten'?(rule.times===2?'H':'G'):(rule.times===2?'K':'C'));return;
      }
      if(id==='jackpot')music();
      if(id==='boss')dare={end:performance.now()+90000,text:board.text};
    }
    function spin(reason='') {
      if(blocked())return;
      notice='';source=reason;
      const start=performance.now(),from=angle,to=g.landing(angle,g.pick(arcade.length),arcade.length);
      timer=setInterval(()=>{
        const t=Math.min(1,(performance.now()-start)/3200);
        angle=from+(to-from)*g.motion(t);
        if(t===1) {
          clearInterval(timer);timer=null;angle%=360;
          winner=arcade[g.underPin(angle,arcade.length)];round++;
          outcome(winner.id);
        }
        draw();
      },40);
    }
    async function signIn(){
      const current=form;
      current.step=2;draw();
      try{
        const reply=await da('da.oauth',{mode:'goal',client:current.client,goal:current.value});
        if(current!==form)return;
        stream=reply;
        const opener=process.platform==='darwin'?'/usr/bin/open':process.platform==='win32'?'rundll32.exe':'xdg-open';
        require('node:child_process').execFile(opener,process.platform==='win32'?['url.dll,FileProtocolHandler',reply.url]:[reply.url],error=>{
          if(error && stream && stream.phase==='auth'){void da('da.off');stream=null;notice='Браузер не открылся.';draw();}
        });
        form=null;
      }catch(e){if(current===form) {form=null;notice=e.message;}}
      draw();
    }
    setInterval(async()=>{
      if(task && !remaining(task.end))finish(false);
      if(dare&&!remaining(dare.end)){dare=null;draw();}
      if(!timer&&(task||dare))draw();
      if(!stream||checking)return;
      checking=true;
      try{
        const status=await da('da.status');
        if(!stream)return;
        if(status.phase==='error'||status.phase==='off'){stream=null;notice=status.message;draw();return;}
        stream=status;
        if(stream.pending&&!blocked()&&(await da('da.take')).take)spin('Донат');
        if(!timer)draw();
      }finally{checking=false;}
    },400);
    const exit=()=>process.exit(0);
    process.once('exit',()=>{player?.kill();input.setRawMode(false);output.write(clear+esc+'?25h'+esc+'?1049l');});
    for(const sig of ['SIGINT','SIGTERM','SIGHUP'])process.once(sig,exit);
    input.setRawMode(true);input.setEncoding('utf8');
    input.on('data',key=>{
      const enter=['\r','\n'].includes(key);
      if(['q','Q','й','Й','\x03','\x04'].includes(key))exit();
      if(form){
        if(key==='\x1b'){form=null;void da('da.off');draw();return;}
        if(form.step===2)return;
        if(enter){
          if(form.step===0){
            if(!form.value)form.error='Нужен числовой Client ID';
            else form={step:1,client:form.value,value:''};
          }else{void signIn();return;}
        }else if(key==='\x7f'||key==='\b')form.value=form.value.slice(0,-1);
        else if(/^\d+$/.test(key)&&key.length+form.value.length<=(form.step?20:12))form.value+=key;
        draw();return;
      }
      if(key==='\x1b')exit();
      const reset=['r','R','к','К'].includes(key);
      if(task&&!reset){
        if(['x','X','ч','Ч'].includes(key)){finish(false);return;}
        for(const c of key){
          if(task.duel){
            if(c===' '&&++task.taps===7){finish(true);return;}
          }else if(task.bomb){
            if(c==='\x7f'||c==='\b')task.typed=task.typed.slice(0,-1);
            if(/\d/.test(c))task.typed=(task.typed+c).slice(-6);
            if(task.typed===task.code){finish(true);return;}
          }else if(c===task.code[0]){
            task.code=task.code.slice(1);
            if(!task.code){finish(true);return;}
          }
        }
        draw();return;
      }
      if(!blocked()&&['d','D','в','В'].includes(key)){
        notice='';
        if(stream){void da('da.off');stream=null;notice='DonationAlerts отключён';}
        else if(!globalThis.WebSocket)notice='Для входа нужен Node.js 22.4+';
        else form={step:0,value:''};
        draw();return;
      }
      if(key===' '||enter)spin();
      if(!waiting&&!timer&&reset){
        player?.kill();task=dare=winner=null;round=angle=0;
        board=g.fresh();notice='';draw();
      }
    });
    output.on('resize',()=>{output.write(esc+'2J');draw();});
    output.write(esc+'?1049h'+esc+'?25l'+esc+'2J');draw();
  }
}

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
  str+=center(height-2,('Окна '+board.players.length+'/10  '+(board.shield?'◆ Щит  ':'')+board.players.join(' ')).slice(0,width-1),'#79dfbd');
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
    let board=g.fresh(), angle=0, round=0, winner, timer, task, bonuses=0, bonusTimer;
    let dare, form, stream, source='', notice='', checking=false;
    let grid,waiting=false;
    const linkPath=process.argv[2]==='--grid'?process.argv[3]:'';
    if(/^\/tmp\/ct-wheel-[a-zA-Z0-9]{6}\/grid\.sock$/.test(linkPath)){
      grid=require('node:net').createConnection(linkPath);
      grid.setEncoding('utf8');
      grid.on('connect',()=>{notice='Спавн ×10 перемешает ВСЕ терминалы холста';draw();});
      grid.on('data',line=>{
        if(!waiting)return;
        waiting=false;
        const count=Number(line.trim());
        board.text=count>=10?'Перемешаны все терминалы · '+count:'Сетка не применена. Открой карточку → Терминалы.';
        bonus();draw();
      });
      grid.on('error',()=>grid?.destroy());
      grid.on('close',()=>{
        grid=null;notice='Нет связи с карточкой. Виртуальная аркада.';
        if(waiting){waiting=false;bonus();}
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
      if(bonusTimer)ui.note='Бонусные вращения ×'+bonuses;
      if(task){
        ui.title=(task.bomb?'БОМБА':'БАГИ')+' · '+remaining(task.end)+' с';
        ui.text=task.bomb?'Код '+task.code+' → '+task.typed.padEnd(6,'_'):'Багов '+task.code.length+' · нажми '+task.code[0]+'!';
        ui.help='Цифры  X сдаться  R сброс  Q';
      }
      if(form){
        ui.title='DonationAlerts';
        ui.text=form.step===0?'Client ID → '+form.value:form.step===1?'ID цели → '+(form.value||'любая'):'Открываем браузер…';
        ui.help='Enter — далее   Esc — отмена';
        ui.note=form.error||'Redirect URI http://127.0.0.1:18473/roulette';
      }
      output.write(render(output.columns,output.rows,angle,board,round,winner,!!timer,ui));
    }
    const blocked=()=>waiting||timer||task||form||bonusTimer;
    function bonus(){
      if(bonuses)bonusTimer=setTimeout(()=>{bonusTimer=null;bonuses--;spin('Бонус');},1500);
    }
    function finish(ok){
      if(!task)return;
      ok=ok&&performance.now()<task.end;
      task=null;
      board=g.play(board,ok?'shield':'ko');
      board.text=(ok?'Успел! ':'Провал! ')+board.text;
      bonus();draw();
    }
    function outcome(id){
      if(id==='ten'&&grid){
        waiting=true;board=g.play(board,id);board.text='Собираем все терминалы в сетку…';
        grid.write('G');return;
      }
      if(id==='bomb'||id==='bugs'){
        const bomb=id==='bomb';
        task={bomb,code:Array.from({length:6},()=>g.pick(10)).join(''),typed:'',end:performance.now()+(bomb?10000:12000)};
        return;
      }
      if(id==='double'&&source!=='Бонус'){
        bonuses=2;board.text='Чат требует продолжения!';
      }else{
        board=g.play(board,id==='double'?'shield':id);
        if(id==='boss')dare={end:performance.now()+90000,text:board.text};
      }
      bonus();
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
        require('node:child_process').execFile('/usr/bin/open',[reply.url],error=>{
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
    process.once('exit',()=>{input.setRawMode(false);output.write(clear+esc+'?25h'+esc+'?1049l');});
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
          if(task.bomb){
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
        else if(!globalThis.WebSocket||process.platform!=='darwin')notice='Для входа нужен Mac и Node.js 22.4+';
        else form={step:0,value:''};
        draw();return;
      }
      if(key===' '||enter)spin();
      if(!waiting&&!timer&&reset){
        clearTimeout(bonusTimer);task=bonusTimer=dare=winner=null;bonuses=round=angle=0;
        board=g.fresh();notice='';draw();
      }
    });
    output.on('resize',()=>{output.write(esc+'2J');draw();});
    output.write(esc+'?1049h'+esc+'?25l'+esc+'2J');draw();
  }
}

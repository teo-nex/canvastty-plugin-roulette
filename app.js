'use strict';
(() => {
  const $=id=>document.getElementById(id);
  const host=window.CanvasTTYPlugin;
  const g=window.Roulette, art=window.Art;
  const simple=matchMedia('(prefers-reduced-motion: reduce)');
  let mode='arcade', round=0, angle=0, entries=g.sectors, history=[], sound=true;
  let board=g.fresh(), live={players:[],shield:false}, lock=false, audio, lastWrite=Promise.resolve();
  const rpc=(method,params={})=>host.service.request('arena',method,params);
  const state=()=>mode==='live'?live:board;
  const sector=id=>g.sectors.find(s=>s.id===id);
  const num=n=>String(n).padStart(2,'0');
  function node(tag,text,parent,cl) {
    const el=document.createElement(tag);el.textContent=text;
    if(cl)el.className=cl;
    if(parent)parent.append(el);
    return el;
  }
  function save() {
    if(!host?.storage)return;
    const value={round,sound,history:history.slice(),enabled:entries.map(s=>s.id)};
    lastWrite=lastWrite.then(()=>host.storage.set('roulette-v1',value)).catch(()=>{
      $('history').title='Хранилище недоступно. История только до закрытия окна.';
    });
  }
  function soundUI() {
    $('sound').setAttribute('aria-pressed',String(sound));
    document.body.classList.toggle('silent',!sound);
    $('sound').title=sound?'Выключить звук':'Включить звук';
  }
  function prepareSound() {
    if(!sound)return;
    try{audio??=new AudioContext();if(audio.state==='suspended')audio.resume().catch(()=>{});}catch{}
  }
  let track=null,playing=null,trackRequest;
  function stopSong(){
    try{playing?.stop();}catch{}
    playing=null;
  }
  async function jackpotMusic(){
    if(!sound||!audio)return;
    try{
      if(!track){
        // A private installation can carry a local clip without enabling native code.
        let data=document.querySelector('meta[name="jackpot-audio"]')?.content;
        if(!data && host?.service && (await host.request('host.getContext')).nativeCodeTrusted){
          trackRequest??=rpc('music').finally(()=>{trackRequest=null;});
          data=await trackRequest;
        }
        if(data)track=await audio.decodeAudioData(Uint8Array.from(atob(data),c=>c.charCodeAt(0)).buffer);
      }
      if(!track||!sound)return;
      stopSong();
      const clip=playing=audio.createBufferSource(),gain=audio.createGain();
      clip.buffer=track;gain.gain.value=.45;
      clip.connect(gain);gain.connect(audio.destination);clip.start(0,0,Math.min(14,track.duration));
    }catch{ $('sound').title='Не удалось включить трек. Проверь файл jackpot.mp3.'; }
  }
  function note(f,h=.05,vol=.035,delay=0) {
    if(!sound || !audio || audio.state!=='running')return;
    const start=audio.currentTime+delay;
    const osc=audio.createOscillator(),gain=audio.createGain();
    osc.type='triangle';osc.frequency.value=f;
    gain.gain.setValueAtTime(vol,start);gain.gain.exponentialRampToValueAtTime(.0001,start+h);
    osc.connect(gain);gain.connect(audio.destination);osc.start(start);osc.stop(start+h);
  }
  function disable(b) {
    lock=b;
    for(const id of ['spin','hub','arcade','live','pty','settings','manage','history','donate'])$(id).disabled=b;
    $('spin').querySelector('strong').textContent=b?'Крутим…':'Крутить';
    $('shell').setAttribute('aria-busy',String(b));
  }
  function playerUI(action='') {
    const {players,shield,charges,boost}=state();
    $('players').replaceChildren();
    $('total').textContent=players.length+(players.length>10?' окон':'/10');
    $('guard').textContent=[shield?'◆ ЩИТ'+(charges>1?' ×'+charges:''):'',boost?'ДАЛЕЕ ×2':''].filter(Boolean).join(' · ');
    for(let i=0;i<10;i++) {
      const row=players[i], value=i===9&&players.length>10?'+'+(players.length-9):row?.label || row;
      const won=action==='jackpot'||(action==='duel' && board.duelWinner===value && mode==='arcade');
      const el=node('span',row?(won && mode==='arcade'?'♛':value):'·',$('players'),'player'+(row?' active':'')+(row && won?' win':''));
      el.style.setProperty('--tint',g.sectors[(i*3+2)%8].color);
      el.style.animationDelay=i*35+'ms';
      if(row)el.title=i===9&&players.length>10?players.slice(9).map(v=>v.title||v).join(', '):row.title || 'Окно '+value;
    }
    $('manage').textContent=mode==='live'?'Окна':'Заново';
    $('flag').textContent=(mode==='live'?'ЖИВЬЁМ':'АРКАДА')+(shield?' ◆':'');
  }
  function result(title,text,color='',mood='') {
    const h=$('headline');
    h.textContent=title; h.style.color=color;
    h.classList.toggle('long',title.split(' ').some(word=>word.length>7));
    $('message').textContent=text;
    art.face(mood);
  }
  function welcome() {
    result('Испытай удачу!',mode==='live'?'Сетка перемешает весь холст. Нокаут — только для игровых окон.':'Здесь всё понарошку. Рабочие окна в безопасности.');
    playerUI();
  }
  function status() {
    $('round').textContent='РАУНД '+num(round+1);
    $('past').textContent=history.length ? history.slice(0,3).map(v=>sector(v.id).name).join(' · ') : 'История раундов';
  }
  function open(title,paragraph) {
    $('body').className='';$('body').scrollTop=0;
    $('body').replaceChildren();$('actions').replaceChildren();
    $('modalName').textContent=title;
    if(paragraph)node('p',paragraph,$('body'));
    if(!$('dialog').open)$('dialog').showModal();
    $('cancel').focus();
  }
  function close(){ $('dialog').close(); }
  function action(text,fn,cl) {
    const b=node('button',text,$('actions'),cl);b.onclick=fn;
    return b;
  }
  $('cancel').onclick=close;
  $('dialog').addEventListener('click',e=>{
    if(e.target!==$('dialog'))return;
    const r=e.target.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close();
  });
  function details(error) {
    open('Действие прервано',error?.message || 'Хост не ответил. Проверь игровые окна.');
    action('Закрыть',close);
  }
  function help(pty=false,error) {
    open(pty?'Отдельный терминал':'Игровые терминалы',host?
      'В CanvasTTY открой «Настройки → Плагины → Нативный код расширений» и включи сервис «Игровые терминалы» у Canvas Roulette. Затем повтори попытку.':
      'Сейчас открыта автономная аркада. Управление окнами доступно в плагине CanvasTTY 2.0.');
    if(pty)node('p','Вручную из папки плагина — node ./terminal.cjs (Node.js 20+).',$('body'));
    if(error)node('small',error.message,$('body'));
    action('Понятно',close,'secondary');
    if(host)void host.request('host.getContext').then(context=>{
      if(context.rouletteGrid && $('dialog').open && ['Игровые терминалы','Отдельный терминал'].includes($('modalName').textContent)){
        action('Открыть настройки',()=>{close();host.request('canvas.rouletteSettings').catch(details);});
      }
    }).catch(()=>{});
  }
  async function check(pty=false) {
    if(!host?.service){help(pty);return false;}
    if((await host.request('host.getContext')).nativeCodeTrusted===false){help(pty);return false;}
    try {live=await rpc('status');return true;}
    catch(e){help(pty,e);return false;}
  }
  async function shuffleTerminals(required) {
    for(let i=0;i<16;i++){
      const {count}=await host.request('canvas.rouletteGrid',{required});
      if(count>=required.length && count>0)return count;
      await new Promise(resolve=>setTimeout(resolve,130));
    }
    throw Error('Холст не успел получить все окна. Проверь состав терминалов.');
  }
  async function playLive(actual,wins=[],pair=[],doubled=false){
    const context=await host.request('host.getContext');
    const grid=actual==='ten'||actual==='clone';
    if(grid&&!g.plan(live,actual).blocked && (!context.rouletteGrid||
       (!context.rouletteV2 && (actual==='clone'||live.boost||live.players.length>10)))){
      throw Error('Для этой сетки нужна свежая сборка CanvasTTY Roulette.');
    }
    live=await rpc('play',{action:actual,wins,pair,doubled,projectHost:!!context.rouletteV2,capacity:context.rouletteV2?g.capacity:16});
    if(grid && live.required?.length){
      const count=await shuffleTerminals(live.required);
      live.text=(actual==='clone'?live.text+' ':'')+'Все терминалы перемешаны и выровнены сеткой. Всего — '+count+'.';
      return count;
    }
  }
  async function gridNow(round,id='ten',doubled=false){
    if(lock||mode!=='live'||$('dialog').open)return;
    disable(true);
    let count=0,claimed=false;
    try{
      if(round){claimed=await rpc('grid.claim',{round});if(!claimed)return;}
      count=await playLive(id,[],[],doubled);
      result(sector(id).name,live.text,sector(id).color,id);playerUI(id);
    }catch(e){details(e);}
    finally{
      disable(false);
      if(claimed)await rpc('grid.done',{round,count}).catch(()=>{});
    }
  }
  host?.service?.onEvent?.(({serviceId,event,data})=>{
    if(serviceId!=='arena'||event!=='grid'||!data?.round)return;
    if(mode!=='live'||lock||$('dialog').open){
      if(mode==='live')void rpc('grid.claim',data).then(ok=>ok&&rpc('grid.done',{round:data.round,count:0})).catch(()=>{});
      return;
    }
    void gridNow(data.round,data.action==='clone'?'clone':'ten',data.doubled);
  });
  function switchMode(next) {
    mode=next;
    for(const id of ['live','arcade'])$(id).setAttribute('aria-pressed',String(mode===id));
    document.body.classList.toggle('real',mode==='live');
    welcome();
  }
  function showProject(data){
    $('shell').classList.toggle('armed',!!data?.name);
    $('manage').title=data?.name?'Следующая Корзина — «'+data.name+'»':'';
  }
  $('arcade').onclick=async()=>{
    if(mode==='live' && !lock){
      disable(true);
      try{
        if((await host.request('host.getContext')).rouletteV2)await rpc('project.clear');
      }catch(e){details(e);return;}
      finally{disable(false);}
    }
    showProject(null);
    switchMode('arcade');
  };
  $('live').onclick=async()=>{
    if(stream.isDemo()){open('Тест цели','Сначала отключи тест в разделе «Донаты».');return;}
    if(mode==='live')return manage();
    open('Играть вживую','«Спавн ×10» доведёт число игровых окон до десяти и перемешает ВСЕ терминалы холста в сетке, включая рабочие окна и терминалы внутри областей. Отмена через «Инструменты → Отменить автосортировку».');
    node('p','Нокаут сразу закроет игровой терминал со всеми его процессами. Бомба закрывает два. Клоны создадут пустые одноимённые окна и перемешают весь холст. Не запускай работу в игровых окнах.',$('body'));
    node('p','«Корзина» по умолчанию использует муляж. В меню «Окна» можно на один раз выбрать реальный проект. Донаты тоже запускают эффекты.',$('body'));
    action('Назад',close,'secondary');
    const go=action('Включить',async()=>{
      go.disabled=true;
      try{
        if(!await check())return;
        if((await host.request('host.getContext')).rouletteV2)showProject(await rpc('project.status'));
        close();switchMode('live');
      }catch(e){details(e);}
    },'danger');
  };
  $('pty').onclick=()=>{
    open('Отдельный терминал','Откроется терминал с цветной аркадой. Нужен Node.js 20 или новее.');
    if(mode==='live')node('p','В этом терминале «Спавн ×10» и «Клоны» перемешают ВСЕ терминалы холста. Оставь карточку в режиме «Терминалы». Остальные эффекты терминальной аркады остаются виртуальными.',$('body'));
    action('Назад',close,'secondary');
    const go=action('Открыть',async()=>{
      go.disabled=true;
      if(!await check(true))return;
      try{
        const r=await rpc('terminal',{grid:mode==='live' && (await host.request('host.getContext')).rouletteGrid===true});
        close();$('message').textContent=r.text;
      }catch(e){details(e);}
    });
  };
  function confirmStop(t) {
    open('Игровые окна','Закрыть игровой терминал «'+t.title+'»? Запущенные в нём процессы остановятся. Подтверждение действует минуту.');
    action('Пощадить',close,'secondary');
    const go=action('Закрыть терминал',async()=>{
      go.disabled=true;
      try{
        live=await rpc('confirm',{ticket:t.ticket});playerUI();
        $('message').textContent=live.text;
        close();
      }catch(e){details(e);}
    },'danger');
  }
  async function projectMenu(){
    open('Корзина','При выпадении «Корзины» без щита выбранная папка уйдёт в Корзину без второго вопроса, в том числе по донату. После срабатывания, через час или при переходе в аркаду вернётся муляж.');
    const info=node('p','Проверяю…',$('body'),'info');
    const active=()=>$('dialog').open && $('body').contains(info);
    async function update(op) {
      try{
        const data=await rpc('project.'+op);
        showProject(data);
        if(!active())return;
        info.textContent=data.choosing?'Выбери папку в системном окне.':data.message||(data.name?'В игре — '+data.name:'В игре — муляж');
        pick.disabled=!!data.choosing;
        clear.hidden=!data.name&&!data.choosing;
        if(data.choosing)setTimeout(()=>{if(active())void update('status');},500);
      }catch(e){if(active())details(e);}
    }
    action('Назад',manage,'secondary');
    const clear=action('Вернуть муляж',()=>update('clear'));
    const pick=action('Выбрать проект…',()=>{pick.disabled=true;void update('choose');},'danger');
    await update('status');
  }
  async function manage() {
    if(mode==='arcade'){
      open('Новая игра','Вернуть четыре окна и убрать щит? История раундов сохранится.');
      action('Назад',close,'secondary');action('Заново',()=>{clearInterval(dareTimer);$('dare').hidden=true;board=g.fresh();welcome();close();});
      return;
    }
    if(!await check())return;
    playerUI();
    open('Игровые окна',live.players.length?'Выбери игровое окно, чтобы завершить его с подтверждением.':'Пока никого. Крути колесо!');
    action('Спавн ×10 + сетка',()=>{close();void gridNow();},'danger');
    if((await host.request('host.getContext')).rouletteV2 && $('dialog').open && $('modalName').textContent==='Игровые окна'){
      action('Корзина…',projectMenu,'secondary');
      const info=node('p','',$('body'),'info');
      void rpc('project.status').then(r=>{showProject(r);info.textContent=r.name?'В игре папка «'+r.name+'»':'Корзина · муляж';}).catch(()=>{});
    }
    for(const player of live.players){
      const row=node('div','',$('body'),'row');
      node('span',player.title+' · '+player.label,row);
      node('button','Закрыть…',row).onclick=async()=>{
        try{confirmStop(await rpc('select',{key:player.key}));}catch(e){details(e);}
      };
    }
  }
  $('manage').onclick=manage;
  $('settings').onclick=()=>{
    open('Секторы','Оставь минимум два. У каждого одинаковый шанс. Для прокрутки нажми на колесо или пробел.');
    const checks=[];
    for(const s of g.sectors) {
      const row=node('div','',$('body'),'row');
      const check=node('input','',row);check.type='checkbox';check.checked=entries.includes(s);check.setAttribute('aria-label',s.name);
      const content=node('span','',row);
      node('b',s.name,content).style.color=s.color;
      node('small',s.rule,content); checks.push(check);
      content.onclick=()=>check.click();
      const demo=node('button','▶',row,'preview');demo.title='Показать анимацию · '+s.name;
      demo.setAttribute('aria-label',demo.title);demo.onclick=()=>{close();void spin('Просмотр',s);};
      check.onchange=()=>{apply.disabled=checks.filter(c=>c.checked).length<2;};
    }
    const song=node('label','Музыка джекпота · выбрать на эту игру',$('body'),'song');
    const file=node('input','',song);file.type='file';file.accept='audio/*';
    file.onchange=async()=>{
      const f=file.files[0];if(!f)return;
      try{
        if(f.size>20*1024*1024)throw Error('Слишком большой файл');
        const context=audio??=new AudioContext();
        track=await context.decodeAudioData(await f.arrayBuffer());
        song.firstChild.textContent='Джекпот · '+f.name;
      }catch{song.firstChild.textContent='Выбери аудиофайл до 20 МБ';}
    };
    action('Адский',()=>{
      const nasty=['ko','ten','trash','bomb','bugs','boss','double'];
      checks.forEach((c,i)=>c.checked=nasty.includes(g.sectors[i].id));apply.disabled=false;
    },'danger');
    action('Все',()=>{checks.forEach(c=>c.checked=true);apply.disabled=false;},'secondary');
    const apply=action('Применить',()=>{
      entries=g.sectors.filter((_,i)=>checks[i].checked);
      angle=0;art.prepare(entries);art.paint(angle);welcome();save();close();
    });
  };
  $('history').onclick=()=>{
    open('История',history.length?'Последние розыгрыши обоих режимов.':'Здесь появятся последние 30 раундов.');
    for(const item of history){
      const row=node('div','',$('body'),'row');
      const s=sector(item.id);
      node('b','#'+num(item.round),row).style.color=s.color;
      const content=node('span','',row);
      node('b',s.name+' · '+(item.real?'Терминалы':'Аркада')+(item.reason && item.reason!=='Ручной'?' · '+item.reason:''),content);
      node('small',item.text,content);
    }
    if(history.length)action('Очистить историю',()=>{history=[];status();save();close();},'secondary');
  };
  $('sound').onclick=()=>{sound=!sound;if(!sound)stopSong();soundUI();prepareSound();note(740,.2);save();};

  function rotate(index) {
    const start=angle, end=g.landing(start,index,entries.length);
    const duration=simple.matches?120:4200+g.pick(650);
    const began=performance.now();
    let prev=0,last=-200;
    return new Promise(resolve=>{
      function frame(now) {
        const t=Math.max(0,Math.min(1,(now-began)/duration));
        angle=simple.matches?end:start+(end-start)*g.motion(t);
        const pos=Math.floor(angle*entries.length/360+.5);
        if(!simple.matches && pos!==prev && now-last>35){
          note(470+400*(1-t));last=now;
        }
        prev=pos;
        art.paint(angle,t<1?Math.max(0,1-(now-last)/88):0);
        if(t<1)requestAnimationFrame(frame);
        else{angle=end%360;resolve();}
      }
      requestAnimationFrame(frame);
    });
  }
  let dareTimer;
  function dare(text){
    clearInterval(dareTimer);
    const until=Date.now()+90000;
    $('dare').hidden=false;
    const update=()=>{
      const seconds=Math.ceil((until-Date.now())/1000);
      if(seconds<=0){clearInterval(dareTimer);$('dare').hidden=true;return;}
      $('dare').textContent=seconds+' с · '+text.replace('90 секунд ','');
    };
    update();dareTimer=setInterval(update,500);
  }
  async function spin(reason='Ручной',preview=null) {
    if(lock||$('dialog').open)return;
    disable(true);prepareSound();
    $('round').textContent=reason==='Ручной'?'РАУНД '+num(round+1):reason.toUpperCase();
    result('Крутим…',preview?'Предпросмотр без последствий.':reason==='Донат'?'Цель достигнута! Чат крутит колесо.':'Ставки сделаны. Пальцы скрещены.','','spin');
    const active=entries;
    try{
      if(preview && !entries.includes(preview)){
        entries=g.sectors;art.prepare(entries);
      }
      const index=preview?entries.indexOf(preview):g.pick(entries.length);
      await rotate(index);
      const s=entries[g.underPin(angle,entries.length)];
      const happy=!['ko','trash','bomb','bugs','boss'].includes(s.id);
      result(s.name,preview?'Предпросмотр · '+s.rule:'Сектор выбран!',s.color,s.id);
      if(!simple.matches && happy)art.burst(s.color,s.id==='jackpot');
      (happy?[440,554,659,880]:[330,247,165]).forEach((f,i)=>note(f,.32,.068,.09*i));
      if(s.id==='jackpot')void jackpotMusic();
      if(mode==='live'&&!preview)live=await rpc('status');
      const plan=g.plan(state(),s.id);
      if(!preview&&plan.times===2)$('round').textContent='ЭФФЕКТ ×2';
      await Effects.show(s,{blocked:!preview&&plan.blocked});
      if(preview){result(s.name,'Предпросмотр · '+s.rule,s.color,s.id);return;}
      if(plan.blocked)await Effects.show(sector('shield'));
      const wins=[],pair=[];
      if(!plan.blocked && g.challenges.includes(s.id)){
        if(s.id==='duel'){
          if(mode==='live')live=await rpc('duel');
          else if(board.players.length<2) board.players.push(...(board.players.length?['Соперник']:['Игрок','Бот']));
          pair.push(...g.shuffle(state().players).slice(0,2));
        }
        for(let i=0;i<plan.times;i++){
          result(s.name,(plan.times>1?(i+1)+'/2 · ':'')+({bugs:'Лови жуков прямо на колесе!',bomb:'Набери шесть цифр на экране.',duel:'Нажми 7 раз быстрее соперника!'})[s.id],s.color,s.id);
          const won=await Effects.challenge(s.id,pair.map(p=>p.title||p));
          wins.push(won);
          await Effects.show(sector(won||(!won&&wins[0]&&i>0)?'shield':'ko'));
        }
      }
      if(mode==='live') {
        try{await playLive(s.id,wins,pair.map(p=>p.key));}
        finally{
          if(s.id==='trash' && $('shell').classList.contains('armed')){
            await rpc('project.status').then(showProject).catch(()=>{});
          }
        }
      }else{
        board=g.play(board,s.id,wins,pair);
        if(s.id==='duel'&&wins.length)board.duelWinner=pair[wins.at(-1)?0:1];
      }
      const outcome=state();
      if(s.id==='boss'&&!outcome.blocked)dare(outcome.text);
      const text=(outcome.times===2?'×2 · ':'')+outcome.text;
      round++;
      history.unshift({id:s.id,round,text,real:mode==='live',reason});history.length=Math.min(30,history.length);
      result(s.name,text,s.color,outcome.blocked?'shield':s.id);playerUI(outcome.blocked?'shield':s.id);save();
    }catch(e){
      result('Пауза','Не удалось доиграть раунд.');details(e);
    }finally{
      if(entries!==active){entries=active;angle=0;art.prepare(entries);art.paint(angle);}
      disable(false);status();
    }
  }
  const stream=window.Stream({host,rpc,open,close,action,node,help,mode:()=>mode,busy:()=>lock||$('dialog').open,spin,reserve:disable});
  for(const id of ['wheel','hub','spin'])$(id).onclick=()=>{void spin();};
  document.addEventListener('keydown',e=>{
    if(e.code!=='Space'||e.metaKey||e.altKey||e.ctrlKey||$('dialog').open)return;
    if(e.target.closest('button') && !['spin','hub'].includes(e.target.id))return;
    e.preventDefault();if(!e.repeat)void spin();
  });
  async function init() {
    art.prepare(entries);art.paint(angle);welcome();status();soundUI();
    if(!host)return;
    host.ready?.();stream.startStream();
    try{
      const saved=await host.storage.get('roulette-v1');
      if(!saved || lock || round)return;
      if(Array.isArray(saved.enabled)){
        const valid=g.sectors.filter(s=>saved.enabled.includes(s.id));
        if(valid.length>=2){entries=valid;art.prepare(entries);art.paint(angle);}
      }
      sound=saved.sound!==false;
      if(Number.isSafeInteger(saved.round)&&saved.round>=0)round=saved.round;
      if(Array.isArray(saved.history))history=saved.history.filter(v=>v && sector(v.id) && typeof v.text==='string').slice(0,30);
      soundUI();status();
    }catch{}
  }
  init();
})();

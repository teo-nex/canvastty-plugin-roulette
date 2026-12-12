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
    const {players,shield}=state();
    $('players').replaceChildren();
    $('total').textContent=players.length+'/10';
    $('guard').textContent=shield?'◆ ЩИТ':'';
    for(let i=0;i<10;i++) {
      const row=players[i], value=row?.label || row;
      const won=action==='jackpot'||(action==='duel' && board.text?.endsWith('за '+value+'!') && mode==='arcade');
      const el=node('span',row?(won && mode==='arcade'?'♛':value):'·',$('players'),'player'+(row?' active':'')+(row && won?' win':''));
      el.style.setProperty('--tint',g.sectors[(i*3+2)%8].color);
      el.style.animationDelay=i*35+'ms';
      if(row)el.title=row.title || 'Окно '+value;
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
      'В CanvasTTY нажми ⌘, и открой «Настройки → Плагины → Нативный код расширений» и включи сервис «Колесо хаоса». Затем повтори попытку.':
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
  async function shuffleTerminals(players) {
    const required=players.map(p=>p.key);
    for(let i=0;i<16;i++){
      const {count}=await host.request('canvas.rouletteGrid',{required});
      if(count>=required.length && count>0)return count;
      await new Promise(resolve=>setTimeout(resolve,130));
    }
    throw Error('Холст не успел получить все десять окон. Проверь состав терминалов.');
  }
  async function playLive(actual){
    if(actual==='ten' && !(await host.request('host.getContext')).rouletteGrid){
      throw Error('Для общей сетки открой CanvasTTY Roulette.app. Обычная версия CanvasTTY 2.0 не поддерживает эту команду.');
    }
    live=await rpc('play',{action:actual});
    if(actual==='ten'){
      const count=await shuffleTerminals(live.players);
      live.text='Все терминалы перемешаны и выровнены сеткой. Всего — '+count+'.';
      return count;
    }
  }
  async function gridNow(round){
    if(lock||bonuses||mode!=='live'||$('dialog').open)return;
    disable(true);
    let count=0,claimed=false;
    try{
      if(round){claimed=await rpc('grid.claim',{round});if(!claimed)return;}
      count=await playLive('ten');
      result('Спавн ×10',live.text,sector('ten').color,'ten');playerUI('ten');
    }catch(e){details(e);}
    finally{
      disable(false);
      if(claimed)await rpc('grid.done',{round,count}).catch(()=>{});
    }
  }
  host?.service?.onEvent?.(({serviceId,event,data})=>{
    if(serviceId!=='arena'||event!=='grid'||!data?.round)return;
    if(mode!=='live'||lock||bonuses||$('dialog').open){
      if(mode==='live')void rpc('grid.claim',data).then(ok=>ok&&rpc('grid.done',{round:data.round,count:0})).catch(()=>{});
      return;
    }
    void gridNow(data.round);
  });
  function switchMode(next) {
    mode=next;
    for(const id of ['live','arcade'])$(id).setAttribute('aria-pressed',String(mode===id));
    document.body.classList.toggle('real',mode==='live');
    welcome();
  }
  $('arcade').onclick=()=>switchMode('arcade');
  $('live').onclick=async()=>{
    if(stream.isDemo()){open('Тест цели','Сначала отключи тест в разделе «Донаты».');return;}
    if(mode==='live')return manage();
    open('Играть вживую','«Спавн ×10» доведёт число игровых окон до десяти и перемешает ВСЕ терминалы холста в сетке, включая рабочие окна и терминалы внутри областей. Отмена через «Инструменты → Отменить автосортировку».');
    node('p','Только игровые окна могут вылететь, и только после подтверждения. Не запускай в них работу.',$('body'));
    node('p','«Корзина» на Mac создаёт новый муляж проекта и сразу перемещает его в Корзину. Другие папки не участвуют.',$('body'));
    action('Назад',close,'secondary');
    const go=action('Включить',async()=>{
      go.disabled=true;
      if(await check()){close();switchMode('live');}
    },'danger');
  };
  $('pty').onclick=()=>{
    open('Отдельный терминал','Откроется терминал с цветной аркадой. Нужен Node.js 20 или новее.');
    if(mode==='live')node('p','В этом терминале «Спавн ×10» перемешает ВСЕ терминалы холста. Оставь карточку в режиме «Терминалы». Остальные эффекты терминальной аркады остаются виртуальными.',$('body'));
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
  function confirmStop(t,fromDraw=false) {
    open('Нокаут','Закрыть игровой терминал «'+t.title+'»? Запущенные в нём процессы остановятся. Подтверждение действует минуту.');
    action('Пощадить',close,'secondary');
    const go=action('Закрыть терминал',async()=>{
      go.disabled=true;
      try{
        live=await rpc('confirm',{ticket:t.ticket});playerUI();
        $('message').textContent=live.text;
        if(fromDraw && history.length){history[0].text=history[0].text.replace('Нокаут отменён. Все в игре.',live.text);save();}
        close();
      }catch(e){details(e);}
    },'danger');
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
  $('sound').onclick=()=>{sound=!sound;soundUI();prepareSound();note(740,.2);save();};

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
  let bonuses=0, nextBonus=0, dareTimer;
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
    const bonus=reason==='Бонус';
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
      const blocked=s.id==='ko' && state().shield;
      await Effects.show(s,{blocked,bonus});
      if(preview){result(s.name,'Предпросмотр · '+s.rule,s.color,s.id);return;}
      let actual=s.id,text='',target,prefix='';
      if(s.id==='bugs'||s.id==='bomb'){
        result(s.name,s.id==='bugs'?'Лови жуков прямо на колесе!':'Набери шесть цифр на экране.',s.color,s.id);
        const won=await Effects.challenge(s.id);
        actual=won?'shield':'ko';
        prefix=won?'Успел! ':'Время вышло! ';
        await Effects.show(sector(actual),{blocked:!won && state().shield});
      }
      if(s.id==='boss'){
        text=g.dares[g.pick(g.dares.length)];
        dare(text);
      }else if(s.id==='double' && !bonus) {
        bonuses=2;text='Чат требует продолжения. Два бонусных вращения!';
      }else{
        if(s.id==='double')actual='shield';
        if(mode==='live') {
          try {
            await playLive(actual);
            target=live.target;text=target?'Нокаут отменён. Все в игре.':live.text;
          }catch(e){
            text=actual==='ten'?'Сетка не подтверждена. Проверь холст.':'Не удалось завершить действие. Проверь игровые окна.';
            try{live=await rpc('status');}catch{}
            details(e);
          }
        } else {
          board=g.play(board,actual);text=board.text;
        }
      }
      text=prefix+text;
      round++;
      history.unshift({id:s.id,round,text,real:mode==='live',reason});history.length=Math.min(30,history.length);
      result(s.name,text,s.color,s.id);playerUI(actual);save();
      if(target)confirmStop(target,true);
    }catch(e){
      result('Пауза','Не удалось доиграть раунд.');details(e);
    }finally{
      if(entries!==active){entries=active;angle=0;art.prepare(entries);art.paint(angle);}
      disable(false);status();
      nextBonus=performance.now()+1650;
      if(bonuses){
        $('round').textContent='БОНУС ×'+bonuses;
        for(const id of ['spin','hub','arcade','live','donate','settings','manage','pty'])$(id).disabled=true;
      }
    }
  }
  setInterval(()=>{
    if(!bonuses || document.hidden || lock || $('dialog').open || performance.now()<nextBonus)return;
    bonuses--;void spin('Бонус');
  },240);
  const stream=window.Stream({host,rpc,open,close,action,node,help,mode:()=>mode,busy:()=>lock||bonuses>0||$('dialog').open,spin,reserve:disable});
  for(const id of ['wheel','hub','spin'])$(id).onclick=()=>{if(!bonuses)void spin();};
  document.addEventListener('keydown',e=>{
    if(e.code!=='Space'||e.metaKey||e.altKey||e.ctrlKey||$('dialog').open)return;
    if(e.target.closest('button') && !['spin','hub'].includes(e.target.id))return;
    e.preventDefault();if(!e.repeat && !bonuses)void spin();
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

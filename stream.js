'use strict';
window.Stream = function({host,rpc,open,close,action,node,help,mode,busy,spin,reserve}) {
  const $=id=>document.getElementById(id);
  const local={phase:'off',pending:0,source:'',progress:0,total:0};
  let state=local, active=false, polling=false, saved={}, next=0;
  const money=n=>new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2}).format(n/100);
  const online=()=>state.phase!=='off' && state.phase!=='error';
  function paint(value) {
    state=value;
    $('donate').classList.toggle('active',state.phase==='connected');
    const bar=$('goalbar');
    bar.hidden=state.phase==='off';
    bar.style.setProperty('--pct',(state.total?Math.min(100,state.progress*100/state.total):0)+'%');
    const label=state.source==='demo'?'ТЕСТ':'DA';
    const count=state.pending?' · +'+state.pending:'';
    bar.textContent=label+' · '+(state.phase==='connected'?(state.total?money(state.progress)+' / '+money(state.total)+' '+state.currency:'Ждём цель'):state.message)+count;
    if($('da-state'))$('da-state').textContent=bar.textContent+(state.overflow?' · сверх очереди '+state.overflow:'');
  }
  async function poll() {
    if(polling||!active)return;
    polling=true;
    try {
      const current=await rpc('da.status');
      paint(current);
      if(!online())active=false;
      if(current.pending && !busy() && !document.hidden && performance.now()>next && !(current.source==='demo'&&mode()==='live')){
        reserve(true);
        let claimed;
        try{claimed=await rpc('da.take');}finally{reserve(false);}
        paint(claimed);
        if(claimed.take) {
          const demo=claimed.source==='demo';
          await spin(demo?'Тест':'Донат');
          if(demo && !claimed.pending){paint(await rpc('da.endDemo'));active=online();}
          next=performance.now()+1200;
        }
      }
    }catch{paint({...local,phase:'error',message:'Сервис недоступен'});active=false;}
    finally{polling=false;}
  }
  function field(parent,label,type,value,choices=[]) {
    const row=node('label',label,parent);
    const input=node(type==='select'?'select':'input','',row);
    if(type==='select')for(const [v,t] of choices){const option=node('option',t,input);option.value=v;}
    else input.type=type;
    input.autocomplete='off';input.spellcheck=false;input.value=value;
    return input;
  }
  function dialog() {
    if(busy() && !$('dialog').open)return;
    open('DonationAlerts');
    const body=$('body');body.classList.add('funding');
    const status=node('p','',body,'info');status.id='da-state';
    if(online()){
      paint(state);
      node('p',state.source==='demo'?'Это тестовый прогон в аркаде. Реальных платежей нет.':
        'Колесо слушает события, пока открыта карточка. Новые раунды ждут окончания текущего. Закрой настройки, чтобы запустить очередь.',body);
      action('Отключить',async()=>{
        active=false;
        if(host?.service && !state.local){try{await rpc('da.off');}catch{}}
        paint(local);close();
      },'danger');
      action('К игре',close);return;
    }
    status.textContent=state.message || 'Выбери, когда зрители будут крутить колесо.';
    const target=node('div','',body,'group');
    const kind=field(target,'Событие','select',saved.mode||'goal',[['goal','Достигнута цель DonationAlerts'],['sum','За каждую набранную сумму']]);
    const sum=node('div','',target,'money');
    const amount=field(sum,'Сумма','number',saved.amount||1000);amount.min=1;amount.step=.01;
    const currency=field(sum,'Валюта','select',saved.currency||'RUB',['RUB','USD','EUR','KZT','UAH','BYN'].map(v=>[v,v]));
    const goal=field(target,'ID цели (пусто — любая цель)','text',saved.goal||'');
    const hint=node('small','',target);
    function options(){
      const native=kind.value==='goal';sum.hidden=native;goal.parentElement.hidden=!native;
      hint.textContent=native?'Один раунд, когда сбор достигнет цели. Повторные уведомления пропускаем.':
        'Считаем новые донаты в одной валюте. Остаток переносим на следующий раунд.';
    }
    kind.onchange=options;options();
    const connection=node('div','',body,'group');
    const how=field(connection,'Подключение','select',saved.how||'oauth',[['oauth','Войти через DonationAlerts'],['token','Использовать OAuth-токен']]);
    const client=field(connection,'Client ID приложения','text',saved.client||'');
    const link=node('button','Регистрация приложения ↗',connection,'link');
    async function external(url) {
      if(host)await host.request('external.open',{url});
      else window.open(url,'_blank','noopener,noreferrer');
    }
    link.onclick=()=>external('https://www.donationalerts.com/application/clients').catch(()=>status.textContent='Открой donationalerts.com/application/clients');
    const url=node('small','При регистрации укажи Redirect URI',connection);
    node('code','http://127.0.0.1:18473/roulette',url);
    const secret=field(connection,'OAuth-токен, не ключ виджета','password','');
    secret.placeholder='Пусто — использовать сохранённый';
    const info=node('small','',connection);
    const forget=node('button','Забыть сохранённый токен',connection,'link');
    forget.onclick=async()=>{
      try{await host.secrets.delete('donationalerts');secret.value='';status.textContent='Токен удалён.';}
      catch{status.textContent='Не удалось удалить токен. Проверь хранилище CanvasTTY.';}
    };
    how.onchange=()=>{
      const oauth=how.value==='oauth';
      client.parentElement.hidden=link.hidden=url.hidden=!oauth;
      secret.parentElement.hidden=forget.hidden=oauth;
      info.textContent=oauth?'Вход до отключения. Секрет приложения не нужен.':'CanvasTTY сохранит токен в защищённом хранилище. Нужны oauth-user-show и '+(kind.value==='goal'?'oauth-goal-subscribe':'oauth-donation-subscribe')+'.';
    };how.onchange();kind.onchange=()=>{options();how.onchange();};
    const settings=()=>({mode:kind.value,amount:Number(amount.value)||0,goal:kind.value==='goal'?goal.value.trim():'',currency:currency.value,how:how.value,client:how.value==='oauth'?client.value.trim():''});
    const trial=action('Тест цели',async()=>{
      if(mode()!=='arcade'){status.textContent='Для теста переключись на «Аркаду».';return;}
      trial.disabled=start.disabled=true;
      const p=settings();
      if(p.mode==='goal')p.amount=1000;
      if(!host?.service){close();await spin('Тест аркады');return;}
      try{
        if((await host.request('host.getContext')).nativeCodeTrusted===false){close();await spin('Тест аркады');return;}
        await rpc('da.status');
      }catch{close();await spin('Тест аркады');return;}
      try{
        const r=await rpc('da.demo',p);
        paint(r);active=true;close();void poll();
      }catch(e){
        status.textContent=e.message;start.disabled=trial.disabled=false;body.scrollTop=0;
      }
    },'secondary');
    const start=action('Подключить',async()=>{
      if(!host?.service){help(false);return;}
      start.disabled=trial.disabled=true;const p=settings();
      try{
        if((await host.request('host.getContext')).nativeCodeTrusted===false){help(false);return;}
        await rpc('status');
      }catch(e){help(false,e);return;}
      try{
        if(p.how==='token' && secret.value.trim()) {
          await host.secrets.set('donationalerts',secret.value.trim());secret.value='';
        }
        const reply=await rpc('da.'+p.how,p);
        if(reply.url){
          try{await external(reply.url);}catch{await rpc('da.off');throw new Error('Не удалось открыть браузер для входа.');}
        }
        saved=p;void host.storage.set('stream-preferences',p).catch(()=>{});
        active=true;paint(reply);close();
      }catch(e){status.textContent=e.message;start.disabled=trial.disabled=false;body.scrollTop=0;}
    });
  }
  $('donate').onclick=$('goalbar').onclick=dialog;
  function startStream(){
    host?.storage?.get('stream-preferences').then(data=>{if(data)saved=data;}).catch(()=>{});
    if(host?.service)host.request('host.getContext').then(async context=>{
      if(!context.nativeCodeTrusted)return;
      const r=await rpc('da.status');
      if(r.phase!=='off'){paint(r);active=true;}
    }).catch(()=>{});
    setInterval(poll,900);
  }
  return {startStream,isDemo:()=>state.source==='demo' && online()};
};

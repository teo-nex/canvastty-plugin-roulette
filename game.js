// The same draw, motion and arcade rules run in the iframe and in a PTY.
(function (root) {
  'use strict';
  const sectors = [
    ['jackpot','Джекпот','#ffbf3e','Короны, музыка и щит от любого вредного сектора.'],
    ['ko','Нокаут','#ff6747','Сразу закрывает один случайный игровой терминал вместе с его процессами.'],
    ['ten','Спавн ×10','#67d9c2','Доводит число игровых окон до десяти. В сборке Roulette перемешивает все терминалы в сетке.'],
    ['masks','Маскарад','#ba9df9','Раздаёт игровым окнам случайные прозвища. Ищи Бага!'],
    ['trash','Корзина','#ff8b4e','В сборке Roulette можно заранее выбрать одну папку в меню «Окна». По умолчанию в Корзину уходит муляж.'],
    ['duel','Дуэль','#ffce50','Забей 7 очков за 5 секунд. Твоё окно против бота. Победа даёт щит, поражение — нокаут.'],
    ['shield','Щит','#82c2ff','Блокирует следующий вредный сектор целиком, включая удвоенный. Обычные щиты не складываются.'],
    ['clone','Клоны','#a2df82','Создаёт по одноимённому пустому терминалу на каждый существующий и перемешивает весь холст.'],
    ['bomb','Бомба','#ff7a91','10 секунд на код из шести цифр. Успел — щит. Провал — сразу два нокаута.'],
    ['boss','Тимлид','#96d5ff','На 90 секунд включается случайное правило. За соблюдением следит чат.'],
    ['bugs','Баги','#d9e761','Поймай шесть убегающих жуков за 12 секунд. Победа даёт щит, проигрыш — нокаут.'],
    ['double','Дубль','#cd9bff','Следующий отличный от дубля сектор срабатывает дважды. Нового вращения не будет.']
  ].map(([id,name,color,rule]) => ({id,name,color,rule}));
  const names = ['Баг','Бот','Краб','Лаг','Гусь','Кот','Кэш','Кек','Лут','Пинг','Байт','Цикл','Крот','Шум','Билд','Фикс'];
  const dares=[
    'Без копипаста. Всё руками!', 'Объясняй каждую строчку, как на собеседовании.', 'Без подсказок ИИ. Только ты и компилятор.',
    'Пиши неведущей рукой.', 'Без мыши и трекпада. Только клавиатура.', 'Без Backspace. Выкручивайся!',
    'Комментируй как футбольный диктор.', 'Надиктовывай агенту каждую правку.', 'Не используй стрелки и мышь для навигации.',
    'Перед запуском предскажи результат вслух.', 'Каждый баг объясняй резиновой уточке.', 'Сначала тест, потом код.',
    'Не открывай новые вкладки.', 'Не трогай настройки редактора.', 'Без автодополнения. Отклоняй подсказки.',
    'Не произноси «типа», «короче» и «ну».', 'Отвечай чату только вопросами.', 'Не переключайся между приложениями.',
    'Прежде чем исправить баг, придумай ему имя.', 'Пиши запросы агенту не длиннее семи слов.',
    'Каждую правку объясняй одним предложением.', 'Не пользуйся поиском по проекту.', 'Только один открытый файл в редакторе.',
    'Читай ошибки голосом ведущего новостей.', 'Говори о себе в третьем лице.', 'Никаких сочетаний клавиш.',
    'Вслух расшифровывай каждую аббревиатуру.', 'Каждую новую задачу формулируй в рифму.',
    'Перед правкой скажи, как её проверишь.', 'Объясняй код так, будто зрителю семь лет.'
  ];
  const harmful=new Set(['ko','ten','masks','trash','duel','clone','bomb','boss','bugs']);
  const challenges=['duel','bomb','bugs'];
  const capacity=128;
  function plan(state,id) {
    if(!sectors.some(s=>s.id===id))throw Error('Нет такого сектора.');
    const times=state.boost && id!=='double'?2:1;
    const blocked=harmful.has(id) && !!state.shield;
    const charges=Math.max(0,(state.charges || Number(!!state.shield))-Number(blocked));
    return {times,blocked,boost:id==='double',charges,shield:!!charges};
  }
  function resolve(state,id,wins=[]) {
    const next=plan(state,id);
    let {charges,times}=next,losses=0,text='';
    if(next.blocked)text='Щит поглотил весь эффект. Все на месте.';
    else if(id==='double')text='Следующий сектор ×2. Крути, когда будешь готов!';
    else if(id==='ko')losses=times;
    else if(id==='jackpot'||id==='shield') {
      charges=Math.max(charges,times);
      text=(id==='jackpot'?'Всем по короне! ':'')+(charges===2?'Два заряда щита.':'Щит от любого вредного сектора.');
    } else if(challenges.includes(id)) {
      if(wins.length!==times||wins.some(w=>typeof w!=='boolean'))throw Error('Испытание не завершено.');
      for(const win of wins){
        if(win)charges++;
        else if(charges)charges--;
        else losses+=id==='bomb'?2:1;
      }
      text=times===2?'Побед: '+wins.filter(Boolean).length+'/2. ':wins[0]?'Победа! Получен щит. ':'Поражение. ';
      if(!losses&&!charges)text+='Удар принял щит.';
    }else if(id==='boss')text=shuffle(dares).slice(0,times).join(' • ');
    return {...next,losses,charges,shield:charges>0,text};
  }
  function nickname(i,order) {
    return order[i%order.length]+(i<order.length?'':String(1+Math.floor(i/order.length)));
  }
  function pick(n) {
    if (!Number.isInteger(n) || n < 1 || n > 65536) throw new RangeError('Invalid draw');
    const limit = 65536 - 65536 % n;
    const value = new Uint16Array(1);
    do { globalThis.crypto.getRandomValues(value); } while (value[0] >= limit);
    return value[0] % n;
  }
  function shuffle(items) {
    const copy = items.slice();
    for (let i=copy.length-1;i>0;i--) {
      const j = pick(i+1);
      [copy[i],copy[j]] = [copy[j],copy[i]];
    }
    return copy;
  }
  function landing(angle, index, n) {
    const slice = 360/n;
    const target = -index*slice + (pick(1001)/1000 - 0.5)*slice*0.68;
    return angle + 360*(4 + pick(3)) + ((target - angle) % 360 + 360) % 360;
  }
  function underPin(angle, n) {
    return ((Math.round(-angle * n/360) % n) + n) % n;
  }
  function motion(t) { return 1 - (1-t)**4*(1+4*t); }
  function fresh() { return {players:['01','02','03','04'],shield:false,charges:0,boost:false}; }
  function play(state,action,wins=[],pair=[]) {
    const rule=resolve(state,action,wins);
    let players=state.players.slice(),text=rule.text;
    const addTo=n=>{
      for(let i=1;players.length<n;i++){
        const name=String(i).padStart(2,'0');
        if(!players.includes(name))players.push(name);
      }
    };
    if(rule.blocked)return {...rule,players};
    if(rule.losses){
      const lost=[];
      for(let i=0;i<rule.losses&&players.length;i++){
        const idx=action==='duel'&&i===0?players.indexOf(pair[0]):-1;
        lost.push(...players.splice(idx<0?pick(players.length):idx,1));
      }
      text+=lost.length?'Вылетели: '+lost.join(', ')+'.':'Пустая арена. Никто не вылетел!';
    }
    switch(action) {
      case 'ten':
        addTo(10*rule.times);players=shuffle(players);text='В сетке '+players.length+' окон. Найди первое!';break;
      case 'clone': {
        if(!players.length){text='Нет окон для клонирования.';break;}
        const copies=players.length*rule.times;
        if(players.length+copies>capacity){text='Недостаточно мест для всех копий. Лимит '+capacity+'.';break;}
        players=shuffle(Array.from({length:1+rule.times},()=>players).flat());
        text='Одноимённых копий: '+copies+'. Все окна перемешаны.';break;
      }
      case 'masks': {
        if(!players.length)addTo(2);
        for(let i=0;i<rule.times;i++){const order=shuffle(names);players=players.map((_,j)=>nickname(j,order));}
        text='Кто есть кто? Все получили новые имена.';break;
      }
      case 'jackpot':if(!players.length)addTo(2);break;
      case 'trash':text='В виртуальной корзине муляжей: '+rule.times+'.';break;
    }
    return {...rule,players,text};
  }
  const game={sectors,dares,names,nickname,capacity,challenges,plan,resolve,pick,shuffle,landing,underPin,motion,fresh,play};
  if(typeof module!=='undefined')module.exports=game;
  else root.Roulette=game;
})(globalThis);

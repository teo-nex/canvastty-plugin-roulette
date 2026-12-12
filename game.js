// The same draw, motion and arcade rules run in the iframe and in a PTY.
(function (root) {
  'use strict';
  const sectors = [
    ['jackpot','Джекпот','#ffbf3e','Всем достаются короны. И щит на следующий нокаут.'],
    ['ko','Нокаут','#ff6747','Случайный игрок выбывает. Вживую ты решаешь, закрывать ли его терминал.'],
    ['ten','Спавн ×10','#67d9c2','Десять игровых окон. В сборке Roulette автоматически перемешиваем все терминалы холста и ставим их в сетку.'],
    ['masks','Маскарад','#ba9df9','Раздаём окнам случайные прозвища. Угадай, кто теперь Баг.'],
    ['trash','Корзина','#ff8b4e','В аркаде исчезает муляж проекта. Вживую на Mac игра создаёт его и отправляет в Корзину.'],
    ['duel','Дуэль','#ffce50','Два окна выходят на дуэль. Одному достаётся корона, второму — синяк.'],
    ['shield','Щит','#82c2ff','Следующий нокаут сгорит. Щиты не складываются.'],
    ['clone','Клоны','#a2df82','Выпускаем ещё два окна, пока их меньше десяти.'],
    ['bomb','Бомба','#ff7a91','За 10 секунд набери код обезвреживания. Не успел — нокаут.'],
    ['boss','Тимлид','#96d5ff','На 90 секунд включается случайное правило для стрима. За соблюдением следит чат.'],
    ['bugs','Баги','#d9e761','Поймай шесть убегающих багов за 12 секунд. Проигрыш ведёт к нокауту.'],
    ['double','Дубль','#cd9bff','Ещё два вращения подряд. В бонусных раундах дубль превращается в щит.']
  ].map(([id,name,color,rule]) => ({id,name,color,rule}));
  const names = ['Баг','Бот','Краб','Лаг','Гусь','Кот','Кэш','Кек','Лут','Пинг'];
  const dares=['90 секунд без копипаста. Всё руками!', 'Объясняй каждую строчку, как на собеседовании.', 'Без подсказок ИИ. Только ты и компилятор.', 'Пиши левой рукой. Да, даже скобки.', 'Без мыши и трекпада. Только клавиатура.', '90 секунд без Backspace. Выкручивайся!', 'Кодишь и комментируешь как футбольный диктор.', 'Нельзя писать код. Надиктовывай агенту каждую правку.'];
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
  function fresh() { return {players:['01','02','03','04'], shield:false}; }
  function play(state, action) {
    let players = state.players.slice(), shield = state.shield, text;
    const add = count => {
      const options = shuffle(Array.from({length:10},(_,i)=>String(i+1).padStart(2,'0')).filter(v=>!players.includes(v)));
      players.push(...options.slice(0,Math.min(count,10-players.length)));
    };
    if (!players.length && ['masks','jackpot','duel'].includes(action)) add(2);
    switch(action) {
      case 'ten':
        players=shuffle(Array.from({length:10},(_,i)=>String(i+1).padStart(2,'0'))); text = 'Десять окон в сетке. Найди первое!'; break;
      case 'ko':
        if (shield) { shield=false; text='Щит принял удар. Все на месте.'; }
        else if (!players.length) text='Пустая арена. Никто не вылетел!';
        else { text='Окно '+players.splice(pick(players.length),1)[0]+' вылетело из игры.'; }
        break;
      case 'clone': {
        const before = players.length;
        add(Math.min(2,10-before));
        text = before === 10 ? 'Аншлаг! Все десять окон на месте.' : 'Прибавление в семье! +'+(players.length-before);
        break;
      }
      case 'masks':
        players=shuffle(names).slice(0,players.length); text='Кто есть кто? Все получили новые имена.'; break;
      case 'duel': {
        if (players.length<2) add(1);
        const [a,b] = shuffle(players);
        text=a+' против '+b+'. Победа за '+a+'!'; break;
      }
      case 'boss': text=dares[pick(dares.length)];break;
      case 'bomb':case 'bugs':case 'double': shield=true; text='Бонусный щит получен!';break;
      case 'shield': shield=true; text='Следующий нокаут тебе не страшен.'; break;
      case 'jackpot': shield=true; text='Всем по короне! Бонусом — щит.'; break;
      case 'trash': text='Проект «final_final_v7» улетел в виртуальную корзину.'; break;
      default: throw new Error('Unknown outcome');
    }
    return {players,shield,text};
  }
  const game = {sectors,dares,pick,shuffle,landing,underPin,motion,fresh,play};
  if (typeof module !== 'undefined') module.exports=game;
  else root.Roulette=game;
})(globalThis);

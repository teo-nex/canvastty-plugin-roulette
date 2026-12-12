'use strict';
window.Effects=(()=>{
  const $=id=>document.getElementById(id);
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  const stage=$('stage');
  const overlay=document.createElement('canvas');
  overlay.id='effect';overlay.width=overlay.height=640;
  $('machine').append(overlay);
  const c=overlay.getContext('2d');
  const ink='#16151a',ivory='#ffefd7',mint='#78e9c2',red='#ff6948',sun='#ffc444';
  const clamp=t=>Math.max(0,Math.min(1,t));
  const ease=t=>1-(1-clamp(t))**3;
  function box(x,y,w,h,fill,outline='',r=6){
    c.fillStyle=fill;c.beginPath();c.roundRect(x,y,w,h,r);c.fill();
    if(outline){c.strokeStyle=outline;c.lineWidth=5;c.stroke();}
  }
  function text(str,x,y,size,color){
    c.textAlign='center';c.textBaseline='middle';c.fillStyle=color;
    c.font='900 '+size+'px "Avenir Next Condensed","Helvetica Neue",Arial,sans-serif';
    c.fillText(str,x,y);
  }
  function pose(x,y,a,s,draw){
    c.save();c.translate(x,y);c.rotate(a);c.scale(s,s);draw();c.restore();
  }
  function shell(label,color){
    box(-60,-43,120,86,ink,color,9);
    box(-55,-38,110,14,color,'',3);
    for(let i=0;i<3;i++)box(-49+i*9,-34,5,5,ink,'',3);
    text(label,0,9,37,color);
  }
  function emblem(shape,tint,r){
    c.beginPath();
    for(let i=0;i<shape.length;i+=2)c.lineTo(shape[i]*r,shape[i+1]*r);
    c.closePath();c.fillStyle=tint;c.fill();c.strokeStyle=ink;c.lineWidth=5;c.stroke();
  }
  function scene(s,t,meta) {
    const k=ease(t*4),bounce=Math.sin(t*Math.PI*4)*(1-t);
    switch(s.id){
      case 'jackpot':
        pose(0,-25-190*(1-k)+bounce*18,bounce*.25,1,()=>{
          emblem([-1,-.6,-.47,-.15,0,-.92,.47,-.15,1,-.6,.72,.48,-.72,.48],sun,115);
          box(-85,40,170,22,sun,ink);text('◆',0,1,54,red);
        });
        for(let i=0;i<14;i++){
          const a=i/14*Math.PI*2+t;
          pose(Math.cos(a)*202,Math.sin(a)*165,a+t*4,k,()=>text('✦',0,0,37+i%3*7,sun));
        }
        break;
      case 'trash':{
        const fall=ease((t-.2)*2),rise=1-ease(t*5);
        pose(0,85+220*rise,0,1,()=>{box(-69,-41,138,110,ivory,ink);for(let i=-1;i<2;i++)box(i*36-5,-20,10,68,ink);});
        pose(0,-125+215*fall,fall*2.7,.98*(1-fall),()=>{
          box(-102,-52,85,40,sun,ink);box(-102,-31,204,97,sun,ink);text('final_final_v7',0,17,29,ink);
        });
        const lift=Math.sin(Math.PI*clamp((t-.08)/.65));
        pose(90*lift,31-130*lift,.9*lift,1,()=>{box(-80,-10,160,20,ivory,ink);box(-20,-26,40,16,ivory,ink);});
        break;
      }
      case 'ko':
        if(!meta.blocked) {
          const fly=clamp((t-.32)*1.6);
          pose(-300*fly, -210*Math.sin(fly*Math.PI)+220*fly,fly*-5,1.6*(1-fly),()=>shell('×_×',red));
          pose(270-230*ease(t*3)+160*fly,0,-.14,1,()=>{
            box(40,-48,85,100,ivory,ink);box(-35,-67,115,131,red,ink,40);box(-28,18,80,54,red,ink,26);
          });
          if(t>.28)text('K.O.!',0,-110,68,red);
          break;
        }
        // A shield replaces the knock-out when it actually protected a player.
      case 'shield':
        pose(0,-13,0,k+Math.max(0,bounce)*.15,()=>{
          emblem([-1,-.72,0,-1,1,-.72,.9,.28,0,1.13,-.9,.28],mint,112);
          text('✓',0,-1,124,ink);
        });
        c.strokeStyle=mint;c.lineWidth=8*(1-t);c.beginPath();c.arc(0,0,146+100*t,0,Math.PI*2);c.stroke();
        break;
      case 'duel':
        for(const side of [-1,1]){
          const out=side===1?ease((t-.5)*3):0;
          pose(side*(84+175*(1-k)+88*out),out*122,.58*out,1.2-.5*out,()=>shell(side===1?'B':(t>.5?'MVP':'A'),side===1?red:mint));
        }
        text(t>.48?'♛':'VS',t>.48?-84:0,-109,80,sun);
        break;
      case 'clone':
        for(const side of [-1,1])pose(side*98*ease((t-.15)*3),side*31*Math.sin(t*7),side*.17,k*1.35,()=>shell('A',mint));
        break;
      case 'ten':case 'masks':
        for(let i=0;i<10;i++){
          const a=i*Math.PI/5+t*6,slide=ease((t-.04*i)*2.1);
          const x=105*(i%5-2),y=i<5?-49:49;
          pose(x*slide+190*Math.cos(a)*(1-slide),y*slide+175*Math.sin(a)*(1-slide),1-slide,.8,
            ()=>shell(s.id==='ten'?String(i+1):['Бот','Кек','Гусь','Лаг','Кот','Краб','Лут','Пинг','Баг','Кэш'][i],Roulette.sectors[i].color));
        }
        break;
      case 'bomb':
        pose(0,0,-.24+bounce*.2,k,()=>{
          box(-70,-104,140,38,sun,ink);box(-103,-82,206,168,red,ink,28);
          box(-82,-45,164,92,ink);text('00:'+String(Math.ceil(10-10*t)).padStart(2,'0'),0,2,57,ivory);
        });
        break;
      case 'bugs':
        for(let i=0;i<6;i++){
          const a=i*6.28/6+t*2,r=155*(.7+Math.sin(7*t+i)*.3);
          pose(r*Math.sin(a),r*Math.cos(a),.3*Math.sin(t*19+i),k,()=>{box(-33,-27,66,54,s.color,ink,22);text('>_<',0,0,27,ink);});
        }
        break;
      case 'boss':
        pose(0,-35,-.1+bounce*.2,k,()=>{box(-148,-98,296,195,ivory,ink,14);box(-84,-112,168,34,s.color,ink);text('CODE REVIEW',0,-37,37,ink);
          for(let i=0;i<3;i++)box(-106,i*20-10,185+15*(i%2),9,ink);});
        pose(52,42,.16,ease((t-.3)*7),()=>{box(-137,-43,274,86,red,ink);text('ПЕРЕДЕЛАТЬ',0,1,39,ink);});
        break;
      case 'double':
        for(const side of [-1,1])pose(side*112*ease((t-.15)*3),-10,side*.18,k,()=>{box(-78,-89,156,178,s.color,ink,18);text('×2',0,0,76,ink);});
        break;
    }
  }
  async function show(s,meta={}) {
    overlay.hidden=false;overlay.dataset.effect=s.id;
    const began=performance.now(),duration=reduce.matches?380:1640;
    return new Promise(resolve=>{
      function frame(now) {
        const t=clamp((now-began)/duration);
        c.clearRect(0,0,640,640);
        if(t===1){overlay.hidden=true;overlay.removeAttribute('data-effect');resolve();return;}
        c.save();c.translate(320,320);c.globalAlpha=reduce.matches?1:Math.min(1,t*9,(1-t)*7);
        c.beginPath();c.arc(0,0,278,0,2*Math.PI);c.clip();c.fillStyle='#111016ed';c.fill();
        scene(s,reduce.matches?.68:t,meta);
        text(s.name.toUpperCase(),0,213,39,s.color);
        c.restore();requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    });
  }
  function challenge(id,pair=[]) {
    return new Promise(resolve=>{
      const bomb=id==='bomb',duel=id==='duel',seconds=bomb?10:duel?5:12;
      const area=document.createElement('section');area.className='challenge';
      const code=bomb?Array.from({length:6},()=>Roulette.pick(10)).join(''):'';
      area.innerHTML='<div class="challengeHead"><strong></strong><time></time></div><div class="zone"></div><button class="giveUp">Сдаться</button>';
      stage.append(area);
      const zone=area.querySelector('.zone'),head=area.querySelector('strong'),time=area.querySelector('time');
      let left=6,done=false,nextMove=0;
      const deadline=performance.now()+seconds*1000;
      function finish(ok){
        if(done)return;
        done=true;area.remove();resolve(ok && performance.now()<deadline);
      }
      area.querySelector('.giveUp').onclick=()=>finish(false);
      let updateRace;
      if(duel){
        let score=0;
        head.textContent='Дуэль · до 7';
        const meter=document.createElement('div'),tap=document.createElement('button');
        meter.className='duelRace';tap.className='duelTap';
        tap.textContent='УДАР · 0 / 7';
        updateRace=now=>{
          const rival=Math.max(0,Math.floor(7*(1-(deadline-now)/5000)));
          meter.textContent=(pair[0]||'Ты').slice(0,14)+' '+score+' : '+rival+' '+(pair[1]||'Бот').slice(0,14);
        };
        tap.onclick=()=>{tap.textContent='УДАР · '+(++score)+' / 7';if(score>=7)finish(true);};
        zone.append(meter,tap);
      }else if(bomb){
        head.textContent='Обезвредь бомбу';
        const sample=document.createElement('b'),input=document.createElement('input');
        sample.textContent=code;input.maxLength=6;input.inputMode='numeric';input.autocomplete='off';input.placeholder='••••••';
        input.setAttribute('aria-label','Введи шесть цифр');zone.append(sample,input);
        input.oninput=()=>{input.value=input.value.replace(/\D/g,'');if(input.value===code)finish(true);};
        input.focus();
      }else{
        head.textContent='Поймай баги · 6';
        for(let i=0;i<6;i++) {
          const bug=document.createElement('button');bug.className='bug';bug.dataset.phase=String(i);bug.textContent='>_<';
          bug.setAttribute('aria-label','Баг '+(i+1));bug.style.background=Roulette.sectors[i].color;
          bug.onclick=()=>{bug.remove();left--;head.textContent='Поймай баги · '+left;if(!left)finish(true);};zone.append(bug);
        }
      }
      function update(now) {
        if(done)return;
        if(now>=deadline){finish(false);return;}
        time.textContent=((deadline-now)/1000).toFixed(1)+' c';
        if(duel)updateRace(now);
        if(!bomb && !duel && now>nextMove){
          const order=Roulette.shuffle([0,1,2,3,4,5]);
          [...zone.children].forEach((el,i)=>{
            const pos=order[i];
            el.style.left='calc('+((pos%3+.5)*100/3)+'% - 21px)';
            el.style.top='calc('+((Math.floor(pos/3)+.5)*50)+'% - 17px)';
          });
          nextMove=reduce.matches?Infinity:now+1250;
        }
        if(!duel && !bomb && !reduce.matches){
          [...zone.children].forEach(el=>{
            const i=Number(el.dataset.phase);
            el.style.transform='translate('+Math.sin(now/290+i*2)*Math.min(14,zone.clientWidth/28)+'px,'+Math.cos(now/340+i*3)*Math.min(11,zone.clientHeight/18)+'px)';
          });
        }
        requestAnimationFrame(update);
      }
      requestAnimationFrame(update);
    });
  }
  return {show,challenge};
})();

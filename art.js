'use strict';
window.Art = (() => {
  const TAU = Math.PI*2, ink='#1c1a20', white='#ffefcf';
  const wheel = document.querySelector('#wheel'), pin = document.querySelector('#pin');
  const rim = document.createElement('canvas'), disk = document.createElement('canvas');
  const ctx=wheel.getContext('2d');
  ctx.setTransform(2,0,0,2,640,640);
  let entries, step;
  function layer(element) {
    element.width=element.height=1280;
    const c=element.getContext('2d');
    c.setTransform(2,0,0,2,640,640);
    return c;
  }
  function dot(c,x,y,r,color) {
    c.beginPath(); c.arc(x,y,r,0,TAU); c.fillStyle=color; c.fill();
  }
  function ring(c,r,color,width) {
    c.beginPath(); c.arc(0,0,r,0,TAU); c.strokeStyle=color; c.lineWidth=width; c.stroke();
  }
  const glyphs={
    bomb:'M-24 0L-15-12H-8V-18H7V-11L15-20H23V-14H18L12-7L20 0V15L10 25H-15L-24 15Z M-15 2V12H-10V2Z',
    boss:'M-24-9H-10V-19H10V-9H24V19H-24Z M-5-14V-9H5V-14Z M-20 1H-4V-2H4V1H20V6H4V9H-4V6H-20Z',
    bugs:'M-14-20L-9-24L-3-16H3L9-24L14-20L10-13L15-8L21-14L25-10L17-2H25V4H17L25 12L21 16L15 10L8 21H-8L-15 10L-21 16L-25 12L-17 4H-25V-2H-17L-25-10L-21-14L-15-8L-10-13Z M-10-7V-1H-4V-7Z M4-7V-1H10V-7Z M-2 4V17H2V4Z',
    double:'M-25-19L-2 0L-25 19Z M0-19L23 0L0 19Z',
    jackpot:'M-30-14L-15-3 0-23 15-3 30-14 23 14H-23Z M-21 18H21V25H-21Z',
    ko:'M-25-10L-17-22H17L25-10V9L14 14V23H-14V14L-25 9Z M-18-8V3H-6V-8Z M6-8V3H18V-8Z M-3 4H3V10H-3Z M-8 16V23H-4V16Z M4 16V23H8V16Z',
    ten:'M-24-24H-3V-3H-24Z M3-24H24V-3H3Z M-24 3H-3V24H-24Z M3 3H24V24H3Z',
    masks:'M-26 20V-8Q-26-26 0-26T26-8V22L14 14 0 23-14 14Z M-16-9V3H-7V-9Z M6-9V3H15V-9Z',
    trash:'M-22-12H22L18 26H-18Z M-10-6L-8 19H-3L-5-6Z M5-6L3 19H8L10-6Z M-26-15V-22H-9V-27H9V-22H26V-15Z',
    shield:'M0-27L25-18V-2Q23 19 0 29Q-23 19-25-2V-18Z M0-18V19Q16 10 16-2V-12Z',
    clone:'M-23-23H11V-16H-16V11H-23Z M-11-11H24V24H-11Z M-5-5V18H18V-5Z'
  };
  function prepare(sectors) {
    entries=sectors; step=TAU/sectors.length;
    const base=layer(rim), c=layer(disk);
    dot(base,0,5,313,'#09090d');
    dot(base,0,0,310,white); dot(base,0,0,306,ink);
    ring(base,301,'#62554a',1.8);
    for(let i=0;i<48;i++){
      const a=TAU*i/48, x=292*Math.cos(a),y=292*Math.sin(a);
      dot(base,x,y,6.6,'#080810');dot(base,x,y,5,i%2 ? '#f7964b':white);
      dot(base,x-1,y-1,2.1,i%2?'#ffcd81':'#fff');
    }
    dot(c,0,0,278,ink);
    for (const [i,s] of entries.entries()) {
      c.save(); c.rotate(step*i);
      c.beginPath(); c.moveTo(0,0); c.arc(0,0,275,-Math.PI/2-step/2,-Math.PI/2+step/2);
      c.closePath(); c.fillStyle=s.color; c.fill();c.strokeStyle=ink;c.lineWidth=5;c.stroke();
      c.save();c.clip();
      // Screen-printed edge, baked once per selection.
      for(let y=-276;y<-230;y+=6) for(let x=-270;x<=270;x+=6) {
        const d=Math.hypot(x,y);
        if(d>247) dot(c,x,y,Math.min(1.7,(d-247)*.067),'#2517224d');
      }
      c.restore();
      c.fillStyle=ink; c.textAlign='center'; c.textBaseline='middle';
      c.font='1000 29px "Avenir Next Condensed","Arial Narrow","Helvetica Neue",Arial,sans-serif';
      c.fillText(s.name.toUpperCase(),0,-215,Math.min(169,1170/entries.length));
      c.translate(0,-148);
      if(entries.length>10)c.scale(.86,.86);
      if(s.id==='duel'){
        c.font='italic 1000 52px "Avenir Next Condensed","Helvetica Neue",Arial,sans-serif';
        c.fillText('VS',-2,2);
      } else c.fill(new Path2D(glyphs[s.id]),'evenodd');
      if(s.id==='jackpot') for(const [x,y] of [[-30,-18],[0,-26],[30,-18]])dot(c,x,y,4.7,ink);
      c.restore();
    }
    ring(c,274,ink,5);
    for (let i=0;i<entries.length;i++) {
      const a=(i-.5)*step-Math.PI/2, x=266*Math.cos(a),y=266*Math.sin(a);
      dot(c,x,y,9,ink);dot(c,x,y,5,white);
    }
    dot(c,0,0,83,ink);ring(c,76,white,2.5);
    wheel.setAttribute('aria-label','Секторы колеса — '+entries.map(s=>s.name).join(', '));
  }
  function paint(angle,kick=0) {
    ctx.clearRect(-320,-320,640,640);
    ctx.drawImage(rim,-320,-320,640,640);
    ctx.save();ctx.rotate(angle*Math.PI/180);
    ctx.drawImage(disk,-320,-320,640,640);
    ctx.restore();pin.style.transform='rotate('+(-kick*22)+'deg)';
  }
  function face(mood) {
    const c=document.querySelector('#face').getContext('2d');
    c.clearRect(0,0,176,112);
    c.save();c.scale(4,4);
    const rect=(color,x,y,w,h)=>{c.fillStyle=color;c.fillRect(x,y,w,h);};
    const black='#110f18', lavender=mood==='ko'?'#ff795e':mood==='jackpot'?'#ffd060':'#b99aff';
    // Little CRT imp.
    rect(black,6,6,32,20);rect(black,4,8,36,16);
    for (const x of [6,32]) {
      rect(black,x,1,6,9);rect(black,x===6?10:28,4,6,5);
      rect(lavender,x+2,3,2,5);rect(lavender,x===6?10:30,6,4,3);
    }
    rect('#755597',8,9,28,16);rect(lavender,6,10,32,12);rect(lavender,8,8,28,16);
    rect('#fff4e4',9,8,9,1);
    rect(black,9,11,26,10);rect(black,11,10,22,12);
    const green=mood==='ko'?'#ff8366':'#9af2c4';
    for (const x of [13,26]){
      if(mood==='ko')for(let j=0;j<5;j++){rect(green,x+j,12+j,1,1);rect(green,x+4-j,12+j,1,1);}
      else if(mood==='spin'){rect(green,x,13,5,2);}
      else if(mood==='jackpot'){rect(green,x,14,5,1);rect(green,x+2,12,1,5);}
      else {rect(green,x+1,12,3,5);rect(white,x+1,12,1,2);}
    }
    rect(green,19,mood==='ko'?18:19,6,1);
    rect(green,18,mood==='ko'?19:18,1,1);rect(green,25,mood==='ko'?19:18,1,1);
    for (const [x,y] of [[1,16],[41,5],[42,22]]){rect('#ffd25d',x,y-2,1,5);rect('#ffd25d',x-2,y,5,1);}
    c.restore();
  }
  function burst(color,jackpot) {
    const canvas=document.querySelector('#fx'),c=canvas.getContext('2d');
    canvas.width=innerWidth;canvas.height=innerHeight;
    const particles=Array.from({length:jackpot?165:50},(_,i)=>({
      x:canvas.width*(i%2), y:canvas.height*.8,
      dx:(i%2?-1:1)*(.05+.6*Math.random())*canvas.width,
      dy:-(.5+1.6*Math.random())*canvas.height,fill:[white,color,'#ffb647','#77edd0'][i%4]
    }));
    const start=performance.now();
    function draw(now){
      c.clearRect(0,0,canvas.width,canvas.height);
      const t=(now-start)/1000;
      if(t>1.45)return;
      for(const p of particles) {
        c.save();c.globalAlpha=Math.max(0,Math.min(1,(1.45-t)*3));
        c.translate(p.x+t*p.dx,p.y+p.dy*t+canvas.height*1.35*t*t);c.rotate(p.dx*t*.02);
        c.fillStyle=p.fill;c.fillRect(-3,-6,6,12);c.restore();
      }
      requestAnimationFrame(draw);
    }
    requestAnimationFrame(draw);
  }
  return {prepare,paint,face,burst};
})();

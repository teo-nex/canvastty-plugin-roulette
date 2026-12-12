"""Render and audit all 12 actual wheel paths at normal animation speed in an isolated fixture."""
from pathlib import Path
import sys, json, shutil, tempfile
from playwright.sync_api import sync_playwright
base=Path(__file__).resolve().parents[1]
folder=Path(sys.argv[1]).resolve()
folder.mkdir(exist_ok=True,parents=True)
binary=next((Path.home()/'Library/Caches/ms-playwright').glob('chromium_headless_shell-*/chrome-headless-shell-*/chrome-headless-shell'),None)
with sync_playwright() as pw, tempfile.TemporaryDirectory() as work:
    loc=Path(work)
    for name in ['index.html','game.js','style.css','effects.js','stream.js','art.js','app.js']:
        shutil.copy(base/name,loc/name)
    # Expose only in the test copy so previews can be selected deterministically.
    app=loc/'app.js'
    app.write_text(app.read_text().replace('  init();',"""  window.fixture={spin,stopIndex:()=>g.underPin(angle,entries.length),board:()=>board,round:()=>round};
  init();"""))
    browser=pw.chromium.launch(headless=True,executable_path=str(binary) if binary else None)
    tab=browser.new_page(viewport={'width':864,'height':536},reduced_motion='no-preference')
    errors=[]
    tab.on('pageerror',lambda e: errors.append(str(e)))
    tab.goto((loc/'index.html').as_uri(),wait_until='networkidle')
    tab.evaluate("""() => {
      const fx=document.querySelector('#effect'),raw=Art.paint;
      Art.paint=(angle,k)=>{if(window.framesSeen)framesSeen.wheel.add(Math.round(angle));raw(angle,k)};
      const sample=()=>{
        if(window.framesSeen && fx.dataset.effect){
          const ctx=fx.getContext('2d');
          const data=ctx.getImageData(110,110,420,420).data;
          let hash=0; for(let i=0;i<data.length;i+=388)hash=(Math.imul(hash,31)+data[i])|0;
          framesSeen.fx.add(hash);
        }
        requestAnimationFrame(sample);
      };
      requestAnimationFrame(sample);
    }""")
    names=tab.evaluate('()=>Roulette.sectors.map(s=>s.id)')
    audit=[]
    for i,name in enumerate(names):
        tab.evaluate("""i=>{
            window.framesSeen={wheel:new Set(),fx:new Set()};
            window.run=fixture.spin('Просмотр',Roulette.sectors[i]);
        }""",i)
        tab.wait_for_function("()=>framesSeen.fx.size>=5",timeout=12000)
        tab.wait_for_timeout(500)
        tab.screenshot(path=folder/(name+'.png'))
        tab.evaluate("()=>window.run")
        stats=tab.evaluate("""i=>({
          sector:Roulette.sectors[i].id,wheelPositions:framesSeen.wheel.size,distinctEffectFrames:framesSeen.fx.size,
          result:document.querySelector('#headline').textContent,correct:fixture.stopIndex()===i &&
          document.querySelector('#headline').textContent===Roulette.sectors[i].name,
          unlocked:!document.querySelector('#spin').disabled && document.querySelector('#effect').hidden,
          layout:document.querySelector('#panel').scrollHeight<=document.querySelector('#panel').clientHeight,
          noRoundSpent:fixture.round()===0
        })""",i)
        print(stats,flush=True)
        audit.append(stats)
        (folder/'scenes.json').write_text(json.dumps(audit,ensure_ascii=False,indent=2))
    assert not errors,errors
    assert all(r['correct'] and r['unlocked'] and r['layout'] and r['noRoundSpent'] and r['wheelPositions']>10 and r['distinctEffectFrames']>=5 for r in audit)
    browser.close()

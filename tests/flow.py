"""Integration with local fixtures. No requests to DA or to a real user workspace."""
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
    app=loc/'app.js'
    app.write_text(app.read_text().replace('  init();',"""  window.fixture={spin,board:()=>board,round:()=>round,history:()=>history,bonuses:()=>bonuses};
  init();"""))
    browser=pw.chromium.launch(headless=True,executable_path=str(binary) if binary else None)
    tab=browser.new_page(viewport={'width':864,'height':536},reduced_motion='reduce')
    errors=[]
    tab.on('pageerror',lambda e: errors.append(str(e)))
    tab.goto((loc/'index.html').as_uri(),wait_until='networkidle')
    tab.evaluate("""() => {
      const pick=Roulette.pick;
      Roulette.pick=n=>n===12?window.target:pick(n);
      window.play=id=>{window.target=Roulette.sectors.findIndex(s=>s.id===id);window.pending=fixture.spin();};
      window.fire=id=>document.getElementById(id).click();
    }""")
    tab.evaluate("()=>fire('donate')")
    for width,height in [(864,536),(354,354)]:
        tab.set_viewport_size(dict(width=width,height=height))
        tab.screenshot(path=folder/f'donation-{width}.png')
        assert tab.evaluate("""()=>{const r=document.getElementById('actions').getBoundingClientRect();
           return r.bottom<=innerHeight && r.left>=0 && r.right<=innerWidth;}""")
    tab.set_viewport_size(dict(width=864,height=536))
    tab.evaluate("()=>fire('cancel')")
    for game in ['bomb','bugs']:
        tab.evaluate("id=>play(id)",game)
        tab.wait_for_selector('.challenge')
        if game=='bomb':
            tab.evaluate("""()=>{const el=document.querySelector('.zone input');el.value=document.querySelector('.zone b').textContent;el.dispatchEvent(new Event('input'));}""")
        else:
            tab.evaluate("()=>document.querySelectorAll('.bug').forEach(b=>b.click())")
        tab.evaluate('()=>pending')
        assert tab.evaluate('()=>fixture.board().shield && fixture.board().players.length===4')
        tab.evaluate("id=>play(id)",game)
        tab.wait_for_selector('.challenge')
        if game=='bugs': tab.evaluate("()=>document.querySelector('.giveUp').click()")
        tab.evaluate('()=>pending')
        assert tab.evaluate('()=>!fixture.board().shield && fixture.board().players.length===4')
        print(game, 'win and loss OK, shield consumed',flush=True)
    tab.evaluate("()=>play('bugs')")
    tab.wait_for_selector('.challenge')
    tab.evaluate("()=>document.querySelector('.giveUp').click()")
    tab.evaluate('()=>pending')
    assert tab.evaluate('()=>fixture.board().players.length===3')
    tab.evaluate("()=>play('boss')")
    tab.evaluate('()=>pending')
    assert tab.evaluate("""()=>!document.querySelector('#dare').hidden && document.querySelector('#dare').textContent.startsWith('90')""")
    print('loss without shield OK, 90s challenge visible',flush=True)
    tab.evaluate("()=>play('double')")
    tab.evaluate('()=>pending')
    assert tab.evaluate('()=>fixture.bonuses()===2 && document.getElementById("spin").disabled')
    tab.wait_for_function('()=>fixture.round()===9 && !document.getElementById("spin").disabled',timeout=9000)
    assert tab.evaluate('()=>fixture.bonuses()===0 && fixture.board().shield')
    print('two bonus rounds, nested double awards shield OK',flush=True)
    tab.evaluate("""()=>{fire('settings');document.querySelector('#actions .danger').click();
    document.querySelector('#actions button:last-child').click();}""")
    assert tab.evaluate('()=>document.querySelectorAll("#body input:checked").length===7')
    print("seven-sector preset OK",flush=True)
    assert not errors,errors
    browser.close()

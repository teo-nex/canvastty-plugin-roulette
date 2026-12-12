"""Normal motion, hit testing, audio and project controls on a disposable board."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import tempfile, wave

root=Path(__file__).resolve().parents[1]
binary=next((Path.home()/'Library/Caches/ms-playwright').glob(
    'chromium_headless_shell-*/chrome-headless-shell-*/chrome-headless-shell'),None)
with sync_playwright() as pw, tempfile.TemporaryDirectory() as work:
    browser=pw.chromium.launch(headless=True,executable_path=str(binary) if binary else None)
    tab=browser.new_page(viewport={'width':864,'height':576},reduced_motion='no-preference')
    errors=[]
    tab.on('pageerror',lambda e: errors.append(str(e)))
    tab.add_init_script("""(() => {
        let name='';
        window.audioEvents=[];
        const play=AudioBufferSourceNode.prototype.start;
        AudioBufferSourceNode.prototype.start=function(...args){
            const result=play.apply(this,args);audioEvents.push(this.buffer.duration);return result;
        };
        window.CanvasTTYPlugin={
            request:async()=>({nativeCodeTrusted:true,rouletteGrid:true,rouletteV2:true}),
            storage:{get:async()=>null,set:async()=>{}},
            service:{request:async(s,method)=>{
                if(method==='status')return {players:[],shield:false};
                if(method==='da.status')return {phase:'off',pending:0};
                if(method==='project.choose')name='disposable';
                if(method==='project.clear')name='';
                if(method.startsWith('project.'))return {name,choosing:false};
                throw Error(method);
            }}
        };
    })()""")
    tab.goto((root/'index.html').as_uri())
    tab.evaluate("""() => {
        const pick=Roulette.pick;
        Roulette.pick=n=>n===12?Roulette.sectors.map(x=>x.id).indexOf(window.nextSector):pick(n);
        window.nextSector='bugs';
    }""")
    tab.click('#spin')
    tab.wait_for_selector('.bug')
    loc=tab.locator('.bug')
    assert loc.count()==6
    def coords():
        return loc.evaluate_all("els=>els.map(e=>{const b=e.getBoundingClientRect();return [b.x,b.y]})")
    initial=coords()
    tab.wait_for_timeout(450)
    assert all(a!=b for a,b in zip(initial,coords()))
    for count in range(6,0,-1):
        assert loc.count()==count
        b=loc.first.bounding_box()
        tab.mouse.click(b['x']+b['width']/2,b['y']+b['height']/2)
    tab.wait_for_selector('#spin:enabled')
    assert 'ЩИТ' in tab.inner_text('#guard')
    print('Six moving targets, six mouse hits, shield OK')
    clip=Path(work)/'music.wav'
    with wave.open(str(clip),'wb') as sound:
        sound.setparams((1,2,16000,0,'NONE',''))
        sound.writeframes(bytes(32000))
    tab.emulate_media(reduced_motion='reduce')
    tab.click('#settings')
    tab.set_input_files('input[type=file]',str(clip))
    tab.get_by_text('Джекпот · music.wav').wait_for()
    tab.click('#cancel')
    tab.evaluate("()=>{window.nextSector='jackpot'}")
    for on in (True,False):
        if not on:tab.click('#sound')
        tab.click('#spin')
        tab.wait_for_selector('#spin:enabled')
        assert tab.evaluate('()=>audioEvents')==[1]
    print('File picker, music, mute OK')
    def button(name):
        tab.get_by_role('button',name=name,exact=True).click()
    def choose():
        tab.click('#manage')
        button('Корзина…')
        button('Выбрать проект…')
        tab.wait_for_selector('#shell.armed')
        assert 'disposable' in tab.get_attribute('#manage','title')
        assert '⚠' in tab.evaluate("""() => getComputedStyle(document.getElementById('manage'),'::before').content""")
    tab.click('#live')
    button('Включить')
    choose()
    button('Вернуть муляж')
    tab.wait_for_selector('#shell:not(.armed)')
    button('Назад')
    tab.click('#cancel')
    choose()
    tab.click('#cancel')
    tab.click('#arcade')
    tab.wait_for_selector('#shell:not(.armed)')
    tab.click('#live')
    button('Включить')
    assert not tab.locator('#shell.armed').count()
    assert not errors,errors
    print('Pick, reset, auto-disarm on arcade switch OK (mock host)')
    browser.close()

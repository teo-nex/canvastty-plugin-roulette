"""Drive connection controls without opening a browser login or contacting a provider."""
from pathlib import Path
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
binary = next((Path.home()/'Library/Caches/ms-playwright').glob(
    'chromium_headless_shell-*/chrome-headless-shell-*/chrome-headless-shell'), None)
with sync_playwright() as pw:
    browser = pw.chromium.launch(headless=True, executable_path=str(binary) if binary else None)
    tab = browser.new_page(viewport={'width': 864, 'height': 536}, reduced_motion='reduce')
    tab.set_default_timeout(4000)
    errors = []
    tab.on('pageerror', lambda e: errors.append(str(e)))
    tab.add_init_script("""(() => {
        let state = {phase:'off',pending:0};
        window.tape = [];
        window.trust = false;
        window.CanvasTTYPlugin = {
            storage:{get:async()=>null, set:async()=>{}},
            secrets:{set:async k=>tape.push('save '+k),delete:async k=>tape.push('forget '+k)},
            request:async(method, params)=>{
                if(method==='host.getContext') return {nativeCodeTrusted:trust,rouletteGrid:true};
                tape.push(params?.url || method);
            },
            service:{request:async(s,method,p)=>{
                if(method==='status')return {players:[],shield:false};
                if(method==='da.status')return state;
                tape.push(method);
                if(method==='da.off')return state={phase:'off',pending:0};
                if(method==='da.oauth')return state={phase:'auth',source:'da',message:'test',url:'https://example.invalid/login'};
                if(method==='da.token')return state={phase:'connected',pending:0,source:'da',total:10000,progress:0,currency:'RUB'};
                throw Error(method);
            }}
        };
    })()""")
    tab.goto((root/'index.html').as_uri())
    click=tab.click
    def button(name):
        tab.get_by_role('button',name=name,exact=True).click()

    click('#live')
    button('Включить')
    button('Открыть настройки')
    assert tab.evaluate('()=>tape[0]') == 'canvas.rouletteSettings'
    tab.evaluate('()=>{window.trust=true}')
    click('#donate')
    button('Регистрация приложения ↗')
    assert tab.evaluate('()=>tape.at(-1)')=='https://www.donationalerts.com/application/clients'
    tab.fill('input[autocomplete=off]:visible >> nth=-1','111')
    button('Подключить')
    click('#goalbar')
    button('К игре')
    click('#donate')
    button('Отключить')
    assert tab.locator('#goalbar').is_hidden()
    click('#donate')
    selects=tab.locator('.funding select')
    selects.first.select_option('sum')
    selects.nth(1).select_option('RUB')
    tab.fill('input[type=number]','100')
    selects.last.select_option('token')
    tab.fill('input[type=password]','dummy-not-a-token')
    button('Подключить')
    assert '100 RUB' in tab.locator('#goalbar').text_content()
    click('#goalbar')
    button('Отключить')
    click('#donate')
    button('Забыть сохранённый токен')
    assert tab.evaluate('()=>tape.slice(2)')==[
        'da.oauth','https://example.invalid/login','da.off','save donationalerts',
        'da.token','da.off','forget donationalerts']
    assert not errors,errors
    print('Host settings, registration, OAuth, return, disconnect, token form and forget OK (mock SDK)')
    browser.close()

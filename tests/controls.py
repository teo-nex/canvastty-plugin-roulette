"""Click the shipped UI in Chromium. Only the sequence of random draws is fixed."""
from pathlib import Path
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
binary = next((Path.home()/'Library/Caches/ms-playwright').glob(
    'chromium_headless_shell-*/chrome-headless-shell-*/chrome-headless-shell'), None)
with sync_playwright() as pw:
    browser = pw.chromium.launch(headless=True, executable_path=str(binary) if binary else None)
    tab = browser.new_page(viewport={'width': 864, 'height': 536}, reduced_motion='reduce')
    tab.set_default_timeout(5000)
    errors = []
    tab.on('pageerror', lambda e: errors.append(str(e)))
    tab.goto((root/'index.html').as_uri())
    tab.evaluate("""() => {
      const pick = Roulette.pick;
      window.queue = [];
      Roulette.pick = n => n===12 && queue.length ? Roulette.sectors.map(x=>x.id).indexOf(queue.shift()) : pick(n);
    }""")
    L = tab.locator
    click = tab.click
    def button(name):
        tab.get_by_role('button', name=name, exact=True).click()
    def shown(selector):
        return L(selector).text_content()
    def wait_ready():
        tab.wait_for_selector('#spin:enabled', timeout=13000)
        assert not L('dialog').is_visible()
        assert L('#effect').is_hidden()
        assert not errors, errors
    def play(name, how='#spin', challenge=None):
        queue = [name]
        tab.evaluate('(ids)=>queue.push(...ids)', queue)
        if how == 'Space':
            tab.evaluate('()=>document.activeElement.blur()')
            tab.keyboard.press('Space')
        elif how == '#wheel':
            click('#wheel', position={'x':90,'y':180})
        else:
            click(how)
        assert L('#spin').is_disabled()
        if challenge=='win':
            tab.wait_for_selector('.challenge')
            if name=='bomb':
                tab.fill('.zone input',shown('.zone b'))
            elif name=='duel':
                for _ in range(7):
                    click('.duelTap')
            else:
                for _ in range(6):
                    L('.bug').first.click()
        elif challenge=='lose':
            button('Сдаться')
        wait_ready()
        assert tab.evaluate('()=>queue.length') == 0
        assert shown('#headline') == tab.evaluate('id=>Roulette.sectors.find(x=>x.id===id).name',queue[-1])
        print(name, how, challenge or '', shown('#total'), shown('#guard'), shown('#message'), flush=True)

    for on in ['false','true']:
        click('#sound')
        assert L('#sound').get_attribute('aria-pressed') == on
    click('#history')
    assert not L('#body .row').count()
    click('#cancel')
    click('#live')
    button('Назад')
    click('#live')
    button('Включить')
    button('Понятно')
    click('#pty')
    button('Назад')
    click('#pty')
    button('Открыть')
    button('Понятно')
    click('#arcade')
    click('#settings')
    button('Адский')
    assert L('#body input:checked').count() == 7
    button('Применить')
    click('#settings')
    assert L('#body input:checked').count() == 7
    button('Все')
    for i in range(11):
        L('#body input').nth(i).uncheck()
    assert tab.get_by_role('button',name='Применить').is_disabled()
    button('Все')
    button('Применить')
    for i in range(12):
        click('#settings')
        L('#body .preview').nth(i).click()
        wait_ready()
        assert shown('#round') == 'РАУНД 01'
        assert shown('#total')=='4/10' and not shown('#guard')
        assert shown('#headline') == tab.evaluate('i=>Roulette.sectors[i].name',i)
    print('Sound, modes, terminal help, presets, minimum, 12 preview buttons OK', flush=True)
    play('jackpot','#hub')
    assert L('#players .win').count()==4
    play('shield','Space')
    play('ko','#wheel')
    assert not shown('#guard') and shown('#total')=='4/10'
    play('ko')
    assert shown('#total')=='3/10'
    play('clone')
    assert shown('#total')=='6/10'
    play('ten')
    assert shown('#total')=='10/10'
    play('masks')
    assert len(set(L('#players .active').all_text_contents()))==10
    play('duel',challenge='win')
    assert shown('#guard') and L('#players .win').count()==1
    play('trash')
    assert 'Щит' in shown('#message')
    play('trash')
    assert 'виртуальной' in shown('#message')
    for name in ['bomb','bugs','duel']:
        play(name,challenge='win')
        assert shown('#guard')
        play('masks')
        assert not shown('#guard')
        play(name,challenge='lose')
    assert shown('#total')=='6/10'
    play('double')
    assert '×2' in shown('#guard')
    tab.wait_for_timeout(2400)
    assert '×2' in shown('#guard')
    play('ko')
    assert not shown('#guard') and shown('#total')=='4/10'
    click('#history')
    rows=L('#body .row').all_text_contents()
    assert len(rows)==21 and 'Нокаут' in rows[0] and 'Дубль' in rows[1]
    button('Очистить историю')
    click('#history')
    assert not L('#body .row').count()
    tab.keyboard.press('Escape')
    play('boss')
    assert L('#dare').is_visible()
    click('#manage')
    button('Назад')
    click('#manage')
    L('#actions').get_by_role('button',name='Заново').click()
    assert L('#dare').is_hidden() and shown('#total')=='4/10'
    click('#donate')
    L('.funding select').nth(0).select_option('sum')
    assert L('input[type=number]').is_visible()
    L('.funding select').last.select_option('token')
    assert L('input[type=password]').is_visible()
    L('.funding select').last.select_option('oauth')
    button('Подключить')
    button('Понятно')
    click('#donate')
    tab.evaluate("()=>queue.push('shield')")
    button('Тест цели')
    wait_ready()
    assert shown('#guard')
    print('History, double order, reset, DA settings & offline goal OK',flush=True)
    browser.close()

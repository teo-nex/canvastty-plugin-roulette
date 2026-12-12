"""Render our own local fixture, no desktop browser or real CanvasTTY state."""
from pathlib import Path
import sys
from playwright.sync_api import sync_playwright
base = Path(__file__).resolve().parents[1]
folder = Path(sys.argv[1])
folder.mkdir(exist_ok=True,parents=True)
binary = next((Path.home() / 'Library/Caches/ms-playwright').glob('chromium_headless_shell-*/chrome-headless-shell-*/chrome-headless-shell'),None)
with sync_playwright() as pw:
    browser = pw.chromium.launch(headless=True, executable_path=str(binary) if binary else None)
    tab = browser.new_page(reduced_motion="reduce")
    errors=[]
    tab.on("pageerror",lambda e: errors.append(str(e)))
    tab.goto((base / "index.html").as_uri(),wait_until="networkidle")
    print(tab.locator("button").all_inner_texts())
    for w,h in [(864,536),(354,354),(480,690),(640,425),(720,500),(1130,720)]:
        tab.set_viewport_size(dict(width=w,height=h))
        tab.screenshot(path=folder/f'{w}.png')
        print(w,tab.locator('#panel').evaluate('(el)=>[el.clientHeight,el.scrollHeight,document.querySelector("#shell").scrollHeight]'))
    print('Errors',errors)
    assert not errors
    browser.close()

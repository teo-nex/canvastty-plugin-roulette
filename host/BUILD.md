# Сборка CanvasTTY Roulette на Mac arm64

Понадобятся Node.js 22.22.3 с npm, Git, Python 3 и инструменты разработчика Apple. В примере текущая папка содержит canvastty.plugin.json, а переменная CANVASTTY_REPO указывает на локальную копию [исходного CanvasTTY](https://github.com/howdeploy/CanvasTTY). Используется отдельная временная папка. Основной рабочий каталог и его настройки остаются без изменений.

```bash
set -eu
plugin="$PWD"
build="$(mktemp -d)"
rev=e00763292459d39bab3f8ba94404e039635df845
test "$(git -C "$CANVASTTY_REPO" rev-parse 'v2.0.0^{commit}')" = "$rev"
git -C "$CANVASTTY_REPO" archive "$rev" | tar -xf - -C "$build"
cd "$build"
git apply --check "$plugin/host/roulette-grid.patch"
git apply "$plugin/host/roulette-grid.patch"
cp "$plugin/host/electron-builder.roulette.cjs" .
cp "$plugin/host/roulette-grid.test.mjs" tests/
npm ci --ignore-scripts --no-audit --no-fund
export PATH="$PWD/node_modules/.bin:$PATH"
patch-package --error-on-fail
install-electron
electron-rebuild -f -w node-pty --build-from-source
npm run build:browser-gestures
npm run build:helpers -- --host
npm run build:even
npm run build:mobile
npm run typecheck
node --experimental-strip-types --test tests/canvas-auto-sort.test.mjs tests/roulette-grid.test.mjs
electron-vite build
node -e "require(process.argv[1]+'/tools/install.cjs').install(process.cwd()+'/roulette-profile',true)" "$plugin"
electron-builder --config electron-builder.roulette.cjs --dir --mac --arm64 --publish never
codesign --verify --deep --strict "release/roulette/mac-arm64/CanvasTTY Roulette.app"
echo "$build/release/roulette/mac-arm64"
```

Сборка подготавливает профиль только при первом запуске без предыдущих настроек и плагинов. На старте нативное доверие отключено. Патч открывает карточке рулетки из комплекта или из teo-nex/canvas-roulette два действия, переход к настройкам сервиса и перемешивание терминалов этого холста. Для второго действия проверяются разрешения плагина и доверие к сервису. Другие команды умного выравнивания сохраняют обычный порядок.

## Проверка плагина из папки исходников

```bash
node --test tests/*.test.cjs
python3 tests/pty_smoke.py
out="$(mktemp -d)"
python3 tests/controls.py
python3 tests/connection_ui.py
python3 tests/view.py "$out"
python3 tests/flow.py "$out"
python3 tests/scenes.py "$out"
```

Пять последних проверок используют Python Playwright с установленным Chromium. Для теста обратного вызова OAuth нужен свободный локальный порт 18473.

## Проверка в приложении

Открой три терминала разных размеров, один внутри области, другие вне экрана. Включи режим «Терминалы», дважды вызови «Окна → Спавн ×10 + сетка». Должны появиться 13 терминалов в четырёх столбцах. На втором проходе число и размеры сохраняются, все 13 меняют порядковое место. Убедись, что «Отменить автосортировку» возвращает прежние позиции. Для проверки вызова из отдельного терминала добавь его кнопкой >_ после включения живого режима. В сетке окажется 14 терминалов.

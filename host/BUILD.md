# Сборка CanvasTTY Roulette для macOS, Windows и Linux

Собирай на целевой ОС. Понадобятся Node.js 22 с npm, Git, Python 3 и компилятор C++ для node-pty. На Mac подойдут Xcode Command Line Tools, на Windows — Visual Studio Build Tools с C++ и Git Bash, на Linux — make и g++. Для Go-помощников понадобится Go. Полная сборка и запуск проверялись на Mac arm64. В CI на трёх ОС проверяются правила, связь с терминалом, патч, геометрия сетки и обработка выбранной папки с подменённым системным вызовом. В примере текущая папка содержит canvastty.plugin.json, а переменная CANVASTTY_REPO указывает на локальную копию [исходного CanvasTTY](https://github.com/howdeploy/CanvasTTY). Используется отдельная временная папка. Основной рабочий каталог и его настройки остаются без изменений.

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
cp "$plugin"/host/roulette-*.test.mjs tests/
npm ci --ignore-scripts --no-audit --no-fund
export PATH="$PWD/node_modules/.bin:$PATH"
patch-package --error-on-fail
install-electron
electron-rebuild -f -w node-pty --build-from-source
npm run build:windows-pipe-host
npm run build:browser-gestures
npm run build:helpers -- --host
npm run build:even
npm run build:mobile
npm run typecheck
node --experimental-strip-types --test tests/roulette-grid.test.mjs tests/roulette-project.test.mjs
electron-vite build
if [ "$(node -p process.platform)" = win32 ]; then plugin="$(cygpath -m "$plugin")"; fi
node -e "require(process.argv[1]+'/tools/install.cjs').install(process.cwd()+'/roulette-profile',true)" "$plugin"
electron-builder --config electron-builder.roulette.cjs --dir --publish never
if [ "$(node -p process.platform)" = darwin ]; then
  codesign --verify --deep --strict release/roulette/mac*/"CanvasTTY Roulette.app"
fi
echo "$build/release/roulette"
```

Сборка подготавливает профиль только при первом запуске без предыдущих настроек и плагинов. На старте нативное доверие отключено. Для рулетки из комплекта или из teo-nex/canvastty-plugin-roulette патч добавляет переход к настройкам, перемешивание сетки и разовый выбор проекта через системный диалог. Для сетки и выбора папки нужны разрешения плагина и доверие к сервису. В этой сборке для доверенной рулетки лимит поднят до 128 собственных терминалов. Другие команды умного выравнивания сохраняют обычный порядок.

## Проверка плагина из папки исходников

```bash
node --test tests/*.test.cjs
python3 tests/pty_smoke.py
out="$(mktemp -d)"
python3 tests/controls.py
python3 tests/connection_ui.py
python3 tests/challenges.py
python3 tests/view.py "$out"
python3 tests/flow.py "$out"
python3 tests/scenes.py "$out"
```

Шесть последних проверок используют Python Playwright с установленным Chromium. Для теста обратного вызова OAuth нужен свободный локальный порт 18473.

## Проверка в приложении

В пустом тестовом профиле открой три терминала разных размеров, один внутри области, другие вне экрана. Включи режим «Терминалы», дважды вызови «Окна → Спавн ×10 + сетка». Должны появиться 13 терминалов в четырёх столбцах. На втором проходе число и размеры сохраняются, все 13 меняют порядковое место. Убедись, что «Отменить автосортировку» возвращает прежние позиции. Для проверки вызова из отдельного терминала добавь его кнопкой >_ после включения живого режима. В сетке окажется 14 терминалов.

Проверь сектор «Клоны» на этих 13 окнах до запуска отдельного терминала. Должно стать 26 окон без пересечений, по два на каждое имя. Нокаут закрывает только игровые экземпляры. Для проверки Корзины выбирай специально созданную временную папку.

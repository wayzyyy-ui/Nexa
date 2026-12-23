# NEXA Hub

Общий интерфейс для сайта, Android-приложения и приложения Windows: React + Vite, Capacitor и Tauri. Вход и данные — Supabase; серверные функции — Vercel.

## Запуск на этом ПК

Откройте **новый терминал** после установки инструментов:

```powershell
cd C:\Users\wayzy\nexahub\nexa
npm run dev
```

Адрес появится в терминале. `npm run dev` запускает только интерфейс: серверных `/api/*` в этом режиме нет. Проверять ассистента, погоду и серверные способы входа нужно с работающим backend; обычный Vite не заменяет Vercel.

Настройки проекта находятся в `.env.local`; пример доступных переменных — `.env.example`. Не отправляйте ключи в чат и не добавляйте `.env.local` в Git. При новой установке зависимостей используйте `npm ci`.

## Проверки

```powershell
npm test
npm run lint
npm audit
npm run build
npm run release:check -- --desktop
```

Для локальных проверок правил базы сначала установите их отдельные зависимости: `npm --prefix supabase/tests ci`. Проверка облачной схемы — `npm run db:check`; ей нужен `SUPABASE_SERVICE_ROLE_KEY` в окружении. Без него локальные SQL-тесты всё равно работают, но состояние облачной схемы не подтверждается.

## Android

Android Studio установлена в `%LOCALAPPDATA%\Programs\Android\android-studio`, SDK — в `%LOCALAPPDATA%\Android\Sdk`. `JAVA_HOME` указывает на `jbr` Android Studio, `ANDROID_HOME` — на SDK. Путь SDK также задан в `android/local.properties`.

```powershell
npm run build:android
cd android
.\gradlew.bat testDebugUnitTest assembleRelease --max-workers=2
```

APK появится в `android/app/build/outputs/apk/release/`. Подпись берётся из локального `android/keystore.properties`; файл и ключ не должны попадать в Git. Эти команды не публикуют APK и не меняют номер версии.

## Windows

Установлены Rust и Visual Studio Build Tools с C++ и Windows SDK. На этом ПК с 16 ГБ памяти лучше ограничить число потоков компиляции:

```powershell
$env:CARGO_BUILD_JOBS = '2'
cargo test --manifest-path desktop/src-tauri/Cargo.toml --lib --locked
npm run tauri -- build --config desktop/src-tauri/tauri.conf.json
```

Установщик появится в `desktop/src-tauri/target/release/bundle/nsis/`. Для запуска уже собранного приложения нужен WebView2. Выпуск с публикацией артефактов выполняется отдельными `release:*`-скриптами; не используйте их только ради проверки компиляции.

Локальный отчёт о переносе ПК хранится в `docs/pc-transfer-audit.md` вне Git. Сценарии на настоящих устройствах: [docs/demo.md](docs/demo.md), [docs/local-transfer.md](docs/local-transfer.md). Правила работы с кодом: [AGENTS.md](AGENTS.md).

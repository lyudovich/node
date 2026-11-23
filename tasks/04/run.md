# Запуск і здача лабораторної 4

## Локальна перевірка CI

Відкрий PowerShell у корені репозиторію. Потрібні Git, Node.js, Postman CLI та запущений Docker Desktop.

```powershell
npm.cmd ci
npm.cmd run verify
npm.cmd run test:lab03
$baseSha = git rev-parse codex/lab-03-testing
$headSha = git rev-parse HEAD
node scripts/check-commits.js $baseSha $headSha
```

`verify` запускає Prettier, ESLint, швидкі тести та збірку. `test:lab03` створює власну PostgreSQL, виконує інтеграцію й Postman E2E і прибирає тимчасові ресурси. У колекції очікуються 20 успішних перевірок. Скрипт комітів приймає два повні SHA й перевіряє заголовок кожного коміту в діапазоні `BASE..HEAD`. Підтримується формат `type(scope)!: опис`, де scope і знак `!` необов’язкові.

## Локальний стейджинг у Docker

```powershell
$env:APP_COMMIT_SHA = git rev-parse HEAD
$stage = @('compose', '-f', 'compose.yaml', '-f', 'compose.staging.yaml', '-p', 'hotel-booking-lab04')
docker @stage up --build --wait --wait-timeout 90
node scripts/check-deployment.js http://127.0.0.1:13004 $env:APP_COMMIT_SHA
Invoke-RestMethod http://127.0.0.1:13004/version
```

Перша збірка завантажує образ Node.js і залежності з npm. PostgreSQL у цьому Compose-проєкті доступна контейнеру API через внутрішню мережу. На хості відкривається тільки HTTP на адресі `127.0.0.1:13004`. Для іншого порту задай `$env:HOTEL_STAGE_PORT` і підстав його в URL. Значення `sha` повинне збігатися з результатом `git rev-parse HEAD`. Прямий запуск із вихідних файлів без збірки повертає `{"sha":null}`.

`up --wait` повертає керування після готовності контейнера. Контейнери далі працюють у фоні. Для зупинки й видалення тестового тому виконай команду в тому самому PowerShell.

```powershell
docker @stage down --volumes
```

Команда видаляє тестові дані проєкту `hotel-booking-lab04`. Для перевірки початкового наповнення запусти стейджинг знову та виконай команди з наступного розділу в оболонці `docker @stage exec api bash`.

## GitHub і Render

1. Для лабораторної 4 створи PR у `main` після включення робіт 1–3 до базової гілки. Workflow виконує `Conventional Commits`, `Build and tests` та `Runtime image`. Для push у `main` перевірка заголовків PR пропускається. Повторно перевіряються код, тести й образ фактичного коміту в `main`.
2. У GitHub відкрий **Settings → Rules → Rulesets → New ruleset → Import a ruleset** та імпортуй [main.json](../../.github/rulesets/main.json). Переконайся, що правило активне й застосоване до `main`, а три required checks належать GitHub Actions. Для приватного репозиторію потрібна підтримка правил вибраним планом GitHub. [Імпорт правил GitHub](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/managing-rulesets-for-a-repository)
3. До мерджу роботи 4 під’єднай GitHub до Render і створюй Blueprint із цієї гілки, яка містить [render.yaml](../../render.yaml). У самому описі вебсервіс прив’язано до `main`. Якщо початковий деплой упаде, доки `main` ще не має Dockerfile, після мерджу має запуститися автоматичний деплой. Якщо майстер Render вимагає конфігурацію в `main`, під’єднай Blueprint після мерджу роботи 4 і покажи автодеплой наступним PR. У Blueprint вибрано платні обчислювальні плани вебсервісу та БД. [Render Blueprints](https://render.com/docs/infrastructure-as-code)
4. Після зеленого CI в `main` відкрий Render **Events**. Зістав SHA події деплою, SHA у GitHub та відповідь `/version`. Перевір зовнішній URL у своїй консолі, замінивши домен і SHA значеннями з цих екранів.

```powershell
node scripts/check-deployment.js 'https://<ім’я-сервісу>.onrender.com' '<повний SHA з GitHub>'
```

На першій публікації схема створюється автоматично. Для доступу до API бронювання у терміналі сервісу один раз встанови три окремі довгі паролі тестових акаунтів. Команди нижче читають значення без показу на екрані й видаляють їх із середовища оболонки після seed.

```bash
read -rsp 'Guest password: ' STAGING_GUEST_PASSWORD; echo
read -rsp 'Second guest password: ' STAGING_GUEST2_PASSWORD; echo
read -rsp 'Admin password: ' STAGING_ADMIN_PASSWORD; echo
export STAGING_GUEST_PASSWORD STAGING_GUEST2_PASSWORD STAGING_ADMIN_PASSWORD
node scripts/db.js seed:staging
unset STAGING_GUEST_PASSWORD STAGING_GUEST2_PASSWORD STAGING_ADMIN_PASSWORD
```

Тестові логіни — `guest@example.test`, `guest2@example.test`, `admin@example.test`. Команда повторювана і зберігає вже наявні записи. Паролі передай викладачеві приватно, якщо на захисті треба ввійти.

## Докази для захисту

- На окремому PR до захищеної `main` зроби звичайний коміт із порушенням форматування. Для цієї одноразової перевірки Git hooks можна вимкнути тільки для команд цього коміту й push через `git -c core.hooksPath=...`; вкажи порожній локальний каталог поза репозиторієм. У GitHub покажи червоний `Build and tests` і заблокований мердж. Виправ формат і покажи повторний зелений прогін. Окремо для комітів можна перевірити заголовок `broken header`. Для зеленого повторного прогону виправ саме той заголовок у демонстраційній гілці, оскільки workflow перевіряє всі коміти PR.
- Після мерджу покажи зелений CI для `main`, подію автоматичного деплою й успішний запит до `/version`. Додай посилання на ці результати й опис власних висновків у захист.

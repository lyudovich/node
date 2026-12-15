# Запуск і здача лабораторної 4

## Локальна перевірка CI

Відкрий PowerShell у корені репозиторію. Потрібні Git, Node.js, Postman CLI та запущений Docker Desktop.

```powershell
npm.cmd ci
npm.cmd run verify
npm.cmd run test:lab03
$baseSha = git rev-parse lab-03-testing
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

Команда видаляє тестові дані проєкту `hotel-booking-lab04`. Для окремого seed на локальному стейджингу відкрий `docker @stage exec api bash`, задай три змінні `STAGING_GUEST_PASSWORD`, `STAGING_GUEST2_PASSWORD`, `STAGING_ADMIN_PASSWORD` і виконай `node scripts/db.js seed:staging`. Внутрішній `DATABASE_URL` уже задано в контейнері.

## Перед запуском CI та створенням PR

- Переконайся в GitHub у Settings → Actions → General, що GitHub Actions дозволені для репозиторію. Якщо вони вимкнені, workflow-файли в .github/workflows/ самі по собі не запускаються.
- Відкрий пробний PR до main і дочекайся, поки GitHub покаже всі три перевірки: Conventional Commits, Build and tests, Runtime image.
- Спочатку злий попередні лабораторні PR-и в порядку 2 → 3, якщо вони ще не злиті, потім онови гілку лабораторної 4 від main. Так PR лабораторної 4 не включатиме попередні роботи.
- Імпортуй .github/rulesets/main.json лише після того, як GitHub уже показує назви required checks. Переконайся, що правило активне для main.

## GitHub і Render

1. Для лабораторної 4 створи PR у `main` після включення робіт 1–3 до базової гілки. Workflow виконує `Conventional Commits`, `Build and tests` та `Runtime image`. Для push у `main` перевірка заголовків PR пропускається. Повторно перевіряються код, тести й образ фактичного коміту в `main`.
2. У GitHub відкрий **Settings → Rules → Rulesets → New ruleset → Import a ruleset** та імпортуй [main.json](../../.github/rulesets/main.json). Переконайся, що правило активне й застосоване до `main`, а три required checks належать GitHub Actions. На GitHub Free правила гілок доступні в публічному репозиторії. [Доступність Rulesets](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/about-rulesets) · [Імпорт правил GitHub](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/managing-rulesets-for-a-repository)
3. Після мерджу роботи 4 під’єднай GitHub до Render і створи Blueprint із `main`, яка вже містить [render.yaml](../../render.yaml). Після початкового деплою використай окремий демонстраційний PR для перевірки блокування мерджу й автоматичного оновлення публічного стейджингу. Blueprint створює вебсервіс і PostgreSQL із планом `free`. Використай робочий простір без доданого способу оплати, щоб у разі перевищення квот Render зупинив сервіс або нові збірки. [Render Blueprints](https://render.com/docs/infrastructure-as-code) · [Квоти Free](https://render.com/docs/free#monthly-usage-limits)
4. Після зеленого CI в `main` відкрий Render **Events**. Зістав SHA події деплою, SHA у GitHub та відповідь `/version`. Перевір зовнішній URL у своїй консолі, замінивши домен і SHA значеннями з цих екранів.

```powershell
node scripts/check-deployment.js 'https://<ім’я-сервісу>.onrender.com' '<повний SHA з GitHub>'
```

Після 15 хвилин без запитів вебсервіс засинає. Перед демонстрацією відкрий `/health` і дочекайся відповіді `200`, тоді запусти перевірку SHA. Безкоштовна PostgreSQL має 1 ГБ сховища й діє 30 днів від створення. Створи її достатньо близько до захисту. [Обмеження Render Free](https://render.com/docs/free)

### Окремий seed на Render Free

Схема створюється під час старту контейнера. Для початкового наповнення один раз запусти на своєму комп’ютері `seed:staging` після успішної відповіді `/health`. У Render відкрий **PostgreSQL → Info → Networking**, тимчасово додай лише свою публічну IPv4-адресу з маскою `/32` і скопіюй **External Database URL**. Після прогону видали тимчасовий запис із allowlist і поверни порожній список. API використовує внутрішню адресу з Blueprint. [Доступ до Render Postgres](https://render.com/docs/postgresql-creating-connecting#restricting-external-access)

У PowerShell 7 з кореня проєкту виконай команди нижче. Уведи External Database URL і три різні паролі завдовжки щонайменше 16 символів. Значення вводяться без показу на екрані. Підключення перевіряє сертифікат і ім’я хоста через TLS.

```powershell
& {
    $inputs = 'DATABASE_URL', 'STAGING_GUEST_PASSWORD', 'STAGING_GUEST2_PASSWORD', 'STAGING_ADMIN_PASSWORD'
    $previous = @{}
    try {
        foreach ($name in $inputs) {
            $previous[$name] = [Environment]::GetEnvironmentVariable($name, 'Process')
            [Environment]::SetEnvironmentVariable($name, (Read-Host -MaskInput $name), 'Process')
        }
        $dbUrl = [UriBuilder]::new($env:DATABASE_URL)
        if ($dbUrl.Scheme -notin 'postgres', 'postgresql' -or $dbUrl.Host -notlike '*.render.com') {
            throw 'Введи External Database URL з Render.'
        }
        $dbUrl.Query = 'sslmode=verify-full'
        $env:DATABASE_URL = $dbUrl.Uri.AbsoluteUri
        node scripts/db.js seed:staging
        if ($LASTEXITCODE -ne 0) { throw 'Seed завершився з помилкою.' }
    } finally {
        foreach ($name in $previous.Keys) {
            [Environment]::SetEnvironmentVariable($name, $previous[$name], 'Process')
        }
    }
}
```

Прогін успішний, коли з’явився лог `db.command.success` для `seed:staging`. Тестові логіни — `guest@example.test`, `guest2@example.test`, `admin@example.test`. Повторний seed зберігає наявні записи.

## Докази для захисту

- На окремому PR до захищеної `main` зроби звичайний коміт із порушенням форматування. Для цієї одноразової перевірки Git hooks можна вимкнути тільки для команд цього коміту й push через `git -c core.hooksPath=...`; вкажи порожній локальний каталог поза репозиторієм. У GitHub покажи червоний `Build and tests` і заблокований мердж. Виправ формат і покажи повторний зелений прогін. Окремо для комітів можна перевірити заголовок `broken header`. Для зеленого повторного прогону виправ саме той заголовок у демонстраційній гілці, оскільки workflow перевіряє всі коміти PR.
- Після мерджу покажи зелений CI для `main`, подію автоматичного деплою й успішний запит до `/version`. Додай посилання на ці результати й опис власних висновків у захист.

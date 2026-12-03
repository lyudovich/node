# Бронювання номерів у готелі

Навчальний застосунок для невеликого готелю. Гість бронює конкретний номер на вибрані ночі й керує своїми бронюваннями в особистому кабінеті. Адміністратор бачить бронювання та налаштовує строк скасування.

## Лабораторна 5

Запустити Docker Desktop і виконати з кореня репозиторію:

```powershell
npm.cmd run load
npm.cmd run profile
```

Стенд будує перевірюваний Git-коміт, запускає окрему PostgreSQL із синтетичними даними та зберігає звіти в `reports/performance/`. На системах із Make доступні `make load` і `make profile`.

[Сценарій](tasks/05/spec.md) · [Команди й захист](tasks/05/run.md) · [Виміри до та після](tasks/05/verification.md) · [ADR про бібліотеку](adr/0006-lab05-password-verifier.md)

## Лабораторна 4

`npm.cmd run verify` і `npm.cmd run test:lab03` відтворюють основні перевірки CI. Для запуску контейнера, перевірки `/version` і налаштування автоматичного деплою на безкоштовному Render дивись [інструкцію лабораторної 4](tasks/04/run.md).

[Критерії](tasks/04/spec.md) · [Результати перевірок](tasks/04/verification.md) · [ADR про CI/CD](adr/0005-lab04-ci-and-staging.md)

## Лабораторна 3

Запустити Docker Desktop і виконати команди в PowerShell із кореня репозиторію.

```powershell
npm.cmd ci
npm.cmd run test:lab03
npm.cmd run mutation
```

`test:lab03` запускає unit, інтеграційні й E2E-тести, піднімає окрему PostgreSQL та прибирає ресурси прогону. `mutation` перевіряє модуль правил бронювання через Stryker і створює HTML-звіт у `reports/mutation/mutation.html`. Окремий прогін покриття — `npm.cmd run test:coverage`.

[Критерії](tasks/03/spec.md) · [Запуск і результати команд](tasks/03/run.md) · [Аудит і мутаційний звіт](tasks/03/verification.md) · [ADR](adr/0004-lab03-test-layers.md)

## Запуск колекції Postman

Відкрити PowerShell у корені репозиторію. Потрібні Git, Postman CLI та Node.js 20 від 20.19, 22 від 22.13 або 24+. Команда `npm.cmd ci` встановлює залежності й підключає Git hooks.

### Статичні дані

```powershell
npm.cmd ci
npm.cmd run demo:postman
```

Команда сама запускає API на вільному локальному порту, виконує колекцію й завершує сервер. Успішний прогін має **20 перевірок і 0 помилок**. Підказка `postman login` стосується публікації звіту в хмарі.

### PostgreSQL

Запустити Docker Desktop і підготувати локальну демонстраційну БД.

```powershell
npm.cmd run db:up
npm.cmd run db:migrate
npm.cmd run db:seed
npm.cmd run demo:postman:postgres
```

Postman виконує ті самі 20 перевірок. Після прогону API завершується автоматично. Команда `npm.cmd run db:down` зупиняє PostgreSQL і зберігає дані в томі Docker.

## Ручний запуск для перегляду логів

У першому терміналі запустити API на порту, який очікує колекція.

```powershell
$env:PORT = '3012'
npm.cmd run start:memory
```

Для PostgreSQL підготувати БД за попереднім розділом і замінити останній рядок на `npm.cmd start`. Перевір готовність за [`/health`](http://127.0.0.1:3012/health). Очікувана відповідь — `{"status":"ok"}`.

У другому терміналі, також із кореня репозиторію, запустити колекцію.

```powershell
postman collection run postman/hotel-booking-lab-02.postman_collection.json --no-report-events
```

Після прогону натиснути **`Ctrl+C` у терміналі, де запущено API**.

Команда `npm.cmd run verify` запускає перевірку форматування, лінтер, тести й збірку.

## Лабораторна 1

- [Специфікація](tasks/01/spec.md)
- [Архітектура і модель даних](docs/architecture.md)
- [Інженерні стандарти](standards/README.md)
- [ADR про структуру застосунку](adr/0001-module-boundaries.md)
- [Аудит і результати перевірок](tasks/01/verification.md)
- [Вхід і уточнення для AI](ai/01/input.md)

## Лабораторна 2

- [HTTP-контракт і критерії](tasks/02/spec.md)
- [Запуск PostgreSQL і статичного прототипу](tasks/02/run.md)
- [Перевірки й аудит](tasks/02/verification.md)
- [Колекція Postman](postman/hotel-booking-lab-02.postman_collection.json)
- [ADR про базу даних](adr/0002-postgres-and-sql.md) і [контекст запиту](adr/0003-request-context.md)

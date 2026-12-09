# Бронювання номерів у готелі

Навчальний застосунок для невеликого готелю. Гість бронює конкретний номер на вибрані ночі й керує своїми бронюваннями в особистому кабінеті. Адміністратор бачить бронювання та налаштовує строк скасування.

## Лабораторна 4

```sh
npm.cmd run verify
npm.cmd run test:lab03
```

`verify` перевіряє форматування, лінт, швидкі тести й збірку. `test:lab03` запускає окремі PostgreSQL та Postman E2E-перевірки. Докладніше — [інструкція запуску](tasks/04/run.md) і [результати перевірок](tasks/04/verification.md).

## Лабораторна 3

```powershell
npm.cmd ci
npm.cmd run test:lab03
npm.cmd run mutation
```

`test:lab03` запускає unit, інтеграційні й E2E-тести, піднімає окрему PostgreSQL та прибирає ресурси прогону. `mutation` перевіряє модуль правил бронювання через Stryker і створює HTML-звіт у `reports/mutation/mutation.html`. Окремий прогін покриття — `npm.cmd run test:coverage`.

[Критерії](tasks/03/spec.md) · [Запуск і результати команд](tasks/03/run.md) · [Аудит і мутаційний звіт](tasks/03/verification.md) · [ADR](adr/0004-lab03-test-layers.md)

## Запуск колекції Postman

### Статичні дані

```powershell
npm.cmd ci
npm.cmd run demo:postman
```

Команда сама запускає API на вільному локальному порту, виконує колекцію й завершує сервер. Успішний прогін має **20 перевірок і 0 помилок**. Підказка `postman login` стосується публікації звіту в хмарі.

### PostgreSQL

```powershell
npm.cmd run db:up
npm.cmd run db:migrate
npm.cmd run db:seed
npm.cmd run demo:postman:postgres
```

Postman виконує ті самі 20 перевірок. Після прогону API завершується автоматично. Команда `npm.cmd run db:down` зупиняє PostgreSQL і зберігає дані в томі Docker.

## Ручний запуск для перегляду логів

```powershell
$env:PORT = '3012'
npm.cmd run start:memory
```

Перевірка готовності за [`/health`](http://127.0.0.1:3012/health). Очікувана відповідь — `{"status":"ok"}`.

```powershell
postman collection run postman/hotel-booking-lab-02.postman_collection.json --no-report-events
```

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

## Локальний запуск

```sh
npm ci
npm run verify
npm start
```

Відкрити [стартову адресу](http://127.0.0.1:3000/). Вона перенаправить на [`/health`](http://127.0.0.1:3000/health), де каркас повертає `{"status":"ok"}`. На Windows у PowerShell можна викликати `npm.cmd`, якщо виконання `npm.ps1` обмежено.

Якщо порт `3000` уже зайнятий, сервер автоматично спробує наступний порт і виведе адресу в консолі. Щоб вибрати порт вручну в PowerShell, задайте `$env:PORT=3001` перед `npm.cmd start`.

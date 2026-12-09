# Бронювання номерів у готелі

Навчальний застосунок для невеликого готелю. Гість бронює конкретний номер на вибрані ночі й керує своїми бронюваннями в особистому кабінеті. Адміністратор бачить бронювання та налаштовує строк скасування.

## Запуск колекції Postman

### Статичні дані

```sh
npm ci
npm run demo:postman
```

Команда сама запускає API на вільному локальному порту, виконує колекцію й завершує сервер. Успішний прогін має **20 перевірок і 0 помилок**. Підказка `postman login` стосується публікації звіту в хмарі.

### PostgreSQL

```sh
npm run db:up
npm run db:migrate
npm run db:seed
npm run demo:postman:postgres
```

Postman виконує ті самі 20 перевірок. Після прогону API завершується автоматично. Команда `npm run db:down` зупиняє PostgreSQL і зберігає дані в томі Docker.

## Ручний запуск для перегляду логів

```sh
$env:PORT = '3012'
npm.cmd run start:memory
```

Для PostgreSQL підготувати БД за попереднім розділом і замінити команду на `$env:PORT = '3012'; npm.cmd start`. Перевірка готовності за [`/health`](http://127.0.0.1:3012/health). Очікувана відповідь — `{"status":"ok"}`.

```sh
postman collection run postman/hotel-booking-lab-02.postman_collection.json --no-report-events
```

Команда `npm run verify` запускає перевірку форматування, лінтер, тести й збірку. На Windows у PowerShell можна використовувати `npm.cmd`, якщо команда `npm` заблокована політикою виконання. Кнопки запуску в IDE виконують команди в налаштованому терміналі PowerShell.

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

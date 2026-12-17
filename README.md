<div align="center">

# ⚔️ Arc Raids — Telegram Raid Tracker

**Автоматический трекер рейдов ARC Raiders для Telegram**

Бот отслеживает текущие и предстоящие рейды, генерирует красивую карточку-инфографику и обновляет закреплённое сообщение в реальном времени.

![Node.js](https://img.shields.io/badge/Node.js-18+-339933?logo=node.js&logoColor=white)
![Telegraf](https://img.shields.io/badge/Telegraf-4.x-0088cc?logo=telegram&logoColor=white)
![License](https://img.shields.io/badge/Лицензия-MIT-blue)

</div>

---

## ✨ Возможности

| | Описание |
|---|---|
| 🟢 **Активные рейды** | Карточки с таймерами обратного отсчёта и прогресс-барами |
| 🟡 **Предстоящие рейды** | Компактная сетка с индикатором «СКОРО» |
| 🖼️ **Генерация изображений** | Bento Grid дизайн с градиентами, свечением и цветовой кодировкой карт |
| 🎨 **Иконки событий** | Настоящие webp-бейджи из MetaForge (кеш на диске, эмодзи-fallback при офлайне) |
| 🔄 **Автообновление** | Закреплённое сообщение обновляется каждые 5 секунд |
| 🕒 **Локальное время** | Времена рейдов — `date_time` entities (Bot API 9.5): каждый зритель видит их в **своём часовом поясе** |
| 🎛 **Кнопки на карточке** | «🔄 Обновить» (форс-тик) и «🔔 Напомнить мне» (deep-link в ЛС), цветные кнопки Bot API 9.4 |
| 🔔 **Напоминания в ЛС** | Подписка `/notify` — бот напишет за 5/10/15/30 мин до старта, с эффектом 🔥 (`message_effect_id`) |
| 📣 **Inline mode** | `@имя_бота` в любом чате — отправить туда актуальный статус рейдов (с превью-иконкой события) |
| 📡 **API MetaForge** | Данные о рейдах с кешированием (stale-while-revalidate) и дедупликацией |
| 🗺️ **Все карты** | Дамба · Стелла Монтис · Синие Врата · Космопорт · Погребённый Город · Расколотые Приливы · Перевал Пендола |
| 🧵 **Форум-топики** | Опционально постит карточку в топик супергруппы (`MESSAGE_THREAD_ID`) |
| 💤 **Idle-троттлинг** | Пустое расписание → редактирование раз в минуту вместо каждых 5 секунд |
| ♻️ **Survivable-рестарты** | `data/tracker.json` — перезапуск переиспользует закреплённую карточку, а не плодит новые |

## 🚀 Быстрый старт

### 1. Клонируйте репозиторий

```bash
git clone git@github.com:sowhoia/Arc-Raids.git
cd Arc-Raids
```

### 2. Установите зависимости

```bash
npm install
```

### 3. Настройте окружение

```bash
cp .env.example .env
```

Отредактируйте `.env`:

```env
BOT_TOKEN=123456789:AABBccDDeeFFggHHiiJJkkLLmmNNoo   # Токен от @BotFather
CHAT_ID=-100123456789                                  # ID чата / канала
```

<details>
<summary>📌 Как получить CHAT_ID?</summary>

1. Добавьте бота в нужный чат/канал
2. Отправьте любое сообщение
3. Откройте `https://api.telegram.org/bot<ВАШ_ТОКЕН>/getUpdates`
4. Найдите `"chat":{"id":...}` — это ваш CHAT_ID

</details>

### 4. Запустите

```bash
npm start
```

### 5. Включите inline mode (опционально)

Чтобы работал вызов `@имя_бота` из любого чата, отправьте @BotFather команду
`/setinline` и задайте любой placeholder (например, «статус рейдов»).

## 📁 Структура проекта

```
Arc-Raids/
├── src/
│   ├── bot.js                  # Точка входа: bootstrap + сигналы + hard-timeout shutdown
│   ├── types.js                # Централизованные JSDoc typedef'ы (RaidEvent, RichText, …)
│   ├── config/
│   │   ├── index.js            # Загрузка и валидация env (frozen, единственный читатель process.env)
│   │   ├── maps.js             # MAP_COLORS, MAP_NAMES_RU (7 карт, вкл. Frozen Trail 2.0)
│   │   └── events.js           # EVENT_NAMES_RU, EVENT_ICONS (16 событий, эмодзи — fallback)
│   ├── api/
│   │   ├── client.js           # native fetch + stale-while-revalidate + дедуп + ретраи
│   │   └── categorize.js       # active/upcoming + дедупликация + защита от мусора
│   ├── services/
│   │   ├── updater.js          # Жизненный цикл карточки; tracker.json — рестарт без дублей
│   │   ├── icons.js            # Кеш webp-бейджей MetaForge (диск + память, TTL 7 дней)
│   │   ├── subscribers.js      # Персистентное хранилище подписок (JSON, атомарная запись)
│   │   └── notifier.js         # Личные напоминания перед стартом рейда (message effects)
│   ├── telegram/
│   │   ├── errors.js           # Классификация ошибок Telegram API (вкл. migrate)
│   │   ├── richText.js         # Билдер text+entities (UTF-16), date_time entities
│   │   ├── keyboards.js        # Inline-клавиатуры (style-кнопки Bot API 9.4)
│   │   └── commands.js         # /start, /now, /notify, callback'и, inline mode, setMyCommands
│   ├── formatters/
│   │   └── caption.js          # Подпись как {text, entities} — локальное время зрителя
│   ├── render/
│   │   ├── image.js            # Оркестратор: layout + иконки + Sharp PNG (removeAlpha)
│   │   ├── theme.js            # Дизайн-токены: цвета, типографика, отступы
│   │   ├── thresholds.js       # LOW_TIME_MS, SOON_TIME_MS, BUCKET_TOLERANCE_MS, *_CAP
│   │   ├── primitives.js       # Примитивы: drawCard, drawEventBadge, measurePill, fitText…
│   │   └── sections/
│   │       ├── header.js       # Шапка: wordmark + eyebrow + divider
│   │       ├── active.js       # Bento-секция «СЕЙЧАС» (1/2/3/4/5+)
│   │       ├── upcoming.js     # Секция «ДАЛЕЕ» с группировкой по startTime
│   │       └── footer.js       # Подвал: время МСК + build-tag
│   └── utils/
│       ├── logger.js           # Структурный логгер (LOG_LEVEL)
│       ├── time.js             # formatHMS / formatHMSLong / formatMSK / formatHHMM_MSK
│       ├── buckets.js          # bucketizeByStartTime — общий для подписи и рендера
│       ├── jsonFile.js         # Атомарный read/write JSON (tmp + rename)
│       └── color.js            # hexToRgba
├── data/                       # (генерируется) подписчики, tracker.json, icons/, в .gitignore
├── scripts/
│   ├── check.js                # Минимальный test-harness без зависимостей (npm run check)
│   ├── smoke.js                # Smoke-тест форматтера подписи
│   └── smoke-image.js          # Smoke-рендер 5 сценариев в test_render_*.png
├── .editorconfig
├── .env.example
├── .gitignore
├── package.json
└── README.md
```

### 🧭 Архитектура

```
   ┌──────────┐     ┌────────────┐     ┌─────────┐
   │  API     │────▶│ categorize │────▶│ updater │
   │ (fetch)  │     │            │     │ (tick)  │
   └──────────┘     └────────────┘     └────┬────┘
                                            │  единый `now`
                          ┌─────────────────┴────────────────┐
                          ▼                                  ▼
                 ┌──────────────────┐              ┌──────────────────┐
                 │ formatters/      │              │ render/image     │
                 │ caption          │              │ (canvas + sharp) │
                 │ (text+entities)  │              └────────┬─────────┘
                 └───────┬──────────┘                       │
                         └──────────────┬───────────────────┘
                                        ▼
                              ┌───────────────────┐
                              │ telegram (telegraf)│
                              │ editMessageMedia  │
                              └───────────────────┘
```

Один `now = Date.now()` вычисляется в `updater.buildMedia()` и пробрасывается
и в подпись, и в рендер — таймеры на картинке и в caption гарантированно
когерентны в пределах одного тика.

## ⚙️ Конфигурация

| Переменная | По умолчанию | Описание |
|---|---|---|
| `BOT_TOKEN` | — | **Обязательно.** Токен Telegram бота |
| `CHAT_ID` | — | **Обязательно.** ID чата для отправки |
| `MESSAGE_THREAD_ID` | — | ID топика форум-супергруппы для карточки (опционально) |
| `API_URL` | `metaforge.app/api/...` | URL API расписания рейдов |
| `UPDATE_INTERVAL` | `5` | Интервал обновления сообщения (сек) |
| `API_REFRESH_INTERVAL` | `2` | Интервал обновления кеша API (мин) |
| `DATA_DIR` | `data` | Каталог данных (подписчики, `tracker.json`, кеш иконок) |
| `CAPTION_ABOVE_MEDIA` | `false` | Подпись над картинкой (`show_caption_above_media`) |
| `LOG_LEVEL` | `info` | Уровень логирования: `debug` / `info` / `warn` / `error` |

## 🧬 Что использовано из Telegram Bot API

| Фишка | Версия API | Где |
|---|---|---|
| `date_time` entities — время в часовом поясе зрителя | 9.5 | подпись карточки, напоминания, `/now`, inline mode |
| Цветные inline-кнопки (`style: primary/success/danger`) | 9.4 | кнопки карточки и настроек напоминаний |
| `message_effect_id` — эффект 🔥 при доставке в ЛС | 7.4 | напоминания о старте рейда |
| `show_caption_above_media` | 7.4 | опция `CAPTION_ABOVE_MEDIA` |
| `link_preview_options` | 7.0 | все текстовые ответы |
| Inline mode + кнопка результатов (`start_parameter`) | 6.7+ | `@бот` в любом чате → статус + кнопка подписки |
| Scoped-команды и описания (`setMyCommands`, `setMy*Description`) | 6.0+ | автонастройка при запуске |
| Форум-топики (`message_thread_id`) | 6.3 | карточка в топике супергруппы |
| Deep linking (`t.me/bot?start=notify`) | — | кнопка «Напомнить мне» ведёт в настройку подписки |
| `migrate_to_chat_id` | — | авто-переезд при апгрейде группы в супергруппу |

Подпись отправляется **без** `parse_mode` — как пара `text` + `entities`
(собирается билдером `src/telegram/richText.js` с корректными UTF-16
offset'ами): типы `date_time`, `custom_emoji` и др. невыразимы в HTML.

## 🎨 Как работает генерация изображений

Рендер построен по **bento-grid** парадигме (эстетика Apple Keynote × Linear × Vercel) и собирается из изолированных модулей в `src/render/`:

- `theme.js` — единый источник дизайн-токенов: палитра, типографическая шкала, радиусы, спейсинг.
- `primitives.js` — низкоуровневые building blocks: `drawCard`, `drawPill`, `drawProgressBar`, `drawTabularText` (имитация tabular-nums через фиксированный слот по ширине «0»), `drawBackground` (глубокий градиент + детерминированные ambient blob'ы + сетка 40px).
- `sections/header.js` — шапка с вордмарком `ARC RAIDERS` и eyebrow `RAID TRACKER · LIVE`.
- `sections/active.js` — bento-раскладка «СЕЙЧАС»: hero-карточка (1), две колонки (2), 1+2 (3), 2×2 (4), hero+2×2 (5+). Внутри hero — большой emoji-icon, таймер 56px, прогресс-бар с метками `start—end`.
- `sections/upcoming.js` — «ДАЛЕЕ»: события группируются по близкому `startTime` в бакеты, каждая группа — горизонтальный ряд тайлов (до 4 в ряд) с tinted icon-панелью и бейджем `СКОРО` для < 10 мин.
- `sections/footer.js` — divider + строка с временем МСК + build-tag `V2 · BENTO`.
- `image.js` — двухпроходный оркестратор: сначала считает суммарную высоту, затем создаёт canvas 1280px фиксированной ширины и адаптивной высоты, рисует секции, прогоняет PNG через Sharp (`compressionLevel: 9, effort: 8`).

Цветовая идентичность карты выводится через `MAP_COLORS` и используется только акцентно: точка 5px у заголовка, мягкий corner-glow карточки, заливка прогресс-бара. Никаких сплошных цветовых заливок фона.

Иконки событий — webp-бейджи из ответа MetaForge (`icon`). Сервис `services/icons.js` нормализует их в PNG 128px через sharp, держит дисковый кеш (`DATA_DIR/icons`, ревалидация раз в 7 дней) и декодированные копии в памяти; тёплый путь добавляет ~1мс к тику. Если иконка недоступна (офлайн-рендер, smoke-тесты, сбой CDN) — секции автоматически откатываются на эмодзи из `EVENT_ICONS`.

### Smoke-тест рендера

```bash
node scripts/smoke-image.js
```

Создаёт 5 PNG-файлов в корне (`test_render_1_active.png`, `test_render_4_active.png`, `test_render_only_upcoming.png`, `test_render_full.png`, `test_render_frozen_trail.png`) для визуальной проверки раскладок, включая контент Frozen Trail 2.0. Без сети — с эмодзи-fallback. Размеры — около 120–330 КБ.

## 🛠 Технологии

- [**Telegraf**](https://telegraf.js.org) — Telegram Bot API
- [**@napi-rs/canvas**](https://github.com/Brooooooklyn/canvas) — генерация изображений
- [**Sharp**](https://sharp.pixelplumbing.com) — оптимизация PNG и конвертация webp-иконок
- **Native fetch** (Node ≥ 20) — HTTP без лишних зависимостей
- [**MetaForge API**](https://metaforge.app) — данные о рейдах ARC Raiders

## 📄 Лицензия

[MIT](LICENSE) — свободное использование и модификация.

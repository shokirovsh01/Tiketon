(()=>{
const lang=['en','tg'].includes(localStorage.getItem('ticketon.lang'))?localStorage.getItem('ticketon.lang'):'ru'
document.documentElement.lang=lang
window.ticketLocale={ru:'ru-RU',en:'en-US',tg:'tg-TJ'}[lang]
const lines=`Автобус|Bus|Автобус
Океанариум|Aquarium|Уқёнусхона
Кино|Cinema|Синамо
Парк|Park|Боғ
Опера|Opera|Опера
КИНО|CINEMA|СИНАМО
ОКЕАН|OCEAN|УҚЁНУС
ПАРК|PARK|БОҒ
ОПЕРА|OPERA|ОПЕРА
АВТОБУС|BUS|АВТОБУС
Аккаунт заблокирован. Свяжитесь с администратором.|Account blocked. Contact an administrator.|Ҳисоб баста шудааст. Ба маъмур муроҷиат кунед.
Эта ссылка недействительна, истекла или уже использована.|This link has expired or has already been used.|Ин пайванд беэътибор ё истифодашуда аст.
Эту ссылку нужно открыть из аккаунта получателя.|Open this link in the recipient’s account.|Пайвандро аз ҳисоби гиранда кушоед.
Лист ожидания|Waitlist|Рӯйхати интизорӣ
Промокоды|Promo codes|Рамзҳои тахфиф
Промокод|Promo code|Рамзи тахфиф
Сохранить|Save|Сабт
Лимит мест в заказе|Seat limit reached|Ҳадди ҷойҳо расид
Промокод недействителен.|Invalid promo code.|Рамзи тахфиф нодуруст аст.
Подписка недоступна для этого события.|Alerts unavailable for this event.|Огоҳӣ барои ин чорабинӣ дастнорас аст.
0% отключает код. Скидки не суммируются.|0% disables a code. Discounts do not stack.|0% рамзро хомӯш мекунад. Тахфифҳо ҷамъ намешаванд.
Почта отключена. Скачайте PDF.|Email is disabled. Download the PDF.|Почта хомӯш аст. PDF-ро боргирӣ кунед.
PDF можно отправить на почту из профиля.|Send a PDF to your profile email.|PDF-ро ба почтаи электронии профил фиристода метавонед.
Отправляем PDF на вашу почту…|Sending your PDF by email…|PDF ба почтаи шумо фиристода мешавад…
Почтовый сервер принял PDF. Проверьте почту и спам.|Mail server accepted the PDF. Check your inbox and spam.|Сервери почта PDF-ро қабул кард. Почта ва спамро санҷед.
Не удалось отправить письмо. Ваш билет сохранён.|Email failed. Your ticket is saved.|Паём фиристода нашуд. Чиптаи шумо нигоҳ дошта шуд.
Отправка не подтверждена. Проверьте почту.|Sending is unconfirmed. Check your email.|Фиристодан тасдиқ нашуд. Почтаро санҷед.
Письмо принято тестовым сервером.|Message accepted by the test server.|Паёмро сервери санҷишӣ қабул кард.
Отправить на почту|Send by email|Ба почта фиристодан
Отправить повторно|Send again|Дубора фиристодан
Не удалось проверить отправку.|Could not check email status.|Ҳолати паём санҷида нашуд.
Повторите отправку позже. Билет доступен в PDF.|Try again later. Your PDF is available.|Баъдтар такрор кунед. PDF дастрас аст.
Отправка писем не настроена. Скачайте PDF.|Email unavailable. Download the PDF.|Почта дастнорас аст. PDF-ро боргирӣ кунед.
SMTP · тест|SMTP · test|SMTP · санҷиш
SMTP отключён|SMTP off|SMTP хомӯш
TICKETON / АККАУНТ|TICKETON / ACCOUNT|TICKETON / ҲИСОБ
TICKETON / РЕГИСТРАЦИЯ|TICKETON / REGISTER|TICKETON / САБТИ НОМ
TICKETON / ЛИЧНЫЙ КАБИНЕТ|TICKETON / PROFILE|TICKETON / ҲИСОБИ ШАХСӢ
Душанбе|Dushanbe|Душанбе
Худжанд|Khujand|Хуҷанд
ВЫСТАВКА|EXHIBITION|НАМОИШГОҲ
ТЕАТР|THEATRE|ТЕАТР
Статистика доступна только администраторам.|Only administrators can open statistics.|Омор танҳо барои мудирон дастрас аст.
Вход запрещён|Entry denied|Вуруд манъ аст
Не удалось открыть фото.|Cannot open image.|Акс кушода нашуд.
Нет подтверждения сервера. Проверьте билет повторно.|No confirmation. Scan again.|Тасдиқ нашуд. Чиптаро дубора санҷед.
Не удалось получить данные. Обновите страницу.|Cannot load data. Refresh this page.|Маълумот дастрас нест. Саҳифаро нав кунед.
Загрузка профиля…|Loading profile…|Профил бор мешавад…
Войдите, чтобы открыть билеты.|Sign in to view tickets.|Барои дидани чиптаҳо ворид шавед.
Войдите с действующим токеном|Sign in again|Дубора ворид шавед
Это место уже занято. Выберите другое.|This seat is taken. Choose another one.|Ҷой банд аст. Дигарашро интихоб кунед.
Бронь истекла. Выберите место заново.|Reservation expired. Choose a seat again.|Муҳлат гузашт. Ҷойро дубора интихоб кунед.
Свободных мест нет|No seats available|Ҷойи озод нест
Билет не найден|Ticket not found|Чипта ёфт нашуд
Сервис временно недоступен|Temporarily unavailable|Муваққатан дастнорас
Ошибка сервиса|Service error|Хатои хидмат
Готовим QR-код…|Preparing QR…|Омодасозии QR…
Выберите другое место|Pick another seat|Ҷойи дигарро интихоб кунед
Учебная версия.|Training version.|Нусхаи омӯзишӣ.
Деньги не списываются. Билеты не дают права на вход или поездку. Для получения PDF укажи свою почту и придумай отдельный пароль для Ticketon.|No charge. Tickets are not valid for entry or travel. Use your own email for the PDF and a separate password for Ticketon.|Пул ситонида намешавад. Чипта барои воридшавӣ ё сафар эътибор надорад. Барои PDF почтаи худро ворид кунед ва барои Ticketon рамзи алоҳида созед.
Выберите концерт, спектакль или рейс в одной афише. Перед покупкой загляните в 3D-зал, посмотрите на сцену из своего ряда или оцените вид из иллюминатора.|Find concerts, shows and flights in one place. Preview the stage or the window view in 3D before buying.|Консерт, намоиш ё парвозро интихоб кунед. Пеш аз харид саҳна ё манзараи тирезаро дар 3D бубинед.
Три сервиса на FastAPI обмениваются данными по HTTP. У каждого своя база PostgreSQL.|Three FastAPI services communicate via HTTP. Each has its own PostgreSQL database.|Се хидмати FastAPI тавассути HTTP маълумот мубодила мекунанд. Ҳар кадом пойгоҳи PostgreSQL дорад.
Сервис проверяет данные при входе и выдаёт токен. По нему система определяет, кому принадлежит билет.|The service verifies sign-in details and issues a token to identify the ticket holder.|Хидмат маълумоти вурудро месанҷад ва барои муайян кардани соҳиби чипта токен медиҳад.
Сервис хранит расписание и цены. Если два человека одновременно покупают последний билет, он подтверждает только одну бронь.|Schedules and prices are stored here. Only one buyer can reserve the final ticket.|Ҷадвал ва нархҳо дар ин ҷо нигоҳ дошта мешаванд. Танҳо як кас метавонад чиптаи охиринро банд кунад.
После бронирования билет появляется в «Моих билетах». При отмене сервис возвращает место в продажу.|After purchase, open My tickets. Cancelling releases the seat.|Баъди харид чиптаро дар «Чиптаҳои ман» бинед. Ҳангоми бекоркунӣ ҷой озод мешавад.
От поиска события до возврата билета за пять шагов.|From search to cancellation in five steps.|Аз ҷустуҷӯ то бекоркунӣ дар панҷ қадам.
Выбери событие или поездку|Pick an event or trip|Чорабинӣ ё сафарро интихоб кунед
Открой|Open|Кушоед
афишу|Explore|афишаро
. Выбери категорию, город и дату. Нажми на карточку, чтобы узнать цену и проверить свободные места. Время указано по Душанбе.|. Choose a category, city and date. Open a card for prices and seats. Times are local to Dushanbe.|. Гурӯҳ, шаҳр ва санаро интихоб кунед. Барои нарх ва ҷойҳо кортро кушоед. Вақт бо вақти Душанбе аст.
Войди в аккаунт|Sign in|Ворид шавед
Нажми «Купить билет» или «Выбрать место». Если ещё не вошёл, откроется форма входа. Оттуда можно зарегистрироваться. Продолжай в этой же вкладке, чтобы вернуться к оформлению.|Click Buy ticket or Choose seat. Sign in or register in the same tab to continue checkout.|«Харидани чипта» ё «Интихоби ҷой»-ро пахш кунед. Дар ҳамин саҳифа ворид шавед ё сабти ном кунед.
Посмотри, где будешь сидеть|Preview your seat|Ҷойро бубинед
Если у события есть схема мест, выбери свободное кресло и нажми «Вид с места». Потяни изображение мышью или пальцем, чтобы осмотреться. В поездке нажми «Снаружи» для обзора транспорта или «Пролёт» для анимации. Чтобы выбрать кресло, вернись в салон или вагон.|Choose a free seat and select Seat view. Drag to look around. For trips, select Exterior for a full view or Flyover for an animation. Return to the cabin or carriage to pick a seat.|Ҷойи озодро интихоб карда, «Намо аз ҷой»-ро пахш кунед. Барои дидан тасвирро кашед. Барои дидани нақлиёт «Аз берун» ё «Парвоз»-ро пахш кунед. Барои интихоби ҷой ба салон ё вагон баргардед.
Если 3D не работает, нажми «Схема» и выбери место по номеру. Для билета без места этот шаг можно пропустить.|If 3D is unavailable, use Seat map. Skip this for general admission.|Агар 3D кор накунад, аз «Нақша» истифода баред. Барои чиптаи бе ҷой ин қадам лозим нест.
Подтверди покупку|Confirm purchase|Харидро тасдиқ кунед
Проверь дату и цену. Для мест на схеме нажми «Забронировать», затем «Оплатить» до истечения таймера. Оплата учебная. Билет появится в разделе|Check the date and fare. Reserve your seats and select Pay before the timer expires. Payment is simulated. Open|Сана ва нархро санҷед. Ҷойро банд кунед ва то охири муҳлат пардохти омӯзиширо тасдиқ кунед. Кушоед
«Мои билеты»|My tickets|«Чиптаҳои ман»
во вкладке «Активные».|under Active.|дар бахши «Фаъол».
Отмени билет, если планы изменились|Cancel if plans change|Агар нақшаҳо дигар шаванд, чиптаро бекор кунед
В «Моих билетах» открой «QR-билет» → «Отменить билет» → «Да, отменить». Билет переместится в «Отменённые», а место снова станет доступным.|Open a QR ticket under My tickets and confirm cancellation. The seat becomes available again.|Дар «Чиптаҳои ман» чиптаро кушоед ва бекоркуниро тасдиқ кунед. Ҷой озод мешавад.
Период отсчитывается от даты покупки. Выручка — стоимость проданных билетов без отмен. Оплата в проекте учебная. Для старых билетов без указанной валюты сумма не учитывается.|Filtered by purchase date. Revenue excludes cancellations and tickets without a currency. Payments are simulated.|Давра аз санаи харид ҳисоб мешавад. Чиптаҳои бекоршуда ва бе асъор ба даромад дохил намешаванд. Пардохт омӯзишӣ аст.
Наведите камеру на код. При распознавании проход будет зарегистрирован.|Point the camera at the code to register entry.|Камераро ба рамз равона кунед, то вуруд сабт шавад.
QR-билет не распознан. Попробуйте ещё раз.|QR not recognised. Try again.|Рамз шинохта нашуд. Такрор кунед.
QR-код недействителен или билет отменён.|Invalid QR or cancelled ticket.|Рамз нодуруст ё чипта бекор шудааст.
Для камеры нужен HTTPS или localhost и разрешение браузера. Можно выбрать фото.|Camera requires HTTPS or localhost and browser permission. You can select a photo instead.|Барои камера HTTPS ё localhost ва иҷозати браузер лозим аст. Метавонед акс интихоб кунед.
Загружаем статистику…|Loading statistics…|Омор бор мешавад…
Потяните, чтобы повернуть самолёт|Drag to rotate|Барои гардондан кашед
Учебная версия. Для получения билета укажите свою почту и придумайте отдельный пароль.|Training site. Use your own email to receive the ticket and choose a separate password.|Нусхаи омӯзишӣ. Барои гирифтани чипта почтаи худро ворид кунед ва рамзи алоҳида созед.
После покупки PDF с QR-кодом отправляется на почту из профиля.|After purchase, the QR ticket PDF is sent to your profile email.|Пас аз харид PDF бо QR-рамз ба почтаи профили шумо фиристода мешавад.
Учебная версия. Используйте отдельный пароль для Ticketon.|Training site. Use a separate password for Ticketon.|Нусхаи омӯзишӣ. Барои Ticketon рамзи алоҳида истифода баред.
Афиша|Explore|Афиша
АФИША|EXPLORE|АФИША
Мои билеты|My tickets|Чиптаҳои ман
О нас|About|Дар бораи мо
Как пользоваться|Guide|Роҳнамо
Войти|Sign in|Ворид шудан
Войти →|Sign in →|Ворид шудан →
Войти ↗|Sign in ↗|Ворид шудан ↗
Выйти|Sign out|Баромадан
Профиль|Profile|Профил
Куда пойдём?|Where to next?|Ба куҷо меравем?
Все|All|Ҳама
Концерты|Concerts|Консертҳо
Концерт|Concert|Консерт
Театр|Theatre|Театр
Выставки|Exhibitions|Намоишгоҳҳо
Самолёт|Flight|Ҳавопаймо
Поезд|Train|Қатора
Город|City|Шаҳр
Все города|All cities|Ҳамаи шаҳрҳо
Дата|Date|Сана
Сбросить|Reset|Тоза кардан
Показать ещё|Show more|Бештар
Билетов нет|Sold out|Чипта нест
Уже прошло|Ended|Анҷом ёфт
Бесплатно|Free|Ройгон
Когда|When|Кай
Где|Where|Дар куҷо
Билеты|Tickets|Чиптаҳо
Место можно выбрать на 3D-схеме и посмотреть вид с него.|Pick a seat in 3D and preview the view.|Ҷойро дар нақшаи 3D интихоб карда, манзараро бубинед.
Выбрать место →|Choose seat →|Интихоби ҷой →
Купить билет →|Buy ticket →|Харидани чипта →
← Вся афиша|← All events|← Ҳамаи чорабиниҳо
Повторить|Retry|Такрор
Загрузка…|Loading…|Бор шуда истодааст…
Категория|Category|Гурӯҳ
Ближайшие дни|Upcoming days|Рӯзҳои наздик
АККАУНТ|ACCOUNT|ҲИСОБ
С возвращением!|Welcome back!|Хуш омадед!
Войдите, чтобы покупать билеты и смотреть свои события.|Sign in to buy tickets and see your events.|Барои хариди чипта ва дидани чорабиниҳо ворид шавед.
Пароль|Password|Рамз
Нет аккаунта?|New here?|Ҳисоб надоред?
Зарегистрироваться|Register|Сабти ном
Регистрация|Registration|Сабти ном
РЕГИСТРАЦИЯ|REGISTER|САБТИ НОМ
Начните с события.|Start with an event.|Аз чорабинӣ оғоз кунед.
Создайте аккаунт для покупки билетов.|Create an account to buy tickets.|Барои харидани чипта ҳисоб созед.
Имя|First name|Ном
Фамилия|Last name|Насаб
Телефон|Phone|Телефон
Повторите пароль|Repeat password|Рамзро такрор кунед
Создать аккаунт →|Create account →|Сохтани ҳисоб →
Уже есть аккаунт?|Already registered?|Ҳисоб доред?
ЛИЧНЫЙ КАБИНЕТ|ACCOUNT|ҲИСОБИ ШАХСӢ
Мой профиль|My profile|Профили ман
Контактные данные для ваших билетов.|Contact details for your tickets.|Маълумот барои тамос
Сохранить изменения →|Save changes →|Сабти тағйирот →
Данные сохранены|Changes saved|Маълумот сабт шуд
Загрузка профиля…|Loading profile…|Боркунии профил…
Ваш билет|Your ticket|Чиптаи шумо
в яркие|to great|ба лаҳзаҳои
моменты.|moments.|хотирмон.
Все ваши|All your|Ҳамаи
события|events|чорабиниҳо
рядом.|nearby.|дар наздикӣ.
Место для|A place for|Ҷой барои
ваших|your|таассуроти
впечатлений.|memories.|шумо.
Активные|Active|Фаъол
Использованные|Used|Истифодашуда
Отменённые|Cancelled|Бекоршуда
Пока нет билетов. Выберите событие в афише.|No tickets yet. Explore events.|Ҳоло чипта надоред. Чорабиниро интихоб кунед.
Использованных билетов нет.|No used tickets.|Чиптаи истифодашуда нест.
Отменённых билетов нет.|No cancelled tickets.|Чиптаи бекоршуда нест.
QR-билет ↗|QR ticket ↗|QR-чипта ↗
Скачать PDF|Download PDF|Боргирии PDF
Не удалось скачать билет|Could not download ticket|Чипта боргирӣ нашуд
Покажите код при входе · один проход|Show at entry · single use|Рамзро дар даромадгоҳ нишон диҳед · як бор
Подробнее ↗|Details ↗|Тафсилот ↗
Отменить билет|Cancel ticket|Бекор кардани чипта
Отменить билет?|Cancel ticket?|Чиптаро бекор мекунед?
Место снова станет доступно другим покупателям.|The seat will be released.|Ҷой боз озод мешавад.
Да, отменить|Yes, cancel|Бале, бекор кунед
Стоимость|Price|Нарх
Входной билет|Admission|Чиптаи даромад
Оформить →|Checkout →|Харидан →
Мест нет|Sold out|Ҷой нест
Оформление билета|Checkout|Хариди чипта
Закрыть|Close|Пӯшидан
Бизнес-джет|Private jet|Ҳавопаймои хусусӣ
Как показать или подарить билет|Show or gift your ticket|Нишон додан ё туҳфа кардани чипта
Открой «Мои билеты» и нажми «QR-билет». Покажи код на входе или скачай PDF. Для передачи выбери «Подарить билет» и отправь ссылку лично получателю. После принятия подарка старый код перестанет работать.|Open My tickets and choose your QR ticket. Show the code at the entrance or download the PDF. Choose Gift this ticket to share a private link. Once the recipient accepts it, your original code stops working.|«Чиптаҳои ман»-ро кушоед ва чиптаи QR-ро интихоб кунед. Рамзро дар даромадгоҳ нишон диҳед ё PDF-ро гиред. Барои туҳфа пайвандро танҳо ба гиранда фиристед. Пас аз қабул рамзи пешина беэътибор мешавад.
Где найти глобус|Find the globe|Кураи замин дар куҷост
После входа нажми «Глобус» в верхней панели. На телефоне сначала открой меню ☰. Под картой собраны ближайшие рейсы.|After signing in, select Globe in the header. On your phone, open the ☰ menu first. Upcoming departures appear next to the map.|Баъди ворид шудан «Кураи замин»-ро интихоб кунед. Дар телефон аввал менюи ☰-ро кушоед. Сафарҳои наздик дар паҳлуи харита ҳастанд.
Снаружи|Exterior|Аз берун
3D-салон|3D cabin|Салони 3D
3D-вагон|3D carriage|Вагони 3D
3D-зал|3D hall|Толори 3D
Схема|Seat map|Нақша
Вид с места|Seat view|Намо аз ҷой
К выбору мест|Back to seats|Интихоби ҷой
Общий вид|Overview|Намои умумӣ
▶ Пролёт|▶ Flyover|▶ Парвоз
Свободно|Available|Озод
Занято|Taken|Банд
Ваше место|Your seat|Ҷойи шумо
Выберите место|Choose a seat|Ҷойро интихоб кунед
Забронировать|Reserve|Банд кардан
Купить билет|Buy ticket|Харидани чипта
Нажмите на кресло для выбора места|Select a seat|Курсиро интихоб кунед
Потяните, чтобы осмотреться|Drag to look around|Барои дидан кашед
Потяните, чтобы повернуть самолёт|Drag to rotate|Барои гардондан кашед
НОС САМОЛЁТА|FRONT|ПЕШИ ҲАВОПАЙМО
ПО ХОДУ ДВИЖЕНИЯ|FORWARD|САМТИ ҲАРАКАТ
С Ц Е Н А|STAGE|САҲНА
ЭКОНОМ|ECONOMY|ИҚТИСОДӢ
БИЗНЕС|BUSINESS|ТИҶОРАТӢ
ПАРТЕР|STALLS|ПАРТЕР
ВАГОН|CARRIAGE|ВАГОН
1 БИЛЕТ|1 TICKET|1 ЧИПТА
Место за вами ещё|Time left|Вақти боқимонда
Учебная оплата · деньги не списываются|Demo payment · no charge|Пардохти омӯзишӣ · пул ситонида намешавад
Бронь истекла|Reservation expired|Муҳлат гузашт
Бронь недоступна|Reservation unavailable|Банд кардан имкон надорад
Статистика|Statistics|Омор
ПАНЕЛЬ АДМИНИСТРАТОРА|ADMIN PANEL|ПАНЕЛИ МУДИР
Всё время|All time|Ҳамаи давраҳо
За 30 дней|Last 30 days|30 рӯзи охир
За 7 дней|Last 7 days|7 рӯзи охир
Обновить|Refresh|Навсозӣ
Микросервисы|Microservices|Микрохидматҳо
Работает|Online|Фаъол
Недоступен|Offline|Дастнорас
Мониторинг недоступен|Monitoring unavailable|Мониторинг дастнорас аст
КОНТРОЛЬ ВХОДА|ENTRY CONTROL|НАЗОРАТИ ВУРУД
Прошли|Admitted|Ворид шуданд
из|of|аз
Сканировать QR|Scan QR|Скан кардани QR
Выбрать фото|Select photo|Интихоби акс
Наведите камеру на QR-билет или загрузите снимок экрана.|Scan a ticket or upload a screenshot.|Камераро ба рамз равона кунед ё аксро интихоб кунед.
Проданные билеты|Tickets sold|Чиптаҳои фурӯхташуда
Отменено|Cancelled|Бекоршуда
Доля отмен|Cancellation rate|Ҳиссаи бекоршавӣ
Выручка по билетам|Ticket revenue|Даромад аз чиптаҳо
Билеты по событиям|Tickets by event|Чиптаҳо аз рӯйи чорабинӣ
Пять лидеров по числу заказов|Top five by orders|Панҷ пешсаф аз рӯйи фармоиш
Статусы билетов|Ticket status|Ҳолати чиптаҳо
Проданные|Sold|Фурӯхташуда
Все события с заказами|Events with orders|Чорабиниҳо бо фармоиш
Событие|Event|Чорабинӣ
Выручка|Revenue|Даромад
Этот билет уже использован.|This ticket has already been used.|Ин чипта аллакай истифода шудааст.
Остановить|Stop|Қатъ
Проверяем билет…|Checking ticket…|Санҷиши чипта…
Проверяем доступ…|Checking access…|Санҷиши дастрасӣ…
За этот период билетов нет.|No tickets for this period.|Дар ин давра чипта нест.
Статистика доступна только администраторам.|Admins only.|Танҳо барои мудирон.
Войти в другой аккаунт →|Switch account →|Ба ҳисоби дигар ворид шавед →
Билеты на события и поездки|Events and travel|Чорабиниҳо ва сафарҳо
Открыть афишу ↗|Explore ↗|Афиша ↗
Ticketon за 42 секунды|Ticketon in 42 seconds|Ticketon дар 42 сония
▶ Смотреть|▶ Watch|▶ Тамошо
Как устроена покупка|How it works|Тарзи харид
Вход в аккаунт|Sign in|Вуруд
Проверка мест|Seat availability|Санҷиши ҷойҳо
Проект на GitHub ↗|Project on GitHub ↗|Лоиҳа дар GitHub ↗
Скопировать ссылку|Copy link|Нусхаи пайванд
Как купить билет|How to buy a ticket|Тарзи харидани чипта
Выбрать событие ↗|Choose an event ↗|Интихоби чорабинӣ ↗`
const words=new Map(lines.split('\n').map(row=>{const [ru,en,tg]=row.split('|');return [ru,lang==='en'?en:tg]}))
const snippets=[
 ['ВЫСТАВКИ','EXHIBITIONS','НАМОИШГОҲҲО'],['Выставки /','Exhibitions /','Намоишгоҳҳо /'],['Концерты /','Concerts /','Консертҳо /'],
 ['Самолёт /','Flight /','Ҳавопаймо /'],['Поезд /','Train /','Қатора /'],['Театр /','Theatre /','Театр /'],
 ['БИЗНЕС-ДЖЕТ','PRIVATE JET','ҲАВОПАЙМОИ ХУСУСӢ'],['ВАГОН 04','CARRIAGE 04','ВАГОН 04'],
 ['1 билет','1 ticket','1 чипта'],['Дата покупки','Purchase date','Санаи харид'],
 ['Осталось:','Available:','Боқӣ монд:'],['Билет №','Ticket #','Чиптаи №'],['Ряд ','Row ','Қатор '],['Место ','Seat ','Ҷой '],
 ['Оплатить ','Pay ','Пардохт '],['Купить за ','Buy for ','Харидан '],[' оформлен',' issued',' омода шуд'],
 ['Проход разрешён','Entry allowed','Вуруд иҷозат аст'],['Подтверждён','Confirmed','Тасдиқ шуд'],['Использован','Used','Истифодашуда'],
 ['Отменён','Cancelled','Бекоршуда'],['Всего оформлено','Total issued','Ҳамагӣ'],['SMTP настроен','SMTP configured','SMTP танзим шудааст'],
 ['SMTP отключён','SMTP off','SMTP хомӯш аст'],['АВИАБИЛЕТ','FLIGHT','ЧИПТАИ ҲАВОПАЙМО'],['ЖД БИЛЕТ','TRAIN','ЧИПТАИ ҚАТОРА'],
 ['ДЕМО','DEMO','НАМОИШ'],['КОНЦЕРТ','CONCERT','КОНСЕРТ'],['ПОЕЗД','TRAIN','ҚАТОРА'],['АВИА','AIR','ПАРВОЗ'],
 ['Афиша','Explore','Афиша'],['Профиль','Profile','Профил'],['Войти','Sign in','Ворид шудан'],['Регистрация','Registration','Сабти ном'],
 ['Статистика','Statistics','Омор'],['О нас','About','Дар бораи мо'],['Как пользоваться','Guide','Роҳнамо'],['Мои билеты','My tickets','Чиптаҳои ман']
]
function convert(value){
 const key=value.trim().replace(/\s+/g,' ')
 if(!/[А-Яа-яЁё]/.test(key))return value
 let text=words.get(key)
 if(!text){
   text=key
   for(const [ru,en,tg] of snippets)text=text.replaceAll(ru,lang==='en'?en:tg)
   if(text===key)return value
 }
 return value.replace(value.trim(),()=>text)
}
const seen=new WeakMap()
function localize(root){
 if(root.nodeType===3){
   if(seen.get(root)===root.data||root.parentElement?.closest('script,style,svg,textarea,[translate=no]'))return
   const next=convert(root.data)
   seen.set(root,next)
   if(next!==root.data)root.data=next
   return
 }
 if(root.nodeType!==1||root.matches('script,style,svg,canvas,[translate=no]'))return
 for(const attr of ['aria-label','placeholder','title']){
   const value=root.getAttribute(attr)
   if(value&&value!==convert(value))root.setAttribute(attr,convert(value))
 }
 for(const child of root.childNodes)localize(child)
}
const stylesheet=document.createElement('link')
stylesheet.rel='stylesheet'
stylesheet.href='/wallet/selects.css'
document.head.append(stylesheet)
function enhanceSelect(source,isLanguage){
 const trigger=document.createElement('button')
 trigger.type='button'
 trigger.id=source.id+'-button'
 trigger.className=isLanguage?'tk-language':'tk-city'
 const menu=document.createElement('div')
 menu.id=source.id+'-list'
 menu.className='tk-options'
 menu.hidden=true
 menu.setAttribute('role','listbox')
 const label=isLanguage?{ru:'Язык',en:'Language',tg:'Забон'}[lang]:source.dataset.label||{ru:'Город',en:'City',tg:'Шаҳр'}[lang]
 menu.setAttribute('aria-label',label)
 trigger.setAttribute('aria-haspopup','listbox')
 trigger.setAttribute('aria-controls',menu.id)
 trigger.setAttribute('aria-expanded','false')
 const names={ru:'Русский',tg:'Тоҷикӣ',en:'English'}
 const globe='<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/><ellipse cx="12" cy="12" rx="4" ry="9.5"/><path d="M3 12h18"/></svg>'
 const arrow='<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m4 6 4 4 4-4"/></svg>'
 function sync(){
   const option=source.selectedOptions[0]||source.options[0]
   if(!option){trigger.hidden=true;return}
   trigger.hidden=false
   trigger.setAttribute('aria-label',label+' · '+(isLanguage?names[option.value]:option.text))
   if(isLanguage){
     trigger.innerHTML=globe+option.text+arrow
   }else trigger.textContent=option.text
 }
 source.hidden=true
 source.after(trigger)
 document.body.append(menu)
 sync()
 const observer=new MutationObserver(sync)
 observer.observe(source,{childList:true,characterData:true,subtree:true})
 const lifetime=new AbortController()
 const {signal}=lifetime
 source.addEventListener('change',sync)
 source.addEventListener('sync',sync)
 function close(focus=false){
   menu.hidden=true
   trigger.setAttribute('aria-expanded','false')
   if(focus)trigger.focus({preventScroll:true})
 }
 function position(){
   if(menu.hidden)return
   const r=trigger.getBoundingClientRect()
   const width=Math.min(innerWidth-24,Math.max(source.id==='scene-pick'?370:206,isLanguage?0:r.width))
   menu.style.width=width+'px'
   menu.style.left=Math.max(12,Math.min(innerWidth-width-12,isLanguage?r.right-width:r.left))+'px'
   const below=innerHeight-r.bottom-18
   const up=below<Math.min(280,menu.scrollHeight)&&r.top>below
   menu.style.maxHeight=Math.min(300,Math.max(70,up?r.top-18:below))+'px'
   menu.style.top=(up?r.top-menu.offsetHeight-7:r.bottom+7)+'px'
 }
 function open(){
   menu.replaceChildren()
   for(const o of source.options){
     if(source.id==='scene-pick'&&!o.value)continue
     const item=document.createElement('button')
     item.type='button'
     item.tabIndex=-1
     item.setAttribute('role','option')
     item.setAttribute('aria-selected',String(o.selected))
     if(isLanguage){
       const badge=document.createElement('b')
       badge.textContent=o.text
       item.append(badge)
     }
     item.append(isLanguage?names[o.value]:o.text)
     item.onclick=()=>{
       close(true)
       if(source.value===o.value)return
       source.value=o.value
       source.dispatchEvent(new Event('change',{bubbles:true}))
     }
     menu.append(item)
   }
   trigger.setAttribute('aria-expanded','true')
   menu.hidden=false
   position()
   const current=menu.children[Math.max(0,source.selectedIndex-(source.id==='scene-pick'?1:0))]
   current.focus({preventScroll:true})
   menu.scrollTop=Math.max(0,current.offsetTop-menu.clientHeight/2)
 }
 trigger.onclick=()=>menu.hidden?open():close(true)
 trigger.onkeydown=e=>{
   if(['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();open()}
 }
 menu.onkeydown=e=>{
   const i=[...menu.children].indexOf(document.activeElement)
   const n=menu.children.length
   const next={ArrowDown:(i+1)%n,ArrowUp:(i+n-1)%n,Home:0,End:n-1}[e.key]
   if(next!==undefined){e.preventDefault();menu.children[next].focus()}
   if(e.key==='Escape'||e.key==='Tab'){close(true)}
 }
 for(const type of ['pointerdown','focusin'])document.addEventListener(type,e=>{
   if(!menu.hidden&&!trigger.contains(e.target)&&!menu.contains(e.target))close()
 },{signal})
 window.addEventListener('resize',position,{signal})
 window.addEventListener('scroll',position,{passive:true,signal})
 return ()=>{lifetime.abort();observer.disconnect();menu.remove()}
}
window.ticketSelect=source=>enhanceSelect(source,false)
document.addEventListener('DOMContentLoaded',()=>{
 const nav=document.querySelector('nav')
 if(!nav)return
 const select=document.createElement('select')
 select.id='ticket-language'
 select.setAttribute('aria-label','Язык / Language / Забон')
 for(const [key,label] of [['ru','RU'],['tg','TJ'],['en','EN']])select.add(new Option(label,key,false,key===lang))
 select.onchange=()=>{localStorage.setItem('ticketon.lang',select.value);location.reload()}
 nav.append(select)
 enhanceSelect(select,true)
 const city=document.getElementById('city')
 if(city)enhanceSelect(city,false)
 if(lang==='ru')return
 localize(document.documentElement)
 new MutationObserver(records=>{
   for(const r of records){
     if(r.type==='childList')r.addedNodes.forEach(localize)
     else localize(r.target)
   }
 }).observe(document.documentElement,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['aria-label','placeholder','title']})
})
})()

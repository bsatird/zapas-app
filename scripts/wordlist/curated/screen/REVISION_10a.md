# Перегляд скринінгу, етап 10a (2026-12-14)

Мета: перед генерацією 700 нових слів виправити системну помилку скринінгу, коли рівень
поставлено за частотністю, а не за складністю («Правило рівнів», `PROMPT.md` версії 2).
Рівні — наша власна оцінка, без опори на списки Oxford, EVP та інші.

## Що переглянуто

- Пул кандидатів: на кожному рівні наступні за рангом слова без id із запасом ~30% понад
  потрібну кількість. Разом **~1050 слів** за три проходи: після кожного виправлення вибірка
  змінювалась, і нові слова в пулі переглядались окремо. Після третього проходу всі 700
  вибраних слів переглянуто, вибірка стабільна.
- Рівні 300 слів пілоту не змінювались: вони закріплені (`pilot_ids.snapshot.csv`), а рівень
  береться з пакета.
- Переглядались лише рівні. Прапорці вилучення ставились тільки там, де запозичення очевидне.

## Результат

| | A1 | A2 | B1 | B2 | C1 |
|---|---|---|---|---|---|
| 5000 відібраних, було | 423 | 658 | 1175 | 1759 | 985 |
| 5000 відібраних, стало | 443 | 663 | 1218 | 1716 | 960 |
| 1000 слів, за старим скринінгом | 84 | 132 | 235 | 352 | 197 |
| **1000 слів, стало** | **88** | **133** | **244** | **343** | **192** |
| з них пілот (остаточні рівні) | 29 | 46 | 69 | 100 | 56 |
| з них нові | 59 | 87 | 175 | 243 | 136 |

Межа рангу нових слів на рівні: A1 ≤ 114, A2 ≤ 452, B1 ≤ 1002, B2 ≤ 2662, C1 ≤ 4747.

## Зміни (155)

Слова — за частотним рангом; **жирні** входять у 1000. Решта стосується 10b: після зниження
рівня ці слова опинились за межею рангу свого нового рівня.

| зміна | к-сть | чому | слова |
|---|---|---|---|
| A2 → A1 | 20 | базові слова побуту, дозвілля, людей; вивчаються з перших уроків | team win someone bring away party move nothing player full kid light price list fire date wrong art star fun |
| B1 → A2 | 28 | конкретні повсякденні слова (тіло, спорт, речі, рух); завищені через частотність | **post** **hit** **human** **offer** land board goal drop space race choice stuff ground rock deep oil coach double pain straight band capital kick direction score engine shape skin |
| A2 → B1 | 3 | абстрактніші дієслова; занижені | **support** **allow** **create** |
| B2 → B1 | 68 | конкретні слова (інструменти, тіло, природа, побут) і часті дієслова та прислівники; завищені | **murder** **lack** reveal soul eventually holy edge desire deny pattern debt tend violence grab solid nuclear willing proof chemical crack wound split swear minor surgery wage urban recover ruin aircraft pure crown household layer stretch gear rural pump hook steam permanent storage gap severe drag depth brief hip screw leak constant bush solar reverse rip kit crush hop angle breast rough blast soil deck float grave tissue liquid |
| C1 → B2 | 29 | конкретні або побутові слова (житло, суд, гроші, рух) без книжного відтінку; завищені | **vessel** flee footage seize await pledge custody lawsuit infant bulk ridge rig toll hazard tenant streak courtesy mock excessive merge applicant accelerate firearm bankruptcy distress haul spike doom preach |
| B1 → cognate | 2 | збігаються з українським запозиченням (політичний, комітет) | political committee |
| B2 → cognate | 5 | інвестиція, порція, ген, журі, форт | investment portion gene jury fort |
**Частина 19 скринінгу заповнена частково** (`screen/19.json`, 5 слів: `ache` B1, `scrape`
`cultivate` C1, `optimize` `physicist` cognate). Після 7 нових позначок `cognate` у 5000 бракувало
двох слів, а фільтр зупиняється, щойно набирає 5000, тож решта частини не потрібна.

## На що звернути увагу

1. **Вибірка за рангом усередині рівня.** Нові A1 — це 59 найчастіших слів рівня (ранг ≤ 114):
   `all get like just make about up out when time more who say there which...`. Базові слова
   з рангом нижче цієї межі (`team party kid player fire star`, тепер A1) у першу 1000 не
   потрапляють і прийдуть у 10b. Так влаштоване погоджене правило «за рангом, пропорційно
   до рівнів». Альтернатива — брати слова рівня рівномірно за рангом, як у пілоті.
2. **Службові слова в A1** (`all about up out which there than into then any`): скринінг
   залишив їх як A1, а не `too_basic`. У пілоті такі вже є (`what`, `also`). Не змінював.
3. **Чутливі слова у вибірці:** `kill` `die` `war` `fight` (A2), `murder` `gun` `drug` `hell` (B1),
   `suicide` `assault` (B2). Приклади до них — без насильства (правило промпту), у нейтральному
   контексті («The film is about a murder.»). Якщо якесь із них прибрати (`profanity` для
   `hell`?), скажіть.
4. Позначки `cognate` (7) прибирають слово з 5000; на їхнє місце в кінці списку стали інші.

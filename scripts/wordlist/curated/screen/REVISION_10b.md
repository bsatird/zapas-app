# Перегляд скринінгу, етап 10b (2026-12-16)

**Застосовано 2026-12-16** з правками користувача: п. 1 звужено до 213 змін (нижче); п. 5 —
queer і cripple вилучено (`profanity`), п. 6 — без змін; п. 8 — 4 збіги й 9 розбіжностей за
оцінкою 2; межа 5000 → 5062 (`TARGET_TOTAL`), щоб прості слова хвоста лишились.

**Звуження п. 1:** рівень знижується лише для конкретних слів (річ, тіло, місце, природа,
їжа), повсякденних розмовних і прозоро похідних від слова нижчого рівня. Лишились на місці:
B2 — aid highly otherwise flow honor survey engineering sample sin poverty currency fame
privacy insult scholarship rumor unemployment; C1 — intent burden scope enhance bias resemble
emphasis trait mandatory inevitable tempt expertise adequate sophisticated flaw harassment
inequality mindset reluctant prejudice literal. Таблиця нижче — первісний проєкт (251). Правило рівнів — `PROMPT.md`; рівні — наша власна оцінка.

## 1. Рівні решти 4000 (251 зміна, лише слова без id)

Майже всі зміни — **зниження**: скринінг ставив рівень за частотністю. Конкретне побутове слово
(речі, тіло, їжа, місто) → A2; конкретне чи похідне від знайомого → B1; часте книжне → B2.
Підвищень немає: явно занижених слів не знайшов.

| зміна | к-сть | слова |
|---|---|---|
| B1 → A2 | 79 | heat cash burn luck soldier traffic suit tool lock bottom fix hole truck lift wheel prize cap bone shake golden danger coin dig twin bat shell thick bull pot awful shine bench bug trash garbage tongue stamp throat mall jam drum cartoon baker blanket snack thumb keyboard password couch motorcycle beard noon ruler ambulance subway soda textbook nephew niece chin headphone toast underwear charger purse triangle pony eyebrow pea pharmacy nationality necklace biscuit firefighter microwave cereal dice vocabulary kindergarten |
| B2 → B1 | 106 | aid highly otherwise flow honor survey engineering ray sample stream lane log sin poverty currency lyric sweep beg fame funeral scratch tap pregnancy signature outfit privacy fancy gorgeous luxury pile insult lung instant wildlife bubble surgeon medication scholarship awkward hilarious sweat rumor nasty unemployment hurricane backup bitter nonsense wireless spill sibling rental subscription historian elderly harbor dental wrist cemetery scar landlord slim refund creepy workplace ferry width fist mosque nod murderer survivor referee barn deaf skinny sore straw lawn bra robbery submarine toddler curry waist cab locker ginger mint vest zip mammal hut nerd coward bald rotten greenhouse chalk ripe dusty eldest drummer robber leftover keyword |
| C1 → B2 | 66 | intent burden scope enhance bias resemble emphasis widespread trait mandatory outbreak inevitable tempt nationwide expertise adequate sophisticated flaw peninsula harassment quarterly prey stumble tuition corpse beverage disguise workforce pillar uncover nutrient altitude fierce inequality fury drought moisture overwhelm abusive endanger mindset nonprofit stun lengthy undergraduate urine breakthrough reckless cuisine glimpse obesity reluctant inheritance prejudice parental fortress literal outrageous brag extinction pneumonia humiliate bribe digest volcanic weep |

## 2. Когнати: повертаються хибні й частково хибні друзі (34)

Повні когнати (manager, hotel, pizza) і далі вилучені.

| рівень | слова (головне значення, яке треба вчити) |
|---|---|
| A1 | address (адреса; звертатися) |
| A2 | service (обслуговування, служба), line (черга, рядок), fan (вентилятор), match (сірник; пасувати), practice (тренуватися), artist (художник), billion (мільярд) |
| B1 | director (режисер), patient (терплячий), bar (батончик, брусок), specific (конкретний), interview (співбесіда), gas (бензин, US), regular (звичайний), block (квартал), costume (костюм для вистави), routine (розпорядок), tank (бак) |
| B2 | content (задоволений), commercial (реклама), firm (твердий), vision (зір), stable (стайня; стабільний), jury (присяжні), resume (відновлювати), wagon (віз), sympathy (співчуття), conductor (диригент, провідник), deputy (заступник) |
| C1 | faculty (викладацький склад), fraction (дріб), ammunition (боєприпаси), partisan (прихильник) |

## 3. Груба лексика: 33 слова за затвердженим списком

| рівень | слова |
|---|---|
| B1 | bloody butt crap damn shit ass |
| B2 | penis vagina rape rapist porn boob horny hooker bastard moron piss shitty fuck asshole dick bullshit bitch |
| C1 | orgasm anal badass cock pussy tit cum cunt whore slut |

Лишаються вилученими: negro, retarded; словоформи fucking, fucked, fuckin, fucks, fucker,
assholes, dammit; wtf; goddamn (стане alt до damn).

## 4. Британські варіанти → `not_lemma` (3)

whilst (= while), amongst (= among), enquiry (= inquiry).

## 5. Питання

- **queer** (C1): у списку як слово, але це й образа за орієнтацією → пропоную `profanity`.
- **cripple** (C1): дієслово «калічити; паралізувати (роботу)» корисне, іменник — образа →
  пропоную лишити тільки дієсловом, з приміткою в PROMPT.

## 6. Наслідок для 5000

Повернення когнатів і грубої лексики витісняють 66 найрідших слів хвоста; межа рангу
8874 → 8744. Серед витіснених є прості слова (snail, bakery, noisy, mattress), бо 5000 береться
за рангом. Рівні нових 4000: A1 168, A2 484, B1 973, B2 1562, C1 816 (було 167/401/939/1591/902).

## 7. Омографи: 29 нових близнюків (разом із наявними 12 — 41)

Із 424 кандидатів `find_homographs.py` близнюк — лише там, де вимова залежить від частини мови
чи значення і обидва значення варто вчити до C1. Решта — діалектні варіанти (data, either,
route, research), форми минулого часу (read, wound, dove) або друге значення рідкісне чи
когнат (combine, extract, digest, exploit, insert, reject, convert, invalid, august).

| основний запис | близнюк `word#pos` |
|---|---|
| tear | verb рвати | noun сльоза |
| wind | noun вітер | verb звивати(ся), заводити |
| bow | verb вклонятися | noun лук; бант |
| minute | noun хвилина (у 1000) | adjective крихітний |
| refuse | verb відмовлятися | noun сміття |
| desert | noun пустеля | verb покидати |
| excuse | verb вибачати | noun виправдання |
| abuse | noun зловживання | verb зловживати |
| conduct | verb проводити | noun поведінка |
| subject | noun предмет (у 1000) | verb піддавати |
| perfect | adjective досконалий (у 1000) | verb вдосконалювати |
| estimate | verb оцінювати | noun оцінка |
| graduate | verb закінчувати (виш) | noun випускник |
| moderate | adjective помірний | verb пом'якшувати; модерувати |
| appropriate | adjective доречний (у 1000) | verb привласнювати |
| advocate | verb обстоювати | noun прихильник |
| elaborate | adjective складний, детальний | verb уточнювати |
| contest | noun конкурс | verb оскаржувати |
| permit | verb дозволяти | noun дозвіл |
| decrease | verb зменшувати(ся) | noun зменшення |
| discount | noun знижка | verb не брати до уваги |
| insult | verb ображати | noun образа |
| convict | verb засуджувати | noun засуджений |
| supplement | noun добавка | verb доповнювати |
| refund | noun повернення коштів | verb повертати кошти |
| rebel | noun бунтар | verb бунтувати |
| compound | noun сполука | verb посилювати |
| suspect | verb підозрювати | noun підозрюваний |
| attribute | noun риса | verb приписувати |

## 8. 27 рівнів пілоту: сліпа переоцінка (2 оцінювачі)

Збіг у 18 з 27. Зі збігів змінюються: beer A1→A2, arrange A2→B1, total A2→B1, appropriate B1→B2; без змін: change far everybody customer screen fashion countryside pardon chili historic frighten shortage habitat broadband.
Розбіжності (9) — вирішуєте ви:

| слово | переклад | зараз | оцінювач 1 | оцінювач 2 |
|---|---|---|---|---|
| report | звіт | A2 | A2 | B1 |
| among | серед | A2 | A2 | B1 |
| beat | перемагати | A2 | A2 | B1 |
| threat | загроза | B1 | B1 | B2 |
| essential | необхідний | B1 | B1 | B2 |
| extraordinary | надзвичайний | B1 | B1 | B2 |
| spectacular | приголомшливий | B1 | B1 | B2 |
| legislation | законодавство | B2 | B2 | C1 |
| comrade | товариш | C1 | B2 | C1 |

Оцінювач 1 — основна сесія. Чесне застереження: вона бачила поточні рівні до оцінки, тож
повністю сліпа лише оцінка 2 (окремий субагент без доступу до файлів).

## 9. Сліпа переоцінка 4062 слів двома оцінювачами (застосовано вибірково)

Бачили лише слово. Згода 85%; консенсус ≠ поточний — 922. Застосовано 306: угору 49 (крім
грубих shit ass crap bloody і backup mammal ray), B2→A2 6, A2→A1 91, B1→A2 160.
B2→B1 (392) і C1→B2 (136) відкладено до перекладів (`docs/08-open-questions.md`).

**Відхилено A2→A1 (21)** — службові, абстрактні, багатозначні: off through few enough myself yourself behind outside above inside rich bear correct glass exercise famous plane dear excited afraid pool.

**Відхилено B1→A2 (60):** however patient bar whose interview gas except block regular competition anymore successful schedule skill clearly grade stick recommend anyway necessary blow pack trouble wave quarter belong description proud remind onto pound iron mad honest toward topic row trick chart complain whenever pleasure string normally chip sink brilliant habit nail discount routine disappointed costume underground pollution anytime beside disagree invention gum.

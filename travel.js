'use strict';
// 內建旅行句：離線可看、可朗讀，不需網路翻譯。譯文未經母語人士校對。
// 每一列：場景、中文、俄文、英文、烏茲別克文

const TRAVEL = [
  ['禮貌', '你好', 'Здравствуйте', 'Hello', 'Assalomu alaykum'],
  ['禮貌', '謝謝', 'Спасибо', 'Thank you', 'Rahmat'],
  ['禮貌', '不好意思，打擾一下', 'Извините, можно вас на минутку?', 'Excuse me', 'Kechirasiz'],
  ['禮貌', '再見', 'До свидания', 'Goodbye', 'Xayr'],
  ['禮貌', '我聽不懂', 'Я не понимаю', "I don't understand", 'Men tushunmayapman'],
  ['禮貌', '請說慢一點', 'Говорите, пожалуйста, помедленнее', 'Please speak more slowly', 'Iltimos, sekinroq gapiring'],
  ['禮貌', '你會說英文嗎？', 'Вы говорите по-английски?', 'Do you speak English?', 'Inglizcha gapirasizmi?'],
  ['禮貌', '我是台灣來的', 'Я из Тайваня', "I'm from Taiwan", 'Men Tayvandan keldim'],
  ['交通', '請帶我去這個地址', 'Отвезите меня, пожалуйста, по этому адресу', 'Please take me to this address', 'Iltimos, meni shu manzilga olib boring'],
  ['交通', '到那裡多少錢？', 'Сколько стоит доехать туда?', 'How much is it to go there?', 'U yerga borish qancha turadi?'],
  ['交通', '請在這裡停車', 'Остановите здесь, пожалуйста', 'Please stop here', "Shu yerda to'xtating, iltimos"],
  ['交通', '火車站在哪裡？', 'Где находится вокзал?', 'Where is the train station?', 'Vokzal qayerda?'],
  ['交通', '我要去機場', 'Мне нужно в аэропорт', 'I need to go to the airport', 'Men aeroportga borishim kerak'],
  ['交通', '請幫我叫計程車', 'Вызовите мне такси, пожалуйста', 'Please call a taxi for me', 'Iltimos, menga taksi chaqirib bering'],
  ['交通', '這班火車到塔什干嗎？', 'Этот поезд идёт в Ташкент?', 'Does this train go to Tashkent?', 'Bu poyezd Toshkentga boradimi?'],
  ['用餐', '請給我菜單', 'Меню, пожалуйста', 'The menu, please', 'Menyuni bering, iltimos'],
  ['用餐', '我要點這個', 'Я хочу заказать вот это', "I'd like to order this", 'Shuni buyurtma qilmoqchiman'],
  ['用餐', '請不要放辣', 'Без острого, пожалуйста', 'Not spicy, please', "Achchiq bo'lmasin, iltimos"],
  ['用餐', '請給我水', 'Дайте, пожалуйста, воды', 'Water, please', 'Iltimos, suv bering'],
  ['用餐', '買單', 'Счёт, пожалуйста', 'The bill, please', 'Hisobni bering, iltimos'],
  ['用餐', '很好吃，謝謝', 'Было очень вкусно, спасибо', 'It was delicious, thank you', "Juda mazali bo'ldi, rahmat"],
  ['用餐', '我不吃肉', 'Я не ем мясо', "I don't eat meat", "Men go'sht yemayman"],
  ['用餐', '有推薦的菜嗎？', 'Что вы посоветуете?', 'What do you recommend?', 'Nimani tavsiya qilasiz?'],
  ['住宿', '我有預訂房間', 'У меня забронирован номер', 'I have a reservation', 'Men xona bron qilganman'],
  ['住宿', 'Wi-Fi 密碼是多少？', 'Какой пароль от Wi-Fi?', 'What is the Wi-Fi password?', 'Wi-Fi paroli qanday?'],
  ['住宿', '早餐幾點開始？', 'Во сколько начинается завтрак?', 'What time does breakfast start?', 'Nonushta soat nechada boshlanadi?'],
  ['住宿', '可以寄放行李嗎？', 'Можно оставить здесь багаж?', 'Can I leave my luggage here?', "Yukimni shu yerda qoldirsam bo'ladimi?"],
  ['住宿', '房間沒有熱水', 'В моём номере нет горячей воды', 'There is no hot water in my room', "Xonamda issiq suv yo'q"],
  ['住宿', '可以晚一點退房嗎？', 'Можно выехать попозже?', 'Can I check out later?', "Xonani kechroq topshirsam bo'ladimi?"],
  ['購物', '這個多少錢？', 'Сколько это стоит?', 'How much is this?', 'Bu qancha turadi?'],
  ['購物', '太貴了，可以便宜一點嗎？', 'Это слишком дорого. Можно дешевле?', "That's too expensive. Can you make it cheaper?", "Bu juda qimmat. Arzonroq bo'ladimi?"],
  ['購物', '可以刷卡嗎？', 'Можно оплатить картой?', 'Can I pay by card?', "Karta bilan to'lasam bo'ladimi?"],
  ['購物', '我只是看看', 'Я просто смотрю', "I'm just looking", 'Shunchaki qarayapman'],
  ['購物', '有小一點的嗎？', 'Есть поменьше?', 'Do you have a smaller one?', "Kichikrog'i bormi?"],
  ['購物', '請給我收據', 'Чек, пожалуйста', 'A receipt, please', 'Chek bering, iltimos'],
  ['景點', '請問這個景點有包含在套票（通票）裡面嗎？', 'Скажите, пожалуйста, эта достопримечательность входит в комплексный билет (проездной)?', 'Excuse me, is this attraction included in the pass (combo ticket)?', "Kechirasiz, bu diqqatga sazovor joy kompleks chiptaga (umumiy chiptaga) kiradimi?"],
  ['緊急', '我需要幫助', 'Мне нужна помощь', 'I need help', 'Menga yordam kerak'],
  ['緊急', '請叫救護車', 'Вызовите скорую помощь', 'Please call an ambulance', 'Tez yordam chaqiring, iltimos'],
  ['緊急', '我迷路了', 'Я заблудился', "I'm lost", 'Adashib qoldim'],
  ['緊急', '我的護照不見了', 'У меня пропал паспорт', 'I lost my passport', "Pasportimni yo'qotdim"],
  ['緊急', '最近的醫院在哪裡？', 'Где ближайшая больница?', 'Where is the nearest hospital?', 'Eng yaqin kasalxona qayerda?'],
  ['緊急', '我身體不舒服', 'Мне плохо', "I don't feel well", "O'zimni yomon his qilyapman"],
];

const builtinPhrases = TRAVEL.map(([tag, zh, ru, en, uz], i) =>
  ({ id: `builtin-${i}`, builtin: true, src: 'zh', tag, texts: { zh, ru, en, uz } }));

// 讓「翻譯」頁打到完整的內建句時，也能離線直接使用
for (const [, ...row] of TRAVEL) BASICS.push(row);

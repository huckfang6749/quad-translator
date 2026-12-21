'use strict';
// 內建基本用語：整句完全符合時直接使用，不連網路，離線可用。
// 每一列：中文、俄文、英文、烏茲別克文。用 | 分隔的是同義說法，第一個用來顯示。

const BASICS = [
  ['謝謝|謝謝你|謝謝您|感謝', 'Спасибо', 'Thank you|thanks', 'Rahmat'],
  ['不客氣', 'Пожалуйста', "You're welcome", 'Arzimaydi'],
  ['你好|您好|哈囉', 'Здравствуйте|привет', 'Hello|hi', 'Assalomu alaykum|salom'],
  ['早安', 'Доброе утро', 'Good morning', 'Xayrli tong'],
  ['再見|掰掰', 'До свидания', 'Goodbye|bye', 'Xayr'],
  ['對不起|抱歉|不好意思', 'Извините', 'Sorry|excuse me', 'Kechirasiz'],
  ['是|是的|對', 'Да', 'Yes', 'Ha'],
  ['不是|不', 'Нет', 'No', "Yo'q"],
  ['好|好的', 'Хорошо', 'Okay|ok', 'Yaxshi'],
  ['不用了|不需要|不用了謝謝', 'Нет, спасибо', 'No, thank you|no thanks', "Yo'q, rahmat"],
  ['多少錢|這個多少錢', 'Сколько это стоит?', 'How much is it?|how much', 'Bu qancha turadi?'],
  ['太貴了', 'Слишком дорого', 'Too expensive', 'Juda qimmat'],
  ['廁所在哪裡|洗手間在哪裡|廁所在哪|洗手間在哪', 'Где туалет?', 'Where is the restroom?|where is the toilet', 'Hojatxona qayerda?'],
  ['我聽不懂|我不懂', 'Я не понимаю', "I don't understand", 'Men tushunmayapman'],
  ['請給我水', 'Дайте, пожалуйста, воды', 'Water, please', 'Iltimos, suv bering'],
  ['買單|結帳|請結帳', 'Счёт, пожалуйста', 'The bill, please', 'Hisobni bering, iltimos'],
  ['救命', 'Помогите!', 'Help!', 'Yordam bering!'],
];
const BASIC_ORDER = ['zh', 'ru', 'en', 'uz'];

const basicKey = (s) => s.toLowerCase().replace(/[\p{P}’‘ʻʼ`\s]/gu, '');

function findBasic(text, from, to) {
  const key = basicKey(text);
  if (!key) return null;
  const row = BASICS.find((r) => r[BASIC_ORDER.indexOf(from)].split('|').some((s) => basicKey(s) === key));
  return row ? row[BASIC_ORDER.indexOf(to)].split('|')[0] : null;
}

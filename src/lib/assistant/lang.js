// Bengali and Hindi typed in English letters ("Hinglish/Banglish"), turned into plain English words so the
// built-in engine can understand them. Only a fallback: the question is also tried exactly as typed.
const clean = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9\s+]/g, ' ').replace(/\s+/g, ' ').trim();

// longest phrases first
const PHRASES = [
  [/\b(koto ?gulo|koy ?ta|koi ?ta|koto ?jon|koy ?jon|kitne|kitna|kitni|kotojon)\b/g, 'how many'],
  [/\b(koto taka|kitna paisa|kitne paise|kitna paise)\b/g, 'how much'],
  [/\b(ekhono|abhi tak|ab tak)\b/g, 'yet'],
  [/\b(dey ?ni|den ?ni|dene ?ni|diye ?ni|diyeni|nahi diya|nahin diya|nahi diye|nahin diye|dia nahi|diya nahi|dilo na|dey na|den na|dei ni)\b/g, 'not paid'],
  [/\b(diyeche|diyechhe|diyechen|diye diyeche|diya hai|de diya|de diye|dilo|diye dilo)\b/g, 'paid'],
  [/\b(baki|baaki|bakaya|bokeya|baki ache|baki achhe)\b/g, 'pending'],
  [/\b(ei mash|ei mase|ei maase|is mahine|is mahina)\b/g, 'this month'],
  [/\b(ager mash|ager mase|gelo mash|pichle mahine|pichhle mahine|pichla mahina)\b/g, 'last month'],
  [/\b(ajke|aj|aaj|aajke)\b/g, 'today'],
  [/\b(unapproved|not approved|approve hoy ?ni|approve kora hoy ?ni|dekh ?ini|dekhi ?ni|dekha hoy ?ni|dekha nai|dekha nahi|pending approval|unseen)\b/g, 'new'],
  [/\b(approved|approve hoyeche|accept hoyeche|bhorti hoyeche|bhorti hoye geche|admitted)\b/g, 'enrolled'],
  [/\b(sobcheye kom|shobcheye kom|sabse kam|kom number)\b/g, 'lowest'],
  [/\b(sobcheye beshi|shobcheye beshi|sabse zyada|sabse jyada|beshi number)\b/g, 'highest'],
  [/\b(porikkha|pariksha|porikha)\b/g, 'test'],
  [/\b(bhorti|vorti)\b/g, 'admission'],
  [/\b(ke ke|kon kon|kaun kaun|kara kara)\b/g, 'who'],
  [/\b(kon|kaun|kara|ke)\b/g, 'who'],
  [/\b(chele|meye|chhele|chele meye|chatro|chhatro|bachche|bachhe|baccha)\b/g, 'student'],
  [/\b(taka|paisa|paise|rupaye)\b/g, 'money'],
  [/\b(dekhao|dekhan|dikhao|dikhaiye)\b/g, 'show'],
  [/\b(bolo|bolun|batao|bataiye|janao|jananor)\b/g, 'tell me'],
  [/\b(kemon|kaisa|kaise)\b/g, 'how'],
];
// small words that only make the sentence Bengali or Hindi
const FILLER = /\b(ache|achhe|ase|hai|hain|hoyeche|hoyechhe|hoy|hoyni|pore|er|ta|ti|gulo|ra|der|ki|na|to|jante chai|jante chai|janna hai|jaanna hai|chai|please|plz)\b/g;

export function toEnglish(question) {
  let q = clean(question);
  // spelling slips for the words that matter most
  q = q.replace(/\b(a+d+i?m+i?s+i?on+s?|admision|admisson|admissn|addmision)\b/g, 'admission').replace(/\b(ap+l?i?c+a+t+i?on+s?|aplication|applicaton|aplicaiton)\b/g, 'application');
  for (const [re, to] of PHRASES) q = q.replace(re, ` ${to} `);
  // "number" in Bengali means marks, unless it is about a phone
  if (!/\b(phone|mobile|contact|whatsapp)\b/.test(q)) q = q.replace(/\b(number|nombor|nambar)\b/g, ' marks ');
  q = q.replace(FILLER, ' ');
  return q.replace(/\s+/g, ' ').trim();
}

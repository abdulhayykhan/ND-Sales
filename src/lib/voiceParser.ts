import type { PaymentMode, ServiceItem } from '../types';

export interface ParsedVoiceSale {
  serviceName: string;
  matchedService: ServiceItem | null;
  qty: number;
  unitPrice: number | null;
  discountedPrice: number | null;
  paymentMode: PaymentMode | null;
  rawTranscript: string;
  normalizedTranscript: string;
}

const NUMBER_WORDS: Record<string, number> = {
  zero: 0,
  one: 1,
  ek: 1,
  aik: 1,
  two: 2,
  do: 2,
  three: 3,
  teen: 3,
  four: 4,
  char: 4,
  chaar: 4,
  five: 5,
  paanch: 5,
  panch: 5,
  six: 6,
  chhe: 6,
  che: 6,
  seven: 7,
  saat: 7,
  eight: 8,
  aath: 8,
  nine: 9,
  nau: 9,
  ten: 10,
  das: 10,
  eleven: 11,
  gyarah: 11,
  twelve: 12,
  barah: 12,
  thirteen: 13,
  terah: 13,
  fourteen: 14,
  chaudah: 14,
  fifteen: 15,
  pandrah: 15,
  sixteen: 16,
  solah: 16,
  seventeen: 17,
  satrah: 17,
  eighteen: 18,
  atharah: 18,
  nineteen: 19,
  unnis: 19,
  twenty: 20,
  bees: 20,
  pachees: 25,
  pachis: 25,
  thirty: 30,
  tees: 30,
  forty: 40,
  chalis: 40,
  fifty: 50,
  pachas: 50,
  sixty: 60,
  saath: 60,
  seventy: 70,
  sattar: 70,
  eighty: 80,
  assi: 80,
  ninety: 90,
  nabbe: 90,
  hundred: 100,
  sau: 100,
  thousand: 1000,
  hazar: 1000,
  hazaar: 1000,
};

const URDU_CHAR = '[\\u0600-\\u06FF]';

function replaceUrduWhole(input: string, body: string, replacement: string): string {
  const re = new RegExp(`(^|[^\\u0600-\\u06FF])(?:${body})(?!${URDU_CHAR})`, 'g');
  return input.replace(re, (_, pre: string) => `${pre} ${replacement} `);
}

// Map Urdu script words (including phonetic English loanwords from ur-PK ASR) -> clean English tokens
const URDU_WORD_REPLACEMENTS: [string, string][] = [
  // 1. Multi-word & specific shop service phrases
  ['فوٹو\\s*کاپی|فوٹوکاپی|فوٹو\\s*(?:اسٹیٹ|سٹیٹ)|فوٹوسٹیٹ', 'photocopy'],
  ['رنگین\\s*پرنٹ|کلر\\s*پرنٹ|کالر\\s*پرنٹ', 'color print'],
  ['بلیک\\s*اینڈ\\s*وائٹ|سادہ\\s*پرنٹ|کالا\\s*پرنٹ', 'bw print'],
  ['گلسی\\s*اسٹیکر|گلاسی\\s*اسٹیکر|گلوسی\\s*اسٹیکر|گلاسی\\s*سٹیکر', 'glossy sticker'],
  ['ٹرانسپیرنٹ\\s*اسٹیکر|ٹرانسپیرنٹ\\s*سٹیکر', 'transparent sticker'],
  ['گلسی\\s*پرنٹ|گلاسی\\s*پرنٹ|گلوسی\\s*پرنٹ', 'glossy print'],
  ['میٹ\\s*پرنٹ', 'matte print'],
  ['نان\\s*ٹیئر|نان\\s*ٹیر', 'non tear'],
  ['لسٹر', 'luster'],
  ['پلاٹر', 'plotter'],
  ['اسٹامپ\\s*پیپر|سٹامپ\\s*پیپر|سٹیمپ\\s*پیپر|اسٹیمپ\\s*پیپر|اشٹام\\s*پیپر|اسٹام|اشٹام', 'stamp paper'],
  ['حلف\\s*نامہ|بیان\\s*حلفی|ایفیڈیوٹ|ایفی\\s*ڈیوٹ', 'affidavit'],
  ['اقرار\\s*نامہ|معاہدہ|کرایہ\\s*نامہ|ایگریمنٹ', 'agreement'],
  ['انڈرٹیکنگ|انڈر\\s*ٹیکنگ', 'undertaking'],
  ['نوٹرائزڈ|نوٹری', 'notarized'],
  ['ای\\s*اسٹامپ|ای\\s*سٹیمپ|ای\\s*اسٹیمپ|ای\\s*چالان|چالان', 'estamp challan'],
  ['پاسپورٹ\\s*سائز\\s*تصاویر|پاسپورٹ\\s*سائز\\s*تصویر|پاسپورٹ\\s*سائز|پاسپورٹ\\s*تصاویر|پاسپورٹ\\s*تصویر|پاسپورٹ\\s*پکس', 'passport size pics'],
  ['تصاویر|تصویر|فوٹو|پکس|پکچرز', 'passport size pics'],
  ['نادرا|بائیو\\s*میٹرک|بائیومیٹرک|بایومیٹرک|تصدیق', 'nadra biometric'],
  ['پی\\s*وی\\s*سی\\s*کارڈ|پی\\s*وی\\s*سی', 'pvc card'],
  ['ہارڈ\\s*کوٹنگ\\s*کارڈ|ہارڈ\\s*کوٹنگ', 'hard coating card'],
  ['پروفیشنل\\s*سی\\s*وی|کینوا\\s*سی\\s*وی', 'professional canva cv'],
  ['سی\\s*وی|ریزیومے|ریزیوم', 'cv resume'],
  ['لرنر\\s*لائسنس|لرنرز\\s*لائسنس|لائسنس', 'learners license'],
  ['سافٹ\\s*لامینیشن|سافٹ\\s*لیمینیشن|سافٹ\\s*لیمیشن|سوفٹ\\s*لیمینیشن|نرم\\s*لامینیشن', 'soft lamination'],
  ['ہارڈ\\s*لامینیشن|ہارڈ\\s*لیمینیشن|ہارڈ\\s*لیمیشن|سخت\\s*لامینیشن', 'hard lamination'],
  ['لامینیشن|لیمینیشن|لیمیشن', 'lamination'],
  ['اسپائرل\\s*بائنڈنگ|سپائرل\\s*بائنڈنگ|اسپائرل|سپائرل', 'spiral binding'],
  ['تھیسس\\s*بائنڈنگ|تھیسیس\\s*بائنڈنگ|تھیسس|تھیسیس', 'thesis binding'],
  ['بائنڈنگ|بینڈنگ', 'binding'],
  ['یو\\s*وی\\s*کوٹنگ|یووی\\s*کوٹنگ', 'uv coating'],
  ['کورنگ|کور', 'covering'],
  ['فوٹو\\s*فریم|فریم', 'photo frame'],
  ['مگ\\s*پرنٹنگ|مگ', 'mug printing'],
  ['فلیش\\s*اسٹامپ|فلیش\\s*سٹیمپ|فلیش\\s*اسٹیمپ|مہر', 'flash stamp'],
  ['وزٹنگ\\s*کارڈ|ویزٹنگ\\s*کارڈ|بزنس\\s*کارڈ', 'visiting card'],
  ['ڈبل\\s*سائیڈ|دونوں\\s*طرف', 'double side'],
  ['سنگل\\s*سائیڈ|ایک\\s*طرف', 'single side'],
  ['بارکوڈ\\s*اسٹینڈی|بار\\s*کوڈ\\s*اسٹینڈی|بارکوڈ\\s*سٹینڈی|اسٹینڈی|سٹینڈی', 'barcode standee'],
  ['پینا\\s*فلیکس|پینافلیکس|پنا\\s*فلیکس|فلیکس|بینر', 'panaflex'],
  ['گاڑی\\s*ٹیکس|وہیکل\\s*ٹیکس|ٹیکس', 'vehicle tax'],
  ['آن\\s*لائن\\s*فارم\\s*اپلائی|آن\\s*لائن\\s*فارم|آن\\s*لائن\\s*اپلائی|آن\\s*لائن\\s*ایپلیکیشن|ایپلیکیشن|اپلیکیشن', 'online form'],
  ['اپلائی', 'apply'],
  ['اے\\s*تھری|اے\\s*3', 'a3'],
  ['اے\\s*فور|اے\\s*4', 'a4'],
  ['اے\\s*فائیو|اے\\s*5', 'a5'],
  ['ون\\s*بائی\\s*ون|1\\s*بائی\\s*1', '1x1'],
  ['پرنٹ|پرنٹس', 'print'],
  ['کلر|کالر', 'color'],
  ['گلاسی|گلسی|گلوسی', 'glossy'],
  ['میٹ', 'matte'],
  ['سافٹ|سوفٹ', 'soft'],
  ['ہارڈ', 'hard'],
  ['اسٹیکر|سٹیکر', 'sticker'],
  ['ٹرانسپیرنٹ', 'transparent'],
  ['کارڈ', 'card'],
  ['اسکین|سکین', 'scan'],
  ['ٹائپنگ', 'typing'],
  ['کمپوزنگ', 'composing'],
  ['لیٹر', 'letter'],
  ['فارم', 'form'],
  ['فائل', 'file'],
  ['اردو', 'urdu'],
  ['انگلش', 'english'],
  ['سادہ|نارمل|سٹینڈرڈ|اسٹینڈرڈ', 'standard'],
  ['پروفیشنل', 'professional'],
  ['کینوا', 'canva'],

  // 2. Payment (multi-word first so single 'cash' does not eat 'jazz cash'), quantity, rate, and discount keywords
  ['ایزی\\s*پیسہ|ایزیپیسہ', 'easypaisa'],
  ['جاز\\s*کیش|جیز\\s*کیش|جازکیش|جیزکیش', 'jazzcash'],
  ['بینک\\s*ٹرانسفر|بینک|ٹرانسفر', 'bank'],
  ['ڈسکاؤنٹڈ\\s*پرائس|ڈسکاونٹڈ\\s*پرائس|ڈسکاؤنٹ\\s*پرائس|ڈسکاونٹ\\s*پرائس|ڈسکاؤنٹ\\s*کے\\s*بعد|فائنل\\s*پرائس|فائنل\\s*رقم', 'discounted price'],
  ['فائنل', 'final'],
  ['کل\\s*(?:پرائس|قیمت|رقم|بل|اماونٹ|ٹوٹل)?', 'total'],
  ['ڈسکاؤنٹڈ|ڈسکاونٹڈ', 'discounted'],
  ['پرائس|پرائز|پرایس', 'price'],
  ['ڈسکاؤنٹ|ڈسکاونٹ|رعایت|چھوٹ', 'discount'],
  ['کم', 'kam'],
  ['کوانٹٹی|کوانٹیٹی|کانٹٹی|کونٹٹی|تعداد|مقدار|عدد|نگ|کاپیاں|کاپی', 'quantity'],
  ['ریٹ|قیمت|چارجز|فیس|رقم|اماونٹ', 'rate'],
  ['روپے|روپیہ', 'rs'],
  ['کیش|نقد', 'cash'],
  ['آن\\s*لائن|آنلائن', 'online'],
  ['کسٹم', 'custom'],
  ['والا|والی|والے|کے|کی|کا|میں|اور|پر', ''],

  // 3. Compound Urdu numbers (hundreds & thousands)
  ['ڈیڑھ\\s*سو', '150'],
  ['ڈھائی\\s*سو', '250'],
  ['ڈیڑھ\\s*ہزار', '1500'],
  ['ڈھائی\\s*ہزار', '2500'],
  ['بارہ\\s*سو', '1200'],
  ['پندرہ\\s*سو', '1500'],
  ['گیارہ\\s*سو', '1100'],
  ['تیرہ\\s*سو', '1300'],
  ['چودہ\\s*سو', '1400'],
  ['سولہ\\s*سو', '1600'],
  ['سترہ\\s*سو', '1700'],
  ['اٹھارہ\\s*سو', '1800'],
  ['ایک\\s*ہزار', '1000'],
  ['دو\\s*ہزار', '2000'],
  ['تین\\s*ہزار', '3000'],
  ['پانچ\\s*ہزار', '5000'],
  ['ایک\\s*سو', '100'],
  ['دو\\s*سو', '200'],
  ['تین\\s*سو', '300'],
  ['چار\\s*سو', '400'],
  ['پانچ\\s*سو', '500'],
  ['چھ\\s*سو', '600'],
  ['سات\\s*سو', '700'],
  ['آٹھ\\s*سو', '800'],
  ['نو\\s*سو', '900'],

  // 4. Standalone Urdu numbers
  ['پچاس', '50'],
  ['چالیس', '40'],
  ['پچیس', '25'],
  ['تیس', '30'],
  ['بیس', '20'],
  ['پندرہ', '15'],
  ['بارہ', '12'],
  ['گیارہ', '11'],
  ['ساٹھ', '60'],
  ['ستر', '70'],
  ['اسی', '80'],
  ['نوے', '90'],
  ['ہزار', '1000'],
  ['دس', '10'],
  ['نو', '9'],
  ['آٹھ', '8'],
  ['سات', '7'],
  ['چھ', '6'],
  ['پانچ', '5'],
  ['چار', '4'],
  ['تین', '3'],
  ['دو', '2'],
  ['ایک', '1'],
  ['سو', '100'],
];

// Fallback character-level transliterator so custom Urdu phrases still output Roman English text
const URDU_CHAR_TO_ROMAN: Record<string, string> = {
  ا: 'a',
  آ: 'aa',
  ب: 'b',
  پ: 'p',
  ت: 't',
  ٹ: 't',
  ث: 's',
  ج: 'j',
  چ: 'ch',
  ح: 'h',
  خ: 'kh',
  د: 'd',
  ڈ: 'd',
  ذ: 'z',
  ر: 'r',
  ڑ: 'r',
  ز: 'z',
  ژ: 'zh',
  س: 's',
  ش: 'sh',
  ص: 's',
  ض: 'z',
  ط: 't',
  ظ: 'z',
  ع: 'a',
  غ: 'gh',
  ف: 'f',
  ق: 'q',
  ک: 'k',
  گ: 'g',
  ل: 'l',
  م: 'm',
  ن: 'n',
  ں: 'n',
  و: 'o',
  ہ: 'h',
  ھ: 'h',
  ء: '',
  ی: 'i',
  ے: 'e',
  ئ: 'y',
  ؤ: 'o',
  أ: 'a',
  إ: 'i',
};

function transliterateRemainingUrdu(text: string): string {
  return text.replace(/[\u0600-\u06FF]+/g, (word) => {
    let out = '';
    for (const ch of word) {
      if (ch in URDU_CHAR_TO_ROMAN) {
        out += URDU_CHAR_TO_ROMAN[ch];
      }
    }
    return out;
  });
}

function normalizeTranscript(raw: string): string {
  let s = raw
    .toLowerCase()
    .replace(/,/g, '')
    .replace(/[۰٠]/g, '0')
    .replace(/[۱١]/g, '1')
    .replace(/[۲٢]/g, '2')
    .replace(/[۳٣]/g, '3')
    .replace(/[۴٤]/g, '4')
    .replace(/[۵٥]/g, '5')
    .replace(/[۶٦]/g, '6')
    .replace(/[۷٧]/g, '7')
    .replace(/[۸٨]/g, '8')
    .replace(/[۹٩]/g, '9');

  for (const [pattern, replacement] of URDU_WORD_REPLACEMENTS) {
    s = replaceUrduWhole(s, pattern, replacement);
  }

  // Ensure zero Urdu script survives into downstream fields
  s = transliterateRemainingUrdu(s);

  s = s.replace(/\brs\.?\b/g, ' rs ').replace(/\bpkr\b/g, ' rs ');

  // Normalize common English / Roman Urdu speech-to-text variants
  s = s
    .replace(/\b(?:photo|foto|fotu)\s*(?:copy|stat|state)\b/g, 'photocopy')
    .replace(/\brangin\b|\brangeen\b/g, 'color')
    .replace(/\bbio\s+metric(s)?\b/g, 'biometric')
    .replace(/\be\s*-?\s*stamp\b/g, 'estamp')
    .replace(/\bpana\s+flex\b/g, 'panaflex')
    .replace(/\bpena\s+flex\b/g, 'panaflex')
    .replace(/\bp\s+v\s+c\b/g, 'pvc')
    .replace(/\bc\s+v\b/g, 'cv')
    .replace(/\bb\s*(?:and|\/|&)?\s*w\b/g, 'bw')
    .replace(/\bblack\s*(?:and|&)?\s*white\b/g, 'bw')
    .replace(/\ba\s+(?:three|3)\b/g, 'a3')
    .replace(/\ba\s+(?:four|4)\b/g, 'a4')
    .replace(/\ba\s+(?:five|5)\b/g, 'a5')
    .replace(/\b(?:one|1)\s*(?:x|by)\s*(?:one|1)\b/g, '1x1')
    .replace(/\bsingle\s+sided\b/g, 'single side')
    .replace(/\bdouble\s+sided\b/g, 'double side')
    .replace(/\b(?:derh|der)\s+sau\b/g, '150')
    .replace(/\bdhai\s+sau\b/g, '250')
    .replace(/\b(?:derh|der)\s+(?:hazar|hazaar)\b/g, '1500')
    .replace(/\bdhai\s+(?:hazar|hazaar)\b/g, '2500')
    .replace(/\b(?:rupay|rupaye|rupiah|rupiye)\b/g, 'rs')
    .replace(/\b(?:chhoot|choot|riayat)\b/g, 'discount');

  // Convert spoken compound numbers ("two hundred", "barah sau", "do hazar")
  s = s.replace(
    /\b(one|ek|aik|two|do|three|teen|four|char|chaar|five|paanch|panch|six|chhe|che|seven|saat|eight|aath|nine|nau|ten|das|eleven|gyarah|twelve|barah|thirteen|terah|fourteen|chaudah|fifteen|pandrah|sixteen|solah|seventeen|satrah|eighteen|atharah)\s+(hundred|sau)\b/g,
    (_, mult: string) => String((NUMBER_WORDS[mult] || 1) * 100)
  );
  s = s.replace(
    /\b(one|ek|aik|two|do|three|teen|four|char|chaar|five|paanch|panch|six|chhe|che|seven|saat|eight|aath|nine|nau|ten|das)\s+(thousand|hazar|hazaar)\b/g,
    (_, mult: string) => String((NUMBER_WORDS[mult] || 1) * 1000)
  );

  // Compound spoken amounts: "two hundred fifty", "do sau pachas",
  // "one thousand five hundred", "twenty five", "bees paanch".
  const compoundTens =
    'twenty|bees|thirty|tees|forty|chalis|fifty|pachas|sixty|saath|seventy|sattar|eighty|assi|ninety|nabbe';
  const compoundOnes =
    'one|ek|aik|two|do|three|teen|four|char|chaar|five|paanch|panch|six|chhe|che|seven|saat|eight|aath|nine|nau';
  s = s.replace(
    new RegExp(`\\b(\\d+)\\s+(?:${compoundTens})\\b`, 'g'),
    (whole, base: string) => {
      const tensWord = whole.split(/\s+/)[1];
      return String(Number(base) + (NUMBER_WORDS[tensWord] || 0));
    }
  );
  s = s.replace(
    new RegExp(`\\b(\\d+)\\s+(?:${compoundOnes})\\b`, 'g'),
    (whole, base: string) => {
      const baseNum = Number(base);
      if (baseNum < 100 || baseNum % 100 !== 0) return whole;
      const onesWord = whole.split(/\s+/)[1];
      return String(baseNum + (NUMBER_WORDS[onesWord] || 0));
    }
  );
  s = s.replace(
    new RegExp(`\\b(?:${compoundTens})\\s+(?:${compoundOnes})\\b`, 'g'),
    (whole) => {
      const [tensWord, onesWord] = whole.split(/\s+/);
      return String((NUMBER_WORDS[tensWord] || 0) + (NUMBER_WORDS[onesWord] || 0));
    }
  );

  s = s.replace(
    /\b(zero|one|ek|aik|two|do|three|teen|four|char|chaar|five|paanch|panch|six|chhe|che|seven|saat|eight|aath|nine|nau|ten|das|eleven|gyarah|twelve|barah|thirteen|terah|fourteen|chaudah|fifteen|pandrah|sixteen|solah|seventeen|satrah|eighteen|atharah|nineteen|unnis|twenty|bees|pachees|pachis|thirty|tees|forty|chalis|fifty|pachas|sixty|saath|seventy|sattar|eighty|assi|ninety|nabbe|hundred|sau|thousand|hazar|hazaar)\b/g,
    (word) => String(NUMBER_WORDS[word] ?? word)
  );

  return s.replace(/\s+/g, ' ').trim();
}

export function normalizeVoicePreview(raw: string): string {
  return normalizeTranscript(raw);
}

function toTitleCase(input: string): string {
  return input
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => (/^[a-z]/.test(w) ? w.charAt(0).toUpperCase() + w.slice(1) : w))
    .join(' ');
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const dp: number[] = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = i - 1;
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const temp = dp[j];
      if (a[i - 1] === b[j - 1]) {
        dp[j] = prev;
      } else {
        dp[j] = 1 + Math.min(prev, dp[j], dp[j - 1]);
      }
      prev = temp;
    }
  }
  return dp[b.length];
}

function stringSimilarity(a: string, b: string): number {
  const maxLen = Math.max(a.length, b.length);
  if (maxLen === 0) return 1;
  return 1 - levenshtein(a, b) / maxLen;
}

function phoneticSkeleton(word: string): string {
  return word
    .toLowerCase()
    .replace(/ph/g, 'f')
    .replace(/ck/g, 'k')
    .replace(/x/g, 'ks')
    .replace(/[cq]/g, 'k')
    .replace(/z/g, 's')
    .replace(/w/g, 'v')
    .replace(/(?:tion|sion|shon|shan)/g, 'shn')
    .replace(/ee|ea|ie/g, 'i')
    .replace(/oo|ou/g, 'u')
    .replace(/(?:ey|ie|ee|y)$/g, 'i')
    .replace(/(.)\1+/g, '$1')
    .replace(/([a-z])[aeiou]+(?=[a-z])/g, '$1');
}

function fuzzyTokenScore(qt: string, targetTokens: string[]): number {
  let best = 0;
  const qSkel = qt.length >= 3 ? phoneticSkeleton(qt) : '';

  for (const tt of targetTokens) {
    if (tt === qt) return 1.3;
    if (qt.length >= 3 && tt.length >= 3 && (tt.startsWith(qt) || qt.startsWith(tt))) {
      const ratio = Math.min(qt.length, tt.length) / Math.max(qt.length, tt.length);
      best = Math.max(best, 0.65 + 0.35 * ratio);
      continue;
    }
    if (qt.length >= 4 && tt.length >= 4) {
      const rawSim = stringSimilarity(qt, tt);
      if (rawSim >= 0.72) {
        best = Math.max(best, rawSim * 1.05);
        continue;
      }
      const tSkel = phoneticSkeleton(tt);
      if (qSkel.length >= 2 && tSkel.length >= 2) {
        if (qSkel === tSkel) {
          best = Math.max(best, 0.95);
        } else {
          const skelSim = stringSimilarity(qSkel, tSkel);
          if (skelSim >= 0.75) {
            best = Math.max(best, skelSim * 0.9);
          }
        }
      }
    }
  }

  return best;
}

function scoreServiceMatch(query: string, srv: ServiceItem): number {
  const qTokens = query
    .split(/\s+/)
    .filter(
      (t) =>
        t.length > 0 &&
        !['on', 'in', 'of', 'the', 'ka', 'ke', 'ki', 'for', 'with'].includes(t)
    );
  if (qTokens.length === 0) return 0;

  const targetText = [srv.name, ...(srv.aliases || [])]
    .join(' ')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ');
  const targetTokens = Array.from(new Set(targetText.split(/\s+/).filter(Boolean)));

  const nameClean = srv.name
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const qClean = qTokens.join(' ');

  if (nameClean === qClean) return 1000;
  if ((srv.aliases || []).some((a) => a.toLowerCase() === qClean)) return 950;

  let matchedTokens = 0;
  for (const qt of qTokens) {
    const tokenScore = fuzzyTokenScore(qt, targetTokens);
    if (tokenScore > 0) {
      matchedTokens += tokenScore;
    } else if (qt.length >= 4 && targetText.includes(qt)) {
      matchedTokens += 0.6;
    }
  }

  if (matchedTokens === 0) return 0;

  const coverage = Math.min(1, matchedTokens / qTokens.length);
  if (qTokens.length >= 2 && coverage < 0.45) return 0;
  if (qTokens.length === 1 && matchedTokens < 0.9) return 0;

  let score = coverage * 100 + matchedTokens * 15;

  // Penalize A3/A5/Plotter/Double/Canva variants unless explicitly requested
  if (/\ba3\b/.test(nameClean) && !qTokens.includes('a3')) score -= 85;
  if (/\ba5\b/.test(nameClean) && !qTokens.includes('a5')) score -= 85;
  if (/\bplotter\b/.test(nameClean) && !qTokens.includes('plotter')) score -= 35;
  if (/\b200\b/.test(nameClean) && !qTokens.includes('200')) score -= 35;
  if (/\b100\b/.test(nameClean) && !qTokens.includes('100')) score -= 25;
  if (/\bdouble\b/.test(nameClean) && !qTokens.includes('double')) score -= 30;
  if (
    /\bcanva\b/.test(nameClean) &&
    !qTokens.includes('canva') &&
    !qTokens.includes('pro') &&
    !qTokens.includes('professional')
  ) {
    score -= 30;
  }

  return score;
}

export function parseVoiceSaleCommand(
  rawTranscript: string,
  services: ServiceItem[]
): ParsedVoiceSale {
  const normalizedTranscript = normalizeTranscript(rawTranscript);
  let working = normalizedTranscript;

  // 1. Payment mode extraction (keep "online form/apply/application/challan" intact for service matching)
  let paymentMode: PaymentMode | null = null;
  const onlinePayRe =
    /\b(?:online(?!\s+(?:form|apply|application|applications|challan|slip))|jazz\s*cash|easypaisa|bank|transfer|nayapay|sadapay|raast)\b/g;
  if (onlinePayRe.test(working)) {
    paymentMode = 'online';
    working = working.replace(onlinePayRe, ' ');
  } else if (/\bcash\b/.test(working)) {
    paymentMode = 'cash';
    working = working.replace(/\bcash\b/g, ' ');
  }

  // 2. Discounted final price or discount-off extraction
  let discountedPrice: number | null = null;
  let discountOff: number | null = null;

  const discountedMatch = working.match(
    /\b(?:discounted\s*price|discount\s*price|discounted|after\s*discount|discount\s*ke\s*baad|final\s*price|final|total)\s*(?:is|of|rs|:)?\s*(\d+)\b/
  );
  if (discountedMatch) {
    discountedPrice = Number(discountedMatch[1]);
    working = working.replace(discountedMatch[0], ' ');
  } else {
    const discountOffMatch =
      working.match(/\b(?:discount|off|kam|less)\s*(?:of|rs|:)?\s*(\d+)\b/) ||
      working.match(/\b(\d+)\s*(?:rupees|rs)?\s*(?:discount|off|kam)\b/);
    if (discountOffMatch) {
      discountOff = Number(discountOffMatch[1]);
      working = working.replace(discountOffMatch[0], ' ');
    }
  }

  // 3. Explicit unit rate extraction
  let explicitRate: number | null = null;
  const rateMatch =
    working.match(
      /\b(?:rate|unit\s*price|price|amount|charges|fee|rs)\s*(?:is|of|:)?\s*(\d+)\b/
    ) || working.match(/\b(\d+)\s*(?:rupees|rs|wala)\b/);
  if (rateMatch) {
    explicitRate = Number(rateMatch[1]);
    working = working.replace(rateMatch[0], ' ');
  }

  // 4. Explicit quantity extraction
  let explicitQty: number | null = null;
  const qtyMatch =
    working.match(
      /\b(?:quantity|qty|tadad|copies|pages|pics|pieces|pcs|nag)\s*(?:is|of|:)?\s*(\d+)\b/
    ) ||
    working.match(
      /\b(\d+)\s*(?:quantity|qty|tadad|copies|pages|pics|pieces|pcs|nag)\b/
    );
  if (qtyMatch) {
    explicitQty = Math.max(1, Number(qtyMatch[1]) || 1);
    working = working.replace(qtyMatch[0], ' ');
  }

  // 5. Protect catalog-specific numbers (100/200/500 stamp) before extracting trailing numbers
  const protectedStamp =
    working.match(/\b(100|200|500)\s*(?:rupee\s*)?stamp(?:\s*paper)?\b/) ||
    working.match(/\bstamp(?:\s*paper)?\s*(100|200|500)\b/);
  let workingForMatch = working.replace(/\s+/g, ' ').trim();
  const trailingNumbers: number[] = [];

  if (!protectedStamp) {
    workingForMatch = workingForMatch
      .replace(/\b(\d+)\b/g, (_, numStr: string) => {
        trailingNumbers.push(Number(numStr));
        return ' ';
      })
      .replace(/\s+/g, ' ')
      .trim();
  } else {
    const stampPhrase = protectedStamp[0];
    const withoutStamp = workingForMatch.replace(stampPhrase, ' __STAMP__ ');
    workingForMatch = withoutStamp
      .replace(/\b(\d+)\b/g, (_, numStr: string) => {
        trailingNumbers.push(Number(numStr));
        return ' ';
      })
      .replace('__STAMP__', stampPhrase)
      .replace(/\s+/g, ' ')
      .trim();
  }

  // Strip stray filler words from service candidate
  const serviceQuery = workingForMatch
    .replace(
      /\b(log|entry|add|save|make|new|custom|for|please|rs|rupees|mein|ka|ki|ke)\b/g,
      ' '
    )
    .replace(/\s+/g, ' ')
    .trim();

  // 6. Match against active service catalog
  const activeServices = services.filter((s) => s.active);
  let bestService: ServiceItem | null = null;
  let bestScore = 0;

  if (serviceQuery) {
    for (const srv of activeServices) {
      const score = scoreServiceMatch(serviceQuery, srv);
      if (score > bestScore) {
        bestScore = score;
        bestService = srv;
      }
    }
  }

  const matchedService = bestScore >= 42 ? bestService : null;

  // 7. Resolve Qty & Unit Price from explicit values + remaining numbers
  let qty = explicitQty ?? 1;
  let unitPrice: number | null = explicitRate;

  const resolveVariablePricing = () => {
    if (unitPrice === null && trailingNumbers.length > 0) {
      if (explicitQty === null && trailingNumbers.length >= 2) {
        qty = Math.max(1, trailingNumbers[0]);
        unitPrice = trailingNumbers[1];
      } else if (explicitQty === null && trailingNumbers[0] <= 9) {
        qty = Math.max(1, trailingNumbers[0]);
      } else {
        unitPrice = trailingNumbers[trailingNumbers.length - 1];
      }
    } else if (explicitQty === null && trailingNumbers.length > 0) {
      qty = Math.max(1, trailingNumbers[0]);
    }
  };

  if (matchedService && !matchedService.isVariablePrice) {
    if (explicitQty === null && trailingNumbers.length > 0) {
      qty = Math.max(1, trailingNumbers[0]);
      if (unitPrice === null && trailingNumbers.length >= 2) {
        unitPrice = trailingNumbers[1];
      }
    }
    if (unitPrice === null) {
      unitPrice = matchedService.unitPrice;
    }
  } else {
    resolveVariablePricing();
  }

  // Apply "discount 50" / "50 kam" (discountOff) if spoken instead of discounted final price
  if (discountedPrice === null && discountOff !== null && unitPrice !== null) {
    const calc = unitPrice * qty;
    discountedPrice = Math.max(0, calc - discountOff);
  }

  const finalServiceName = matchedService
    ? matchedService.name
    : toTitleCase(serviceQuery);

  return {
    serviceName: finalServiceName,
    matchedService,
    qty,
    unitPrice,
    discountedPrice,
    paymentMode,
    rawTranscript: rawTranscript.trim(),
    normalizedTranscript,
  };
}

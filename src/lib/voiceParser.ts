import { PaymentMode, ServiceItem } from '../types';

export interface ParsedVoiceSale {
  serviceName: string;
  matchedService: ServiceItem | null;
  qty: number;
  unitPrice: number | null;
  discountedPrice: number | null;
  paymentMode: PaymentMode | null;
  rawTranscript: string;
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

// Map Urdu script number words and common shop vocabulary into normalized tokens
const URDU_WORD_REPLACEMENTS: [RegExp, string][] = [
  // Urdu/Arabic digits -> ASCII digits
  [/[۰٠]/g, '0'],
  [/[۱١]/g, '1'],
  [/[۲٢]/g, '2'],
  [/[۳٣]/g, '3'],
  [/[۴٤]/g, '4'],
  [/[۵٥]/g, '5'],
  [/[۶٦]/g, '6'],
  [/[۷٧]/g, '7'],
  [/[۸٨]/g, '8'],
  [/[۹٩]/g, '9'],

  // Compound Urdu numbers (hundreds & thousands)
  [/بارہ\s*سو/g, ' 1200 '],
  [/پندرہ\s*سو/g, ' 1500 '],
  [/گیارہ\s*سو/g, ' 1100 '],
  [/تیرہ\s*سو/g, ' 1300 '],
  [/چودہ\s*سو/g, ' 1400 '],
  [/سولہ\s*سو/g, ' 1600 '],
  [/سترہ\s*سو/g, ' 1700 '],
  [/اٹھارہ\s*سو/g, ' 1800 '],
  [/ایک\s*ہزار/g, ' 1000 '],
  [/دو\s*ہزار/g, ' 2000 '],
  [/تین\s*ہزار/g, ' 3000 '],
  [/پانچ\s*ہزار/g, ' 5000 '],
  [/ایک\s*سو/g, ' 100 '],
  [/دو\s*سو/g, ' 200 '],
  [/تین\s*سو/g, ' 300 '],
  [/چار\s*سو/g, ' 400 '],
  [/پانچ\s*سو/g, ' 500 '],
  [/چھ\s*سو/g, ' 600 '],
  [/سات\s*سو/g, ' 700 '],
  [/آٹھ\s*سو/g, ' 800 '],
  [/نو\s*سو/g, ' 900 '],

  // Basic Urdu numbers
  [/پچاس/g, ' 50 '],
  [/چالیس/g, ' 40 '],
  [/پچیس/g, ' 25 '],
  [/تیس/g, ' 30 '],
  [/بیس/g, ' 20 '],
  [/پندرہ/g, ' 15 '],
  [/بارہ/g, ' 12 '],
  [/گیارہ/g, ' 11 '],
  [/ساٹھ/g, ' 60 '],
  [/ستر/g, ' 70 '],
  [/اسی/g, ' 80 '],
  [/نوے/g, ' 90 '],
  [/ہزار/g, ' 1000 '],
  [/دس/g, ' 10 '],
  [/نو(?!ٹ)/g, ' 9 '],
  [/آٹھ/g, ' 8 '],
  [/سات/g, ' 7 '],
  [/چھ/g, ' 6 '],
  [/پانچ/g, ' 5 '],
  [/چار/g, ' 4 '],
  [/تین/g, ' 3 '],
  [/دو(?=\s|$)/g, ' 2 '],
  [/ایک/g, ' 1 '],
  [/سو(?=\s|$)/g, ' 100 '],

  // Urdu payment, quantity, rate, and discount keywords
  [/ڈسکاؤنٹڈ\s*پرائس|ڈسکاؤنٹ\s*پرائس|ڈسکاؤنٹ\s*کے\s*بعد|فائنل\s*پرائس|فائنل\s*رقم/g, ' discounted price '],
  [/ڈسکاؤنٹ|رعایت|چھوٹ/g, ' discount '],
  [/کم(?=\s|$)/g, ' kam '],
  [/تعداد|مقدار|عدد|نگ|کاپیاں|کاپی(?!\s*پرنٹ)/g, ' quantity '],
  [/ریٹ|قیمت|چارجز|فیس|رقم/g, ' rate '],
  [/روپے|روپیہ/g, ' rs '],
  [/کیش|نقد/g, ' cash '],
  [/آن\s*لائن|آنلائن/g, ' online '],
  [/ایزی\s*پیسہ/g, ' easypaisa '],
  [/جاز\s*کیش/g, ' jazzcash '],
  [/بینک|ٹرانسفر/g, ' bank '],
  [/کسٹم/g, ' custom '],
  [/والا|والی|والے|کے|کی|کا|میں|اور/g, ' '],

  // Urdu shop service vocabulary -> catalog terms
  [/فوٹو\s*کاپی/g, ' photocopy '],
  [/رنگین\s*پرنٹ|کلر\s*پرنٹ/g, ' color print '],
  [/بلیک\s*اینڈ\s*وائٹ|سادہ\s*پرنٹ|کالا\s*پرنٹ/g, ' bw print '],
  [/گلسی\s*اسٹیکر|گلاسی\s*اسٹیکر/g, ' glossy sticker '],
  [/ٹرانسپیرنٹ\s*اسٹیکر/g, ' transparent sticker '],
  [/گلسی\s*پرنٹ|گلاسی\s*پرنٹ/g, ' glossy print '],
  [/میٹ\s*پرنٹ/g, ' matte print '],
  [/پلاٹر/g, ' plotter '],
  [/اسٹامپ\s*پیپر|اشٹام\s*پیپر|اسٹام|اشٹام/g, ' stamp paper '],
  [/حلف\s*نامہ|بیان\s*حلفی/g, ' affidavit '],
  [/اقرار\s*نامہ|معاہدہ|کرایہ\s*نامہ/g, ' agreement '],
  [/ای\s*اسٹامپ|ای\s*چالان|چالان/g, ' estamp challan '],
  [/پاسپورٹ\s*سائز|پاسپورٹ\s*تصاویر|پاسپورٹ\s*تصویر|تصاویر|تصویر|فوٹو/g, ' passport size pics '],
  [/نادرا|بائیو\s*میٹرک|بائیومیٹرک|تصدیق/g, ' nadra biometric '],
  [/پی\s*وی\s*سی\s*کارڈ|پی\s*وی\s*سی/g, ' pvc card '],
  [/ہارڈ\s*کوٹنگ/g, ' hard coating card '],
  [/پروفیشنل\s*سی\s*وی|کینوا\s*سی\s*وی/g, ' professional canva cv '],
  [/سی\s*وی|ریزیومے/g, ' cv resume '],
  [/لرنر\s*لائسنس|لائسنس/g, ' learners license '],
  [/سافٹ\s*لامینیشن|نرم\s*لامینیشن/g, ' soft lamination '],
  [/ہارڈ\s*لامینیشن|سخت\s*لامینیشن/g, ' hard lamination '],
  [/لامینیشن/g, ' lamination '],
  [/اسپائرل\s*بائنڈنگ|اسپائرل/g, ' spiral binding '],
  [/تھیسس\s*بائنڈنگ|تھیسس/g, ' thesis binding '],
  [/بائنڈنگ/g, ' binding '],
  [/کورنگ|کور/g, ' covering '],
  [/فوٹو\s*فریم|فریم/g, ' photo frame '],
  [/مگ\s*پرنٹنگ|مگ/g, ' mug printing '],
  [/فلیش\s*اسٹامپ|مہر/g, ' flash stamp '],
  [/وزٹنگ\s*کارڈ|بزنس\s*کارڈ/g, ' visiting card '],
  [/ڈبل\s*سائیڈ|دونوں\s*طرف/g, ' double side '],
  [/سنگل\s*سائیڈ|ایک\s*طرف/g, ' single side '],
  [/بارکوڈ\s*اسٹینڈی|اسٹینڈی/g, ' barcode standee '],
  [/پینا\s*فلیکس|پینافلیکس|فلیکس|بینر/g, ' panaflex '],
  [/گاڑی\s*ٹیکس|وہیکل\s*ٹیکس|ٹیکس/g, ' vehicle tax '],
  [/آن\s*لائن\s*اپلائی|اپلیکیشن/g, ' online applications '],
  [/اے\s*تھری|اے\s*3/g, ' a3 '],
  [/اے\s*فور|اے\s*4/g, ' a4 '],
  [/اے\s*فائیو|اے\s*5/g, ' a5 '],
  [/پرنٹ/g, ' print '],
  [/کارڈ/g, ' card '],
  [/نوٹ/g, ' note '],
];

function normalizeTranscript(raw: string): string {
  let s = raw.toLowerCase().replace(/,/g, '');

  for (const [pattern, replacement] of URDU_WORD_REPLACEMENTS) {
    s = s.replace(pattern, replacement);
  }

  s = s.replace(/rs\.?/g, ' rs ').replace(/pkr/g, ' rs ');

  // Normalize common English / Roman Urdu speech-to-text variants
  s = s
    .replace(/\bphoto\s+copy\b/g, 'photocopy')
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

  s = s.replace(
    /\b(zero|one|ek|aik|two|do|three|teen|four|char|chaar|five|paanch|panch|six|chhe|che|seven|saat|eight|aath|nine|nau|ten|das|eleven|gyarah|twelve|barah|thirteen|terah|fourteen|chaudah|fifteen|pandrah|sixteen|solah|seventeen|satrah|eighteen|atharah|nineteen|unnis|twenty|bees|pachees|pachis|thirty|tees|forty|chalis|fifty|pachas|sixty|saath|seventy|sattar|eighty|assi|ninety|nabbe|hundred|sau|thousand|hazar|hazaar)\b/g,
    (word) => String(NUMBER_WORDS[word] ?? word)
  );

  return s.replace(/\s+/g, ' ').trim();
}

function toTitleCase(input: string): string {
  return input
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => (/^[a-z]/.test(w) ? w.charAt(0).toUpperCase() + w.slice(1) : w))
    .join(' ');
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
  const targetTokens = targetText.split(/\s+/).filter(Boolean);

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
    if (targetTokens.some((tt) => tt === qt)) {
      matchedTokens += 1.2;
    } else if (
      qt.length >= 3 &&
      targetTokens.some((tt) => tt.startsWith(qt) || qt.startsWith(tt))
    ) {
      matchedTokens += 0.9;
    } else if (qt.length >= 4 && targetText.includes(qt)) {
      matchedTokens += 0.6;
    }
  }

  if (matchedTokens === 0) return 0;

  const coverage = matchedTokens / qTokens.length;
  if (qTokens.length >= 2 && coverage < 0.48) return 0;

  let score = coverage * 100 + matchedTokens * 15;

  // Penalize A3/A5/Plotter/Double/Canva variants unless explicitly requested
  if (/\ba3\b/.test(nameClean) && !qTokens.includes('a3')) score -= 45;
  if (/\ba5\b/.test(nameClean) && !qTokens.includes('a5')) score -= 45;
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
  let working = normalizeTranscript(rawTranscript);

  // 1. Payment mode extraction
  let paymentMode: PaymentMode | null = null;
  if (/\b(online|jazz\s*cash|easypaisa|bank|transfer|nayapay|sadapay|raast)\b/.test(working)) {
    paymentMode = 'online';
    working = working.replace(
      /\b(online|jazz\s*cash|easypaisa|bank|transfer|nayapay|sadapay|raast)\b/g,
      ' '
    );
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

  const matchedService = bestScore >= 45 ? bestService : null;

  // 7. Resolve Qty & Unit Price from explicit values + remaining numbers
  let qty = explicitQty ?? 1;
  let unitPrice: number | null = explicitRate;

  if (matchedService) {
    if (matchedService.isVariablePrice) {
      if (unitPrice === null && trailingNumbers.length > 0) {
        if (explicitQty === null && trailingNumbers.length >= 2) {
          qty = Math.max(1, trailingNumbers[0]);
          unitPrice = trailingNumbers[1];
        } else {
          unitPrice = trailingNumbers[trailingNumbers.length - 1];
        }
      } else if (explicitQty === null && trailingNumbers.length > 0) {
        qty = Math.max(1, trailingNumbers[0]);
      }
    } else {
      if (explicitQty === null && trailingNumbers.length > 0) {
        qty = Math.max(1, trailingNumbers[0]);
        if (unitPrice === null && trailingNumbers.length >= 2) {
          unitPrice = trailingNumbers[1];
        }
      }
      if (unitPrice === null) {
        unitPrice = matchedService.unitPrice;
      }
    }
  } else {
    if (unitPrice === null && trailingNumbers.length > 0) {
      if (explicitQty === null && trailingNumbers.length >= 2) {
        qty = Math.max(1, trailingNumbers[0]);
        unitPrice = trailingNumbers[1];
      } else {
        unitPrice = trailingNumbers[trailingNumbers.length - 1];
      }
    } else if (explicitQty === null && trailingNumbers.length > 0) {
      qty = Math.max(1, trailingNumbers[0]);
    }
  }

  // Apply "discount 50" / "50 kam" (discountOff) if spoken instead of discounted final price
  if (discountedPrice === null && discountOff !== null && unitPrice !== null) {
    const calc = unitPrice * qty;
    discountedPrice = Math.max(0, calc - discountOff);
  }

  const finalServiceName = matchedService
    ? matchedService.name
    : toTitleCase(serviceQuery || rawTranscript);

  return {
    serviceName: finalServiceName,
    matchedService,
    qty,
    unitPrice,
    discountedPrice,
    paymentMode,
    rawTranscript: rawTranscript.trim(),
  };
}

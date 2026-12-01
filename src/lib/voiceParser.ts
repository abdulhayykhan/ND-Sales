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
  fourteen: 14,
  fifteen: 15,
  pandrah: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
  twenty: 20,
  bees: 20,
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
};

function normalizeTranscript(raw: string): string {
  let s = raw
    .toLowerCase()
    .replace(/,/g, '')
    .replace(/rs\.?/g, ' rs ')
    .replace(/pkr/g, ' rs ');

  // Normalize common speech-to-text variants for shop terms
  s = s
    .replace(/\bphoto\s+copy\b/g, 'photocopy')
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
    .replace(/\bdouble\s+sided\b/g, 'double side');

  // Convert standalone number words (handle "two hundred" / "do sau" style first)
  s = s.replace(
    /\b(one|ek|aik|two|do|three|teen|four|char|chaar|five|paanch|panch|six|chhe|che|seven|saat|eight|aath|nine|nau|ten|das)\s+(hundred|sau)\b/g,
    (_, mult: string) => String((NUMBER_WORDS[mult] || 1) * 100)
  );

  s = s.replace(
    /\b(zero|one|ek|aik|two|do|three|teen|four|char|chaar|five|paanch|panch|six|chhe|che|seven|saat|eight|aath|nine|nau|ten|das|eleven|gyarah|twelve|barah|thirteen|fourteen|fifteen|pandrah|sixteen|seventeen|eighteen|nineteen|twenty|bees|thirty|tees|forty|chalis|fifty|pachas|sixty|saath|seventy|sattar|eighty|assi|ninety|nabbe|hundred|sau)\b/g,
    (word) => String(NUMBER_WORDS[word] ?? word)
  );

  return s.replace(/\s+/g, ' ').trim();
}

function toTitleCase(input: string): string {
  return input
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

function scoreServiceMatch(query: string, srv: ServiceItem): number {
  const qTokens = query
    .split(/\s+/)
    .filter((t) => t.length > 0 && !['on', 'in', 'of', 'the', 'ka', 'ke', 'ki', 'for', 'with'].includes(t));
  if (qTokens.length === 0) return 0;

  const targetText = [srv.name, ...(srv.aliases || [])]
    .join(' ')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ');
  const targetTokens = targetText.split(/\s+/).filter(Boolean);

  const nameClean = srv.name.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  const qClean = qTokens.join(' ');

  if (nameClean === qClean) return 1000;
  if ((srv.aliases || []).some((a) => a.toLowerCase() === qClean)) return 950;

  let matchedTokens = 0;
  for (const qt of qTokens) {
    if (targetTokens.some((tt) => tt === qt)) {
      matchedTokens += 1.2;
    } else if (qt.length >= 3 && targetTokens.some((tt) => tt.startsWith(qt) || qt.startsWith(tt))) {
      matchedTokens += 0.9;
    } else if (qt.length >= 4 && targetText.includes(qt)) {
      matchedTokens += 0.6;
    }
  }

  if (matchedTokens === 0) return 0;

  // Favor concise/exact matches (e.g. "color print" -> Color Print (A4) over A3 Color Print unless A3 spoken)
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
  if (/\bcanva\b/.test(nameClean) && !qTokens.includes('canva') && !qTokens.includes('pro') && !qTokens.includes('professional')) {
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
    working = working.replace(/\b(online|jazz\s*cash|easypaisa|bank|transfer|nayapay|sadapay|raast)\b/g, ' ');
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
    working.match(/\b(?:rate|unit\s*price|price|amount|charges|fee|rs)\s*(?:is|of|:)?\s*(\d+)\b/) ||
    working.match(/\b(\d+)\s*(?:rupees|rs|wala)\b/);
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
    // Only extract numbers outside the stamp denomination phrase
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
    .replace(/\b(log|entry|add|save|make|new|custom|for|please|rs|rupees|mein|ka|ki|ke)\b/g, ' ')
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
      // Variable service: standalone number is likely price unless qty missing and 2 numbers exist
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
      // Fixed/default-rate catalog service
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
    // Custom service: if no explicit rate, infer from standalone numbers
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

  // Apply "discount 50" (discountOff) if spoken instead of discounted final price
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

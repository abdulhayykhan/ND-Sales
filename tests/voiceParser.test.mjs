import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_SERVICES } from '../src/data/defaultServices.ts';
import {
  normalizeVoicePreview,
  parseVoiceSaleCommand,
} from '../src/lib/voiceParser.ts';

// Voice entry is the most distinctive feature of ND-Sales, so it gets the
// deepest suite: Urdu script, Roman Urdu, English, compound amounts,
// quantity and rate extraction, discounts, payment words, stamp paper
// protection, online form protection, and fuzzy or phonetic matching
// against the real 48 service catalog.

const parse = (input, services = DEFAULT_SERVICES) =>
  parseVoiceSaleCommand(input, services);

// [transcript, serviceId, qty, unitPrice, discountedPrice, paymentMode]
const CASES = [
  // English basics
  ['photocopy 10 cash', 'photocopy-a4', 10, 10, null, 'cash'],
  ['10 copies photocopy online', 'photocopy-a4', 10, 10, null, 'online'],
  ['color print 2 jazzcash', 'color-print-a4', 2, 50, null, 'online'],
  ['bw print 10 cash', 'bw-print-a4', 10, 20, null, 'cash'],
  ['black and white print 10 cash', 'bw-print-a4', 10, 20, null, 'cash'],
  ['print 10 cash', 'bw-print-a4', 10, 20, null, 'cash'],
  ['a3 color print 2 cash', 'a3-color-print', 2, 200, null, 'cash'],
  ['a3 print 2 cash', 'a3-bw-print', 2, 50, null, 'cash'],
  ['glossy print 2 cash', 'glossy-print-a4', 2, 150, null, 'cash'],
  ['glossy sticker 3 online', 'glossy-sticker', 3, 150, null, 'online'],
  ['transparent sticker 3 cash', 'transparent-sticker', 3, 150, null, 'cash'],
  ['matte print 2 rate 200 cash', 'matte-print', 2, 200, null, 'cash'],
  ['passport pics 1 cash', 'passport-pics', 1, 150, null, 'cash'],
  ['nadra biometric 1 cash', 'nadra-biometric', 1, 300, null, 'cash'],
  ['pvc card 1 online', 'pvc-card', 1, 350, null, 'online'],
  ['cv 2 cash', 'cv-resume-standard', 2, 100, null, 'cash'],
  ['canva cv cash', 'cv-resume-canva', 1, 500, null, 'cash'],
  ['professional canva cv 1 online', 'cv-resume-canva', 1, 500, null, 'online'],
  ['learners license 1500 cash', 'learners-license', 1, 1500, null, 'cash'],
  ['soft lamination 2 cash', 'lamination-soft', 2, 50, null, 'cash'],
  ['hard lamination 2 cash', 'lamination-hard', 2, 100, null, 'cash'],
  ['covering 2 cash', 'covering', 2, 100, null, 'cash'],
  ['tape binding 2 cash', 'binding-tape', 2, 100, null, 'cash'],
  ['spiral binding 2 cash', 'spiral-binding', 2, 250, null, 'cash'],
  ['thesis binding rate 2000 cash', 'thesis-binding', 1, 2000, null, 'cash'],
  ['uv coating 500 cash', 'uv-coating', 1, 500, null, 'cash'],
  ['photo frame a4 1 cash', 'photo-frame-a4', 1, 850, null, 'cash'],
  ['mug printing 2 cash', 'mug-printing', 2, 850, null, 'cash'],
  ['flash stamp 1 cash', 'flash-stamp', 1, 500, null, 'cash'],
  ['visiting card 1 cash', 'visiting-card-single', 1, 1700, null, 'cash'],
  ['visiting card double side 1 online', 'visiting-card-double', 1, 3500, null, 'online'],
  ['barcode standee 1 cash', 'barcode-standee', 1, 1400, null, 'cash'],
  ['panaflex 2 rate 1500 online', 'panaflex-printing', 2, 1500, null, 'online'],
  ['vehicle tax 2500 online', 'vehicle-tax', 1, 2500, null, 'online'],
  ['plotter glossy 1 rate 1200 cash', 'plotter-glossy', 1, 1200, null, 'cash'],
  ['bulk print 100 rate 5 cash', 'high-speed-bulk-print', 100, 5, null, 'cash'],
  ['notes 50 rate 8 online', 'high-speed-bulk-print', 50, 8, null, 'online'],

  // Roman Urdu numbers and payment words
  ['das photocopy cash', 'photocopy-a4', 10, 10, null, 'cash'],
  ['photocopy bees cash', 'photocopy-a4', 20, 10, null, 'cash'],
  ['photocopy pachees cash', 'photocopy-a4', 25, 10, null, 'cash'],
  ['rangin print do easypaisa', 'color-print-a4', 2, 50, null, 'online'],
  ['barah sau panaflex online', 'panaflex-printing', 1, 1200, null, 'online'],
  ['do hazar panaflex cash', 'panaflex-printing', 1, 2000, null, 'cash'],
  ['photocopy quantity das cash', 'photocopy-a4', 10, 10, null, 'cash'],

  // Compound spoken amounts must not split into quantity and price
  ['twenty five photocopy cash', 'photocopy-a4', 25, 10, null, 'cash'],
  ['photocopy twenty five cash', 'photocopy-a4', 25, 10, null, 'cash'],
  ['two hundred fifty panaflex cash', 'panaflex-printing', 1, 250, null, 'cash'],

  // Urdu script
  ['فوٹو کاپی دس کیش', 'photocopy-a4', 10, 10, null, 'cash'],
  ['فوٹو کاپی ۱۰ کیش', 'photocopy-a4', 10, 10, null, 'cash'],
  ['دس کاپیاں فوٹو کاپی کیش', 'photocopy-a4', 10, 10, null, 'cash'],
  ['کلر پرنٹ دو آن لائن', 'color-print-a4', 2, 50, null, 'online'],
  ['جاز کیش color print 2', 'color-print-a4', 2, 50, null, 'online'],
  ['ایزی پیسہ color print 2', 'color-print-a4', 2, 50, null, 'online'],
  ['تصاویر ایک کیش', 'passport-pics', 1, 150, null, 'cash'],
  ['بائیو میٹرک ایک کیش', 'nadra-biometric', 1, 300, null, 'cash'],
  ['پی وی سی کارڈ ایک آن لائن', 'pvc-card', 1, 350, null, 'online'],
  ['فریم اے فور ایک کیش', 'photo-frame-a4', 1, 850, null, 'cash'],
  ['مہر ایک کیش', 'flash-stamp', 1, 500, null, 'cash'],
  ['گاڑی ٹیکس ڈھائی ہزار آن لائن', 'vehicle-tax', 1, 2500, null, 'online'],
  ['ڈیڑھ سو photocopy cash', 'photocopy-a4', 150, 10, null, 'cash'],
  ['ڈھائی ہزار panaflex online', 'panaflex-printing', 1, 2500, null, 'online'],
  ['لائسنس پندرہ سو کیش', 'learners-license', 1, 1500, null, 'cash'],
  ['ای چالان تین سو آن لائن', 'e-stamp-challan', 1, 300, null, 'online'],

  // Stamp paper values are catalog selectors, not quantity or price
  ['stamp paper 100 cash', 'stamp-100-agreement', 1, 500, null, 'cash'],
  ['100 stamp paper 2 cash', 'stamp-100-agreement', 2, 500, null, 'cash'],
  ['agreement 200 stamp cash', 'stamp-200-agreement', 1, 800, null, 'cash'],
  ['500 stamp paper rate 900 cash', 'stamp-paper-custom', 1, 900, null, 'cash'],
  ['اسٹامپ پیپر 100 کیش', 'stamp-100-agreement', 1, 500, null, 'cash'],

  // Online form is a service, not online payment, unless payment is also said
  ['online form apply 500 cash', 'online-applications', 1, 500, null, 'cash'],
  ['online form 500 online', 'online-applications', 1, 500, null, 'online'],
  ['آن لائن فارم پانچ سو کیش', 'online-applications', 1, 500, null, 'cash'],
  ['e stamp challan 300 online', 'e-stamp-challan', 1, 300, null, 'online'],

  // Explicit quantity, rate, and discounts
  ['photocopy quantity 20 rate 15 cash', 'photocopy-a4', 20, 15, null, 'cash'],
  ['photocopy 20 rate 15 discounted price 250 cash', 'photocopy-a4', 20, 15, 250, 'cash'],
  ['color print 4 discount 50 cash', 'color-print-a4', 4, 50, 150, 'cash'],
  ['color print 4 50 kam cash', 'color-print-a4', 4, 50, 150, 'cash'],
  ['color print 2 final 80 cash', 'color-print-a4', 2, 50, 80, 'cash'],
  ['color print 2 فائنل اسی کیش', 'color-print-a4', 2, 50, 80, 'cash'],
  ['color print 2 discount 500 cash', 'color-print-a4', 2, 50, 0, 'cash'],
  ['photocopy 10 8 cash', 'photocopy-a4', 10, 8, null, 'cash'],

  // Fuzzy and phonetic matching
  ['fotocopy 5 cash', 'photocopy-a4', 5, 10, null, 'cash'],
  ['photocopi 5 cash', 'photocopy-a4', 5, 10, null, 'cash'],
  ['laminashun soft 2 cash', 'lamination-soft', 2, 50, null, 'cash'],
];

for (const [input, serviceId, qty, unitPrice, discountedPrice, paymentMode] of CASES) {
  test(`voice: ${input}`, () => {
    const r = parse(input);
    assert.equal(r.matchedService?.id ?? null, serviceId, `service for "${input}" (normalized: ${r.normalizedTranscript})`);
    assert.equal(r.qty, qty, `qty for "${input}"`);
    assert.equal(r.unitPrice, unitPrice, `unitPrice for "${input}"`);
    assert.equal(r.discountedPrice, discountedPrice, `discountedPrice for "${input}"`);
    assert.equal(r.paymentMode, paymentMode, `paymentMode for "${input}"`);
  });
}

test('catalog fixture is the real 48 service catalog', () => {
  assert.equal(DEFAULT_SERVICES.length, 48);
});

test('no-match input returns a safe custom result, never a wrong service', () => {
  const r = parse('xyz abc 123');
  assert.equal(r.matchedService, null);
  assert.equal(r.qty, 1);
  assert.equal(r.paymentMode, null);
});

test('custom work with a spoken amount keeps the amount as price', () => {
  const r = parse('custom work 750 cash');
  assert.equal(r.matchedService, null);
  assert.equal(r.unitPrice, 750);
  assert.equal(r.paymentMode, 'cash');
});

test('empty transcript is safe', () => {
  const r = parse('');
  assert.equal(r.matchedService, null);
  assert.equal(r.serviceName, '');
  assert.equal(r.qty, 1);
  assert.equal(r.unitPrice, null);
  assert.equal(r.paymentMode, null);
});

test('payment-only transcript does not invent a service name', () => {
  const r = parse('cash');
  assert.equal(r.matchedService, null);
  assert.equal(r.serviceName, '');
  assert.equal(r.paymentMode, 'cash');
});

test('inactive services are never matched, and no near variant is substituted', () => {
  const services = DEFAULT_SERVICES.map((s) =>
    s.id === 'photocopy-a4' ? { ...s, active: false } : s
  );
  const r = parse('photocopy 5 cash', services);
  assert.equal(r.matchedService, null);
});

test('zero quantity spoken aloud is clamped to one', () => {
  const r = parse('photocopy 0 cash');
  assert.equal(r.qty, 1);
});

test('normalize preview converts Urdu script to clean tokens with no Urdu left', () => {
  const preview = normalizeVoicePreview('فوٹو کاپی دس کیش');
  assert.equal(preview, 'photocopy 10 cash');
  assert.doesNotMatch(preview, /[\u0600-\u06FF]/);
});

test('normalize preview keeps learners intact instead of splitting on rs', () => {
  assert.equal(normalizeVoicePreview('learners license'), 'learners license');
});

test('raw transcript is preserved trimmed', () => {
  const r = parse('  photocopy 10 cash  ');
  assert.equal(r.rawTranscript, 'photocopy 10 cash');
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildCsv, csvEscape } from '../src/lib/format.ts';

test('plain text and numbers pass through unchanged', () => {
  assert.equal(csvEscape('Photocopy (A4)'), 'Photocopy (A4)');
  assert.equal(csvEscape(1500), '1500');
  assert.equal(csvEscape(-250), '-250');
  assert.equal(csvEscape(true), 'true');
  assert.equal(csvEscape(''), '');
});

test('commas, quotes, and newlines are quoted and doubled', () => {
  assert.equal(csvEscape('a,b'), '"a,b"');
  assert.equal(csvEscape('say "hi"'), '"say ""hi"""');
  assert.equal(csvEscape('line1\nline2'), '"line1\nline2"');
  assert.equal(csvEscape('line1\rline2'), '"line1\rline2"');
});

test('formula leading characters are neutralized with a quote prefix', () => {
  assert.equal(csvEscape('=2+5'), "'=2+5");
  assert.equal(csvEscape('+2+5'), "'+2+5");
  assert.equal(csvEscape('-2+5'), "'-2+5");
  assert.equal(csvEscape('@SUM(A1:A9)'), "'@SUM(A1:A9)");
  assert.equal(csvEscape('\t=2+5'), "'\t=2+5");
  assert.equal(csvEscape('  =HYPERLINK("x")'), '"\'  =HYPERLINK(""x"")"');
});

test('dangerous text with commas is both neutralized and quoted', () => {
  assert.equal(csvEscape('=cmd,evil'), '"\'=cmd,evil"');
});

test('buildCsv joins rows with CRLF and escapes every cell', () => {
  const csv = buildCsv([
    ['Service', 'Amount'],
    ['=evil', 500],
    ['Normal, with comma', 250],
  ]);
  assert.equal(csv, 'Service,Amount\r\n\'=evil,500\r\n"Normal, with comma",250');
});

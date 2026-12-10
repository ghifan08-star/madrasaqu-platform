import assert from 'node:assert/strict';
import test from 'node:test';

Object.defineProperty(globalThis, 'localStorage', {
  value: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
  configurable: true,
});
const { formatCurrency, resolveSchoolCurrency } = await import('../src/utils/currency.js');
const { formatIndonesianDate } = await import('../src/utils/date.js');

test('Rupiah defaults preserve Indonesian formatting and non-breaking space', () => {
  for (const [amount, expected] of [[0, 'Rp\u00a00'], [1000, 'Rp\u00a01.000'], [100000, 'Rp\u00a0100.000'], [1500000, 'Rp\u00a01.500.000'], [-1000, 'Rp\u00a0-1.000']] as const) {
    assert.equal(formatCurrency(amount), expected);
  }
});

test('stored foreign currency remains foreign currency', () => {
  const inr = resolveSchoolCurrency({ currency: 'INR', currency_symbol: '₹', locale: 'en-IN', decimal_places: 2 });
  assert.equal(inr.currency, 'INR');
  assert.equal(formatCurrency(1500, { symbol: inr.symbol, locale: inr.locale, decimalPlaces: inr.decimalPlaces }), '₹\u00a01,500.00');
  const usd = resolveSchoolCurrency({ currency: 'USD', currency_symbol: '$', locale: 'en-US', decimal_places: 2 });
  assert.equal(formatCurrency(1500, { symbol: usd.symbol, locale: usd.locale, decimalPlaces: usd.decimalPlaces }), '$\u00a01,500.00');
});

test('legacy INR presentation metadata is corrected only for IDR schools', () => {
  assert.deepEqual(resolveSchoolCurrency({ currency: 'IDR', currency_symbol: '₹', locale: 'en-IN' }), {
    currency: 'IDR', symbol: 'Rp ', position: 'BEFORE', decimalPlaces: 0, locale: 'id-ID',
  });
});

test('date-only values retain their calendar day and use Indonesian order', () => {
  assert.equal(formatIndonesianDate('2026-12-10'), '10/12/2026');
  assert.equal(formatIndonesianDate('2026-02-30'), '—');
  assert.equal(formatIndonesianDate(null), '—');
});

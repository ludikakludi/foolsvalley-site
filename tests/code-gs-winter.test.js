const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');

// objects born inside the vm have another realm's prototypes; compare plain copies
const plain = v => JSON.parse(JSON.stringify(v));
const ctx = {};
vm.createContext(ctx);
vm.runInContext(
  fs.readFileSync(path.join(__dirname, '..', 'Code.gs'), 'utf8') +
  '\nthis.winterNightsFor = winterNightsFor; this.applyWinterDiscount = applyWinterDiscount; this.WINTER = WINTER;',
  ctx
);

test('WINTER constants match the booking rules module', () => {
  const B = require('../assets/booking-rules.js');
  assert.deepEqual(plain(ctx.WINTER), plain(B.DATA.winter));
});

test('winterNightsFor', () => {
  assert.equal(ctx.winterNightsFor('2027-01-11', '2027-01-25'), 14);
  assert.equal(ctx.winterNightsFor('2027-03-29', '2027-04-12'), 3);
  assert.equal(ctx.winterNightsFor('2027-04-05', '2027-04-19'), 0);
  assert.equal(ctx.winterNightsFor('2026-12-01', '2026-12-08'), 0);
});

test('applyWinterDiscount', () => {
  assert.deepEqual(plain(ctx.applyWinterDiscount({ roomPrice: 450, priceBreakdown: '€450/week' }, 7, '2027-01-11', '2027-01-18')),
    { roomPrice: 338, priceBreakdown: '€450/week · winter discount −25%' });
  assert.deepEqual(plain(ctx.applyWinterDiscount({ roomPrice: 810, priceBreakdown: '€810/2 weeks' }, 14, '2027-03-29', '2027-04-12')),
    { roomPrice: 767, priceBreakdown: '€810/2 weeks · winter discount on 3 of 14 nights' });
  assert.deepEqual(plain(ctx.applyWinterDiscount({ roomPrice: 450, priceBreakdown: '€450/week' }, 7, '2027-04-05', '2027-04-12')),
    { roomPrice: 450, priceBreakdown: '€450/week' });
});

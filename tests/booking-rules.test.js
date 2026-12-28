const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const B = require('../assets/booking-rules.js');
const d = s => B.parseISO(s);
const TODAY = d('2026-12-26');

beforeEach(() => B.setCodeword(null));

test('arrivals: 11 and 18 jan valid, 25 jan and 4 jan not', () => {
  assert.equal(B.isValidArrival(d('2027-01-11'), TODAY), true);
  assert.equal(B.isValidArrival(d('2027-01-18'), TODAY), true);
  assert.equal(B.isValidArrival(d('2027-01-25'), TODAY), false); // only 4 nights before tucker
  assert.equal(B.isValidArrival(d('2027-01-04'), TODAY), false); // nye
});
test('arrivals: 15 feb valid, 8 feb closed, 15 jan friday not', () => {
  assert.equal(B.isValidArrival(d('2027-02-15'), TODAY), true);
  assert.equal(B.isValidArrival(d('2027-02-08'), TODAY), false);
  assert.equal(B.isValidArrival(d('2027-01-15'), TODAY), false);
});
test('departures from 18 jan: 24 jan ok, 29 jan ok, 30 jan not, 23 jan too short', () => {
  const a = d('2027-01-18');
  assert.equal(B.isValidDeparture(a, d('2027-01-24')), true);
  assert.equal(B.isValidDeparture(a, d('2027-01-29')), true);
  assert.equal(B.isValidDeparture(a, d('2027-01-30')), false);
  assert.equal(B.isValidDeparture(a, d('2027-01-23')), false);
});
test('departure from 15 feb cannot cross nothing: 1 mar ok, long stays ok', () => {
  assert.equal(B.isValidDeparture(d('2027-02-15'), d('2027-03-01')), true);
  assert.equal(B.isValidDeparture(d('2027-02-15'), d('2027-06-14')), true);
});
test('winter nights', () => {
  assert.equal(B.winterNights(d('2027-01-11'), d('2027-01-25')), 14);
  assert.equal(B.winterNights(d('2027-02-15'), d('2027-03-01')), 14);
  assert.equal(B.winterNights(d('2027-03-29'), d('2027-04-05')), 3);
  assert.equal(B.winterNights(d('2027-03-29'), d('2027-04-12')), 3);
  assert.equal(B.winterNights(d('2027-04-05'), d('2027-04-19')), 0);
});
test('shortstay: wednesday 17 feb ok, 10 feb closed, 1 night ok; agartha recognised, nonsense not', () => {
  assert.deepEqual(B.applyCodeword(' ShortStay '), { code: 'shortstay', message: 'short stay unlocked: any arrival day, any length' });
  B.setCodeword('shortstay');
  assert.equal(B.isValidArrival(d('2027-02-17'), TODAY), true);
  assert.equal(B.isValidArrival(d('2027-02-10'), TODAY), false);
  assert.equal(B.isValidDeparture(d('2027-02-17'), d('2027-02-18')), true);
  assert.equal(B.isValidArrival(d('2027-01-31'), TODAY), false); // inside tucker
  assert.equal(B.applyCodeword('agartha').code, 'agartha');
  assert.equal(B.applyCodeword('vipassanaam').message, 'unrecognized codeword');
  assert.equal(B.applyCodeword('tcmay').message, 'unrecognized codeword');
  assert.deepEqual(B.applyCodeword(''), { code: null, message: '' });
});
test('dayStatus', () => {
  assert.equal(B.dayStatus(d('2026-12-20'), TODAY).kind, 'past');
  assert.equal(B.dayStatus(d('2026-12-30'), TODAY).event.id, 'nye');
  assert.equal(B.dayStatus(d('2027-01-10'), TODAY).kind, 'closed'); // nye ends 10 jan, open from 11
  assert.equal(B.dayStatus(d('2027-02-04'), TODAY).event.id, 'tucker');
  assert.equal(B.dayStatus(d('2027-02-05'), TODAY).kind, 'closed');
  assert.equal(B.dayStatus(d('2027-02-14'), TODAY).kind, 'closed');
  assert.equal(B.dayStatus(d('2027-02-15'), TODAY).kind, 'open');
});
test('overlapNotice', () => {
  const n1 = B.overlapNotice(null, d('2027-01-30'), TODAY);
  assert.match(n1.text, /meditation retreat with Tucker Peck from 29 jan to 5 feb/);
  assert.equal(n1.url, 'tucker-retreat.html');
  assert.match(B.overlapNotice(null, d('2027-02-10'), TODAY).text, /we rest after the retreat/);
  assert.equal(B.overlapNotice(null, d('2027-01-15'), TODAY).text, 'move-in is on mondays. pick a monday.');
  assert.match(B.overlapNotice(null, d('2027-01-25'), TODAY).text, /minimum stay of 6 nights would run into the meditation retreat/);
  const n2 = B.overlapNotice(d('2027-01-18'), d('2027-02-20'), TODAY);
  assert.match(n2.text, /run into the meditation retreat with Tucker Peck/);
  assert.match(n2.text, /leave by 29 jan/);
  assert.equal(B.overlapNotice(d('2027-01-18'), d('2027-01-20'), TODAY).text, 'minimum stay is 6 nights.');
  assert.equal(B.overlapNotice(d('2027-01-18'), d('2027-01-25'), TODAY), null);
});
test('firstBookableMonth is january 2027 on 26 dec 2026', () => {
  assert.deepEqual(B.firstBookableMonth(TODAY), { year: 2027, month: 0 });
});
test('formatLong and toISO round trip', () => {
  assert.equal(B.formatLong(d('2027-01-11')), 'Monday, 11 January 2027');
  assert.equal(B.toISO(d('2027-03-05')), '2027-03-05');
});

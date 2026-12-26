# Winter Residencies 2027 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reopen residency bookings for 11 to 29 January and from 15 February 2027 with a 25 percent winter discount, make the application start with an event-aware calendar on the residencies page, and refresh the events page.

**Architecture:** One plain-script module, `assets/booking-rules.js`, holds the season data, the pure booking rules and a calendar renderer, and is loaded by both `residencies.html` (Jekyll page) and `apply.html` (static). The backend `Code.gs` applies the winter discount server-side so the price on the card, in the review, in the sheet and in the emails is one figure. Pages only add CSS for the module's `bk-` classes.

**Tech Stack:** Vanilla JS (no build step, no ES modules; the module exposes a global `FoolsBooking` and also sets `module.exports` when present so node can test it), Jekyll on GitHub Pages, Google Apps Script. Tests: `node --test tests/` (node 24 is installed).

**Spec:** `docs/superpowers/specs/2026-12-26-winter-residencies-design.md`

## Global Constraints

- Dates in data are `YYYY-MM-DD` strings; `to`/`until` are exclusive (checkout morning). Parse them to local midnight, never with `new Date('YYYY-MM-DD')` (that is UTC).
- Events: NYE `2026-12-28` to `2027-01-10`, Tucker `2027-01-29` to `2027-02-05`. Closed: `2027-02-05` to `2027-02-15`, reason "we rest after the retreat". Bookings open from `2027-01-11`, no closing date. Winter discount 25 percent on nights from `2027-01-11` before `2027-04-01`, labelled "winter discount".
- Minimum stay 6 nights; 1 with codeword `shortstay`. Codewords left: `shortstay`, `agartha` (fewer questions only, no discount). `tcmay`, `vipassanaam` and every `agartha` discount are removed. No codeword makes an event day or a closed day bookable.
- New CSS class names start with `bk-`. The module ships no colours; each page styles the classes in its own palette (residencies: EB Garamond, cream/moss; apply: Inter, existing calendar look).
- `residencies.html` is processed by Liquid: no `{{` or `{%` in anything added to it (write `{ {` in a comment if you must).
- Copy is lowercase like the rest of the site, except proper names.
- Every commit ends with `Co-Authored-By: Claude Fable 5.1 <noreply@anthropic.com>`.

## Review Focus

1. A stay crossing 1 April (arrive 29 March, leave 12 April) must be discounted only for its 3 winter nights and labelled "winter discount on 3 of 14 nights", on the card, in the review and in the sheet. Pinned in Task 1 and Task 3.
2. A visitor on 26 December opening the calendar lands on December 2026 where nothing is bookable; the calendar must open on the first month with a valid arrival (January 2027) and the mode line must say what to do. Pinned in Task 2.
3. An old link to `apply.html` without `arrival`/`departure`, or with `arrival=2027-01-25`, must not break: the calendar shows with the note "please pick your dates again". Pinned in Task 4.
4. Clicking Friday 15 January as arrival (an open day, not a Monday) must say "move-in is on mondays" rather than silently doing nothing. Pinned in Task 2.
5. The availability check on the residencies page failing (Apps Script asleep, 30 s timeout) must not strand the visitor: questions appear with the "could not check" note. Pinned in Task 5.

---

### Task 1: Booking rules module, data and pure functions

**Files:**
- Create: `assets/booking-rules.js`
- Create: `tests/booking-rules.test.js`
- Modify: `_config.yml` (add `tests` to `exclude`; create the key if missing)

**Interfaces:**
- Produces global `FoolsBooking` (and `module.exports`) with:
  - `DATA = { openFrom: '2027-01-11', minNights: 6, events: [{ id, tag, name, from, to, url }], closed: [{ from, to, reason }], winter: { discount: 0.25, from: '2027-01-11', until: '2027-04-01' } }` with events `nye` (tag `nye`, name "new year contact improvisation festival", url `nye-ci-festival.html`) and `tucker` (tag `tucker`, name "meditation retreat with Tucker Peck", url `tucker-retreat.html`).
  - `parseISO(s: string): Date` local midnight; `toISO(d: Date): string`; `addDays(d: Date, n: number): Date`; `nightsBetween(a: Date, b: Date): number`.
  - `setCodeword(code: string|null): void`, `getCodeword(): string|null`, `applyCodeword(text: string): { code: string|null, message: string }` where recognised codes return `{ code: 'shortstay', message: 'short stay unlocked: any arrival day, any length' }` or `{ code: 'agartha', message: 'agartha: just your name and email needed' }`; empty text returns `{ code: null, message: '' }`; anything else `{ code: null, message: 'unrecognized codeword' }`.
  - `dayStatus(d: Date, today?: Date): { kind: 'past'|'event'|'closed'|'open', event?: Event, reason?: string, from?: string, to?: string }`. Before `openFrom` and not past: kind `closed`, reason "bookings open from 11 january".
  - `isValidArrival(d: Date, today?: Date): boolean`: open day, Monday unless codeword is `shortstay`, and `isValidDeparture(d, addDays(d, minNightsFor()))` is true for at least one day (walk forward from the minimum until the first non-open night; if none found, false).
  - `isValidDeparture(arrival: Date, d: Date): boolean`: `nightsBetween(arrival, d) >= minNightsFor()` and every day `x` with `arrival <= x < d` has `dayStatus(x).kind === 'open'`.
  - `minNightsFor(): number` 6, or 1 when codeword is `shortstay`.
  - `winterNights(arrival: Date, departure: Date): number`.
  - `overlapNotice(arrival: Date|null, d: Date, today?: Date): { text: string, url?: string }|null`:
    - clicked day is an event: text "we host the {name} from {d from} to {d to}. book before or after it, or join the event" with `url`. Dates formatted "28 dec" / "10 jan" (day, short month, lowercase).
    - clicked day is closed: text "{reason}: closed from {from} to {to}. book before or after."
    - arrival mode (`arrival` null), open day, not a Monday, no shortstay: "move-in is on mondays. pick a monday."
    - departure mode, open day, but `isValidDeparture` false because a night in between is not open: find the first blocking day `b`; if it is an event: "your stay would run into the {name} ({from} to {to}). leave by {b} or arrive after {to}." with `url`; if closed: same shape with the reason.
    - departure mode, too short: "minimum stay is {minNights} nights."
    - otherwise `null`.
  - `firstBookableMonth(today?: Date): { year: number, month: number }` the month of the first date on or after today with a valid arrival (search 400 days; fall back to today's month).

- [ ] **Step 1: Write the failing tests**

`tests/booking-rules.test.js` using `node:test` and `node:assert/strict`, `const B = require('../assets/booking-rules.js')`, `const d = s => B.parseISO(s)`, `const TODAY = d('2026-12-26')`. Reset with `B.setCodeword(null)` in `beforeEach`.

```js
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
  const n2 = B.overlapNotice(d('2027-01-18'), d('2027-02-20'), TODAY);
  assert.match(n2.text, /run into the meditation retreat with Tucker Peck/);
  assert.match(n2.text, /leave by 29 jan/);
  assert.equal(B.overlapNotice(d('2027-01-18'), d('2027-01-20'), TODAY).text, 'minimum stay is 6 nights.');
  assert.equal(B.overlapNotice(d('2027-01-18'), d('2027-01-25'), TODAY), null);
});
test('firstBookableMonth is january 2027 on 26 dec 2026', () => {
  assert.deepEqual(B.firstBookableMonth(TODAY), { year: 2027, month: 0 });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `node --test tests/`
Expected: fails with "Cannot find module '../assets/booking-rules.js'".

- [ ] **Step 3: Implement `assets/booking-rules.js`**

Wrap everything in an IIFE that assigns `window.FoolsBooking` when `window` exists and `module.exports` when `module` exists. Data block first, as in Interfaces, with a comment "edit dates here". Keep a single private `codeword` variable. `dayStatus` order of checks: past, event, closed list, before `openFrom`, else open. Short date format helper `fmtShort(d)` -> "28 dec". Leave a placeholder comment `// calendar UI: see mountBookingCalendar below` for Task 2.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `node --test tests/`
Expected: all pass.

- [ ] **Step 5: Exclude tests from Jekyll and commit**

Add to `_config.yml`: `exclude:` list containing `tests` (merge with any existing list).

```bash
git add assets/booking-rules.js tests/booking-rules.test.js _config.yml
git commit -m "Booking rules module: winter 2027 windows, events, codewords, with tests"
```

---

### Task 2: Calendar renderer and availability fetch in the module

**Files:**
- Modify: `assets/booking-rules.js`
- Create: `tests/calendar-smoke.html` (throwaway page for manual checks; listed in `_config.yml` exclude via the `tests` folder)

**Interfaces:**
- Consumes everything from Task 1.
- Produces:
  - `FoolsBooking.APPS_SCRIPT_URL` = the string currently at `apply.html:746`.
  - `FoolsBooking.mountBookingCalendar(root: HTMLElement, opts: { onChange(arrival: Date|null, departure: Date|null): void, today?: Date, initial?: { arrival: Date, departure: Date } }): Controller` where `Controller = { reset(): void, setDates(a: Date, d: Date): boolean, getDates(): { arrival, departure }, rerender(): void, goTo(year, month): void }`. `setDates` returns false and leaves the calendar untouched when the pair is not valid under the current rules.
  - `FoolsBooking.fetchAvailability(arrivalISO: string, departureISO: string, timeoutMs = 30000): Promise<{ rooms: Array }>` rejects on network error, timeout or `data.error`.
  - `FoolsBooking.formatLong(d: Date): string` -> "Monday, 11 January 2027" (same as `formatDate` in apply.html).
- DOM the mount builds inside `root` (classes only, no inline styles):
  ```
  div.bk-mode                      (prompt line)
  div.bk-cal
    div.bk-head > button.bk-prev, h3.bk-title, button.bk-next
    div.bk-grid > div.bk-dow ×7, div.bk-day ×N
  div.bk-notice   (hidden when empty)
  div.bk-winter   (hidden when empty)
  div.bk-summary  (hidden until an arrival is picked) > span.bk-arrival, span.bk-departure, span.bk-nights, button.bk-reset
  ```
  `bk-day` modifiers: `is-selectable`, `is-disabled`, `is-monday`, `is-today`, `is-arrival`, `is-departure`, `is-range`, `is-event`, `is-closed`, `is-past`. Event days also get a child `span.bk-tag` with the event `tag` and a `title` with the event name. Closed days get `title` = reason.

- [ ] **Step 1: Write the smoke page**

`tests/calendar-smoke.html`: loads `../assets/booking-rules.js`, mounts into `#cal` with `onChange` logging to a `<pre id="log">`, a text input wired to `applyCodeword` + `setCodeword` + `rerender`, and 40 lines of minimal CSS so states are distinguishable (grey for disabled, outline for selectable, filled for arrival/departure, hatched or coloured for `is-event`/`is-closed`).

- [ ] **Step 2: Implement `mountBookingCalendar`, `fetchAvailability`, `formatLong`**

Behaviour the signature does not determine:
- Initial month: `opts.initial` month if given, else `firstBookableMonth(today)`.
- Mode line text: arrival mode "select your arrival monday" (or "select your arrival day" with shortstay); departure mode "now pick your departure day (min {n} nights)"; done "dates selected ✓".
- Clicking a day: in arrival mode, if `isValidArrival` select it, else show `overlapNotice(null, day)` in `bk-notice` (clear it when something valid is clicked). In departure mode, clicking the arrival day unselects it; a valid departure selects; otherwise show `overlapNotice(arrival, day)`.
- Every selectable day in departure mode is one where `isValidDeparture` is true; every day with status event/closed gets its class regardless of mode.
- Winter line: when both dates picked, `w = winterNights(a, d)`, `n = nightsBetween(a, d)`: `w === n` -> "winter discount: 25% off accommodation for these dates"; `0 < w < n` -> "winter discount: 25% off accommodation on {w} of your {n} nights"; else hide.
- `onChange` fires on every change with the current pair (nulls allowed).
- Prev/next never navigate before today's month.
- `fetchAvailability` is the existing fetch in `apply.html:1167-1190` lifted out: `AbortController`, timeout, `resp.json()`, reject when `data.error`.

- [ ] **Step 3: Run the unit tests again and check the smoke page in a browser**

Run: `node --test tests/` (still passes) and `python3 -m http.server 8765` from the repo root, open `http://localhost:8765/tests/calendar-smoke.html`.
Check, with today = real clock (December 2026): calendar opens on January 2027; 28 Dec to 9 Jan carry `nye` tags; clicking 15 Jan shows "move-in is on mondays"; clicking 11 Jan then 20 Feb shows the Tucker "run into" notice and "leave by 29 jan"; clicking 11 Jan then 25 Jan shows the full winter line and the log prints both dates; reset clears; typing `shortstay` lets you pick Wednesday 17 Feb; 29 Mar then 12 Apr shows "on 3 of your 14 nights".

- [ ] **Step 4: Commit**

```bash
git add assets/booking-rules.js tests/calendar-smoke.html
git commit -m "Booking calendar renderer: event and closed days, overlap notices, winter note"
```

---

### Task 3: Backend winter discount

**Files:**
- Modify: `Code.gs` (constants near `EVENT_BLOCKS` ~line 60; residency price branch ~line 509)
- Create: `tests/code-gs-winter.test.js`

**Interfaces:**
- Produces in `Code.gs`: `const WINTER = { discount: 0.25, from: '2027-01-11', until: '2027-04-01' }`; `function winterNightsFor(fromISO: string, toISO: string): number`; `function applyWinterDiscount(pricing: { roomPrice: number, priceBreakdown: string }, numDays: number, fromISO: string, toISO: string): { roomPrice: number, priceBreakdown: string }`.

- [ ] **Step 1: Write the failing test**

Load `Code.gs` in a `vm` context (top level is only constants and function declarations):

```js
const vm = require('node:vm'); const fs = require('node:fs');
const ctx = {}; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(__dirname + '/../Code.gs', 'utf8') + '\nthis.winterNightsFor = winterNightsFor; this.applyWinterDiscount = applyWinterDiscount;', ctx);

test('winterNightsFor', () => {
  assert.equal(ctx.winterNightsFor('2027-01-11', '2027-01-25'), 14);
  assert.equal(ctx.winterNightsFor('2027-03-29', '2027-04-12'), 3);
  assert.equal(ctx.winterNightsFor('2027-04-05', '2027-04-19'), 0);
  assert.equal(ctx.winterNightsFor('2026-12-01', '2026-12-08'), 0);
});
test('applyWinterDiscount', () => {
  assert.deepEqual(ctx.applyWinterDiscount({ roomPrice: 450, priceBreakdown: '€450/week' }, 7, '2027-01-11', '2027-01-18'),
    { roomPrice: 338, priceBreakdown: '€450/week · winter discount −25%' });
  assert.deepEqual(ctx.applyWinterDiscount({ roomPrice: 810, priceBreakdown: '€810/2 weeks' }, 14, '2027-03-29', '2027-04-12'),
    { roomPrice: 767, priceBreakdown: '€810/2 weeks · winter discount on 3 of 14 nights' });
  assert.deepEqual(ctx.applyWinterDiscount({ roomPrice: 450, priceBreakdown: '€450/week' }, 7, '2027-04-05', '2027-04-12'),
    { roomPrice: 450, priceBreakdown: '€450/week' });
});
```

(338 = round(450 − 450 × 0.25); 767 = round(810 − 810 × 3/14 × 0.25).)

- [ ] **Step 2: Run to verify it fails**

Run: `node --test tests/code-gs-winter.test.js`
Expected: fails, `winterNightsFor is not defined`.

- [ ] **Step 3: Implement in `Code.gs`**

Add `WINTER` and the two functions after `EVENT_BLOCKS`. Parse the ISO strings with `new Date(y, m-1, d)` from `split('-')`, not `new Date(iso)`. In `handleAvailability`, in the residency `else` branch (the one calling `calculateRoomPrice`), replace the assignment with `pricing = applyWinterDiscount(calculateRoomPrice(...), numDays, from, to);`.

- [ ] **Step 4: Run the tests and a syntax check**

Run: `node --test tests/` and `node -e "new Function(require('fs').readFileSync('Code.gs','utf8'))"`
Expected: pass, no output from the second.

- [ ] **Step 5: Commit**

```bash
git add Code.gs tests/code-gs-winter.test.js
git commit -m "Backend: 25% winter discount on accommodation, 11 Jan to 31 Mar 2027"
```

---

### Task 4: Apply page uses the module and accepts dates from the URL

**Files:**
- Modify: `apply.html` (calendar markup 544-584, CSS 161-260, JS 746-1160 and 1618-1725, review/submit spots 1227-1255, 1335-1346, 1440-1446, 1485-1512)

**Interfaces:**
- Consumes `FoolsBooking.mountBookingCalendar`, `applyCodeword`, `setCodeword`, `getCodeword`, `parseISO`, `toISO`, `formatLong`, `isValidArrival`, `isValidDeparture`, `fetchAvailability`, `APPS_SCRIPT_URL`.
- Keeps the page globals `arrivalDate`, `departureDate`, `selectedRoom`, `fallbackMode`, `availableRooms`, `formData` and the functions `showRoomsSection`, `showReviewSection`, `fetchAvailability` (now a thin wrapper), `renderRooms`, `populateReview`, submit handler, untouched in behaviour.

- [ ] **Step 1: Replace the dates section markup**

Inside `#dates-section` keep the step label and `<h2>`; replace the instruction, min-duration and closing-note paragraphs, the `.date-selection-mode`, `.calendar-container` and `#date-summary` with:
```html
<p id="dates-from-url" style="display:none;"></p>
<p id="dates-note" style="display:none;">please pick your dates again.</p>
<div id="booking-calendar"></div>
```
Keep the codeword input block as it is. Add CSS for `.bk-*` by renaming the existing rules: `.calendar-container`→`.bk-cal`, `.calendar-header`→`.bk-head`, `.calendar-grid`→`.bk-grid`, `.day-label`→`.bk-dow`, `.day`→`.bk-day`, `selectable`→`is-selectable`, `disabled`→`is-disabled`, `monday`→`is-monday`, `selected-arrival`→`is-arrival`, `selected-departure`→`is-departure`, `in-range`→`is-range`, `today`→`is-today`, `.date-selection-mode`→`.bk-mode`, `.date-info`→`.bk-summary`; add `.bk-day.is-event` (light highlight background, `color: var(--text-light)`) with `.bk-tag` as 0.55rem uppercase text under the number, `.bk-day.is-closed` (hatched: `repeating-linear-gradient(45deg, transparent 0 4px, var(--border) 4px 5px)`), `.bk-notice` (bordered box, 0.9rem) and `.bk-winter` (`color: var(--success)`, 0.9rem).

- [ ] **Step 2: Replace the calendar JS**

Add `<script src="assets/booking-rules.js"></script>` before the inline script. Delete lines for `calendarMonth`, `calendarYear`, `selectingWhat`, the four `has*Code` flags, `VIPASSANA_*`, `BOOKING_CLOSES`, `arrivalPrompt`, `MONTHS`/`DAYS` (keep `formatDate` as `const formatDate = FoolsBooking.formatLong;` and `formatDateISO = FoolsBooking.toISO`), `renderCalendar`, `selectArrival`, `selectDeparture`, `calendarPrev`, `calendarNext`, `resetDates`, and the whole codeword `input` listener at the end.

Declare `let calendar = null;` with the other page globals. Add, at the top of the `DOMContentLoaded` handler after `formData` is read:
```js
const cw = urlParams.get('codeword') || '';
const applied = FoolsBooking.applyCodeword(cw);
FoolsBooking.setCodeword(applied.code);
document.getElementById('codeword-input').value = cw;
showCodewordMessage(applied);              // writes #codeword-message, hides when message is ''
calendar = FoolsBooking.mountBookingCalendar(document.getElementById('booking-calendar'), { onChange: onDatesChange });
const a = urlParams.get('arrival'), d = urlParams.get('departure');
if (a && d && calendar.setDates(FoolsBooking.parseISO(a), FoolsBooking.parseISO(d))) {
  document.getElementById('booking-calendar').style.display = 'none';
  const line = document.getElementById('dates-from-url');
  line.innerHTML = formatDate(arrivalDate) + ' to ' + formatDate(departureDate) + ', ' + FoolsBooking.nightsBetween(arrivalDate, departureDate) + ' nights · <a href="residencies.html#apply">change dates</a>';
  line.style.display = '';
} else if (a || d) {
  document.getElementById('dates-note').style.display = '';
}
```
`onDatesChange(arrival, departure)` sets the globals, resets `selectedRoom`/`fallbackMode`, hides `#rooms-section` and `#review-section`, and calls `showRoomsSection()` when both dates are set. The codeword input listener becomes: `applyCodeword` + `setCodeword` + `showCodewordMessage` + `calendar.reset()`.

- [ ] **Step 3: Remove the agartha discount and the vipassana fee, keep the breakdown suffix**

- `getEffectiveRoomPrice(room)` returns `room.roomPrice`; `getEffectiveDailyFee(room)` returns `room.dailyFee` (keep the functions so callers stay). Delete `agarthaNote`/`revAgarthaNote` and their concatenations; delete the `hasVipassanaCode` display toggle at ~1373 and `codewordNote` in the payload (`questions: formData.questions || ''`); `codeword: FoolsBooking.getCodeword() || ''`.
- `normalizePriceBreakdown`: after rounding the `€N/period` match, return `rounded + breakdown.slice(match.index + match[0].length)` so " · winter discount −25%" survives.
- `fetchAvailability()` body becomes: spinner, then `FoolsBooking.fetchAvailability(formatDateISO(arrivalDate), formatDateISO(departureDate)).then(data => { availableRooms = data.rooms || []; availableRooms.length ? renderRooms() : showFallback(container, 'No rooms appear available for your selected dates, but this might be a data issue.'); }).catch(err => showFallback(container, "Couldn't reach the availability system. Please describe what room you'd like below."))`.
- Change the small-print line at `apply.html:623`? No. Leave the FAQ.

- [ ] **Step 4: Verify in the browser**

Run: `python3 -m http.server 8765`, open:
- `http://localhost:8765/apply.html?name=Test&email=t%40t.t&visited=yes&arrival=2027-01-11&departure=2027-01-25`: calendar hidden, the summary line shows "Monday, 11 January 2027 to Monday, 25 January 2027, 14 nights · change dates", rooms load from the live backend (prices still undiscounted until Code.gs is deployed, that is expected), the review shows the breakdown text.
- `http://localhost:8765/apply.html?name=Test&email=t%40t.t&arrival=2027-01-25&departure=2027-02-01`: calendar visible with "please pick your dates again".
- `http://localhost:8765/apply.html?name=Test&email=t%40t.t`: calendar visible, no note, opens on January 2027, picking 11 Jan and 25 Jan loads rooms.
- `http://localhost:8765/apply.html?name=Test&email=t%40t.t&codeword=shortstay`: message "short stay unlocked…", Wednesday 17 Feb selectable.
Check the browser console is free of errors on each.

- [ ] **Step 5: Commit**

```bash
git add apply.html
git commit -m "Apply page: shared booking calendar, dates from URL, agartha discount and past codewords removed"
```

---

### Task 5: Residencies page: winter timings, dates-first application, room count

**Files:**
- Modify: `residencies.html` (front matter CSS ~226-345, `custom_js` 388-519, section 002 line 573, section 004 643-780, section 006 `#apply` 808-918)

**Interfaces:**
- Consumes `FoolsBooking.mountBookingCalendar`, `applyCodeword`, `setCodeword`, `toISO`, `nightsBetween`, `fetchAvailability`.

- [ ] **Step 1: Section 002 and section 004 copy**

- Line 573 becomes: "private rooms €200–600/week, dorm beds €100/week, 25% off in winter (until 31 march 2027). plus a daily fee per person that includes three meals a day."
- Replace all of `<section id="calendar">…</section>` (643-780) with:
```html
<section id="calendar">
    <div class="section-ornament">☽ ── ✧ ── ☾</div>
    <div class="section-label">004 / this winter</div>
    <ul class="winter-timings">
        <li><span class="when">28 dec – 10 jan</span> <a href="nye-ci-festival.html">new year contact improvisation festival</a></li>
        <li><span class="when">11 – 29 jan</span> winter residencies · arrive monday 11 or monday 18 january · 25% off accommodation</li>
        <li><span class="when">29 jan – 5 feb</span> <a href="tucker-retreat.html">meditation retreat with Tucker Peck</a></li>
        <li><span class="when">from monday 15 feb</span> residencies · winter discount until 31 march</li>
    </ul>
    <div class="host-box"><p>want to bring your own retreat, training or festival here? → <a href="host-your-event.html">host your event</a></p></div>
</section>
```
In `custom_css` delete `.calendar-grid` through `.status-mixed` (226-345) and add `.winter-timings` (list, no bullets, each `li` a two-column grid `9rem 1fr`, 1rem gap, 0.9rem bottom margin; `.when` in `Space Mono`, 0.85rem, `var(--gray)`), `.host-box` (the inline styles of the old box moved here).

- [ ] **Step 2: Rebuild the `#apply` form**

Keep the heading and intro. The form becomes, in order:
1. `<div class="apply-step"><h3>1 · check dates availability</h3>`, the codeword label + input (`id="codeword-input"`, `name="codeword"`) + `#codeword-message`, then `<div id="booking-calendar"></div>`, `<p id="avail-line" style="display:none"></p>`, `<input type="hidden" name="arrival" id="arrival-input"><input type="hidden" name="departure" id="departure-input">`.
2. `<div id="apply-questions" style="display:none">` wrapping `<h3>2 · who are you & what are you up to?</h3>`, the name and email fields, the existing `#questions-wrapper` and the submit button, whose text becomes "continue to rooms →".
Remove the old codeword block from among the questions. Add CSS for `.bk-*` in this page's palette: `.bk-day` 2.6rem square cells, EB Garamond numbers, `is-selectable` with a 1px `rgba(26,26,26,0.3)` border, `is-arrival`/`is-departure` filled `var(--moss)` with cream text, `is-range` `rgba(74,93,58,0.12)`, `is-event` cream background with the `.bk-tag` in Space Mono 0.55rem, `is-closed` hatched, `is-disabled` `var(--gray-light)`; `.bk-notice` bordered box with a `--moss` link; `.bk-winter` `var(--moss)`; `.bk-summary` 0.95rem with `.bk-reset` as a text button; `.apply-step h3` Space Mono 0.8rem uppercase, `var(--gray)`.

- [ ] **Step 3: Rewrite the `custom_js` block**

Keep the visited-radio logic and the submit handler as they are. Replace the codeword section with:
```js
var codewordInput = document.getElementById('codeword-input');
var codewordMessage = document.getElementById('codeword-message');
var questionsWrapper = document.getElementById('questions-wrapper');
function applyFormCodeword(text) {
  var r = FoolsBooking.applyCodeword(text);
  FoolsBooking.setCodeword(r.code);
  codewordMessage.style.display = r.message ? 'block' : 'none';
  codewordMessage.style.color = r.code ? 'var(--moss)' : 'var(--gray)';
  codewordMessage.textContent = r.message;
  setFewerQuestions(r.code === 'agartha');   // hides #questions-wrapper and drops its required attrs, restores otherwise (reuse the existing hiddenRequiredFields logic)
  calendar.reset();
}
```
Then the calendar:
```js
var questions = document.getElementById('apply-questions');
var availLine = document.getElementById('avail-line');
var calendar = FoolsBooking.mountBookingCalendar(document.getElementById('booking-calendar'), { onChange: onDates });
function onDates(a, d) {
  document.getElementById('arrival-input').value = a ? FoolsBooking.toISO(a) : '';
  document.getElementById('departure-input').value = d ? FoolsBooking.toISO(d) : '';
  if (!(a && d)) { questions.style.display = 'none'; availLine.style.display = 'none'; return; }
  availLine.style.display = 'block'; availLine.textContent = 'checking availability…';
  FoolsBooking.fetchAvailability(FoolsBooking.toISO(a), FoolsBooking.toISO(d)).then(function (data) {
    var n = (data.rooms || []).length;
    if (n === 0) { availLine.textContent = 'nothing free for these dates, try other dates.'; questions.style.display = 'none'; return; }
    availLine.textContent = n + (n === 1 ? ' room' : ' rooms') + ' available for these dates.';
    revealQuestions();
  }).catch(function () {
    availLine.textContent = 'we could not check availability right now, you can still continue.';
    revealQuestions();
  });
}
function revealQuestions() { questions.style.display = 'block'; questions.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
```
Add `<script src="assets/booking-rules.js"></script>` as the first line of the `#apply` section markup (it must be in the page body, before `custom_js` runs). Remove every mention of `vipassanaam`, `tcmay` and the 10 percent text.

- [ ] **Step 4: Build with Jekyll or check the raw page**

If `bundle exec jekyll serve` works locally, use it; otherwise GitHub builds it, so check the page by opening `residencies.html` through `python3 -m http.server` knowing the front matter will show as text at the top. Verify: the winter timings list renders; the calendar opens on January 2027 with `nye` and `tucker` tags; picking 11 Jan and 25 Jan shows "checking availability…" then "N rooms available for these dates." and reveals the questions; `arrival`/`departure` hidden inputs carry `2027-01-11`/`2027-01-25`; submitting (fill name, email, visited yes) lands on `apply.html?…&arrival=2027-01-11&departure=2027-01-25&…` with the calendar hidden and rooms loading; typing `agartha` hides the questions wrapper; `shortstay` reopens weekdays. Simulate the failure path by temporarily setting `timeoutMs` to 1 in the console call and confirming the questions still appear.

- [ ] **Step 5: Commit**

```bash
git add residencies.html
git commit -m "Residencies page: winter timings, dates-first application with availability count"
```

---

### Task 6: Events page

**Files:**
- Modify: `events.html` (upcoming 289-368, past 369-375, CSS near 214)

- [ ] **Step 1: Move the four past cards and add the host block**

Cut the octopus (289-302), where we meet, research lab II (drop `featured`, its `featured-label` span and the `featured-slug` img) and vipassana cards from upcoming, and insert them at the top of `.past-section .events-list` in this order: vipassana, research lab II, where we meet, octopus. After the upcoming `</div>` (events-list) and before `</section>`, add:
```html
<div class="host-cta">
    <p>want to bring your own retreat, training or festival to the valley?</p>
    <a class="host-btn" href="host-your-event.html">host your event →</a>
    <a class="host-link" href="host-your-event.html#calculator">prices and calculator for retreats and residencies</a>
</div>
```
CSS: `.host-cta` margin-top 3rem, padding 2rem, 1px border `var(--border, rgba(26,26,26,0.15))`; `.host-btn` the same look as the submit button on `apply.html` (`.btn.btn-primary`: black background, cream text, Space Mono, 1rem 2rem padding); `.host-link` block, margin-top 1rem, underlined, `var(--gray)`.

- [ ] **Step 2: Verify**

Open `http://localhost:8765/events.html`: upcoming shows only NYE and Tucker, the host block follows, the past list starts with vipassana. Both links resolve (the calculator anchor opens the `<details>` closed; that is acceptable).

- [ ] **Step 3: Commit**

```bash
git add events.html
git commit -m "Events page: autumn events moved to past, host-your-event button and calculator link"
```

---

### Task 7: Ship

**Files:** none new.

- [ ] **Step 1: Run everything once more**

Run: `node --test tests/` → pass. `git status` → clean apart from the pre-existing untracked files.

- [ ] **Step 2: Push and watch the Pages deploy**

```bash
git push origin main
```
Poll `https://api.github.com/repos/ludikakludi/foolsvalley-site/actions/runs?per_page=1` until the run for the pushed sha is `completed`; if `conclusion` is `failure` with the build job green (the deploy step is flaky), push an empty commit "Redeploy: previous Pages deploy failed" and poll again. Then `curl -s https://foolsvalley.com/residencies.html | grep -c "this winter"` → 1 and `curl -s https://foolsvalley.com/assets/booking-rules.js | head -c 200` → the module header.

- [ ] **Step 3: Hand over `Code.gs`**

`pbcopy < Code.gs`. Tell Liza: paste into Apps Script and deploy a new version; until then the site shows the winter note but prices come back undiscounted. Also tell her the apply page no longer gives agartha guests 10 percent off, and that the `tcmay` and `vipassanaam` codewords are gone.

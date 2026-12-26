# Winter residencies 2027: dates-first application, event-aware calendar, winter prices

Date: 2026-12-26. Site: foolsvalley.com (static HTML on GitHub Pages, booking backend in `Code.gs` on Google Apps Script, data in the "fools' valley room booking 2" spreadsheet).

## Intent

Residency bookings on the website closed on 20 December 2026. Between the New Year festival and the Tucker Peck retreat there is a gap, 11 to 29 January 2027, that we want to sell as winter residencies, and we reopen normally from Monday 15 February. Winter stays get 25 percent off accommodation. At the same time the application should start with the dates, because people currently answer a long questionnaire before learning whether their dates are even possible, and the calendar should explain itself when dates collide with an event.

Also on the list: the events page is stale (four past events still listed as upcoming), and the venue hire page with the calculator (`host-your-event.html`) is not linked from anywhere.

## Goals

1. People can book residencies arriving Monday 11 or Monday 18 January 2027, leaving by 29 January, and arriving any Monday from 15 February 2027 onwards. No closing date after that.
2. Accommodation is 25 percent cheaper, shown as "winter discount", for every night from 11 January 2027 up to and including 31 March 2027. Nights from 1 April are full price, so a stay that crosses 1 April is discounted pro rata for its winter nights. The daily fee for food and facilities is unchanged. The `agartha` codeword no longer gives a discount.
3. The application on the residencies page starts with a timings list and the calendar. The questions appear after dates are chosen, on the same page. The next page (rooms, review, submit) receives the dates and does not ask for them again.
4. Days we host an event are visible as such in the calendar, with the event's name. Choosing dates that touch an event produces a notice naming the event and asking to book before or after, with a link to the event page.
5. Events page: past events moved to the past section; a "host your event" button and a link to the calculator added.

## Non-goals

- No change to the room list, room prices in the sheet, the daily fee tiers, or the refund terms.
- No change to the event registration forms (NYE, Tucker, vipassana).
- No change to how a booking is written to the calendar sheet or how approval works.
- No redesign of the residencies page beyond the application section and the programme section directly above it (section 004, which becomes the winter timings).

## Anti-goals

- Two copies of the booking rules that can drift apart. The rules for valid arrival and departure days must live in one place and be used by both pages.
- A stay that the calendar accepts but the backend prices differently, or the other way round. The winter price must come from the backend so the figure on the room card, in the review, in the sheet and in the emails is the same.
- Breaking the existing codewords `shortstay` (any arrival day, any length) and `agartha` (fewer questions). Neither codeword bypasses event days or the closed window.

## Constraints and existing structure

- Residencies page `residencies.html`: section `#apply` holds a plain GET form posting to `apply.html`. Fields: name, email, codeword, links, circling interest (`tc`), visited yes/no, quest, past-quests, reference, use-time, contribute, questions. First-time visitors must fill the `new-visitor-field` inputs; codewords relax that. Script around lines 390 to 520.
- Apply page `apply.html`: reads the form fields from the query string, shows the calendar (section `#dates-section`), then rooms (`#rooms-section`, fetched from the backend for the chosen dates), review and submit. Calendar logic is inline JS from about line 776 to 1160 and 1618 to 1720 (codeword handler). Current rules: arrival Mondays only, departure at least 6 nights later, `BOOKING_CLOSES` constant, special cases for codewords `tcmay` (May 2026) and `vipassanaam` (December 2026), both past.
- Backend `Code.gs`: `doGet` with `action=availability&from&to` returns rooms with `roomPrice`, `priceBreakdown`, `dailyFee`, `totalPrice`. Residency pricing is `calculateRoomPrice` (line ~162) plus the daily fee tier. `EVENT_BLOCKS` already blocks 28 Dec 2026 to 10 Jan 2027 (NYE) and 29 Jan to 5 Feb 2027 (Tucker) for everything but their own forms. The submission records the prices the client sends back from the availability response.
- The site's styles are per page, inline. The residencies page uses EB Garamond and a cream/moss palette; the apply page uses Inter. The calendar on the residencies page should take the residencies page's typography and colours, not the apply page's.
- Deployment: HTML goes live on push to `main` (GitHub Pages, deploy sometimes fails and needs an empty commit). `Code.gs` is deployed by hand by Liza: copy to clipboard, paste in Apps Script, new version.

## The design

### 1. One shared booking-rules module

Create `assets/booking-rules.js` (plain script, no modules or build step), loaded by both `residencies.html` and `apply.html`. It owns:

- The season windows and events as data, in one constant block at the top, dates as `YYYY-MM-DD` strings so Liza can edit them:
  - events: `{ id: 'nye', name: 'new year contact improvisation festival', from: '2026-12-28', to: '2027-01-10', url: 'nye-ci-festival.html' }` and `{ id: 'tucker', name: 'meditation retreat with Tucker Peck', from: '2027-01-29', to: '2027-02-05', url: 'tucker-retreat.html' }`. `to` is the last night's checkout morning, matching `EVENT_BLOCKS` (exclusive end).
  - closed window with a reason: `{ from: '2027-02-05', to: '2027-02-15', reason: 'we rest after the retreat' }`.
  - residency windows: `{ from: '2027-01-11', to: '2027-01-29', arrivals: ['2027-01-11', '2027-01-18'] }` and `{ from: '2027-02-15', to: null }`.
  - `WINTER = { discount: 0.25, from: '2027-01-11', until: '2027-04-01' }` (`until` exclusive: the last discounted night is 31 March).
- Pure functions: `dayStatus(date)` returning one of `open`, `event` (with the event), `closed` (with reason), `past`; `isValidArrival(date, codeword)`; `isValidDeparture(arrival, date, codeword)` with the 6-night minimum (1 with `shortstay`), departure never later than the start of the next event or closed window, and in the January window never later than 29 January; `winterNights(arrival, departure)` counting the nights on or after `WINTER.from` and before `WINTER.until`, so the page can say "winter discount: 25 percent off accommodation" when it is the whole stay and "winter discount on N of your M nights" when the stay crosses 1 April; `overlapNotice(arrival, date)` returning the text and link for the notice when a chosen or clicked day touches an event or closed window.
- Calendar rendering: `mountBookingCalendar(rootEl, { onChange(arrival, departure), initial: { arrival, departure } })` renders the month grid, prev/next, the arrival/departure prompt, the summary with a "change dates" button, the notice box, and a winter note ("winter discount: 25 percent off accommodation for these dates", or the partial wording above) when `winterNights` is more than zero. It also exposes `fetchAvailability(arrival, departure)` (the existing `action=availability` call) and, on the residencies page, shows under the summary "N rooms available for these dates" or "nothing free for these dates, try other dates" while the questions wait for a positive answer; a failed call (timeout, error) shows "we could not check availability right now, you can still continue" and lets the questions appear. Event days get a class `is-event` and a short label from the event (`nye`, `tucker`), closed days a class `is-closed`. Styling is done by each page's own CSS using those class names; the module ships no colours.
- Codewords: `applyCodeword(text)` returns `{ code, message }` for `shortstay` and `agartha`, or `null` with "unrecognized codeword". `tcmay` and `vipassanaam` are removed (their events are over). `agartha` keeps its "just your name and email" effect and loses the 10 percent discount everywhere (residencies page message, apply page `getEffectiveRoomPrice`, review notes, the codeword value still travels to the sheet). The module keeps the active code and the rules consult it; no codeword makes an event day or a closed day bookable.

### 2. Residencies page: dates first

In `#apply`, in this order:

0. Section 004, today the April to December 2026 programme grid (`#calendar`, lines ~643 to 780) with its "want to host your own residency or event?" box, is replaced by a section headed "this winter" holding the timings list below. The host box moves with it and now links to `host-your-event.html`. The old grid's CSS classes (`.calendar-grid`, `.calendar-month`, status badges) are removed with it, and the new calendar must not reuse those class names.
1. Heading and intro as now.
2. The timings list, plain text with links:
   - 28 dec to 10 jan: new year contact improvisation festival (link)
   - 11 to 29 jan: winter residencies, arrive monday 11 or monday 18 january, 25 percent off accommodation
   - 29 jan to 5 feb: meditation retreat with Tucker Peck (link)
   - from monday 15 feb: residencies, winter discount until 31 march
   The list is static HTML written from the same dates as the module. (Builder's call whether to generate it from the module's data; static is acceptable.) Section 002's line "private rooms from €150-525/week, dorms from €70/week" is corrected to the sheet's current range (private rooms 200 to 600 a week, dorm beds 100) with "25 percent off in winter" added.
3. "check dates availability": the codeword field (moved up from the questions, since codewords change the calendar rules) and the mounted calendar.
4. The questions, inside the existing form, hidden until both dates are chosen. When they become visible the page scrolls gently to them. The codeword field is no longer among them. Two hidden inputs `arrival` and `departure` (ISO dates) are filled by `onChange`. The submit button reads "continue to rooms".
5. If someone changes the dates after answering, the answers stay; only the hidden inputs update.

Submitting still does a GET to `apply.html` with the same field names plus `arrival` and `departure`.

### 3. Apply page: dates already chosen

- On load, if `arrival` and `departure` are present and valid under the module's rules, hide `#dates-section` except a one-line summary ("11 jan to 25 jan 2027, 14 nights · change dates" linking back to `residencies.html#apply`) and fetch rooms immediately.
- If they are missing or invalid (old link, hand-edited URL, rules changed since), show the calendar as today, mounted from the module, with a short note "please pick your dates again".
- Replace the inline calendar code with the module. Remove `BOOKING_CLOSES`, the `tcmay` and `vipassanaam` branches and the `closing-note` paragraph. Keep the rooms, review and submit code; the `agartha` 10 percent stays as it is, applied on the client on top of whatever the backend returns.
- Room cards and the review show the backend's `priceBreakdown`, which carries the winter note (below). `normalizePriceBreakdown` (apply.html ~line 1245) currently keeps only the `€N/period` match and would drop the suffix; it must preserve anything after the match.

### 4. Backend: winter price

In `Code.gs`, next to `EVENT_BLOCKS`, add:

```
// Winter discount on accommodation: every night from 11 Jan 2027 up to and
// including 31 Mar 2027 is 25% off. 'until' is exclusive.
const WINTER = { discount: 0.25, from: '2027-01-11', until: '2027-04-01' };
```

In the residency branch of the availability handler (the `else` that calls `calculateRoomPrice`): count the stay's nights that fall on or after `from` and before `until`. If that count is more than zero, `roomPrice = Math.round(roomPrice - roomPrice * (winterNights / numDays) * WINTER.discount)` and `priceBreakdown += ' · winter discount −25%'` when all nights are winter, or `' · winter discount on N of M nights'` otherwise. Event bookings (`event=tucker`, `event=nye`) are untouched. Nothing else in the backend changes; the submission already records what the client sends.

Because `Code.gs` is deployed by hand, the HTML must not depend on the new backend being live: until it is, the calendar simply shows the winter note and the prices come back undiscounted. The builder notes this in the handover so Liza deploys both.

### 5. Events page

- Move to the past section, at its top in this order: vipassana and authentic movement retreat (Dec 1 to 6), fools' research lab II (Nov 14 to 22, drop the `featured` class), where we meet (Nov 9 to 15), how to be an octopus (Oct 31). Upcoming keeps NYE and Tucker.
- After the upcoming list, before the past section, a short block in the page's own style: one line "want to bring your own retreat, training or festival to the valley?", a button "host your event" linking to `host-your-event.html`, and a text link "prices and calculator for retreats and residencies" linking to `host-your-event.html#calculator` (that anchor exists).

## Technical notes found in review

- `residencies.html` is a Jekyll page with front matter; its script lives in a `custom_js` YAML block that `_layouts/default.html` inlines at the end of `<body>`. A `<script src="assets/booking-rules.js"></script>` in the page body loads before `custom_js`. Liquid processes the page, so new inline JS must not contain `{{` or `{%`. `apply.html` has no front matter and is served as-is.
- The existing residencies page CSS already defines `.calendar-grid` and `.calendar-month` for the 2026 programme grid; those go away with the grid, but the new calendar uses its own prefix (`bk-`) to be safe.

## What is left to the builder

- Exact markup and CSS for the calendar on the residencies page, within that page's look.
- How the questions are revealed (display toggle plus scroll is enough).
- Whether the timings list is static or generated.
- Wording of the overlap notice, as long as it names the event, gives its dates, says to book before or after, and links to the event page.
- Test approach. There is no test runner in the repo; the rules functions should at least be exercised by a small node script the builder runs once, covering: 11 and 18 Jan valid arrivals, 25 Jan not, 29 Jan departure allowed and 30 Jan not from an 18 Jan arrival, 15 Feb valid arrival, 8 Feb not, winter nights 14 of 14 for 11 to 25 Jan, 14 of 14 for 15 Feb to 1 Mar, 3 of 7 for 29 Mar to 5 Apr, 0 for 5 Apr onwards, `shortstay` allowing a Wednesday arrival on 17 Feb but not on 10 Feb.

## Decided by Liza (2026-12-26)

- The winter discount runs until 1 April 2027, labelled "winter discount". The agartha discount is removed.
- The 2026 programme grid on the residencies page is replaced by the winter timings.
- The residencies page calendar checks the rules and, once both dates are picked, shows a count of available rooms from the backend.

## Calls made by Claude, not decided by Liza

- "Until 1 April" is read as: nights before 1 April are discounted, later nights are not, pro rata within one stay.
- Minimum stay in January stays at 6 nights; the "2 weeks recommended for first-time visitors" line stays as a recommendation, not a rule.
- 5 to 15 February is shown as closed ("we rest after the retreat"), not as bookable, and no codeword opens it.
- The `tcmay` and `vipassanaam` codewords are removed because their events are over; `agartha` stays as a "fewer questions" codeword.
- The "host your event" button and the calculator link both point at `host-your-event.html`, the button to the top and the link to the calculator anchor, since that page holds both the request form and the calculator. The host box on the residencies page is repointed there too.
- A failed availability check on the residencies page does not block the application.

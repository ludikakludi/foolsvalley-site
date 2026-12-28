/*
 * fools' valley booking rules
 * ---------------------------
 * One place for the season windows, the events, the codewords and the
 * calendar used by residencies.html and apply.html. Plain script, no build
 * step: it sets window.FoolsBooking in the browser and module.exports in node
 * (tests live in tests/).
 *
 * Dates are 'YYYY-MM-DD' strings. 'to' and 'until' are exclusive: they are
 * the checkout morning, matching EVENT_BLOCKS in Code.gs.
 */
(function () {
  'use strict';

  // ---------------------------------------------------------------- data
  // edit dates here
  var DATA = {
    openFrom: '2027-01-11',          // first day anyone can arrive
    minNights: 6,
    events: [
      {
        id: 'nye', tag: 'nye',
        name: 'new year contact improvisation festival',
        from: '2026-12-28', to: '2027-01-10',
        url: 'nye-ci-festival.html'
      },
      {
        id: 'tucker', tag: 'tucker',
        name: 'meditation retreat with Tucker Peck',
        from: '2027-01-29', to: '2027-02-05',
        url: 'tucker-retreat.html'
      }
    ],
    closed: [
      { from: '2027-02-05', to: '2027-02-15', reason: 'we rest after the retreat' }
    ],
    winter: { discount: 0.25, from: '2027-01-11', until: '2027-04-01' }
  };

  var APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbyZQ6gWYvnMVnRdjPEsvlDNIkyFxSm3fe1c0r1HbHOKrOhsaapVLWrZKWxp-Np_YVSWAA/exec';

  var CODEWORDS = {
    shortstay: 'short stay unlocked: any arrival day, any length',
    agartha: 'agartha: just your name and email needed'
  };

  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
    'August', 'September', 'October', 'November', 'December'];
  var DAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var DOW_SHORT = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

  // ---------------------------------------------------------------- dates
  function parseISO(s) {
    var p = String(s).split('-');
    return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
  }
  function pad(n) { return n < 10 ? '0' + n : String(n); }
  function toISO(d) {
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  function addDays(d, n) {
    return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  }
  function nightsBetween(a, b) {
    return Math.round((b.getTime() - a.getTime()) / 86400000);
  }
  function startOfDay(d) {
    return new Date(d.getFullYear(), d.getMonth(), d.getDate());
  }
  function realToday() { return startOfDay(new Date()); }
  function sameDay(a, b) { return a && b && a.getTime() === b.getTime(); }
  function fmtShort(d) {
    return d.getDate() + ' ' + MONTHS[d.getMonth()].slice(0, 3).toLowerCase();
  }
  function formatLong(d) {
    return DAYS_LONG[d.getDay()] + ', ' + d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear();
  }
  function inRange(d, fromISO, toISO_) {
    var t = d.getTime();
    return t >= parseISO(fromISO).getTime() && t < parseISO(toISO_).getTime();
  }

  // ------------------------------------------------------------ codewords
  var codeword = null;

  function setCodeword(code) { codeword = code || null; }
  function getCodeword() { return codeword; }
  function applyCodeword(text) {
    var code = String(text || '').trim().toLowerCase();
    if (!code) return { code: null, message: '' };
    if (CODEWORDS[code]) return { code: code, message: CODEWORDS[code] };
    return { code: null, message: 'unrecognized codeword' };
  }
  function minNightsFor() { return codeword === 'shortstay' ? 1 : DATA.minNights; }

  // ---------------------------------------------------------------- rules
  function dayStatus(d, today) {
    today = today || realToday();
    if (d.getTime() < today.getTime()) return { kind: 'past' };
    for (var i = 0; i < DATA.events.length; i++) {
      var ev = DATA.events[i];
      if (inRange(d, ev.from, ev.to)) return { kind: 'event', event: ev, from: ev.from, to: ev.to };
    }
    for (var j = 0; j < DATA.closed.length; j++) {
      var c = DATA.closed[j];
      if (inRange(d, c.from, c.to)) return { kind: 'closed', reason: c.reason, from: c.from, to: c.to };
    }
    if (d.getTime() < parseISO(DATA.openFrom).getTime()) {
      return { kind: 'closed', reason: 'bookings open from ' + fmtShort(parseISO(DATA.openFrom)) };
    }
    return { kind: 'open' };
  }

  function isValidDeparture(arrival, d) {
    if (nightsBetween(arrival, d) < minNightsFor()) return false;
    return firstBlockingNight(arrival, d) === null;
  }

  // first night x with arrival <= x < d that is not open, or null
  function firstBlockingNight(arrival, d) {
    for (var x = arrival; x.getTime() < d.getTime(); x = addDays(x, 1)) {
      if (dayStatus(x, arrival).kind !== 'open') return x;
    }
    return null;
  }

  function isValidArrival(d, today) {
    today = today || realToday();
    if (dayStatus(d, today).kind !== 'open') return false;
    if (codeword !== 'shortstay' && d.getDay() !== 1) return false;
    return isValidDeparture(d, addDays(d, minNightsFor()));
  }

  function winterNights(arrival, departure) {
    var w = DATA.winter, n = 0;
    for (var x = arrival; x.getTime() < departure.getTime(); x = addDays(x, 1)) {
      if (inRange(x, w.from, w.until)) n++;
    }
    return n;
  }

  function describeBlock(status) {
    // { what, from, to, url } for a notice about an event or closed stretch
    if (status.kind === 'event') {
      return { what: 'the ' + status.event.name, from: status.from, to: status.to, url: status.event.url };
    }
    return { what: 'our closed days (' + status.reason + ')', from: status.from, to: status.to };
  }

  function overlapNotice(arrival, d, today) {
    today = today || realToday();
    var st = dayStatus(d, today);
    if (st.kind === 'past') return null;
    if (st.kind === 'event') {
      return {
        text: 'we host the ' + st.event.name + ' from ' + fmtShort(parseISO(st.from)) + ' to ' +
          fmtShort(parseISO(st.to)) + '. book before or after it, or join the event',
        url: st.event.url
      };
    }
    if (st.kind === 'closed') {
      if (st.from && st.to) {
        return { text: st.reason + ': closed from ' + fmtShort(parseISO(st.from)) + ' to ' + fmtShort(parseISO(st.to)) + '. book before or after.' };
      }
      return { text: st.reason + '.' };
    }
    // open day
    if (!arrival) {
      if (codeword !== 'shortstay' && d.getDay() !== 1) return { text: 'move-in is on mondays. pick a monday.' };
      if (!isValidArrival(d, today)) {
        var b0 = firstBlockingNight(d, addDays(d, minNightsFor()));
        var blk0 = describeBlock(dayStatus(b0, today));
        return {
          text: 'arriving on ' + fmtShort(d) + ', your minimum stay of ' + minNightsFor() + ' nights would run into ' + blk0.what +
            ' (' + fmtShort(parseISO(blk0.from)) + ' to ' + fmtShort(parseISO(blk0.to)) + '). arrive earlier or after ' + fmtShort(parseISO(blk0.to)) + '.',
          url: blk0.url
        };
      }
      return null;
    }
    if (d.getTime() <= arrival.getTime()) return null;
    var b = firstBlockingNight(arrival, d);
    if (b) {
      var blk = describeBlock(dayStatus(b, today));
      return {
        text: 'your stay would run into ' + blk.what + ' (' + fmtShort(parseISO(blk.from)) + ' to ' + fmtShort(parseISO(blk.to)) +
          '). leave by ' + fmtShort(b) + ' or arrive after ' + fmtShort(parseISO(blk.to)) + '.',
        url: blk.url
      };
    }
    if (nightsBetween(arrival, d) < minNightsFor()) return { text: 'minimum stay is ' + minNightsFor() + ' nights.' };
    return null;
  }

  function firstBookableMonth(today) {
    today = today || realToday();
    for (var i = 0; i < 400; i++) {
      var d = addDays(today, i);
      if (isValidArrival(d, today)) return { year: d.getFullYear(), month: d.getMonth() };
    }
    return { year: today.getFullYear(), month: today.getMonth() };
  }

  // ---------------------------------------------------------- availability
  function fetchAvailability(arrivalISO, departureISO, timeoutMs) {
    timeoutMs = timeoutMs || 30000;
    var url = APPS_SCRIPT_URL + '?action=availability&from=' + arrivalISO + '&to=' + departureISO;
    var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = setTimeout(function () { if (controller) controller.abort(); }, timeoutMs);
    return fetch(url, controller ? { signal: controller.signal } : {})
      .then(function (resp) { return resp.json(); })
      .then(function (data) {
        clearTimeout(timer);
        if (data.error) throw new Error(data.error);
        return data;
      }, function (err) { clearTimeout(timer); throw err; });
  }

  // ------------------------------------------------------------- calendar
  // calendar UI: see mountBookingCalendar below
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  function mountBookingCalendar(root, opts) {
    opts = opts || {};
    var today = opts.today ? startOfDay(opts.today) : realToday();
    var arrival = null, departure = null;
    var view = firstBookableMonth(today);
    if (opts.initial && opts.initial.arrival) {
      view = { year: opts.initial.arrival.getFullYear(), month: opts.initial.arrival.getMonth() };
    }

    root.innerHTML = '';
    root.classList.add('bk-root');
    var mode = el('div', 'bk-mode');
    var cal = el('div', 'bk-cal');
    var head = el('div', 'bk-head');
    var prev = el('button', 'bk-prev', '←'); prev.type = 'button'; prev.setAttribute('aria-label', 'previous month');
    var title = el('h3', 'bk-title');
    var next = el('button', 'bk-next', '→'); next.type = 'button'; next.setAttribute('aria-label', 'next month');
    head.appendChild(prev); head.appendChild(title); head.appendChild(next);
    var grid = el('div', 'bk-grid');
    cal.appendChild(head); cal.appendChild(grid);
    var notice = el('div', 'bk-notice');
    var winter = el('div', 'bk-winter');
    var summary = el('div', 'bk-summary');
    var sArr = el('span', 'bk-arrival'), sDep = el('span', 'bk-departure'), sN = el('span', 'bk-nights');
    var reset = el('button', 'bk-reset', 'change dates'); reset.type = 'button';
    summary.appendChild(sArr); summary.appendChild(sDep); summary.appendChild(sN); summary.appendChild(reset);
    root.appendChild(mode); root.appendChild(cal); root.appendChild(notice); root.appendChild(winter); root.appendChild(summary);

    function fire() { if (opts.onChange) opts.onChange(arrival, departure); }
    function setNotice(n) {
      notice.innerHTML = '';
      if (!n) { notice.style.display = 'none'; return; }
      notice.style.display = '';
      notice.appendChild(document.createTextNode(n.text));
      if (n.url) {
        notice.appendChild(document.createTextNode(' '));
        var a = el('a', 'bk-notice-link', 'about the event →'); a.href = n.url;
        notice.appendChild(a);
      }
    }
    function canGoPrev() {
      return view.year > today.getFullYear() || (view.year === today.getFullYear() && view.month > today.getMonth());
    }
    function updateMode() {
      if (!arrival) mode.textContent = codeword === 'shortstay' ? 'select your arrival day' : 'select your arrival monday';
      else if (!departure) mode.textContent = 'now pick your departure day (min ' + minNightsFor() + ' night' + (minNightsFor() === 1 ? '' : 's') + ')';
      else mode.textContent = 'dates selected ✓';
    }
    function updateSummary() {
      if (!arrival) { summary.style.display = 'none'; return; }
      summary.style.display = '';
      sArr.textContent = 'arrival: ' + formatLong(arrival);
      sDep.textContent = 'departure: ' + (departure ? formatLong(departure) : '—');
      var nn = departure ? nightsBetween(arrival, departure) : 0;
      sN.textContent = departure ? nn + ' night' + (nn === 1 ? '' : 's') : '';
    }
    function updateWinter() {
      if (!(arrival && departure)) { winter.style.display = 'none'; winter.textContent = ''; return; }
      var w = winterNights(arrival, departure), n = nightsBetween(arrival, departure);
      var pct = Math.round(DATA.winter.discount * 100) + '%';
      if (w === n) winter.textContent = 'winter discount: ' + pct + ' off accommodation for these dates';
      else if (w > 0) winter.textContent = 'winter discount: ' + pct + ' off accommodation on ' + w + ' of your ' + n + ' nights';
      else { winter.style.display = 'none'; winter.textContent = ''; return; }
      winter.style.display = '';
    }

    function onDayClick(d) {
      if (!arrival) {
        if (isValidArrival(d, today)) { arrival = d; departure = null; setNotice(null); }
        else { setNotice(overlapNotice(null, d, today)); return; }
      } else if (sameDay(d, arrival)) {
        arrival = null; departure = null; setNotice(null);
      } else if (departure && sameDay(d, departure)) {
        departure = null; setNotice(null);
      } else if (d.getTime() > arrival.getTime() && isValidDeparture(arrival, d)) {
        departure = d; setNotice(null);
      } else if (d.getTime() < arrival.getTime() && isValidArrival(d, today)) {
        arrival = d; departure = null; setNotice(null);
      } else {
        setNotice(overlapNotice(arrival, d, today)); return;
      }
      render(); fire();
    }

    function render() {
      title.textContent = MONTHS[view.month] + ' ' + view.year;
      prev.disabled = !canGoPrev();
      grid.innerHTML = '';
      DOW_SHORT.forEach(function (n) { grid.appendChild(el('div', 'bk-dow', n)); });
      var first = new Date(view.year, view.month, 1);
      var startDow = (first.getDay() + 6) % 7; // monday = 0
      for (var i = 0; i < startDow; i++) grid.appendChild(el('div', 'bk-day is-empty'));
      var days = new Date(view.year, view.month + 1, 0).getDate();
      for (var n = 1; n <= days; n++) {
        (function () {
          var d = new Date(view.year, view.month, n);
          var cell = el('div', 'bk-day');
          cell.appendChild(el('span', 'bk-num', String(n)));
          var st = dayStatus(d, today);
          if (d.getDay() === 1) cell.classList.add('is-monday');
          if (sameDay(d, today)) cell.classList.add('is-today');
          if (st.kind === 'past') cell.classList.add('is-past');
          if (st.kind === 'event') {
            cell.classList.add('is-event');
            cell.title = st.event.name;
            cell.appendChild(el('span', 'bk-tag', st.event.tag));
          }
          if (st.kind === 'closed') { cell.classList.add('is-closed'); cell.title = st.reason; }
          if (arrival && sameDay(d, arrival)) cell.classList.add('is-arrival');
          if (departure && sameDay(d, departure)) cell.classList.add('is-departure');
          if (arrival && departure && d.getTime() > arrival.getTime() && d.getTime() < departure.getTime()) cell.classList.add('is-range');

          var selectable;
          if (!arrival) selectable = isValidArrival(d, today);
          else selectable = sameDay(d, arrival) || (departure && sameDay(d, departure)) ||
            (d.getTime() > arrival.getTime() && isValidDeparture(arrival, d)) ||
            (d.getTime() < arrival.getTime() && isValidArrival(d, today));
          cell.classList.add(selectable ? 'is-selectable' : 'is-disabled');
          if (st.kind !== 'past') cell.addEventListener('click', function () { onDayClick(d); });
          grid.appendChild(cell);
        })();
      }
      updateMode(); updateSummary(); updateWinter();
    }

    prev.addEventListener('click', function () {
      if (!canGoPrev()) return;
      view.month--; if (view.month < 0) { view.month = 11; view.year--; }
      render();
    });
    next.addEventListener('click', function () {
      view.month++; if (view.month > 11) { view.month = 0; view.year++; }
      render();
    });
    reset.addEventListener('click', function () { controller.reset(); });

    var controller = {
      reset: function () {
        arrival = null; departure = null; setNotice(null);
        view = firstBookableMonth(today);
        render(); fire();
      },
      setDates: function (a, d) {
        if (!(a instanceof Date) || !(d instanceof Date) || isNaN(a) || isNaN(d)) return false;
        a = startOfDay(a); d = startOfDay(d);
        if (!isValidArrival(a, today) || !isValidDeparture(a, d)) return false;
        arrival = a; departure = d; setNotice(null);
        view = { year: a.getFullYear(), month: a.getMonth() };
        render(); fire();
        return true;
      },
      getDates: function () { return { arrival: arrival, departure: departure }; },
      rerender: function () { render(); },
      goTo: function (year, month) { view = { year: year, month: month }; render(); }
    };

    setNotice(null);
    if (opts.initial && opts.initial.arrival && opts.initial.departure) {
      if (!controller.setDates(opts.initial.arrival, opts.initial.departure)) render();
    } else {
      render();
    }
    return controller;
  }

  // --------------------------------------------------------------- export
  var api = {
    DATA: DATA,
    APPS_SCRIPT_URL: APPS_SCRIPT_URL,
    parseISO: parseISO, toISO: toISO, addDays: addDays, nightsBetween: nightsBetween,
    formatLong: formatLong, fmtShort: fmtShort,
    setCodeword: setCodeword, getCodeword: getCodeword, applyCodeword: applyCodeword, minNightsFor: minNightsFor,
    dayStatus: dayStatus, isValidArrival: isValidArrival, isValidDeparture: isValidDeparture,
    winterNights: winterNights, overlapNotice: overlapNotice, firstBookableMonth: firstBookableMonth,
    fetchAvailability: fetchAvailability, mountBookingCalendar: mountBookingCalendar
  };
  if (typeof window !== 'undefined') window.FoolsBooking = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();

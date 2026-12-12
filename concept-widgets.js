/* ================================================================
   concept-widgets.js — the two data widgets from the approved boards

   · #todayCard  (index.html)   a three-tile "Today" summary above the
                                Freedom Wall: next event, next birthday,
                                what is on the wall right now.
   · #dashRail   (dashboard.html) the right-hand rail: Up next,
                                Birthdays soon, Online now.

   REAL DATA ONLY
   --------------
   Events come from the `events` collection (same documents the calendar
   shows), birthdays and names from the member profile cache the page
   already fills (`userProfileCache`), online state from presence.js, and
   the wall/ highlights numbers from the counters the page already
   renders. Nothing here is invented, and every section degrades to an
   empty state when the collection has nothing to show.

   The file never builds a control: it only reads and paints, so every
   existing button, tab and modal on both pages keeps its own handler.
   ================================================================ */
(function () {
    'use strict';

    var state = {
        events: null,          // array once loaded, null while loading/failed
        eventsFailed: false,
        loading: false
    };

    function $(id) { return document.getElementById(id); }

    function esc(value) {
        return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }

    function toDate(value) {
        if (!value) return null;
        if (typeof value.toDate === 'function') return value.toDate();
        if (typeof value.seconds === 'number') return new Date(value.seconds * 1000);
        var d = new Date(value);
        return isNaN(d.getTime()) ? null : d;
    }

    function startOfToday() {
        var now = new Date();
        return new Date(now.getFullYear(), now.getMonth(), now.getDate());
    }

    function memberList() {
        try {
            if (typeof userProfileCache === 'undefined' || !userProfileCache) return [];
            return Object.keys(userProfileCache).map(function (id) {
                return Object.assign({ id: id }, userProfileCache[id]);
            });
        } catch (e) { return []; }
    }

    function displayName(member) {
        return member.displayName || member.name || member.email || 'Squad member';
    }

    function initials(name) {
        return String(name).trim().split(/\s+/).map(function (part) { return part[0]; })
            .join('').toUpperCase().slice(0, 2);
    }

    /* Birthday strings in the profile are ISO (YYYY-MM-DD). Turn one into
       the next occurrence and how many days away it is. */
    function nextBirthday(member) {
        var raw = member.birthday;
        if (!raw || typeof raw !== 'string') return null;
        var parts = raw.split('-');
        if (parts.length !== 3) return null;
        var month = parseInt(parts[1], 10);
        var day = parseInt(parts[2], 10);
        if (!month || !day) return null;
        var today = startOfToday();
        var next = new Date(today.getFullYear(), month - 1, day);
        if (next < today) next = new Date(today.getFullYear() + 1, month - 1, day);
        var days = Math.round((next - today) / 86400000);
        return { date: next, days: days, month: month, day: day };
    }

    function birthdayList() {
        var seen = {};
        return memberList().map(function (member) {
            var info = nextBirthday(member);
            if (!info) return null;
            return { name: displayName(member), uid: member.id, info: info };
        }).filter(Boolean).filter(function (row) {
            if (seen[row.uid]) return false;
            seen[row.uid] = true;
            return true;
        }).sort(function (a, b) { return a.info.days - b.info.days; });
    }

    function daysLabel(days) {
        if (days === 0) return 'Today';
        if (days === 1) return 'Tomorrow';
        return 'in ' + days + ' days';
    }

    /* The rail has no room for "in 156 days" beside a date, so the
       countdown becomes a short pill and never wraps. */
    function compactDays(days) {
        if (days === 0) return 'today';
        if (days === 1) return 'tomorrow';
        return 'in ' + days + 'd';
    }

    function shortDate(date) {
        return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    }

    function eventDateLabel(date) {
        return date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) +
            ' · ' + date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
    }

    function onlineMembers() {
        var presence = window.TimawaPresence;
        if (!presence || typeof presence.statusFor !== 'function') return null;
        return memberList().filter(function (member) {
            try { return presence.statusFor(member.id, member.status || 'offline').online; }
            catch (e) { return false; }
        }).map(function (member) { return { id: member.id, name: displayName(member) }; });
    }

    /* ---------- data ---------- */

    function loadEvents() {
        if (state.loading || state.events || state.eventsFailed) return;
        state.loading = true;
        var query;
        try {
            query = db.collection('events').orderBy('dateTime', 'asc').limit(60).get();
        } catch (e) {
            state.loading = false;
            state.eventsFailed = true;
            renderAll();
            return;
        }
        query.then(function (snapshot) {
            var today = startOfToday();
            var rows = [];
            snapshot.forEach(function (doc) {
                var data = doc.data() || {};
                var when = toDate(data.dateTime);
                if (!when || when < today) return;
                rows.push({
                    id: doc.id,
                    title: data.title || 'Squad event',
                    location: data.location || data.venue || '',
                    date: when
                });
            });
            rows.sort(function (a, b) { return a.date - b.date; });
            state.events = rows;
            state.loading = false;
            renderAll();
        }).catch(function () {
            state.eventsFailed = true;
            state.loading = false;
            renderAll();
        });
    }

    function nextEvent() {
        return state.events && state.events.length ? state.events[0] : null;
    }

    /* ---------- Home · Today card ---------- */

    function renderTodayCard() {
        var card = $('todayCard');
        if (!card) return;

        var dateEl = $('todayDate');
        if (dateEl) {
            dateEl.textContent = new Date().toLocaleDateString('en-US', {
                weekday: 'long', month: 'long', day: 'numeric'
            });
        }

        var ev = nextEvent();
        var evValue = $('todayEventValue');
        var evNote = $('todayEventNote');
        if (evValue) {
            if (ev) {
                evValue.textContent = ev.title;
                evNote.textContent = eventDateLabel(ev.date) + (ev.location ? ' · ' + ev.location : '');
            } else if (state.eventsFailed || state.events) {
                evValue.textContent = 'No events planned';
                evNote.textContent = 'Add one on the calendar';
            } else {
                evValue.textContent = 'Checking the calendar…';
                evNote.textContent = '';
            }
        }

        var birthdays = birthdayList();
        var bdValue = $('todayBirthdayValue');
        var bdNote = $('todayBirthdayNote');
        if (bdValue) {
            if (birthdays.length) {
                bdValue.textContent = birthdays[0].name;
                bdNote.textContent = shortDate(birthdays[0].info.date) + ' · ' + daysLabel(birthdays[0].info.days);
            } else {
                bdValue.textContent = 'No birthdays soon';
                bdNote.textContent = 'Add yours in your profile';
            }
        }

        var wallValue = $('todayWallValue');
        var wallNote = $('todayWallNote');
        if (wallValue) {
            var notes = parseInt(($('fwCount') || {}).textContent, 10);
            var highlights = parseInt(($('highlightCountBadge') || {}).textContent, 10);
            wallValue.textContent = (isNaN(notes) ? 0 : notes) + (notes === 1 ? ' note pinned' : ' notes pinned');
            wallNote.textContent = (isNaN(highlights) ? 0 : highlights) +
                (highlights === 1 ? ' highlight this week' : ' highlights this week');
        }

        card.hidden = false;
    }

    /* ---------- Dashboard · right rail ---------- */

    function renderRail() {
        var rail = $('dashRail');
        if (!rail) return;

        var eventBox = $('railEvent');
        if (eventBox) {
            var ev = nextEvent();
            if (ev) {
                eventBox.innerHTML =
                    '<a class="rail-event" href="calendar.html">' +
                        '<span class="rail-event-date">' +
                            '<span class="rail-event-day">' + esc(ev.date.getDate()) + '</span>' +
                            '<span class="rail-event-month">' +
                                esc(ev.date.toLocaleDateString('en-US', { month: 'short' })) +
                            '</span>' +
                        '</span>' +
                        '<span class="rail-event-info">' +
                            '<strong>' + esc(ev.title) + '</strong>' +
                            '<span>' + esc(eventDateLabel(ev.date).split(' · ')[1] || '') +
                                (ev.location ? ' · ' + esc(ev.location) : '') + '</span>' +
                        '</span>' +
                    '</a>' +
                    '<a class="rail-link" href="calendar.html">Open the calendar <i class="fas fa-arrow-right"></i></a>';
            } else {
                eventBox.innerHTML = '<p class="rail-empty">' +
                    (state.eventsFailed || state.events
                        ? 'No upcoming events yet.'
                        : 'Checking the calendar…') +
                    '</p>';
            }
        }

        var bdBox = $('railBirthdays');
        if (bdBox) {
            var birthdays = birthdayList().slice(0, 3);
            if (birthdays.length) {
                bdBox.innerHTML = birthdays.map(function (row) {
                    return '<a class="rail-person" href="calendar.html#birthday=' + encodeURIComponent(row.uid) + '">' +
                        '<span class="rail-avatar">' + esc(initials(row.name)) + '</span>' +
                        '<span class="rail-person-info">' +
                            '<strong>' + esc(row.name) + '</strong>' +
                            '<span>' + esc(shortDate(row.info.date)) + '</span>' +
                        '</span>' +
                        '<span class="rail-when">' + esc(compactDays(row.info.days)) + '</span>' +
                    '</a>';
                }).join('');
            } else {
                bdBox.innerHTML = '<p class="rail-empty">No birthdays in the squad yet.</p>';
            }
        }

        var onlineBox = $('railOnline');
        if (onlineBox) {
            var online = onlineMembers();
            if (!online) {
                onlineBox.innerHTML = '<p class="rail-empty">Presence is unavailable right now.</p>';
            } else if (online.length) {
                var shown = online.slice(0, 5);
                var extra = online.length - shown.length;
                onlineBox.innerHTML =
                    '<div class="rail-online-head">' +
                        '<span class="rail-online-dot"></span>' +
                        '<strong>' + online.length + (online.length === 1 ? ' member online' : ' members online') + '</strong>' +
                    '</div>' +
                    '<div class="rail-online-list">' + shown.map(function (row) {
                        return '<span class="rail-chip">' + esc(row.name.split(' ')[0]) + '</span>';
                    }).join('') + (extra > 0 ? '<span class="rail-chip rail-chip-more">+' + extra + '</span>' : '') +
                    '</div>';
            } else {
                onlineBox.innerHTML = '<p class="rail-empty">Nobody is online right now.</p>';
            }
        }

        rail.hidden = false;
    }

    /* ---------- Profile · stat row ---------- */

    function fieldValue(id) {
        var el = $(id);
        return el && typeof el.value === 'string' ? el.value.trim() : '';
    }

    function birthdayText(raw) {
        if (!raw) return '';
        var parts = raw.split('-');
        if (parts.length !== 3) return raw;
        var date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
        if (isNaN(date.getTime())) return raw;
        return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    }

    function locationText() {
        var select = $('location') || $('locationSelect');
        if (select && select.value && select.value !== 'custom') {
            var option = select.options[select.selectedIndex];
            var label = option ? option.textContent.replace(/📍\s*/g, '').trim() : '';
            if (label) return label;
        }
        return fieldValue('customLocation');
    }

    function renderProfileStats() {
        if (!$('profileStats')) return;
        var set = function (id, value) {
            var el = $(id);
            if (el) el.textContent = value || '—';
        };
        set('statBirthday', birthdayText(fieldValue('birthday')));
        set('statLocation', locationText());
        set('statOccupation', fieldValue('occupation'));
    }

    function renderAll() {
        renderTodayCard();
        renderRail();
        renderProfileStats();
    }

    /* ---------- boot ---------- */

    function boot() {
        if (!$('todayCard') && !$('dashRail') && !$('profileStats')) return;

        renderAll();
        if ($('todayCard') || $('dashRail')) loadEvents();

        /* The profile form is filled after auth resolves; keep the row in
           step with the fields instead of waiting for a save. */
        ['birthday', 'occupation', 'customLocation', 'location', 'locationSelect']
            .forEach(function (id) {
                var el = $(id);
                if (!el) return;
                el.addEventListener('input', renderProfileStats);
                el.addEventListener('change', renderProfileStats);
            });

        /* Members arrive from their own listener, presence ticks in later
           and the profile form is filled after auth resolves; a few quiet
           re-reads pick all three up without a timer loop. */
        [500, 1600, 3500, 6000, 10000].forEach(function (ms) { setTimeout(renderAll, ms); });

        /* Saving also writes the fields from JS, which fires no input
           event, so the row re-reads once the save has landed. */
        var form = document.querySelector('.profile-form');
        if (form) {
            form.addEventListener('submit', function () {
                setTimeout(renderProfileStats, 1500);
            });
            form.addEventListener('reset', function () {
                setTimeout(renderProfileStats, 300);
            });
        }

        if (window.TimawaPresence && typeof window.TimawaPresence.subscribe === 'function') {
            window.TimawaPresence.subscribe(renderAll);
        }

        try {
            if (typeof auth !== 'undefined' && auth && typeof auth.onAuthStateChanged === 'function') {
                auth.onAuthStateChanged(function () { setTimeout(renderAll, 900); });
            }
        } catch (e) { /* signed-out visitors keep the public view */ }

        ['fwCount', 'highlightCountBadge'].forEach(function (id) {
            var el = $(id);
            if (!el || typeof MutationObserver === 'undefined') return;
            new MutationObserver(renderAll).observe(el, { childList: true, characterData: true, subtree: true });
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', boot);
    } else {
        boot();
    }
})();

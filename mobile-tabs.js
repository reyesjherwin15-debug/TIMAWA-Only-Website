/* ================================================================
   mobile-tabs.js — the phone bottom bar from the approved boards

   It appends one <nav class="tabbar"> to the page (Home / Calendar /
   Feed / Me) and marks the current page. Nothing else is touched: the
   burger drawer, the navbar and every link in it still work, so this is
   a second route to the four main pages rather than a replacement.

   CSS lives in ui-refresh.css under "phone tab bar" and only applies at
   768 px and below, so desktop never sees the bar.
   ================================================================ */
(function () {
    'use strict';

    var TABS = [
        { href: 'index.html', icon: 'fa-house', label: 'Home', pages: ['index.html', ''] },
        { href: 'calendar.html', icon: 'fa-calendar-days', label: 'Calendar', pages: ['calendar.html'] },
        { href: 'dashboard.html', icon: 'fa-comments', label: 'Feed', pages: ['dashboard.html'] },
        { href: 'profile.html', icon: 'fa-user', label: 'Me', pages: ['profile.html'] }
    ];

    function currentPage() {
        var file = location.pathname.split('/').pop() || '';
        return file.toLowerCase();
    }

    function build() {
        if (document.querySelector('.tabbar')) return;
        var page = currentPage();
        var nav = document.createElement('nav');
        nav.className = 'tabbar';
        nav.setAttribute('aria-label', 'Primary');

        TABS.forEach(function (tab) {
            var link = document.createElement('a');
            link.href = tab.href;
            if (tab.pages.indexOf(page) > -1) {
                link.className = 'active';
                link.setAttribute('aria-current', 'page');
            }
            link.innerHTML = '<i class="fas ' + tab.icon + '" aria-hidden="true"></i><span>' +
                tab.label + '</span>';
            nav.appendChild(link);
        });

        document.body.appendChild(nav);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', build);
    } else {
        build();
    }
})();

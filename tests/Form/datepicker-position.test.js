const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { JSDOM } = require('jsdom');

const root = path.join(__dirname, '../..');
const read = name => fs.readFileSync(path.join(root, 'resources/assets', name), 'utf8');

function page(html) {
    const w = new JSDOM(html, {
        runScripts: 'outside-only', url: 'http://localhost/admin/items', pretendToBeVisual: true,
    }).window;
    for (const asset of ['AdminLTE/plugins/jQuery/jQuery-2.1.4.min.js',
        'laravel-admin/flatpickr-local.js', 'laravel-admin/flatpickr-locales.js',
        'laravel-admin/datepicker.js']) {
        w.eval(read(asset));
    }
    w.finish = () => { w.$.admin.datepicker.destroy(); w.close(); };
    return w;
}

function layout(w, input, calendar, options) {
    Object.defineProperty(w, 'innerHeight', {value: options.viewport, configurable: true});
    input.getBoundingClientRect = () => ({
        top: options.top, bottom: options.bottom, left: options.left,
        right: options.left + options.width, width: options.width,
        height: options.bottom - options.top,
    });
    Object.defineProperty(calendar, 'offsetHeight', {value: options.height, configurable: true});
    Object.defineProperty(calendar, 'offsetWidth', {value: options.width, configurable: true});
}

test('non-modal calendars mount on body so table and dropdown containers cannot clip them', () => {
    const w = page(`<div class="table-responsive"><div class="dropdown open"><ul class="dropdown-menu">
        <li><input id="date" name="date"></li></ul></div></div>`);
    try {
        const picker = w.$.admin.datepicker.init(w.document.querySelector('#date'), {
            format: 'YYYY-MM-DD HH:mm:ss',
        });
        assert.equal(picker.instance.calendarContainer.parentNode, w.document.body);
    } finally { w.finish(); }
});

test('modal calendars stay in their dialog so Bootstrap focus handling is unchanged', () => {
    const w = page('<div class="modal"><div class="modal-dialog"><form><input id="date"></form></div></div>');
    try {
        const input = w.document.querySelector('#date');
        const picker = w.$.admin.datepicker.init(input, {format: 'YYYY-MM-DD'});
        assert.equal(picker.instance.calendarContainer.parentNode, input.parentNode);
    } finally { w.finish(); }
});

test('a calendar with no room above or below still opens downward', () => {
    const w = page('<form><input id="date"></form>');
    try {
        const input = w.document.querySelector('#date');
        const picker = w.$.admin.datepicker.init(input, {format: 'YYYY-MM-DD HH:mm:ss'});
        const calendar = picker.instance.calendarContainer;
        layout(w, input, calendar, {
            viewport: 400, top: 230, bottom: 250, left: 100, width: 110, height: 330,
        });
        picker.show();
        assert.equal(parseFloat(calendar.style.top), 252);
        assert.equal(calendar.classList.contains('arrowTop'), true);
    } finally { w.finish(); }
});

test('a calendar flips upward only when the lower side does not fit and the upper side does', () => {
    const w = page('<form><input id="date"></form>');
    try {
        const input = w.document.querySelector('#date');
        const picker = w.$.admin.datepicker.init(input, {format: 'YYYY-MM-DD HH:mm:ss'});
        const calendar = picker.instance.calendarContainer;
        layout(w, input, calendar, {
            viewport: 400, top: 350, bottom: 370, left: 100, width: 110, height: 300,
        });
        picker.show();
        assert.equal(parseFloat(calendar.style.top), 48);
        assert.equal(calendar.classList.contains('arrowBottom'), true);
    } finally { w.finish(); }
});

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { JSDOM } = require('jsdom');

for (const status of [true, false]) {
    test(`tool form ${status ? 'closes and refreshes after success' : 'stays open after failure'}`, async () => {
        const dom = new JSDOM('<a data-admin-action="ticket" data-admin-mode="form" data-admin-keyed="0" data-admin-load="/load" data-admin-execute="/execute">Tool</a>', {
            url: 'http://localhost/', runScripts: 'outside-only',
        });
        try {
            const window = dom.window;
            window.eval(fs.readFileSync(path.join(__dirname, '../../resources/assets/AdminLTE/plugins/jQuery/jQuery-2.1.4.min.js'), 'utf8'));
            const $ = window.jQuery;
            let hides = 0, refreshes = 0, notifications = 0;
            const timers = [];
            window.setTimeout = callback => { timers.push(callback); };
            $.fn.modal = function (command) {
                if (command === 'hide') {
                    const event = $.Event('hide.bs.modal');
                    this.trigger(event);
                    assert.equal(event.isDefaultPrevented(), false);
                    hides++;
                    this.trigger('hidden.bs.modal');
                }
                return this;
            };
            $.fn.button = function () { return this; };
            $.admin = {
                token: 'csrf', isResponseError: data => data.status === false,
                responseMessage: () => '',
                toastr: {
                    success: () => { notifications++; },
                    error: () => { notifications++; },
                },
                reload: () => { refreshes++; },
            };
            $.ajax = options => Promise.resolve(options.url === '/load' ? {
                mode: 'form', ticket: 'execution', assets: {},
                html: '<div class="modal" id="tool-form"><div class="modal-dialog"><form><div class="modal-body"><input name="title"></div><button type="submit">Save</button></form></div></div>',
            } : {
                status, then: { action: 'refresh', value: true },
                toastr: { type: status ? 'success' : 'error', content: 'Result' },
            });
            window.eval(fs.readFileSync(path.join(__dirname, '../../resources/assets/actions.js'), 'utf8'));
            $('a').trigger('click');
            await new Promise(resolve => setImmediate(resolve));
            assert.equal($('#tool-form form').length, 1);
            $('#tool-form form').trigger('submit');
            await new Promise(resolve => setImmediate(resolve));
            assert.equal(hides, status ? 1 : 0);
            assert.equal(notifications, 1);
            assert.equal(refreshes, 0);
            timers.forEach(callback => callback());
            assert.equal(refreshes, status ? 1 : 0);
            assert.equal($('#tool-form form').length, status ? 0 : 1);
        } finally {
            dom.window.close();
        }
    });
}

test('toolbar actions do not send a placeholder key as a record selection', async () => {
    const dom = new JSDOM('<a data-admin-action="ticket" data-admin-mode="dialog" data-admin-keyed="0" data-admin-load="/load" data-admin-execute="/execute" data-_key="0">Tool</a>', {
        url: 'http://localhost/', runScripts: 'outside-only',
    });
    try {
        const window = dom.window;
        window.eval(fs.readFileSync(path.join(__dirname, '../../resources/assets/AdminLTE/plugins/jQuery/jQuery-2.1.4.min.js'), 'utf8'));
        const $ = window.jQuery;
        let loadData;
        $.admin = {
            token: 'csrf', isResponseError: data => data.status === false,
            responseMessage: () => '', toastr: { error: message => assert.fail(message) },
            swal: () => Promise.resolve({}),
        };
        $.ajax = options => {
            loadData = options.data;
            return Promise.resolve({ mode: 'dialog', ticket: 'execution', settings: { title: 'Tool' }, assets: {} });
        };
        window.eval(fs.readFileSync(path.join(__dirname, '../../resources/assets/actions.js'), 'utf8'));
        $('a').trigger('click');
        await new Promise(resolve => setTimeout(resolve, 0));

        assert.equal(loadData._key.length, 0);
    } finally {
        dom.window.close();
    }
});

test('action success dialog follows confirmation and refresh waits for acknowledgement', async () => {
    const dom = new JSDOM('<a data-admin-action="ticket" data-admin-mode="dialog" data-admin-execute="/action" data-admin-dialog="{}">Run</a>', {
        url: 'http://localhost/', runScripts: 'outside-only',
    });
    try {
        const window = dom.window;
        window.eval(fs.readFileSync(path.join(__dirname, '../../resources/assets/AdminLTE/plugins/jQuery/jQuery-2.1.4.min.js'), 'utf8'));
        const $ = window.jQuery;
        const dialogs = [];
        let confirmationClosed = false, refreshes = 0;
        $.admin = {
            token: 'csrf', isResponseError: data => data.status === false,
            responseMessage: () => '', toastr: { error: message => assert.fail(message) },
            reload: options => { assert.equal(options.adminLoading, false); refreshes++; },
            swal(settings) {
                if (dialogs.length) assert.equal(confirmationClosed, true);
                let resolve;
                const promise = new Promise(done => { resolve = done; });
                dialogs.push({ settings, resolve });
                return promise;
            },
        };
        $.ajax = () => Promise.resolve({ status: true, swal: { title: 'Saved', type: 'success' }, then: { action: 'refresh' } });
        window.eval(fs.readFileSync(path.join(__dirname, '../../resources/assets/actions.js'), 'utf8'));
        $('a').trigger('click');
        const result = await dialogs[0].settings.preConfirm(true);
        assert.equal(dialogs.length, 1);
        assert.equal(refreshes, 0);
        confirmationClosed = true;
        dialogs[0].resolve({ value: result });
        await new Promise(resolve => setImmediate(resolve));
        assert.equal(dialogs.length, 2);
        assert.equal(dialogs[1].settings.title, 'Saved');
        assert.equal(refreshes, 0);
        dialogs[1].resolve({ value: true });
        await new Promise(resolve => setImmediate(resolve));
        assert.equal(refreshes, 1);
    } finally {
        dom.window.close();
    }
});

test('a failed dialog action shows its result popup after the confirmation closes', async () => {
    const dom = new JSDOM('<a data-admin-action="ticket" data-admin-mode="dialog" data-admin-execute="/action" data-admin-dialog="{}">Generate</a>', {
        url: 'http://localhost/', runScripts: 'outside-only',
    });
    try {
        const window = dom.window;
        window.eval(fs.readFileSync(path.join(__dirname, '../../resources/assets/AdminLTE/plugins/jQuery/jQuery-2.1.4.min.js'), 'utf8'));
        const $ = window.jQuery;
        const dialogs = [];
        let confirmationClosed = false, refreshes = 0, toasts = 0;
        $.admin = {
            token: 'csrf', isResponseError: data => data.status === false,
            responseMessage: () => '',
            toastr: { error: () => { toasts++; }, success: () => { toasts++; } },
            reload: () => { refreshes++; },
            swal(settings) {
                if (dialogs.length) assert.equal(confirmationClosed, true, 'The result cannot open while the confirmation is still on screen');
                let resolve;
                const promise = new Promise(done => { resolve = done; });
                dialogs.push({ settings, resolve });
                return promise;
            },
        };
        $.ajax = () => Promise.resolve({
            status: false,
            swal: { type: 'error', title: '报告尚未完成，无法生成PDF报告' },
            then: { action: 'refresh', value: true },
        });
        window.eval(fs.readFileSync(path.join(__dirname, '../../resources/assets/actions.js'), 'utf8'));
        $('a').trigger('click');

        const result = await dialogs[0].settings.preConfirm(true);
        assert.equal(dialogs.length, 1);
        assert.equal(refreshes, 0);
        confirmationClosed = true;
        dialogs[0].resolve({ value: result });
        await new Promise(resolve => window.setTimeout(resolve, 0));

        assert.equal(dialogs.length, 2, 'The failure message must reach the user');
        assert.equal(dialogs[1].settings.type, 'error');
        assert.equal(dialogs[1].settings.title, '报告尚未完成，无法生成PDF报告');
        assert.equal(toasts, 0, 'A shown dialog does not also raise a toast');
        assert.equal(refreshes, 0, 'A failed action does not refresh the page');

        dialogs[1].resolve({ value: true });
        await new Promise(resolve => window.setTimeout(resolve, 0));
        assert.equal(refreshes, 0);
    } finally {
        dom.window.close();
    }
});

test('a dialog result waits for the previous popup container to leave the DOM', async () => {
    const dom = new JSDOM('<a data-admin-action="ticket" data-admin-mode="dialog" data-admin-execute="/action" data-admin-dialog="{}">Run</a>', {
        url: 'http://localhost/', runScripts: 'outside-only',
    });
    try {
        const window = dom.window;
        window.eval(fs.readFileSync(path.join(__dirname, '../../resources/assets/AdminLTE/plugins/jQuery/jQuery-2.1.4.min.js'), 'utf8'));
        const $ = window.jQuery;
        const dialogs = [];
        const container = window.document.createElement('div');
        container.className = 'swal2-container';
        window.document.body.appendChild(container);
        $.admin = {
            token: 'csrf', isResponseError: data => data.status === false,
            responseMessage: () => '', toastr: { error: () => assert.fail('unexpected toast') },
            swal(settings) {
                let resolve;
                const promise = new Promise(done => { resolve = done; });
                dialogs.push({ settings, resolve });
                return promise;
            },
        };
        $.ajax = () => Promise.resolve({ status: true, swal: { type: 'success', title: 'Done' }, then: {} });
        window.eval(fs.readFileSync(path.join(__dirname, '../../resources/assets/actions.js'), 'utf8'));
        $('a').trigger('click');
        const result = await dialogs[0].settings.preConfirm(true);
        dialogs[0].resolve({ value: result });

        await new Promise(resolve => window.setTimeout(resolve, 40));
        assert.equal(dialogs.length, 1, 'The result waits while the confirmation container is attached');

        container.remove();
        await new Promise(resolve => window.setTimeout(resolve, 40));
        assert.equal(dialogs.length, 2);
        assert.equal(dialogs[1].settings.title, 'Done');
        dialogs[1].resolve({ value: true });
    } finally {
        dom.window.close();
    }
});

test('an empty error dialog falls back to the response message', async () => {
    const dom = new JSDOM('<a data-admin-action="ticket" data-admin-mode="direct" data-admin-keyed="0" data-admin-execute="/action">Run</a>', {
        url: 'http://localhost/', runScripts: 'outside-only',
    });
    try {
        const window = dom.window;
        window.eval(fs.readFileSync(path.join(__dirname, '../../resources/assets/AdminLTE/plugins/jQuery/jQuery-2.1.4.min.js'), 'utf8'));
        const $ = window.jQuery;
        let shown;
        $.admin = {
            token: 'csrf', isResponseError: data => data.status === false,
            responseMessage: (data, fallback) => (data && data.message) || fallback,
            toastr: { error: () => assert.fail('unexpected toast') },
            swal: settings => { shown = settings; return Promise.resolve({ value: true }); },
        };
        $.ajax = () => Promise.resolve({ status: false, message: '报告尚未完成', swal: { type: 'error', title: '' } });
        window.eval(fs.readFileSync(path.join(__dirname, '../../resources/assets/actions.js'), 'utf8'));
        $('a').trigger('click');
        await new Promise(resolve => window.setTimeout(resolve, 0));
        assert.equal(shown.title, '报告尚未完成');
    } finally {
        dom.window.close();
    }
});

test('an empty success dialog is skipped instead of shown blank', async () => {
    const dom = new JSDOM('<a data-admin-action="ticket" data-admin-mode="direct" data-admin-keyed="0" data-admin-execute="/action">Run</a>', {
        url: 'http://localhost/', runScripts: 'outside-only',
    });
    try {
        const window = dom.window;
        window.eval(fs.readFileSync(path.join(__dirname, '../../resources/assets/AdminLTE/plugins/jQuery/jQuery-2.1.4.min.js'), 'utf8'));
        const $ = window.jQuery;
        let dialogs = 0, refreshes = 0;
        $.admin = {
            token: 'csrf', isResponseError: data => data.status === false,
            responseMessage: () => '', toastr: {},
            swal: () => { dialogs++; return Promise.resolve({ value: true }); },
            reload: () => { refreshes++; },
        };
        $.ajax = () => Promise.resolve({ status: true, swal: { type: null, title: null }, then: { action: 'refresh' } });
        window.eval(fs.readFileSync(path.join(__dirname, '../../resources/assets/actions.js'), 'utf8'));
        $('a').trigger('click');
        await new Promise(resolve => window.setTimeout(resolve, 0));
        assert.equal(dialogs, 0, 'A dialog with no content is not a notification');
        assert.equal(refreshes, 1);
    } finally {
        dom.window.close();
    }
});

function actionPage(t, markup) {
    const dom = new JSDOM(markup, {url: 'http://localhost/', runScripts: 'outside-only'});
    t.after(() => dom.window.close());
    const window = dom.window;
    const load = name => window.eval(fs.readFileSync(path.join(__dirname, '../../resources/assets', name), 'utf8'));
    load('AdminLTE/plugins/jQuery/jQuery-2.1.4.min.js');
    const $ = window.jQuery;
    const toasts = [];
    $.admin = {
        token: 'csrf', isResponseError: data => data.status === false,
        responseMessage: (data, fallback) => (data && data.message) || fallback,
        toastr: {success: text => toasts.push(text), error: text => toasts.push(text)},
    };
    return {window, $, load, toasts};
}

const nextTurn = () => new Promise(resolve => setImmediate(resolve));

test('direct actions render structured results as text with ordered columns and a localized truncation count', async t => {
    const {window, $, load, toasts} = actionPage(t, `
        <meta name="admin-action-dialog-rows" content="展示前 :shown 条，共 :total 条。">
        <a data-admin-action="ticket" data-admin-mode="direct" data-admin-keyed="0" data-admin-execute="/action">Run</a>
    `);
    load('sweetalert2/dist/sweetalert2.min.js');
    window.scrollTo = () => {};
    const literal = '<b>Show as text</b>';
    let refreshes = 0;
    $.admin.reload = () => { refreshes++; };
    $.admin.swal = settings => window.swal({...settings, animation: false});
    $.ajax = () => Promise.resolve({
        status: true,
        dialog: {
            title: literal, text: literal, type: 'warning', confirmButtonText: literal,
            data: {
                summary: [{key: 'count', label: literal, value: 0}],
                table: {
                    columns: [
                        {key: 'order', label: literal}, {key: 'valid', label: 'Valid'},
                        {key: 'missing', label: 'Missing'}, {key: 'note', label: 'Note'},
                    ],
                    rows: [{valid: false, note: null, order: '0007'}],
                    totalRows: 247,
                },
            },
        },
        swal: {title: 'Legacy popup'}, toastr: {type: 'success', content: 'Legacy toast'},
        then: {action: 'refresh'},
    });
    load('actions.js');
    $('a').trigger('click');
    await nextTurn();

    const popup = $('.swal2-popup');
    assert.equal(popup.length, 1);
    assert.equal(popup.find('.swal2-title')[0].innerText, literal);
    assert.equal(popup.find('.swal2-confirm').text(), literal);
    assert.equal(popup.find('.swal2-content p').text(), literal);
    assert.equal(popup.find('dt').text(), literal);
    assert.equal(popup.find('dd').text(), '0');
    assert.deepEqual(Array.from(popup.find('th'), cell => cell.textContent), [literal, 'Valid', 'Missing', 'Note']);
    assert.deepEqual(Array.from(popup.find('td'), cell => cell.textContent), ['0007', 'false', '—', '—']);
    assert.equal(popup.find('caption').text(), '展示前 1 条，共 247 条。');
    assert.equal(popup.find('b').length, 0);
    assert.deepEqual(toasts, []);
    assert.equal(refreshes, 0);
    window.swal.clickConfirm();
    await nextTurn();
    assert.equal(refreshes, 1);
});

test('empty and invalid dialog blocks fall back while an independent valid block still renders', async t => {
    const {$, load, toasts} = actionPage(t, '<a data-admin-action="ticket" data-admin-mode="direct" data-admin-execute="/action">Run</a>');
    const shown = [];
    const invalidData = {
        summary: [],
        table: {columns: [{key: 'x', label: 'X'}, {key: 'x', label: 'Duplicate'}], rows: [{x: 1}]},
    };
    const legacyPopup = {type: 'success', title: 'Legacy popup'};
    const legacyToast = {type: 'success', content: 'Legacy toast'};
    const results = [
        {dialog: {data: invalidData}, swal: legacyPopup, toastr: legacyToast},
        {dialog: {title: '  ', data: invalidData}, swal: {}, toastr: legacyToast},
        {dialog: {data: {...invalidData, summary: [{key: 'x', label: 'Summary', value: false}]}}, toastr: legacyToast},
    ];
    $.admin.swal = settings => { shown.push(settings); return Promise.resolve({}); };
    $.ajax = () => Promise.resolve({status: true, ...results.shift()});
    load('actions.js');
    for (let i = 0; i < 3; i++) {
        $('a').trigger('click');
        await nextTurn();
    }

    assert.equal(shown.length, 2);
    assert.strictEqual(shown[0], legacyPopup);
    assert.equal(shown[1].type, 'success');
    assert.equal($(shown[1].html).find('dd').text(), 'false');
    assert.equal($(shown[1].html).find('table').length, 0);
    assert.deepEqual(toasts, ['Legacy toast']);
});

for (const status of [true, false]) {
    test(`structured ${status ? 'success' : 'failure'} follows the confirmation popup`, async t => {
        const {$, load, toasts} = actionPage(t, '<a data-admin-action="ticket" data-admin-mode="dialog" data-admin-execute="/action" data-admin-dialog="{}">Run</a>');
        const dialogs = [];
        let refreshes = 0;
        $.admin.reload = () => { refreshes++; };
        $.admin.swal = settings => new Promise(resolve => dialogs.push({settings, resolve}));
        $.ajax = () => Promise.resolve({
            status, dialog: {title: 'Result'}, then: {action: 'refresh'},
        });
        load('actions.js');
        $('a').trigger('click');
        const container = $('<div class="swal2-container">').appendTo('body');
        const submitted = await dialogs[0].settings.preConfirm(true);
        assert.equal(dialogs.length, 1);
        dialogs[0].resolve({value: submitted});
        await nextTurn();
        assert.equal(dialogs.length, 1);

        container.remove();
        await nextTurn();
        assert.equal(dialogs.length, 2);
        assert.equal(dialogs[1].settings.titleText, 'Result');
        assert.equal(dialogs[1].settings.type, status ? 'success' : 'error');
        assert.equal(refreshes, 0);
        const resultContainer = $('<div class="swal2-container">').appendTo('body');
        dialogs[1].resolve({value: true});
        await nextTurn();
        assert.equal(refreshes, 0);
        resultContainer.remove();
        await nextTurn();
        assert.equal(refreshes, status ? 1 : 0);
        assert.deepEqual(toasts, []);
    });
}

for (const outcome of ['success', 'failure', 'validation']) {
    test(`a form handles a structured result after ${outcome}`, async t => {
        const {$, load, toasts} = actionPage(t, '<a data-admin-action="ticket" data-admin-mode="form" data-admin-load="/load" data-admin-execute="/execute">Run</a>');
        const dialogs = [];
        let hiding = false, refreshes = 0;
        $.fn.modal = function (command) {
            if (command === 'hide') {
                const event = $.Event('hide.bs.modal');
                this.trigger(event);
                assert.equal(event.isDefaultPrevented(), false);
                hiding = true;
            }
            return this;
        };
        $.fn.button = function () { return this; };
        $.admin.swal = settings => new Promise(resolve => dialogs.push({settings, resolve}));
        $.admin.reload = () => { refreshes++; };
        $.ajax = options => {
            if (options.url === '/load') return Promise.resolve({
                mode: 'form', ticket: 'execution', assets: {},
                html: '<div class="modal" id="tool-form"><div class="modal-dialog"><form><div class="form-group"><input name="title"></div></form></div></div>',
            });
            if (outcome === 'validation') return Promise.reject({
                status: 422, responseJSON: {errors: {title: ['Title is invalid']}, message: 'Title is invalid', dialog: {title: 'Result'}},
            });
            return Promise.resolve({
                status: outcome === 'success', dialog: {title: 'Result'}, then: {action: 'refresh'},
            });
        };
        load('actions.js');
        $('a').trigger('click');
        await nextTurn();
        const form = $('#tool-form');
        form.find('input').val('Keep this value');
        form.find('form').trigger('submit');
        await nextTurn();

        if (outcome === 'success') {
            assert.equal(hiding, true);
            assert.equal(dialogs.length, 0);
            form.trigger('hidden.bs.modal');
            assert.equal(form.find('form').length, 0);
            assert.equal(dialogs.length, 1);
            assert.equal(refreshes, 0);
            dialogs[0].resolve({value: true});
            await nextTurn();
            assert.equal(refreshes, 1);
        } else {
            assert.equal(hiding, false);
            assert.equal(form.find('input').val(), 'Keep this value');
            if (outcome === 'failure') {
                assert.equal(dialogs.length, 1);
                assert.strictEqual(dialogs[0].settings.target, form[0]);
                dialogs[0].resolve({value: true});
                await nextTurn();
                assert.deepEqual(toasts, []);
            } else {
                assert.equal(dialogs.length, 0);
                assert.equal(form.find('.help-block').text(), 'Title is invalid');
                assert.deepEqual(toasts, ['Title is invalid']);
            }
            assert.equal(refreshes, 0);
        }
    });
}

test('fallback action errors include the HTTP status or transport error', async () => {
    for (const [failure, expected] of [
        [{status: 502, statusText: 'Bad Gateway'}, 'HTTP 502'],
        [{status: 0, statusText: 'error'}, 'network error'],
        [{status: 0, statusText: 'timeout'}, 'timeout'],
        [{status: 200, statusText: 'parsererror'}, 'invalid JSON response'],
    ]) {
        const dom = new JSDOM('<a data-admin-action="ticket" data-admin-mode="direct" data-admin-keyed="0" data-admin-execute="/action">Run</a>', {
            url: 'http://localhost/', runScripts: 'outside-only',
        });
        try {
            const window = dom.window;
            window.eval(fs.readFileSync(path.join(__dirname, '../../resources/assets/AdminLTE/plugins/jQuery/jQuery-2.1.4.min.js'), 'utf8'));
            const $ = window.jQuery;
            let shown;
            $.admin = {
                token: 'csrf', isResponseError: data => data.status === false,
                responseMessage: () => '',
                toastr: {error: message => { shown = message; }},
            };
            $.ajax = () => Promise.reject(failure);
            window.eval(fs.readFileSync(path.join(__dirname, '../../resources/assets/actions.js'), 'utf8'));
            $('a').trigger('click');
            await new Promise(resolve => setImmediate(resolve));

            assert.ok(shown.includes(expected), shown);
        } finally {
            dom.window.close();
        }
    }
});

test('resource delete confirmation posts multipart data with the DELETE override and signed ticket', async () => {
    const dom = new JSDOM('<a data-admin-action="signed" data-admin-mode="dialog" data-admin-execute="/admin/records/7" data-admin-method="DELETE" data-admin-dialog="{}" data-_key="7">Delete</a>', {
        url: 'http://localhost/admin/records', runScripts: 'outside-only',
    });
    try {
        const window = dom.window;
        window.eval(fs.readFileSync(path.join(__dirname, '../../resources/assets/AdminLTE/plugins/jQuery/jQuery-2.1.4.min.js'), 'utf8'));
        const $ = window.jQuery;
        let settings, sent;
        $.admin = {
            token: 'csrf', isResponseError: data => data.status === false,
            responseMessage: () => '', toastr: { error: message => assert.fail(message) },
            swal: value => { settings = value; return new Promise(() => {}); },
        };
        $.ajax = options => { sent = options; return Promise.resolve({status: true}); };
        window.eval(fs.readFileSync(path.join(__dirname, '../../resources/assets/actions.js'), 'utf8'));
        $('a').trigger('click');
        await settings.preConfirm(true);
        assert.equal(sent.url, '/admin/records/7');
        assert.equal(sent.method, 'POST');
        assert.equal(sent.contentType, false);
        assert.equal(sent.data.get('_method'), 'DELETE');
        assert.equal(sent.data.get('_token'), 'csrf');
        assert.equal(sent.data.get('_action_token'), 'signed');
        assert.equal(sent.data.get('_key[0]'), '7');
    } finally {
        dom.window.close();
    }
});

for (const command of ['open', 'download']) {
    test(`a structured ${command} runs only on explicit acknowledgement`, async t => {
        const {window, $, load} = actionPage(t, '<a data-admin-action="ticket" data-admin-mode="direct" data-admin-execute="/action">Run</a>');
        const openings = [];
        window.open = (...args) => openings.push(args);
        load('sweetalert2/dist/sweetalert2.min.js');
        window.scrollTo = () => {};
        $.admin.swal = settings => window.swal({...settings, animation: false});
        $.ajax = () => Promise.resolve({status: true, dialog: {title: 'Result'}, then: {action: command, value: '/result'}});
        load('actions.js');
        $('a').trigger('click');
        await nextTurn();
        const esc = new window.KeyboardEvent('keydown', {key: 'Escape', bubbles: true});
        $('.swal2-popup')[0].dispatchEvent(esc);
        await nextTurn();
        assert.equal($('.swal2-popup').length, 0);
        assert.deepEqual(openings, []);

        $('a').trigger('click');
        await nextTurn();
        window.swal.clickConfirm();
        await nextTurn();
        assert.deepEqual(openings, [['/result', '_blank', 'noopener']]);
    });
}

test('an action form does not submit when a field guard prevents submission', async t => {
    const {window, $, load} = actionPage(t, '<a data-admin-action="ticket" data-admin-mode="form" data-admin-load="/load" data-admin-execute="/execute">Run</a>');
    let writes = 0;
    $.fn.modal = function () { return this; };
    $.fn.button = function () { return this; };
    $.ajax = options => {
        if (options.url === '/load') return Promise.resolve({
            mode: 'form', ticket: 'execution', assets: {},
            html: '<div class="modal" id="tool-form"><div class="modal-dialog"><form><input name="title"></form></div></div>',
        });
        writes++;
        return Promise.resolve({status: true});
    };
    load('actions.js');
    $('a').trigger('click');
    await nextTurn();
    window.document.addEventListener('submit', event => event.preventDefault(), {capture: true, once: true});
    $('#tool-form form')[0].dispatchEvent(new window.Event('submit', {bubbles: true, cancelable: true}));
    await nextTurn();
    assert.equal(writes, 0);
});

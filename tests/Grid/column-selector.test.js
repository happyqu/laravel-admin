const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { JSDOM } = require('jsdom');

const read = file => readFileSync(path.join(__dirname, '../..', file), 'utf8');
const jquery = read('resources/assets/AdminLTE/plugins/jQuery/jQuery-2.1.4.min.js');
const icheck = read('resources/assets/AdminLTE/plugins/iCheck/icheck.min.js');
const component = read('resources/views/components/grid-column-selector.blade.php');
const script = component.match(/<script>([\s\S]*?)<\/script>/)[1];
const preferenceScript = read('resources/views/partials/grid-column-preferences.blade.php')
    .match(/<script>([\s\S]*?)<\/script>/)[1];
const commentsParameter = `_columns_${'a'.repeat(64)}`;

function preferences(userId, initialGet = false) {
    return preferenceScript.replace('@json($columnPreferenceAccount)', JSON.stringify(userId))
        .replace("@json(request()->isMethod('GET'))", String(initialGet));
}

function page(t, { url = 'https://example.test/admin/records', userId = '3', stored = {} } = {}) {
    const selector = (parameter, columns) => `
        <div class="column-selector" data-column-parameter="${parameter}" data-column-defaults='${JSON.stringify(columns)}'>
            ${columns.map(name => `<input type="checkbox" class="column-select-item" value="${name}" checked>`).join('')}
            <button class="column-select-all">All</button>
            <button class="column-select-submit">Submit</button>
        </div>`;
    const { window } = new JSDOM(`<main id="admin-content">
        ${selector('_columns_default', ['title', 'content', 'email'])}
        ${selector(commentsParameter, ['id', 'comment'])}
    </main>`, { url, runScripts: 'outside-only' });
    t.after(() => window.close());
    window.eval(jquery);
    window.eval(icheck);
    const $ = window.jQuery;
    const redirects = [];
    $.admin = {
        redirect: url => redirects.push(new URL(url)),
    };
    for (const [key, value] of Object.entries(stored)) {
        window.localStorage.setItem(key, value);
    }
    window.eval(preferences(userId));
    window.eval(`(function () { ${script} })()`);

    return { $, redirects, window, storage: window.localStorage };
}

test('column choices are scoped to their account, list and grid', t => {
    const first = page(t, { url: 'https://example.test/admin/records?status=active' });
    first.$('[value="email"]').iCheck('uncheck');
    first.$('.column-select-submit').first().click();
    assert.equal(first.redirects[0].searchParams.get('_columns_default'), 'title,content');
    assert.equal(first.redirects[0].searchParams.get('status'), 'active');
    assert.equal(first.redirects[0].searchParams.has(commentsParameter), false);

    first.$('[value="comment"]').iCheck('uncheck');
    first.$('.column-select-submit').last().click();
    assert.equal(first.redirects[1].searchParams.get(commentsParameter), 'id');

    const stored = Object.fromEntries(Object.keys(first.storage).map(key => [key, first.storage.getItem(key)]));
    const cleanUrl = 'https://example.test/admin/records?page=2';
    const refreshed = page(t, { url: cleanUrl, stored });
    const preferredUrl = new URL(refreshed.window.adminGridColumns.withSavedColumns(cleanUrl));
    const params = preferredUrl.searchParams;
    assert.equal(params.get('_columns_default'), 'title,content');
    assert.equal(params.get(commentsParameter), 'id');
    assert.equal(params.get('page'), '2');

    const restored = page(t, { url: preferredUrl.href, stored });
    const otherUser = page(t, { userId: '4', stored });
    const otherList = 'https://example.test/admin/other';
    assert.equal(restored.window.adminGridColumns.withSavedColumns(preferredUrl.href), preferredUrl.href);
    assert.equal(otherUser.window.adminGridColumns.withSavedColumns(cleanUrl), cleanUrl);
    assert.equal(refreshed.window.adminGridColumns.withSavedColumns(otherList), otherList);

    restored.$('[value="email"]').iCheck('uncheck');
    restored.$('.column-select-all').first().click();
    restored.$('.column-select-submit').first().click();
    assert.equal(restored.redirects[0].searchParams.has('_columns_default'), false);
    assert.equal(restored.redirects[0].searchParams.get(commentsParameter), 'id');
    assert.deepEqual(Object.keys(restored.storage), Object.keys(stored).filter(key => key.includes(commentsParameter)));
});

test('a direct list visit corrects the URL before showing the document and avoids a redirect loop', t => {
    const url = 'https://example.test/admin/records';
    const { window } = page(t, { url, stored: {
        'laravel-admin.grid-columns.["3","/admin/records","_columns_default"]': '["title"]',
    } });
    const document = { documentElement: { style: {} } };
    const redirects = [];
    const initialWindow = {
        location: {
            href: url,
            origin: new URL(url).origin,
            replace(destination) {
                assert.equal(document.documentElement.style.visibility, 'hidden');
                redirects.push(destination);
            },
        },
        localStorage: window.localStorage,
        sessionStorage: window.sessionStorage,
        addEventListener() {},
    };
    const initialize = new Function('window', 'document', preferences('3', true));
    initialize(initialWindow, document);
    assert.deepEqual(redirects, [`${url}?_columns_default=title`]);

    document.documentElement.style.visibility = '';
    initialize(initialWindow, document);
    assert.equal(document.documentElement.style.visibility, '');
    assert.equal(redirects.length, 1);
});

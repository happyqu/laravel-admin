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

function page(t, { url = 'https://example.test/admin/records', userId = '3', stored = {} } = {}) {
    const selector = (parameter, columns) => `
        <div class="column-selector" data-column-parameter="${parameter}" data-column-defaults='${JSON.stringify(columns)}'>
            ${columns.map(name => `<input type="checkbox" class="column-select-item" value="${name}" checked>`).join('')}
            <button class="column-select-all">All</button>
            <button class="column-select-submit">Submit</button>
        </div>`;
    const { window } = new JSDOM(`<main id="admin-content">
        ${selector('_columns_default', ['title', 'content', 'email'])}
        ${selector('_columns_comments', ['id', 'comment'])}
    </main>`, { url, runScripts: 'outside-only' });
    t.after(() => window.close());
    window.eval(jquery);
    window.eval(icheck);
    const $ = window.jQuery;
    const redirects = [];
    const restores = [];
    $.admin = {
        user: { id: userId },
        redirect: url => redirects.push(new URL(url)),
        navigate: (url, options) => restores.push({ url: new URL(url), replace: options.replace }),
    };
    for (const [key, value] of Object.entries(stored)) {
        window.localStorage.setItem(key, value);
    }
    window.eval(`(function () { ${script} })()`);

    return { $, redirects, restores, storage: window.localStorage,
        ready: new Promise(resolve => window.setTimeout(resolve, 0)) };
}

test('column choices are saved locally and applied when a list is reopened without column parameters', async t => {
    const first = page(t, { url: 'https://example.test/admin/records?status=active' });
    first.$('[value="email"]').iCheck('uncheck');
    first.$('.column-select-submit').first().click();
    assert.equal(first.redirects[0].searchParams.get('_columns_default'), 'title,content');
    assert.equal(first.redirects[0].searchParams.get('status'), 'active');
    assert.equal(first.redirects[0].searchParams.has('_columns_comments'), false);

    first.$('[value="comment"]').iCheck('uncheck');
    first.$('.column-select-submit').last().click();
    assert.equal(first.redirects[1].searchParams.get('_columns_comments'), 'id');

    const stored = Object.fromEntries(Object.keys(first.storage).map(key => [key, first.storage.getItem(key)]));
    const refreshed = page(t, { url: 'https://example.test/admin/records?page=2', stored });
    await refreshed.ready;
    assert.equal(refreshed.restores.length, 1);
    assert.equal(refreshed.restores[0].replace, true);
    const params = refreshed.restores[0].url.searchParams;
    assert.equal(params.get('_columns_default'), 'title,content');
    assert.equal(params.get('_columns_comments'), 'id');
    assert.equal(params.get('page'), '2');

    const restored = page(t, { url: refreshed.restores[0].url.href, stored });
    const otherUser = page(t, { userId: '4', stored });
    const otherList = page(t, { url: 'https://example.test/admin/other', stored });
    await Promise.all([restored.ready, otherUser.ready, otherList.ready]);
    for (const view of [restored, otherUser, otherList]) {
        assert.deepEqual(view.restores, []);
    }

    restored.$('[value="email"]').iCheck('uncheck');
    restored.$('.column-select-all').first().click();
    restored.$('.column-select-submit').first().click();
    assert.equal(restored.redirects[0].searchParams.has('_columns_default'), false);
    assert.equal(restored.redirects[0].searchParams.get('_columns_comments'), 'id');
    assert.deepEqual(Object.keys(restored.storage), Object.keys(stored).filter(key => key.includes('_columns_comments')));
});

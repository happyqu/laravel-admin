const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');
const { JSDOM } = require('jsdom');

const template = fs.readFileSync('resources/views/grid/actions/dropdown.blade.php', 'utf8');
const script = template.split('<script>')[1].split('</script>')[0];

for (const [top, height, up, limit] of [[650, 240, true, 662], [40, 240, false, 715], [400, 900, true, 412]]) {
    test('grid dropdown at ' + top + ' with menu height ' + height, () => {
        const w = new JSDOM('<div class="table-responsive">' + template.split('<script>')[0] + '</div>',
            {runScripts: 'outside-only'}).window;
        w.eval(fs.readFileSync('resources/assets/AdminLTE/plugins/jQuery/jQuery-2.1.4.min.js', 'utf8'));
        w.eval(script);
        const action = w.$('.grid-dropdown-actions');
        const menu = action.children('.dropdown-menu')[0];
        action[0].getBoundingClientRect = () => ({top, bottom: top + 20});
        Object.defineProperty(menu, 'offsetHeight', {value: height});
        action.trigger('shown.bs.dropdown');
        assert.equal(menu.style.top, up ? 'auto' : '5px');
        assert.equal(menu.style.maxHeight, limit + 'px');
        assert.equal(menu.style.overflowY, 'auto');
        action.trigger('hidden.bs.dropdown');
        assert.equal(menu.style.maxHeight, '');
        assert.equal(action.parent()[0].style.overflow, '');
        w.close();
    });
}

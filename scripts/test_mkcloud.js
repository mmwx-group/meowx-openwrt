// Run with node scripts/test_mkcloud.js. LuCI RPC and DOM only. No router or network.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const src = fs.readFileSync(path.join(__dirname, '../luci-app-meowx/htdocs/luci-static/resources/tools/meowx.js'), 'utf8');
const calls = [];
const rpc = {
    declare: ({ method }) => async (...params) => {
        assert.equal(method, 'mkcloud');
        calls.push(params);
        return {
            success: true, enabled: params[0] === 'enable',
            products: params[0] === 'remove' ? [] : [{ hosting_id: '42' }]
        };
    }
};
function E(name, attrs, content) {
    return {
        name, attrs, content,
        addEventListener(event, callback) { this[event] = callback; },
        replaceChildren(...children) { this.content = children; }
    };
}
const tools = new Function('baseclass', 'rpc', 'E', '_', src)({ extend: (x) => x }, rpc, E, (x) => x);
const all = (node) => !node?.name ? [] : [node, ...(Array.isArray(node.content) ? node.content.flatMap(all) : [])];

(async () => {
    const card = tools.renderMkcloudCard({ products: [] });
    const find = (name, type) => all(card).find((n) => n.name === name && (n.attrs.type === type || n.content === type));
    assert.equal(find('input', 'checkbox').disabled, true);
    const id = find('input', 'text');
    const key = find('input', 'password');
    key.value = 'pwl_example123';
    id.value = 'https://other.invalid/index.php?m=provincewhitelist&hosting_id=42';
    find('button', 'Save').attrs.click();
    assert.equal(calls.length, 0);
    id.value = 'https://www.mkcloud.net/index.php?m=provincewhitelist&hosting_id=42';
    find('button', 'Save').attrs.click();
    await new Promise(setImmediate);
    assert.deepEqual(calls.shift(), ['set', '42', 'pwl_example123']);
    assert.ok(!JSON.stringify(card).includes('pwl_example123'));
    const enabled = find('input', 'checkbox');
    assert.equal(enabled.checked, false);
    enabled.checked = true;
    await enabled.change();
    assert.deepEqual(calls.shift(), ['enable', '', '']);
    await find('button', 'Whitelist now').attrs.click();
    assert.deepEqual(calls.shift(), ['report', '', '']);
    await find('button', 'Remove from this device').attrs.click();
    assert.deepEqual(calls.shift(), ['remove', '42', '']);
    assert.equal(find('input', 'checkbox').disabled, true);
    console.log('PASS Mkcloud LuCI add, reject foreign URL, enable, report, remove and key confinement');
})().catch((error) => { console.error(error); process.exitCode = 1; });

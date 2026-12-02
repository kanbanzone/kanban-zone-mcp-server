const { test } = require('node:test');
const assert = require('node:assert/strict');
const axios = require('axios');

const { initApiClient } = require('../src/client');
const { registerChecklistsTools } = require('../src/tools/checklists');

const tools = {};
registerChecklistsTools({
    registerTool: (name, definition, handler) => {
        tools[name] = { ...definition, handler };
    },
});

const mockApi = (t, data) => {
    process.env.KANBANZONE_API_KEY = 'a:b';
    initApiClient();
    const calls = [];
    t.mock.method(axios, 'request', async cfg => {
        calls.push(cfg);
        return { data };
    });
    return calls;
};

const CHECKLIST = '6700aabbccddeeff00112233';
const CARD = '6700aabbccddeeff00445566';

test('update_checklist hides a checklist through the API\'s isHidden', async t => {
    const calls = mockApi(t, { _id: CHECKLIST, isHidden: true });
    await tools.kanbanzone_update_checklist.handler({ id: CHECKLIST, is_hidden: true });

    assert.equal(calls[0].method, 'PATCH');
    assert.match(calls[0].url, /\/v1\/checklists\/6700aabbccddeeff00112233$/);
    assert.deepEqual(calls[0].data, { isHidden: true });
});

test('update_checklist leaves isHidden out unless is_hidden is given', async t => {
    const calls = mockApi(t, { _id: CHECKLIST });
    await tools.kanbanzone_update_checklist.handler({ id: CHECKLIST, title: 'QA tasks' });

    assert.deepEqual(calls[0].data, { title: 'QA tasks' });
});

test('list_card_checklists marks a hidden checklist', async t => {
    mockApi(t, {
        checklists: [
            { _id: 'c1', title: 'Design', isHidden: false, tasks: [] },
            { _id: 'c2', title: 'Ship', isHidden: true, tasks: [] },
        ],
    });
    const result = await tools.kanbanzone_list_card_checklists.handler({ id: CARD, response_format: 'markdown' });
    const text = result.content[0].text;

    assert.match(text, /## Design \(`c1`\)\n/);
    assert.match(text, /## Ship \(`c2`\) \(hidden\)/);
});

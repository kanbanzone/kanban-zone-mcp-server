const { test } = require('node:test');
const assert = require('node:assert/strict');
const axios = require('axios');

const { initApiClient } = require('../src/client');
const { registerCommentsTools } = require('../src/tools/comments');

const tools = {};
registerCommentsTools({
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

const CARD = '6700aabbccddeeff00112233';
const COMMENT = '6700aabbccddeeff00445566';
const TASK = '6700aabbccddeeff00778899';

test('create_comment sends the people to mention and the comment it replies to', async t => {
    const calls = mockApi(t, { _id: 'new' });
    await tools.kanbanzone_create_comment.handler({
        card: CARD,
        text: 'Fixed',
        mentions: ['ana@example.com'],
        parent: COMMENT,
    });

    assert.equal(calls[0].method, 'POST');
    assert.match(calls[0].url, /\/v1\/comments$/);
    assert.deepEqual(calls[0].data, {
        card: CARD,
        text: '<p>Fixed</p>',
        mentions: ['ana@example.com'],
        parent: COMMENT,
    });
});

test('create_comment leaves a note on a task', async t => {
    const calls = mockApi(t, { _id: 'new' });
    await tools.kanbanzone_create_comment.handler({ card: CARD, text: 'Done', task: TASK });

    assert.deepEqual(calls[0].data, { card: CARD, text: '<p>Done</p>', task: TASK });
});

test('create_comment names the comment it added, so that it can be replied to', async t => {
    mockApi(t, { _id: COMMENT });
    const result = await tools.kanbanzone_create_comment.handler({ card: CARD, text: 'Done' });

    assert.equal(result.content[0].text, `Comment \`${COMMENT}\` added to card ${CARD}.`);
});

test('list_card_comments shows who wrote each comment and what, with its replies under it', async t => {
    mockApi(t, [
        {
            _id: 'c1',
            author: 'ana@example.com',
            plainText: 'Two things:\nthe logo\nthe font',
            task: null,
            createdAt: '2026-12-25T10:00:00.000Z',
            replies: [
                { _id: 'r1', author: 'bob@example.com', plainText: 'On it', createdAt: '2026-12-25T11:00:00.000Z' },
            ],
        },
        {
            _id: 'c2',
            author: null,
            plainText: 'Checked',
            task: TASK,
            createdAt: '2026-12-24T10:00:00.000Z',
            replies: [],
        },
    ]);
    const result = await tools.kanbanzone_list_card_comments.handler({ id: CARD, response_format: 'markdown' });

    assert.equal(
        result.content[0].text,
        [
            `# Comments on card ${CARD} (2)`,
            '',
            '- **ana@example.com** _2026-12-25T10:00:00.000Z_ (`c1`): Two things:',
            '  the logo',
            '  the font',
            '  - **bob@example.com** _2026-12-25T11:00:00.000Z_ (`r1`): On it',
            `- **unknown** _2026-12-24T10:00:00.000Z_ (\`c2\`, note on task \`${TASK}\`): Checked`,
        ].join('\n')
    );
});

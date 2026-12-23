const { test } = require('node:test');
const assert = require('node:assert/strict');
const axios = require('axios');
const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
const { InMemoryTransport } = require('@modelcontextprotocol/sdk/inMemory.js');
const { McpServer } = require('@modelcontextprotocol/sdk/server/mcp.js');

const { initApiClient } = require('../src/client');
const { registerAllTools } = require('../src/tools');

const BOARD = 'OeMrbG8g';
const COLUMN = '6700aabbccddeeff00112233';
const CARD = '6700aabbccddeeff00445566';

const connect = async t => {
    const server = new McpServer({ name: 'test-server', version: '1.0.0' });
    registerAllTools(server);
    const client = new Client({ name: 'test-client', version: '1.0.0' });
    const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
    await Promise.all([server.connect(serverSide), client.connect(clientSide)]);
    t.after(() => client.close());
    return client;
};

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

const assertRefused = (result, name) => {
    assert.equal(result.isError, true, `${name} was accepted`);
    assert.match(result.content[0].text, new RegExp(`Unrecognized key.*'${name}'`));
};

test('list_cards refuses a misspelled filter instead of listing the whole board', async t => {
    const calls = mockApi(t, { cards: [] });
    const client = await connect(t);
    const result = await client.callTool({
        name: 'kanbanzone_list_cards',
        arguments: { board: BOARD, column: COLUMN },
    });

    assertRefused(result, 'column');
    assert.equal(calls.length, 0);
});

test('list_cards still sends the filters it has, and its defaults', async t => {
    const calls = mockApi(t, { cards: [] });
    const client = await connect(t);
    const result = await client.callTool({
        name: 'kanbanzone_list_cards',
        arguments: { board: BOARD, columns: COLUMN },
    });

    assert.ok(!result.isError);
    assert.equal(calls[0].params.columns, COLUMN);
    assert.equal(calls[0].params.count, 20);
});

test('every tool refuses a parameter it does not have', async t => {
    const calls = mockApi(t, {});
    const client = await connect(t);
    const { tools } = await client.listTools();

    assert.ok(tools.length > 0);
    for (const { name } of tools) {
        assertRefused(await client.callTool({ name, arguments: { made_up: 1 } }), 'made_up');
    }
    assert.equal(calls.length, 0);
});

test('every tool documents the parameters it takes, and no others', async t => {
    const client = await connect(t);
    const { tools } = await client.listTools();
    for (const { name, description, inputSchema } of tools) {
        const documented = [...description.matchAll(/^ {2}- (\w+) \(/gm)].map(([, parameter]) => parameter);
        assert.deepEqual(documented, Object.keys(inputSchema.properties), name);
    }
});

test('a custom field and a checklist task refuse a field they do not have', async t => {
    const calls = mockApi(t, {});
    const client = await connect(t);

    const updated = await client.callTool({
        name: 'kanbanzone_update_card',
        arguments: { id: CARD, customFields: [{ label: 'Project Code', value: 'ABC-123', type: 'text' }] },
    });
    assertRefused(updated, 'type');

    const created = await client.callTool({
        name: 'kanbanzone_create_checklist',
        arguments: { card: CARD, tasks: [{ description: 'Write tests', isCompleted: true }] },
    });
    assertRefused(created, 'isCompleted');
    assert.equal(calls.length, 0);
});

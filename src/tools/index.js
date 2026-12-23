const { z } = require('zod');
const { registerOrganizationTools } = require('./organization');
const { registerBoardsTools } = require('./boards');
const { registerCardsTools } = require('./cards');
const { registerCommentsTools } = require('./comments');
const { registerLinksTools } = require('./links');
const { registerAttachmentsTools } = require('./attachments');
const { registerChecklistsTools } = require('./checklists');
const { registerTasksTools } = require('./tasks');
const { registerLabelsTools } = require('./labels');

// zod drops a parameter it doesn't know, so a misspelled filter would list the whole board.
const refuseUnknownParameters = server => ({
    registerTool: (name, { inputSchema, ...definition }, handler) =>
        server.registerTool(name, { ...definition, inputSchema: z.strictObject(inputSchema) }, handler),
});

const registerAllTools = mcpServer => {
    const server = refuseUnknownParameters(mcpServer);
    registerOrganizationTools(server);
    registerBoardsTools(server);
    registerCardsTools(server);
    registerCommentsTools(server);
    registerLinksTools(server);
    registerAttachmentsTools(server);
    registerChecklistsTools(server);
    registerTasksTools(server);
    registerLabelsTools(server);
};

module.exports = { registerAllTools };

const { z } = require('zod');
const { makeApiRequest, safeRun } = require('../client');
const { responseFormatField, ResponseFormat, toJsonString, truncateIfNeeded, RICH_TEXT_HELP } = require('../format');
const { richTextBody } = require('../markdown');
const { objectIdField } = require('../schemas');

const READ = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true };
const WRITE = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true };

// One list item: the comment's further lines and its replies are indented under it.
const renderComment = comment => {
    const note = comment.task ? `, note on task \`${comment.task}\`` : '';
    const details = `**${comment.author || 'unknown'}** _${comment.createdAt}_ (\`${comment._id}\`${note})`;
    const replies = (comment.replies || []).map(renderComment);
    const lines = [`${details}: ${comment.plainText}`, ...replies].join('\n');
    return `- ${lines.replace(/\n/g, '\n  ')}`;
};

const registerCommentsTools = server => {
    server.registerTool(
        'kanbanzone_create_comment',
        {
            title: 'Create a comment on a card',
            description: [
                'Add a comment to a card, a reply to one of its comments, or a note on one of its tasks.',
                '',
                'Args:',
                '  - card (string, required): card ObjectId.',
                `  - text (string, required): the comment body. ${RICH_TEXT_HELP}`,
                '  - mentions (string[], optional): emails of board members to mention and alert. Their names are added at the start of the comment, so leave them out of text.',
                '  - parent (string, optional): ObjectId of the comment to reply to.',
                "  - task (string, optional): ObjectId of the task to leave a note on. A note can't be a reply.",
                '',
                'Examples:',
                '  - "Add a comment to card 670... saying: blocked on design review"',
                '  - "Reply to the last comment on card 670... that it is fixed, and mention bob@example.com"',
            ].join('\n'),
            inputSchema: {
                card: objectIdField,
                text: z.string().min(1).max(10000).describe(RICH_TEXT_HELP),
                mentions: z.array(z.string()).optional(),
                parent: objectIdField.optional(),
                task: objectIdField.optional(),
            },
            annotations: WRITE,
        },
        async ({ card, text, mentions, parent, task }) =>
            safeRun(async () => {
                const body = { card, ...richTextBody('text', text) };
                if (mentions !== undefined) body.mentions = mentions;
                if (parent !== undefined) body.parent = parent;
                if (task !== undefined) body.task = task;
                const data = await makeApiRequest('/comments', { method: 'POST', body });
                return {
                    content: [{ type: 'text', text: `Comment \`${data._id}\` added to card ${card}.` }],
                    structuredContent: data,
                };
            })
    );

    server.registerTool(
        'kanbanzone_list_card_comments',
        {
            title: 'List comments on a card',
            description: [
                'List all comments on a card with their replies, and the notes on its tasks. Most recently updated first.',
                '',
                'Args:',
                '  - id (string, required): card ObjectId.',
                '  - response_format ("markdown" | "json").',
                '',
                'Examples:',
                '  - "What have people said on card 670...?"',
            ].join('\n'),
            inputSchema: {
                id: objectIdField,
                response_format: responseFormatField,
            },
            annotations: READ,
        },
        async ({ id, response_format }) =>
            safeRun(async () => {
                const data = await makeApiRequest(`/cards/${id}/comments`);
                const items = Array.isArray(data) ? data : data.comments || [];

                if (response_format === ResponseFormat.JSON) {
                    return {
                        content: [{ type: 'text', text: toJsonString(items) }],
                        structuredContent: { items },
                    };
                }

                const rerender = list =>
                    [`# Comments on card ${id} (${list.length})`, '', ...list.map(renderComment)].join('\n');
                const { text } = truncateIfNeeded({ items, rendered: rerender(items), rerender });
                return { content: [{ type: 'text', text }], structuredContent: { items } };
            })
    );
};

module.exports = { registerCommentsTools };

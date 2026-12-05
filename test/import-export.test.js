const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { buildInstructionExports, exportInstructions } = require('../src/export');
const { importInstructions } = require('../src/import');
const { readUtf8, writeUtf8 } = require('../src/fs-util');
const { makeTempDir } = require('./helpers');

test('import: first run extracts common content and llm-specific content', async () => {
    const root = makeTempDir('soft-harness-import-');
    writeUtf8(path.join(root, 'CLAUDE.md'), '## Common\nsame\n\n## Claude\nonly');
    writeUtf8(path.join(root, 'AGENTS.md'), '## Common\nsame\n\n## Codex\nonly');

    const result = await importInstructions(root, [
        {
            llm: 'claude',
            relativePath: 'CLAUDE.md',
            absolutePath: path.join(root, 'CLAUDE.md')
        },
        {
            llm: 'codex',
            relativePath: 'AGENTS.md',
            absolutePath: path.join(root, 'AGENTS.md')
        }
    ], {});

    assert.equal(result.imported.length, 2);
    assert.match(readUtf8(path.join(root, '.harness', 'HARNESS.md')), /## Common/);
    assert.match(readUtf8(path.join(root, '.harness', 'llm', 'claude.md')), /## Claude/);
    assert.match(readUtf8(path.join(root, '.harness', 'llm', 'codex.md')), /## Codex/);
    assert.ok(result.routes.some((entry) => entry.action === 'extract-common' && entry.to === '.harness/HARNESS.md'));
});

test('export: builds expected root instruction files from harness sources', () => {
    const root = makeTempDir('soft-harness-export-');
    writeUtf8(path.join(root, '.harness', 'HARNESS.md'), '# Shared');
    writeUtf8(path.join(root, '.harness', 'memory', 'shared.md'), '## Shared Memory\nKeep this');
    writeUtf8(path.join(root, '.harness', 'llm', 'codex.md'), '# Codex');
    writeUtf8(path.join(root, '.harness', 'memory', 'llm', 'codex.md'), '## Codex Memory\nKeep that');

    const plan = buildInstructionExports(root, { state: { assets: { instructions: [] } } });
    assert.ok(plan.some((entry) => entry.relativePath === 'AGENTS.md'));
    assert.ok(plan.some((entry) => entry.relativePath === 'CLAUDE.md'));
    assert.ok(plan.some((entry) => entry.relativePath === 'GEMINI.md'));

    const result = exportInstructions(root, { state: { assets: { instructions: [] } } });
    assert.equal(result.exported.length, 4);
    assert.match(readUtf8(path.join(root, 'CLAUDE.md')), /@\.harness\/HARNESS\.md/);
    assert.match(readUtf8(path.join(root, 'CLAUDE.md')), /@\.harness\/memory\/shared\.md/);
    assert.match(readUtf8(path.join(root, 'AGENTS.md')), /BEGIN HARNESS.md/);
    assert.match(readUtf8(path.join(root, 'AGENTS.md')), /BEGIN memory\/shared\.md/);
    assert.match(readUtf8(path.join(root, 'AGENTS.md')), /Keep that/);
    assert.match(readUtf8(path.join(root, 'GEMINI.md')), /BEGIN HARNESS.md/);
    assert.ok(result.routes.some((entry) => entry.action === 'export-instruction' && entry.to === 'AGENTS.md'));
});

test('export: state-managed instructions still regenerate when harness sources are not on disk', () => {
    const root = makeTempDir('soft-harness-export-state-fallback-');

    const plan = buildInstructionExports(root, {
        state: {
            assets: {
                instructions: [
                    { llm: 'gemini', target: 'GEMINI.md' }
                ]
            }
        }
    });

    assert.deepEqual(plan.map((entry) => entry.relativePath), ['GEMINI.md']);
});

test('export: optional principles digest is exported only when the file exists', () => {
    const root = makeTempDir('soft-harness-export-digest-');
    writeUtf8(path.join(root, '.harness', 'HARNESS.md'), '# Shared');
    writeUtf8(path.join(root, '.harness', 'llm', 'codex.md'), '# Codex');
    const state = { assets: { instructions: [] } };

    exportInstructions(root, { state });
    assert.doesNotMatch(readUtf8(path.join(root, 'CLAUDE.md')), /principles-digest/);
    assert.doesNotMatch(readUtf8(path.join(root, 'AGENTS.md')), /principles-digest/);

    writeUtf8(path.join(root, '.harness', 'principles-digest.md'), '## Principles\nP-1 keep');
    exportInstructions(root, { state });
    assert.match(readUtf8(path.join(root, 'CLAUDE.md')), /@\.harness\/principles-digest\.md/);
    assert.match(readUtf8(path.join(root, 'AGENTS.md')), /BEGIN principles-digest\.md/);
    assert.match(readUtf8(path.join(root, 'AGENTS.md')), /P-1 keep/);
});

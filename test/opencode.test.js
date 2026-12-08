const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { convertClaudeAgent, exportOpencode, MANAGED_MARKER } = require('../src/opencode');
const { exists, readUtf8, writeUtf8 } = require('../src/fs-util');
const { makeTempDir } = require('./helpers');

const CLAUDE_AGENT = [
    '---',
    'model: sonnet',
    'name: Backend Architect',
    'description: Senior architect, "quoted" text',
    'color: blue',
    '---',
    '',
    '# Body',
    'Do the work.',
    ''
].join('\n');

test('opencode: convert drops the model alias and named color, sets subagent mode and a slug id', () => {
    const converted = convertClaudeAgent('Engineering-Backend.md', CLAUDE_AGENT);
    assert.equal(converted.id, 'engineering-backend');
    assert.match(converted.content, /^---\ndescription: "Senior architect, \\"quoted\\" text"\nmode: subagent\n---\n/);
    assert.ok(!/model:/.test(converted.content));
    assert.ok(!/color:/.test(converted.content));
    assert.ok(converted.content.includes(MANAGED_MARKER));
    assert.ok(converted.content.endsWith('# Body\nDo the work.\n'));
});

test('opencode: convert keeps a provider/model and a hex color', () => {
    const converted = convertClaudeAgent('a.md', '---\ndescription: d\nmodel: anthropic/claude-sonnet-5-5#high\ncolor: "#ff6b6b"\n---\nbody\n');
    assert.ok(converted.content.includes('model: "anthropic/claude-sonnet-5-5#high"'));
    assert.match(converted.content, /color: "#ff6b6b"/);
});

function makeHome() {
    const home = makeTempDir('soft-harness-opencode-');
    writeUtf8(path.join(home, '.harness', 'agents', 'claude', 'one.md'), CLAUDE_AGENT);
    writeUtf8(path.join(home, '.harness', 'agents', 'common', 'two.md'), '---\ndescription: two\n---\nbody two\n');
    writeUtf8(path.join(home, '.codex', 'AGENTS.md'), 'rules');
    writeUtf8(path.join(home, '.config', 'opencode', 'opencode.json'), JSON.stringify({ model: 'x/y', providers: {} }));
    return home;
}

test('opencode: export writes agents, adds the instructions entry, and is idempotent', () => {
    const home = makeHome();
    const first = exportOpencode(home, {});
    assert.deepEqual(first.written.sort(), ['.config/opencode/agents/one.md', '.config/opencode/agents/two.md']);
    assert.equal(first.config.action, 'add-instructions');
    const config = JSON.parse(readUtf8(path.join(home, '.config', 'opencode', 'opencode.json')));
    assert.deepEqual(config.instructions, [path.join(path.resolve(home), '.codex', 'AGENTS.md')]);
    assert.equal(config.model, 'x/y');

    const second = exportOpencode(home, {});
    assert.equal(second.written.length, 0);
    assert.equal(second.unchanged.length, 2);
    assert.equal(second.config.action, 'unchanged');
});

test('opencode: dry run writes nothing', () => {
    const home = makeHome();
    const result = exportOpencode(home, { dryRun: true });
    assert.equal(result.written.length, 2);
    assert.ok(!exists(path.join(home, '.config', 'opencode', 'agents')));
    assert.ok(!('instructions' in JSON.parse(readUtf8(path.join(home, '.config', 'opencode', 'opencode.json')))));
});

test('opencode: unmanaged agent files are kept, stale managed ones are removed', () => {
    const home = makeHome();
    exportOpencode(home, {});
    const agents = path.join(home, '.config', 'opencode', 'agents');
    writeUtf8(path.join(agents, 'one.md'), '---\ndescription: mine\n---\nhand written\n');
    writeUtf8(path.join(agents, 'orchestrator.md'), '---\ndescription: mine\n---\nhand written\n');
    require('node:fs').rmSync(path.join(home, '.harness', 'agents', 'common', 'two.md'));

    const result = exportOpencode(home, {});
    assert.deepEqual(result.keptUnmanaged, ['.config/opencode/agents/one.md']);
    assert.deepEqual(result.removed, ['.config/opencode/agents/two.md']);
    assert.equal(readUtf8(path.join(agents, 'orchestrator.md')).includes('hand written'), true);
    assert.equal(readUtf8(path.join(agents, 'one.md')).includes('hand written'), true);
    assert.ok(!exists(path.join(agents, 'two.md')));
});

test('opencode: a missing codex AGENTS.md or non-JSON config leaves the config alone', () => {
    const home = makeHome();
    require('node:fs').rmSync(path.join(home, '.codex', 'AGENTS.md'));
    assert.equal(exportOpencode(home, {}).config.action, 'skip');
    writeUtf8(path.join(home, '.codex', 'AGENTS.md'), 'rules');
    writeUtf8(path.join(home, '.config', 'opencode', 'opencode.json'), '{ // jsonc\n}');
    assert.equal(exportOpencode(home, {}).config.action, 'skip');
});

test('opencode: BOM, empty frontmatter and slug collisions are handled; a quoted marker is not ownership', () => {
    const bom = convertClaudeAgent('b.md', '\uFEFF---\ndescription: with bom\n---\nbody\n');
    assert.match(bom.content, /description: "with bom"/);
    const empty = convertClaudeAgent('e.md', '---\n---\nbody\n');
    assert.ok(!empty.content.includes('\n---\n---'));
    const home = makeHome();
    writeUtf8(path.join(home, '.harness', 'agents', 'claude', 'Foo Bar.md'), '---\ndescription: a\n---\nA\n');
    writeUtf8(path.join(home, '.harness', 'agents', 'claude', 'foo-bar.md'), '---\ndescription: b\n---\nB\n');
    const result = exportOpencode(home, { dryRun: true });
    assert.equal(result.written.filter((t) => t.endsWith('foo-bar.md')).length, 1);
    writeUtf8(path.join(home, '.config', 'opencode', 'agents', 'one.md'), `mine\n${MANAGED_MARKER}\n`);
    assert.deepEqual(exportOpencode(home, {}).keptUnmanaged, ['.config/opencode/agents/one.md']);
});

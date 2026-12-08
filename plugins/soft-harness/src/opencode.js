const os = require('node:os');
const path = require('node:path');
const YAML = require('./yaml-lite');
const { createBackup } = require('./backup');
const { ensureDir, exists, readUtf8, removePath, writeUtf8 } = require('./fs-util');
const { getFsBackend } = require('./fs-backend');

// OpenCode (v2) is not a host profile. It already reads the Claude skills
// directory and the project AGENTS.md / CLAUDE.md, and it can load a Codex
// account AGENTS.md through its `instructions` config. The two things it cannot
// reuse as-is are the Claude agent files (a `model: sonnet` alias fails its
// frontmatter schema and the whole file is skipped; `name` becomes an ID with
// spaces; no `mode` makes every agent primary) and the config entry that points
// at the account instructions. This module generates the first and adds the
// second.
const AGENTS_DIR = '.config/opencode/agents';
const CONFIG_FILE = '.config/opencode/opencode.json';
const ACCOUNT_INSTRUCTIONS = '~/.codex/AGENTS.md';
const MANAGED_MARKER = '<!-- soft-harness:opencode-agent -->';
// provider/model with an optional #variant, the only shape OpenCode accepts.
const MODEL_PATTERN = /^[^/#]+\/[^#]+(?:#[^#]+)?$/;
const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

function splitFrontmatter(text) {
    const normalized = text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
    const match = normalized.match(/^---\n(?:([\s\S]*?)\n)?---\n?([\s\S]*)$/);
    if (!match) {
        return { frontmatter: {}, body: normalized };
    }
    let frontmatter = {};
    try {
        frontmatter = YAML.parse(match[1] || '') || {};
    } catch (error) {
        frontmatter = {};
    }
    return { frontmatter, body: match[2] };
}

function slugify(value) {
    return String(value).trim().toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '');
}

// Claude agent markdown -> OpenCode agent markdown. Pure, so it is testable.
function convertClaudeAgent(fileName, text) {
    const { frontmatter, body } = splitFrontmatter(text);
    const id = slugify(path.basename(fileName, path.extname(fileName)));
    const lines = ['---'];
    const description = frontmatter.description || frontmatter.name || id;
    lines.push(`description: ${JSON.stringify(String(description).replace(/\s+/g, ' ').trim())}`);
    lines.push('mode: subagent');
    if (typeof frontmatter.model === 'string' && MODEL_PATTERN.test(frontmatter.model)) {
        lines.push(`model: ${JSON.stringify(frontmatter.model)}`);
    }
    if (typeof frontmatter.color === 'string' && HEX_COLOR.test(frontmatter.color)) {
        lines.push(`color: ${JSON.stringify(frontmatter.color)}`);
    }
    lines.push('---');
    return { id, content: `${lines.join('\n')}\n${MANAGED_MARKER}\n${body.replace(/^\n+/, '')}` };
}

// Managed means the marker is the first line after the frontmatter, where the
// converter puts it, not merely quoted somewhere in a hand-written file.
function isManaged(text) {
    return /^---\r?\n[\s\S]*?\r?\n---\r?\n<!-- soft-harness:opencode-agent -->/.test(text);
}

function readAgentBucket(dir) {
    const result = new Map();
    if (!exists(dir)) {
        return result;
    }
    for (const item of getFsBackend().readdirSync(dir, { withFileTypes: true })) {
        if (item.isFile() && path.extname(item.name).toLowerCase() === '.md') {
            result.set(item.name, readUtf8(path.join(dir, item.name)));
        }
    }
    return result;
}

// Sources are the harness agent buckets that Claude exports (common, then
// claude, which wins on a name clash), so the OpenCode set is derived from the
// same truth as .claude/agents rather than copied from a generated folder.
function planOpencodeAgents(rootDir) {
    const sources = new Map();
    for (const bucket of ['common', 'claude']) {
        const entries = readAgentBucket(path.join(rootDir, '.harness', 'agents', bucket));
        for (const [name, text] of entries) {
            sources.set(name, text);
        }
    }
    const planned = [];
    const seen = new Set();
    for (const [name, text] of sources) {
        const converted = convertClaudeAgent(name, text);
        if (!converted.id || seen.has(converted.id)) {
            continue;
        }
        seen.add(converted.id);
        planned.push({
            id: converted.id,
            target: path.posix.join(AGENTS_DIR, `${converted.id}.md`),
            content: converted.content
        });
    }
    return planned;
}

// The account root is written as ~/ so the entry survives a moved home; any
// other root gets the absolute path of the file that was actually checked.
function instructionsEntry(rootDir) {
    if (path.resolve(rootDir) === path.resolve(os.homedir())) {
        return ACCOUNT_INSTRUCTIONS;
    }
    return path.join(path.resolve(rootDir), '.codex', 'AGENTS.md');
}

function planOpencodeConfig(rootDir) {
    const configPath = path.join(rootDir, CONFIG_FILE);
    if (!exists(configPath)) {
        return { action: 'skip', reason: 'no opencode.json' };
    }
    let config;
    try {
        config = JSON.parse(readUtf8(configPath));
    } catch (error) {
        return { action: 'skip', reason: `opencode.json is not plain JSON (${error.message})` };
    }
    if (!config || typeof config !== 'object' || Array.isArray(config)) {
        return { action: 'skip', reason: 'opencode.json root is not an object' };
    }
    if (config.instructions !== undefined && !Array.isArray(config.instructions)) {
        return { action: 'skip', reason: 'opencode.json instructions is not an array' };
    }
    const instructions = config.instructions || [];
    const entry = instructionsEntry(rootDir);
    if (instructions.includes(entry)) {
        return { action: 'unchanged' };
    }
    if (!exists(path.join(rootDir, '.codex', 'AGENTS.md'))) {
        return { action: 'skip', reason: 'no ~/.codex/AGENTS.md to point at' };
    }
    config.instructions = instructions.concat(entry);
    return { action: 'add-instructions', config };
}

function exportOpencode(rootDir, options) {
    const dryRun = Boolean(options && options.dryRun);
    const planned = planOpencodeAgents(rootDir);
    const result = { written: [], unchanged: [], removed: [], keptUnmanaged: [], config: null, backup: null };
    const plannedTargets = new Set(planned.map((entry) => entry.target));
    const backupPaths = [];
    const actions = [];

    for (const entry of planned) {
        const absolute = path.join(rootDir, entry.target);
        if (exists(absolute)) {
            const current = readUtf8(absolute);
            if (current === entry.content) {
                result.unchanged.push(entry.target);
                continue;
            }
            if (!isManaged(current)) {
                result.keptUnmanaged.push(entry.target);
                continue;
            }
            backupPaths.push(entry.target);
        }
        actions.push({ kind: 'write', entry });
    }

    const agentsAbsolute = path.join(rootDir, AGENTS_DIR);
    if (exists(agentsAbsolute)) {
        for (const item of getFsBackend().readdirSync(agentsAbsolute, { withFileTypes: true })) {
            const target = path.posix.join(AGENTS_DIR, item.name);
            if (!item.isFile() || plannedTargets.has(target)) {
                continue;
            }
            if (isManaged(readUtf8(path.join(agentsAbsolute, item.name)))) {
                backupPaths.push(target);
                actions.push({ kind: 'remove', target });
            }
        }
    }

    const configPlan = planOpencodeConfig(rootDir);
    result.config = { action: configPlan.action, reason: configPlan.reason };
    if (configPlan.action === 'add-instructions') {
        backupPaths.push(CONFIG_FILE);
    }

    if (dryRun) {
        for (const action of actions) {
            if (action.kind === 'write') {
                result.written.push(action.entry.target);
            } else {
                result.removed.push(action.target);
            }
        }
        return result;
    }

    if (backupPaths.length > 0) {
        result.backup = createBackup(rootDir, backupPaths, { reason: 'opencode-export' });
    }
    for (const action of actions) {
        if (action.kind === 'write') {
            ensureDir(path.dirname(path.join(rootDir, action.entry.target)));
            writeUtf8(path.join(rootDir, action.entry.target), action.entry.content);
            result.written.push(action.entry.target);
        } else {
            removePath(path.join(rootDir, action.target));
            result.removed.push(action.target);
        }
    }
    if (configPlan.action === 'add-instructions') {
        writeUtf8(path.join(rootDir, CONFIG_FILE), `${JSON.stringify(configPlan.config, null, 2)}\n`);
    }
    return result;
}

function formatOpencodeReport(result, dryRun) {
    const lines = [`opencode export${dryRun ? ' (dry run)' : ''}`];
    lines.push(`  agents written: ${result.written.length}, unchanged: ${result.unchanged.length}, removed: ${result.removed.length}`);
    for (const target of result.keptUnmanaged) {
        lines.push(`  kept (not managed by soft-harness): ${target}`);
    }
    const reason = result.config.reason ? ` (${result.config.reason})` : '';
    lines.push(`  opencode.json instructions: ${result.config.action}${reason}`);
    lines.push('  apply with: opencode service restart');
    return `${lines.join('\n')}\n`;
}

module.exports = {
    ACCOUNT_INSTRUCTIONS,
    AGENTS_DIR,
    MANAGED_MARKER,
    convertClaudeAgent,
    exportOpencode,
    formatOpencodeReport,
    planOpencodeAgents
};

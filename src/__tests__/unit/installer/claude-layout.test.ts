import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'fs';
import path from 'path';
import { LOCK, SRC, openSandbox, readLock, sha256, write } from './sandbox';

const { installFlow } = require('../../../lib/installer');

function body(text: string) {
  const match = text.match(/^---\n[\s\S]*?\n---\n?/);
  return (match ? text.slice(match[0].length) : text).trim();
}

function frontmatter(text: string) {
  return (text.match(/^---\n([\s\S]*?)\n---/) || ['', ''])[1];
}

const COMMANDS = path.join(SRC, 'flows/inferno/commands');
// The shared files a person types. Every other file there is a role the flow dispatches.
const TYPED = ['inferno-config.md', 'inferno.md'];
const ROLES = readdirSync(COMMANDS).filter((name) => name.endsWith('.md') && !TYPED.includes(name)).sort();
const TYPED_ON_CLAUDE = [...TYPED, 'inferno-intents.md', 'inferno-planner.md', 'inferno-standards.md'].sort();

const flowFiles = (dir: string) => readdirSync(dir).filter((name) => name.startsWith('specsmd-')).sort();
const as = (names: string[]) => names.map((name) => `specsmd-${name}`).sort();

describe.sequential('Claude command-only files', { timeout: 30_000 }, () => {
  let box: ReturnType<typeof openSandbox>;

  beforeEach(() => {
    box = openSandbox('specsmd-claude-layout-');
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
    box.close();
  });

  it('installs the intents command to the commands only, never as an agent', async () => {
    await installFlow('inferno', ['claude']);

    const command = readFileSync('.claude/commands/specsmd-inferno-intents.md', 'utf8');
    expect(command).toMatch(/run\.cjs select/);
    expect(existsSync('.claude/agents/specsmd-inferno-intents.md')).toBe(false);
    // A `!` line runs only under the command's own allowed-tools on a host with no permission rule for it.
    expect(frontmatter(command)).toMatch(
      /^allowed-tools: Bash\(node \.specsmd\/inferno\/agents\/orchestrator\/skills\/orchestrate\/scripts\/run\.cjs select\)$/m
    );
    expect(Object.keys(readLock().files)).toContain('.claude/commands/specsmd-inferno-intents.md');
  });

  it('installs the standards command to the commands only, never as an agent', async () => {
    await installFlow('inferno', ['claude']);

    const command = readFileSync('.claude/commands/specsmd-inferno-standards.md', 'utf8');
    expect(command).toMatch(/\.specs-inferno\/standards\//);
    expect(command).toMatch(/^standards:$/m);
    expect(existsSync('.claude/agents/specsmd-inferno-standards.md')).toBe(false);
    // It drafts in the user's own session, so it pins neither model nor effort.
    expect(frontmatter(command)).not.toMatch(/^(model|effort):/m);
    expect(Object.keys(readLock().files)).toContain('.claude/commands/specsmd-inferno-standards.md');
  });

  it('installs the planner command as a launcher and the planner agent as the full body', async () => {
    await installFlow('inferno', ['claude']);

    const launcher = readFileSync('.claude/commands/specsmd-inferno-planner.md', 'utf8');
    const agent = readFileSync('.claude/agents/specsmd-inferno-planner.md', 'utf8');
    const canonical = readFileSync('.specsmd/inferno/agents/planner/agent.md', 'utf8');

    expect(body(agent)).toBe(body(canonical));
    expect(body(launcher)).not.toBe(body(agent));
    expect(launcher).toMatch(/`specsmd-inferno-planner` subagent/);
    // The launcher runs on the session's own model, so it pins neither.
    expect(frontmatter(launcher)).not.toMatch(/^(model|effort):/m);
  });

  // The orchestrator dispatches the quality lens as a subagent beside the contract reviewer, so it
  // lands as an agent with the canonical body, and the lock holds both files.
  it('installs the quality reviewer as an agent with the canonical body', async () => {
    await installFlow('inferno', ['claude']);

    const canonical = readFileSync('.specsmd/inferno/agents/reviewer-quality/agent.md', 'utf8');
    const rel = '.claude/agents/specsmd-inferno-reviewer-quality.md';
    const text = readFileSync(rel, 'utf8');
    expect(body(text)).toBe(body(canonical));
    expect(frontmatter(text)).toMatch(/^name: specsmd-inferno-reviewer-quality$/m);
    expect(Object.keys(readLock().files)).toContain(rel);
    expect(Object.keys(readLock().files)).toContain('.specsmd/inferno/agents/reviewer-quality/agent.md');
  });

  // A session lists each agent and each command with its description, so a role in both places is
  // listed twice, and nobody types a role.
  it('writes each role as an agent only and each typed command as a command only', async () => {
    await installFlow('inferno', ['claude']);

    expect(flowFiles('.claude/agents')).toEqual(as(ROLES));
    expect(flowFiles('.claude/commands')).toEqual(as(TYPED_ON_CLAUDE));
    for (const name of ROLES) {
      expect(readFileSync(`.claude/agents/specsmd-${name}`, 'utf8'), name).toBe(readFileSync(path.join(COMMANDS, name), 'utf8'));
    }
  });

  it('removes the doubled files an earlier install recorded, and leaves a host file of its own', async () => {
    await installFlow('inferno', ['claude']);
    // An earlier release wrote every shared file to both folders, and its lock recorded them all.
    const lock = readLock();
    for (const name of [...ROLES, ...TYPED]) {
      for (const dir of ['.claude/commands', '.claude/agents']) {
        const rel = `${dir}/specsmd-${name}`;
        if (existsSync(rel)) continue;
        const content = readFileSync(path.join(COMMANDS, name), 'utf8');
        write(rel, content);
        lock.files[rel] = { sha256: sha256(content) };
      }
    }
    writeFileSync(LOCK, `${JSON.stringify(lock, null, 2)}\n`);
    write('.claude/commands/our-own.md', 'a command of the host\n');

    await installFlow('inferno', ['claude']);

    expect(flowFiles('.claude/agents')).toEqual(as(ROLES));
    expect(flowFiles('.claude/commands')).toEqual(as(TYPED_ON_CLAUDE));
    expect(readFileSync('.claude/commands/our-own.md', 'utf8')).toBe('a command of the host\n');
    const recorded = Object.keys(readLock().files).filter((rel) => rel.startsWith('.claude/'));
    expect(recorded.sort()).toEqual([
      ...as(ROLES).map((name) => `.claude/agents/${name}`),
      ...as(TYPED_ON_CLAUDE).map((name) => `.claude/commands/${name}`),
    ].sort());
  });

  it('gives a tool without agents the full planner body as its command', async () => {
    await installFlow('inferno', ['cursor']);

    const files = Object.keys(readLock().files);
    const planner = files.find((rel) => rel.endsWith('specsmd-inferno-planner.md'));
    expect(planner).toBeTruthy();
    const canonical = readFileSync('.specsmd/inferno/agents/planner/agent.md', 'utf8');
    expect(body(readFileSync(planner as string, 'utf8'))).toBe(body(canonical));
    expect(files.some((rel) => rel.endsWith('specsmd-inferno-intents.md'))).toBe(false);
    for (const name of [...ROLES, ...TYPED]) {
      expect(files.some((rel) => rel.startsWith('.cursor/') && path.basename(rel, path.extname(rel)) === `specsmd-${path.basename(name, '.md')}`), name).toBe(true);
    }
  });
});

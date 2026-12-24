'use strict';

/**
 * `run.cjs wait-agent`: the one wait for a background or resumed subagent on a Claude host.
 *
 * Why this exists: with no wait named, each session wrote its own over the agent's transcript, and
 * the shape most of them took, `tail -F | grep | grep -m1`, does not end at the hand-back. The last
 * grep exits at its match, and the stages before it live on until the transcript grows again, which
 * after a hand-back it never does. So the wait sat out its timeout with nothing running (measured
 * 2026-12-01: 47 of 95 such waits, 47.7 h).
 *
 * A subagent that hands back writes a `SubagentHandback` tool call and never an `end_turn`, so that
 * call is what this reads: whole lines only, from the line `--mark` gave before the message that woke
 * the agent. It ends at the first hand-back of the agents it names, since a wait on one agent held the
 * finished hand-back of another. It never blocks past 55 minutes, so a wake falls inside the hour the
 * orchestrator's prompt cache lives. A Codex orchestrator waits with its own `wait_agent`
 * (run-codex-wait.cjs).
 */

const fs = require('fs');
const os = require('os');
const path = require('path');

const { RunError } = require('./run-error.cjs');
const { agentWaitCall } = require('./run-call.cjs');
const { lineReader } = require('./run-read-on.cjs');

const HAND_BACK = 'SubagentHandback';
const DEFAULT_MINUTES = 9;
const MOST_MINUTES = 55;
const POLL_MS = 1000;
/** How long a transcript may take to appear: a started agent writes its first line within seconds. */
const APPEAR_MS = 5 * 60 * 1000;
const SHOWN = 300;

const usage = () => new RunError(
  'usage: node run.cjs wait-agent <agent-id>[:<line>] ... [--minutes <n>] | node run.cjs wait-agent --mark <agent-id>', 'BAD_ARGS', 1);

const claudeHome = () => process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude');

function foldersOf(dir) {
  try {
    return fs.readdirSync(dir);
  } catch (error) {
    return [];
  }
}

const modified = (file) => {
  try {
    return fs.statSync(file).mtimeMs;
  } catch (error) {
    return null;
  }
};

/** The agent's transcript under any project and session of this Claude host, the last written one of several, or null. */
function transcriptOf(id) {
  const projects = path.join(claudeHome(), 'projects');
  return foldersOf(projects)
    .flatMap((project) => foldersOf(path.join(projects, project))
      .map((session) => path.join(projects, project, session, 'subagents', `agent-${id}.jsonl`)))
    .map((file) => ({ file, at: modified(file) }))
    .filter((entry) => entry.at !== null)
    .sort((a, b) => b.at - a.at)
    .map((entry) => entry.file)[0] || null;
}

/** `<agent-id>` or `<agent-id>:<line>`, the 1-based line the wait reads from. */
function named(word) {
  const match = /^([A-Za-z0-9_-]+)(?::([1-9]\d*))?$/.exec(word);
  if (!match) throw usage();
  return { word, id: match[1], from: Number(match[2] || 1), file: null, at: 0, read: lineReader() };
}

/** The message a transcript line hands back, or null when the line is no hand-back: one that only names the tool is none. */
function handBack(line) {
  if (!line.includes(HAND_BACK)) return null;
  let entry;
  try {
    entry = JSON.parse(line);
  } catch (error) {
    return null;
  }
  const content = entry && entry.type === 'assistant' && entry.message && entry.message.content;
  const call = Array.isArray(content) && content.find((part) => part && part.type === 'tool_use' && part.name === HAND_BACK);
  if (!call) return null;
  return call.input && typeof call.input.message === 'string' ? call.input.message : '';
}

/** Read what the agent's transcript gained: its first hand-back from the line asked for, or null. */
function look(agent) {
  if (!agent.file) agent.file = transcriptOf(agent.id);
  const gained = agent.file && agent.read(agent.file);
  if (!gained) return null;
  if (gained.anew) agent.at = 0;
  for (const line of gained.lines) {
    agent.at += 1;
    const message = agent.at >= agent.from ? handBack(line) : null;
    if (message !== null) return { agent: agent.id, line: agent.at, message };
  }
  return null;
}

/** `--mark`: the line a wait started after the next message reads from, one past the last whole line. */
function mark(id) {
  const agent = named(id);
  if (agent.word !== agent.id) throw usage();
  const file = transcriptOf(agent.id);
  const gained = file && agent.read(file);
  if (!gained) throw noTranscript([agent]);
  const word = `${agent.id}:${gained.lines.length + 1}`;
  return { exit: 0, payload: { agent: agent.id, line: gained.lines.length + 1, mark: word }, out: [word] };
}

const noTranscript = (agents) => new RunError(
  `no transcript agent-${agents.map((agent) => agent.id).join('.jsonl, agent-')}.jsonl under ${path.join(claudeHome(), 'projects')}: ` +
    'check the agent id, and that CLAUDE_CONFIG_DIR names the Claude host the agent runs on', 'NO_TRANSCRIPT', 3);

const iso = (ms) => (ms === null ? null : new Date(ms).toISOString());
const ago = (ms) => (ms < 120000 ? `${Math.max(0, Math.round(ms / 1000))} s` : `${Math.round(ms / 60000)} min`);

/** Block until the first of the named agents hands back: 0 with it, 4 at the cap, 3 when a transcript never appears. */
function wait(words, options, { appearMs = APPEAR_MS } = {}) {
  if (words.length === 0) throw usage();
  const minutes = options.minutes === undefined ? DEFAULT_MINUTES : Number(options.minutes);
  if (!(minutes >= 0)) throw usage();
  const agents = [...new Map(words.map(named).map((agent) => [agent.id, agent])).values()];
  const again = (left) => agentWaitCall(left.map((agent) => agent.word), options.minutes);
  const started = Date.now();
  const deadline = started + Math.min(minutes, MOST_MINUTES) * 60000;
  for (;;) {
    for (const agent of agents) {
      const found = look(agent);
      if (!found) continue;
      const others = agents.filter((other) => other !== agent);
      const said = found.message.replace(/\s+/g, ' ').trim().slice(0, SHOWN);
      return {
        exit: 0,
        payload: { ...found, message: found.message.slice(0, SHOWN), transcript: agent.file, waiting: others.map((other) => other.word) },
        out: [`agent ${found.agent} handed back at line ${found.line}: ${said}`, `transcript ${agent.file}`,
          ...(others.length > 0 ? [`wait on for the others: ${again(others)}`] : [])],
      };
    }
    const now = Date.now();
    const missing = agents.filter((agent) => !agent.file);
    if (missing.length > 0 && now - started >= appearMs) throw noTranscript(missing);
    if (now >= deadline) {
      // A transcript removed since it was found reads as none.
      const grew = agents.map((agent) => ({ id: agent.id, file: agent.file, at: agent.file && modified(agent.file) }));
      return {
        exit: 4,
        payload: { running: true, agents: grew.map(({ id, file, at }) => ({ agent: id, transcript: file, last_grew: iso(at) })) },
        out: [
          ...grew.map(({ id, at }) => (at === null ? `no hand-back of agent ${id} yet, and no transcript`
            : `no hand-back of agent ${id} yet, its transcript last grew ${ago(now - at)} ago`)),
          'an agent that ended on an error or a stop writes no hand-back: ask after one that went quiet before you wait again',
          `call ${again(agents)} again`,
        ],
      };
    }
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, Math.min(POLL_MS, Math.max(1, deadline - now)));
  }
}

/** `run.cjs wait-agent <agent-id>[:<line>] ...` or `--mark <agent-id>`. */
function waitAgent(words, options, limits) {
  if (options.mark === undefined) return wait(words, options, limits);
  if (words.length > 0 || options.minutes !== undefined) throw usage();
  return mark(options.mark);
}

module.exports = { waitAgent };

'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');

const { waitAgent } = require('./run-agent-wait.cjs');
const { tempDir } = require('./test-temp.cjs');
const { writeFile } = require('./test-write.cjs');

// `run.cjs wait-agent` is the one wait for a background or resumed subagent on a Claude host. It reads the
// agent's transcript for the hand-back itself, so it ends when the agent does, where a pipe of `tail`, `grep`
// and `grep -m1` sat out its timeout: its last stage ended and the stages before it never wrote again.

const RUN = path.join(__dirname, 'run.cjs');
const line = (entry) => `${JSON.stringify(entry)}\n`;
const handBack = (message = 'done') =>
  line({ type: 'assistant', message: { content: [{ type: 'text', text: 'Handing back.' }, { type: 'tool_use', name: 'SubagentHandback', input: { message } }] } });
const NAMES_IT = [
  line({ type: 'user', message: { content: 'call SubagentHandback when you are done' } }),
  line({ type: 'user', message: { content: [{ type: 'tool_use', name: 'SubagentHandback', input: { message: 'quoted' } }] } }),
  line({ type: 'assistant', message: { content: [{ type: 'text', text: 'I will call SubagentHandback next' }] } }),
  line({ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Bash', input: { command: 'grep SubagentHandback' } }] } }),
];

/** A Claude host with the transcripts of `agents`, each as `id: body`, and the calls on it. */
function host(agents = {}) {
  const home = tempDir('inferno-agents-');
  const dir = path.join(home, 'projects', '-work-shop', 'session-1', 'subagents');
  fs.mkdirSync(dir, { recursive: true });
  const file = (id) => path.join(dir, `agent-${id}.jsonl`);
  for (const [id, body] of Object.entries(agents)) writeFile(file(id), body);
  const env = { ...process.env, CLAUDE_CONFIG_DIR: home };
  const call = (...args) => {
    const result = spawnSync(process.execPath, [RUN, 'wait-agent', ...args], { encoding: 'utf8', env });
    return { code: result.status, out: result.stdout, err: result.stderr };
  };
  /** The same call beside the test, with the ms it took once it ends. */
  const begin = (...args) => {
    const began = Date.now();
    const child = spawn(process.execPath, [RUN, 'wait-agent', ...args], { env, stdio: ['ignore', 'pipe', 'inherit'] });
    let out = '';
    child.stdout.setEncoding('utf8').on('data', (text) => { out += text; });
    return new Promise((resolve) => { child.on('close', (code) => resolve({ code, out, ended: Date.now(), took: Date.now() - began })); });
  };
  return { home, file, call, begin, add: (id, body) => fs.appendFileSync(file(id), body) };
}

const pause = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

test('a hand-back written while the wait runs ends it with 0, the agent, the line and the start of its message', async () => {
  const h = host({ a1: NAMES_IT.join('') });
  const wait = h.begin('a1', '--minutes', '1');
  await pause(1000);
  h.add('a1', handBack(`status: done\n${'x'.repeat(400)}`));
  const written = Date.now();
  const done = await wait;
  assert.equal(done.code, 0, done.out);
  assert.match(done.out, /^agent a1 handed back at line 5: status: done x+$/m);
  assert.equal(done.out.split('\n')[0].length, 'agent a1 handed back at line 5: '.length + 300);
  assert.ok(done.out.includes(`transcript ${h.file('a1')}`), done.out);
  assert.doesNotMatch(done.out, /wait on for the others/);
  assert.ok(done.ended - written < 20000, `the wait ended ${done.ended - written} ms after the hand-back`);
});

test('nothing of a transcript is printed but the first 300 characters of the hand-back, in either form', () => {
  // Joined at run time: a host that sweeps its files for a long literal under such a name reads this one too.
  const secret = ['SECRET-OF', 'THE-TRANSCRIPT'].join('-');
  const long = `${'x'.repeat(290)} node run.cjs gate ${secret}`;
  const h = host({ a1: line({ type: 'assistant', message: { content: [{ type: 'text', text: secret }] } }) + `{"SubagentHandback": "${secret}\n` + handBack(long) + line({ type: 'user', message: { content: secret } }) });
  for (const form of [[], ['--json']]) {
    for (const args of [['a1'], ['a1:4', '--minutes', '0'], ['--mark', 'a1']]) {
      const shown = h.call(...args, ...form);
      // The printed call carries the script's own path, and a host's folder may hold any word.
      assert.ok(!`${shown.out}${shown.err}`.replaceAll(__dirname, '').includes('SECRET'), `${args.join(' ')} ${form.join(' ')}\n${shown.out}`);
    }
  }
  const told = JSON.parse(h.call('a1', '--json').out);
  assert.equal(told.message, long.slice(0, 300));
});

test('a line that only names the hand-back is none, and at its cap the wait exits 4 with its own call', () => {
  const h = host({ a1: NAMES_IT.join('') });
  const still = h.call('a1:2', '--minutes', '0.02');
  assert.equal(still.code, 4, still.out + still.err);
  assert.match(still.out, /^no hand-back of agent a1 yet, its transcript last grew \d+ s ago$/m);
  assert.match(still.out, new RegExp(`^call node ${RUN} wait-agent a1:2 --minutes 0\\.02 again$`, 'm'));
});

test('the exit 4 says how long ago each transcript grew, so an agent that ended without a hand-back shows', () => {
  const h = host({ a1: NAMES_IT.join(''), b2: NAMES_IT[0] });
  const hour = Date.now() / 1000 - 3600;
  fs.utimesSync(h.file('b2'), hour, hour);
  const still = h.call('a1', 'b2', '--minutes', '0');
  assert.equal(still.code, 4, still.out + still.err);
  assert.match(still.out, /^no hand-back of agent b2 yet, its transcript last grew 60 min ago$/m);
  assert.match(still.out, /ends on an error or a stop writes no hand-back|ended on an error or a stop writes no hand-back/);
});

test('of two agents the first to hand back ends the wait, and the call it prints waits on for the other alone', () => {
  const h = host({ a1: NAMES_IT[0], b2: NAMES_IT[0] + handBack('second first') });
  const first = h.call('a1:1', 'b2', '--minutes', '1');
  assert.equal(first.code, 0, first.out + first.err);
  assert.match(first.out, /^agent b2 handed back at line 2: second first$/m);
  assert.match(first.out, new RegExp(`^wait on for the others: node ${RUN} wait-agent a1:1 --minutes 1$`, 'm'));
  h.add('a1', handBack('then the first'));
  const words = /^wait on for the others: node \S+ wait-agent (.*)$/m.exec(first.out)[1].split(' ');
  const second = h.call(...words);
  assert.equal(second.code, 0, second.out + second.err);
  assert.match(second.out, /^agent a1 handed back at line 2: then the first$/m);
});

test('a hand-back before the line asked for does not count, and one on it does', () => {
  const h = host({ a1: handBack('the first round') + NAMES_IT[0] });
  assert.equal(h.call('a1', '--minutes', '0').code, 0);
  assert.equal(h.call('a1:1', '--minutes', '0').code, 0);
  assert.equal(h.call('a1:2', '--minutes', '0').code, 4);
  h.add('a1', handBack('the second round'));
  const on = h.call('a1:3', '--minutes', '0');
  assert.equal(on.code, 0, on.out + on.err);
  assert.match(on.out, /handed back at line 3: the second round$/m);
  assert.equal(h.call('a1:4', '--minutes', '0').code, 4);
});

test('--mark prints the line the next message starts from, and a wait from it reads only what follows', () => {
  const h = host({ a1: handBack('the first round') });
  const marked = h.call('--mark', 'a1');
  assert.equal(marked.code, 0, marked.out + marked.err);
  assert.equal(marked.out, 'a1:2\n');
  assert.equal(h.call(marked.out.trim(), '--minutes', '0').code, 4);
  h.add('a1', handBack('the correction'));
  assert.equal(h.call(marked.out.trim(), '--minutes', '0').code, 0);
  const gone = h.call('--mark', 'no-such');
  assert.equal(gone.code, 3, gone.out + gone.err);
  assert.match(gone.err, /^ERROR \[NO_TRANSCRIPT\] no transcript agent-no-such\.jsonl under /);
});

test('a half-written line counts only once its end is there', async () => {
  const h = host({ a1: NAMES_IT[0] });
  const whole = handBack('all of it');
  h.add('a1', whole.slice(0, -1));
  assert.equal(h.call('a1', '--minutes', '0').code, 4);
  const wait = h.begin('a1', '--minutes', '1');
  await pause(1500);
  h.add('a1', '\n');
  const done = await wait;
  assert.equal(done.code, 0, done.out);
  assert.match(done.out, /^agent a1 handed back at line 2: all of it$/m);
});

test('a transcript that never appears ends the wait with 3, and one that appears late is read', () => {
  const h = host({ a1: NAMES_IT[0] });
  const before = process.env.CLAUDE_CONFIG_DIR;
  process.env.CLAUDE_CONFIG_DIR = h.home;
  try {
    assert.throws(() => waitAgent(['a1', 'gone'], { minutes: '1' }, { appearMs: 1500 }),
      (error) => error.exit === 3 && error.code === 'NO_TRANSCRIPT' && /agent-gone\.jsonl under/.test(error.message) && !/agent-a1/.test(error.message));
    const early = waitAgent(['gone'], { minutes: '0' });
    assert.equal(early.exit, 4);
    assert.match(early.out[0], /^no hand-back of agent gone yet, and no transcript$/);
  } finally {
    if (before === undefined) delete process.env.CLAUDE_CONFIG_DIR;
    else process.env.CLAUDE_CONFIG_DIR = before;
  }
});

test('the wait never blocks past 55 minutes, and defaults to 9', () => {
  const h = host({ a1: NAMES_IT[0] });
  const slept = [];
  const real = Date.now;
  const before = process.env.CLAUDE_CONFIG_DIR;
  process.env.CLAUDE_CONFIG_DIR = h.home;
  let now = real();
  Date.now = () => { now += 30000; return now; };
  const pauses = Atomics.wait;
  Atomics.wait = (...args) => { slept.push(args[3]); return 'timed-out'; };
  try {
    for (const [minutes, most] of [[undefined, 9], ['20', 20], ['600', 55]]) {
      const began = now;
      assert.equal(waitAgent(['a1'], minutes === undefined ? {} : { minutes }).exit, 4);
      const took = (now - began) / 60000;
      assert.ok(took >= most && took < most + 5, `${minutes}: ${took} min`);
    }
    assert.ok(slept.every((ms) => ms <= 1000), 'it looks once a second');
  } finally {
    Date.now = real;
    Atomics.wait = pauses;
    if (before === undefined) delete process.env.CLAUDE_CONFIG_DIR;
    else process.env.CLAUDE_CONFIG_DIR = before;
  }
});

test('misuse is refused with the usage, and the usage names the step', () => {
  const h = host();
  for (const args of [[], ['a1:0'], ['a1:x'], ['../a1'], ['a1', '--minutes', 'soon'], ['a1', '--mark', 'a1'], ['--mark', 'a1:3']]) {
    const result = h.call(...args);
    assert.equal(result.code, 1, `${args.join(' ')}\n${result.out}${result.err}`);
    assert.match(result.err, /^ERROR \[BAD_ARGS\] usage: node run\.cjs wait-agent <agent-id>\[:<line>\] \.\.\. \[--minutes <n>\] \| node run\.cjs wait-agent --mark <agent-id>$/m);
  }
  const help = spawnSync(process.execPath, [RUN, '--help'], { encoding: 'utf8' }).stdout;
  assert.match(help, /^ {2}node run\.cjs wait-agent <agent-id>\[:<line>\] \.\.\. \[--minutes <n>\] /m);
  assert.match(help, /^ {2}node run\.cjs wait-agent --mark <agent-id> /m);
});

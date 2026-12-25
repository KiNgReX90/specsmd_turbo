'use strict';

/**
 * What must hold in the harbour whatever goes wrong. The checks look at the drive, the disks and
 * the lease from outside, and share no judgement with the controllers. The interlock is written
 * out here once more for that reason: a mistake in the rules or the compiler has to show.
 */

const { Journal } = require('../src/journal/journal');
const { Replica, replay } = require('../src/state/replica');
const { encodeState } = require('../src/state/state');
const { decodeLease } = require('../src/lease/lease');
const { MAX_SKEW_MS } = require('../src/timing');

const NEVER_BOTH_OPEN = [['sluice', 'flush']];

class InvariantError extends Error {}

function hold(condition, message) {
  if (!condition) throw new InvariantError(message);
}

class Invariants {
  constructor(world) {
    this.world = world;
    /** The intents the drive ran a motor for. */
    this.moved = new Set();
    this.stoppedAt = {};
  }

  get live() { return this.world.nodes.map(({ controller }) => controller).filter(Boolean); }

  /** After every event. */
  step() {
    const { gates } = this.world.drive.status();
    const isOpen = (name) => gates[name].position > 0 || gates[name].moving;
    for (const [one, other] of NEVER_BOTH_OPEN) hold(!(isOpen(one) && isOpen(other)), `interlock: ${one} and ${other} are both open`);
    const leaders = this.live.filter(({ lease }) => lease.holds());
    hold(leaders.length < 2, 'lease: two controllers hold it at once');
    this.prefix();
  }

  /** What a follower that is in step has journaled is what its leader has. */
  prefix() {
    const leader = this.live.find((controller) => controller.leader);
    const follower = this.live.find((controller) => !controller.leader && controller.receiver.open);
    if (!leader || follower?.receiver.term !== leader.leader.term) return;
    const { lastSeq, lastCheck } = follower.replica.journal;
    const { journal } = leader.replica;
    hold(lastSeq <= journal.lastSeq && journal.checkAt(lastSeq) === lastCheck, `prefix: the follower's record ${lastSeq} is not the leader's`);
  }

  /** The state of every running controller is the fold of its journal, with and without a snapshot. */
  replay() {
    for (const { name, disk, controller } of this.world.nodes) {
      if (!controller) continue;
      const live = encodeState(controller.replica.state);
      const fresh = new Replica(disk.copy());
      hold(encodeState(fresh.state).equals(live), `replay: ${name} would start in another state than it runs in`);
      hold(encodeState(replay(fresh.journal)).equals(live), `replay: the whole journal of ${name} gives another state than its snapshot`);
    }
  }

  hear(event, detail) {
    if (event === 'halted') hold(false, `replica: a follower halted on ${detail.reason}`);
    if (event !== 'surveyed') return;
    hold(detail.before === null, `position: ${detail.gate} stands at ${detail.position}, and its runs left it at ${detail.before}`);
  }

  watch({ event, command, gate, at }) {
    if (event === 'stop') this.stoppedAt[gate] = at;
    if (event === 'start') this.started(command);
  }

  started({ gate, tag, direction }) {
    const { clock, program } = this.world;
    hold(!this.moved.has(tag), `twice: intent ${tag} moved ${gate} twice`);
    this.moved.add(tag);
    const { rest } = program.gates.find(({ name }) => name === gate);
    const rested = clock.now() - (this.stoppedAt[gate] ?? -Infinity);
    hold(rested >= rest - MAX_SKEW_MS, `rest: ${gate} ran after ${rested} ms of rest`);
    this.journaled(gate, tag, direction);
  }

  /** A motor starts only for an open intent that is safe: on both disks, or on one while the lease says solo. */
  journaled(gate, tag, direction) {
    const [term, seq] = tag.split('.').map(Number);
    const holders = this.world.nodes.map(({ disk }) => Journal.open(disk.safeCopy()))
      .filter((journal) => seq <= journal.lastSeq && journal.termAt(seq) === term);
    hold(holders.length > 0, `intent: ${gate} ran for ${tag}, which no disk holds`);
    for (const journal of holders) {
      const { pending } = replay(journal).gates[gate];
      hold(pending?.seq === seq && pending.direction === direction, `intent: ${gate} ran for ${tag}, which is settled`);
    }
    hold(holders.length === 2 || decodeLease(this.world.cell.load()).solo, `intent: ${gate} ran for ${tag}, which the follower lacks`);
  }

  /** After the calm stretch at the end of a run. */
  finish() {
    this.replay();
    const [leader] = this.live.filter((controller) => controller.leader);
    const follower = this.live.find((controller) => controller !== leader);
    hold(leader && follower, 'calm: there is no leader and follower');
    hold(!leader.lease.solo, 'calm: the leader is still solo');
    hold(follower.receiver.open && follower.replica.journal.lastSeq > 0, 'calm: the follower is not in step');
    const { now } = this.world.nodes.find(({ controller }) => controller === leader).clock;
    for (const [name, { pending }] of Object.entries(leader.replica.state.gates)) {
      hold(!pending || now() - pending.at < 40000, `calm: the intent of ${name} is never settled`);
    }
  }
}

module.exports = { Invariants, InvariantError };

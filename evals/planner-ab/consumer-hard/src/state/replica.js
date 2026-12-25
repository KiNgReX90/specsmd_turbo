'use strict';

/**
 * A journal and the state it folds to, kept together. This is the only place a state changes:
 * `write` on the leader, `accept` on the follower, `cut` when a follower drops a tail.
 */

const { Journal } = require('../journal/journal');
const { loadSnapshot, saveSnapshot } = require('./snapshot');
const { apply, digestOf, emptyState } = require('./state');

const SNAPSHOT_EVERY = 64;

/** The state of a journal: `from` or the empty state, then every record after it. */
function replay(journal, from = null) {
  let state = from ?? emptyState();
  while (state.seq < journal.lastSeq) state = apply(state, journal.record(state.seq + 1));
  return state;
}

class Replica {
  constructor(disk, { snapshotEvery = SNAPSHOT_EVERY, ...options } = {}) {
    this.disk = disk;
    this.snapshotEvery = snapshotEvery;
    this.journal = Journal.open(disk, options);
    this.fold();
  }

  fold() {
    const snapshot = loadSnapshot(this.disk, this.journal);
    this.snapshotSeq = snapshot?.seq ?? 0;
    this.state = replay(this.journal, snapshot);
  }

  /** Journals a record of this controller's own term. It is not on the disk before `sync`. */
  write(term, record) {
    const seq = this.journal.lastSeq + 1;
    const state = apply(this.state, { seq, term, record });
    this.journal.append(term, record);
    this.state = state;
    return seq;
  }

  /** Journals a record as the leader shipped it, once it is known to read and to fold. */
  accept(bytes) {
    const next = this.journal.readNext(bytes);
    const state = apply(this.state, next);
    this.journal.put(bytes, next.term, next.check);
    this.state = state;
  }

  sync() { this.journal.sync(); }

  /** Drops the records after `seq` and folds the rest again. */
  cut(seq) {
    this.journal.cut(seq);
    this.fold();
  }

  /** Call it only while every record is committed: a committed record is never cut. */
  snapshotIfDue() {
    if (this.state.seq - this.snapshotSeq < this.snapshotEvery) return;
    saveSnapshot(this.disk, this.state, this.journal.lastCheck);
    this.snapshotSeq = this.state.seq;
  }

  digest() { return digestOf(this.state); }
}

module.exports = { Replica, replay };

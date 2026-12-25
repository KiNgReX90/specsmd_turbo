'use strict';

/**
 * The signature under everything the runner keeps of a dispatch: its record, the current file of each
 * item that names it (run-dispatch.cjs) and the listings of its snapshots (run-listings.cjs). The key
 * is one per repository and sits in the user's cache beside them.
 *
 * What does not read is refused with the same way on for all three (`broken`), and never read as
 * nothing: an empty listing, or an item with no dispatch, would let a change pass that a record holds.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const { cacheOf, dispatchDirectory, refuse, stable } = require('./run-snapshot.cjs');

function key(tree, create = false) {
  const file = path.join(cacheOf(tree), 'proof-key');
  if (create) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    try {
      fs.writeFileSync(file, crypto.randomBytes(32), { mode: 0o600, flag: 'wx' });
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
    }
  }
  try {
    return fs.readFileSync(file);
  } catch (error) {
    return null;
  }
}

function signature(body, secret) {
  return crypto.createHmac('sha256', secret).update(JSON.stringify(stable(body))).digest('hex');
}

/** `body` with its signature, one it carried already replaced. */
function signedCopy(tree, body) {
  const bare = { ...body };
  delete bare.signature;
  return { ...bare, signature: signature(bare, key(tree, true)) };
}

/** Whether `signed` holds what this repository's key signed. */
function signedHere(tree, signed) {
  const secret = key(tree);
  const { signature: given, ...body } = signed || {};
  return Boolean(secret) && given === signature(body, secret);
}

/** The refusal of a file of the tree's dispatch folder that is missing or does not read, with the way on. */
function broken(tree, what) {
  return refuse(`${what}. Put it back from a copy of the cache. With no copy the dispatches of this tree cannot be read any more: remove ` +
    `${dispatchDirectory(tree)}, after which dispatch-log starts afresh, and verify-item takes the baseline of an item already built with --since`);
}

module.exports = { broken, signedCopy, signedHere };

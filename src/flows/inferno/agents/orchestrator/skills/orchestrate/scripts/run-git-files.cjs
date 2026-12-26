'use strict';

/**
 * What the files of a tree say of it: the branch it stands on and its primary checkout. Every question about the
 * folder of a tree's records asks both (run-state-dir.cjs), and a git process each time was most of a call.
 *
 * They are read as git reads them: `.git`, or the folder a linked worktree's `.git` names with its `commondir`, and
 * the HEAD in it. An answer decides where records stand, so one is given only where the files settle it, and null
 * sends the caller to git: a folder of a tree, a submodule, a branch that is packed, has no commit yet or stands for
 * another, another ref storage, and a call git was told the repository of, as inside a hook. Nothing is remembered
 * between two questions, so a tree that took another branch answers right at once.
 */

const fs = require('fs');
const path = require('path');

/** What tells git where the repository or its refs are, whatever the files of the tree say. */
const TOLD = ['GIT_DIR', 'GIT_COMMON_DIR', 'GIT_REFERENCE_BACKEND'];

const SHA = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/;

/** A file of git's without the blanks git drops at its end, a carriage return among them. */
const read = (...at) => fs.readFileSync(path.join(...at), 'utf8').replace(/[ \t\r\n]+$/, '');

/** The git folder of `tree` as `own`, the one its worktrees share as `common`, and the text of its HEAD, or null where git is asked. */
function gitFiles(tree) {
  if (TOLD.some((name) => process.env[name] !== undefined)) return null;
  try {
    const at = path.resolve(tree, '.git');
    const linked = !fs.statSync(at).isDirectory();
    // A relative path in either file starts at the folder that holds it, whatever symlink led there.
    const own = linked ? path.resolve(fs.realpathSync(tree), /^gitdir: (.+)$/.exec(read(at))[1]) : at;
    // A submodule has no commondir, and git answers for it.
    const common = linked ? fs.realpathSync(path.resolve(own, read(own, 'commondir'))) : at;
    // An old HEAD is a symlink to its branch, and read through it says the commit alone.
    if (fs.lstatSync(path.join(own, 'HEAD')).isSymbolicLink()) return null;
    const head = read(own, 'HEAD');
    const whole = (SHA.test(head) || head.startsWith('ref: refs/')) && ['objects', 'refs'].every((name) => fs.existsSync(path.join(common, name)));
    return whole ? { own, common, head } : null;
  } catch (error) {
    return null; // whatever is missing or unreadable here, git says what it is
  }
}

/** The primary checkout of `tree`, or null where git is asked. */
function primaryOf(tree) {
  const files = gitFiles(tree);
  return files && path.dirname(files.common);
}

/** The branch `tree` stands on, `HEAD` where it stands on none, or null where git is asked. */
function branchOf(tree) {
  const files = gitFiles(tree);
  if (!files) return null;
  try {
    if (/refstorage/i.test(read(files.common, 'config'))) return null;
    if (SHA.test(files.head)) return 'HEAD';
    const [, name] = /^ref: refs\/heads\/(.+)$/.exec(files.head);
    return SHA.test(read(files.common, 'refs', 'heads', name)) ? name : null;
  } catch (error) {
    return null;
  }
}

module.exports = { branchOf, gitFiles, primaryOf };

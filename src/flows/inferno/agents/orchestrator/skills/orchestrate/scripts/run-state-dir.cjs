'use strict';

/**
 * The folder of a tree's run records under the cache: its gate and lane jobs and their results,
 * its lane accepts, its owner, its check sessions, its mutate journal, its scan and the logs of
 * its steps. This module alone names it; no other file joins the cache folder with a branch name
 * (test-state-dir.test.cjs holds every script to that).
 *
 * On a branch the folder is `<cache>/<branch>/`, as it always was: git checks a branch out in one
 * worktree at a time. Git names every detached checkout `HEAD`, so a folder named by the branch
 * was one folder for every detached tree of a repository, and a gate in one answered another's
 * wait. A detached tree's folder is named by the tree, never by its commit:
 * `<cache>/.detached/<name>-<hash>/`, the folder name of its top level reduced to [A-Za-z0-9._-]
 * and the first 8 hex of the sha256 of its real path. A name reduced to nothing or to dots alone is
 * left out, and the hash alone names the folder. No branch maps there, since a ref's path component
 * never starts with a dot. A tree reached through a symlink is the tree it points to; a tree that
 * is moved gets a new folder, and one that leaves its branch or checks one out changes folder with it.
 *
 * A tree a step made beside an intent tree, to prove a commit in (run-side-tree.cjs), keeps its own
 * folder for its marks and sessions. What it proves is the intent tree's, so its jobs, their results
 * and logs and the gate's verdict go to that tree's folder (`homeDir`), where the gate looks for them.
 * `proofTree` names the one a commit of an intent's own worktree is proven in (run-proof-tree.cjs).
 *
 * A plan's cross-check belongs to no tree: it is checked on the base and repaired in its intent's own
 * tree, so its folder is named by the intent alone, `<cache>/.plans/<intent>/`, in every tree.
 *
 * The cache folder itself is named by the folder name of the primary checkout, so two repositories
 * checked out under one name share it. What a branch or a tree names stays apart; what an intent
 * names, its dispatch log and its plan's rounds, carries the mark of its repository (`repoMark`).
 */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const { gitFiles } = require('./run-git-files.cjs');

const DETACHED = '.detached';
const PLANS = '.plans';
/** The note in a side tree's own git dir: `tree`, the intent tree it stands beside. */
const SIDE_NOTE = 'inferno-side-tree.json';

/**
 * The real path of the top level of the tree `dir` is in, which git prints with every symlink
 * resolved, or `dir` as given when it is in no tree, as a removed tree is not.
 */
function realTree(dir) {
  try {
    return lib.repoRoot(dir);
  } catch (error) {
    return dir;
  }
}

/** The real path of a folder, or its whole path as given while it is not there. */
const real = (dir) => {
  try {
    return fs.realpathSync(dir);
  } catch (error) {
    return path.resolve(dir);
  }
};

/** Do two paths name one tree. */
const sameTree = (a, b) => realTree(a) === realTree(b);

/** The repository of a tree, as a record two checkouts may share names it: a hash of its primary checkout's real path, one for every linked worktree. */
const repoMark = (tree) => crypto.createHash('sha256').update(fs.realpathSync(lib.primaryRoot(tree))).digest('hex').slice(0, 12);

/** Whether a mark is of this tree's repository, as a function of the mark; a record written before there was one carries none, and counts. */
function ofRepo(tree) {
  const own = repoMark(tree);
  return (mark) => !mark || mark === own;
}

/** The folder of the branch `branch`, which claim and ship address by its name. */
const branchDir = (tree, branch) => path.join(lib.cacheDir(tree), branch);

/** A detached tree's name: its reduced folder name and the hash of its real path, or the hash alone. */
function detachedName(tree) {
  const real = realTree(tree);
  const hash = crypto.createHash('sha256').update(real).digest('hex').slice(0, 8);
  const name = path.basename(real).replace(/[^A-Za-z0-9._-]/g, '');
  return /^\.*$/.test(name) ? hash : `${name}-${hash}`;
}

/** Where the tree's records go, and the name its merge slot ticket is held under unless a holder is named. */
function place(tree) {
  const branch = lib.currentBranch(tree);
  if (branch !== 'HEAD') return { dir: branchDir(tree, branch), holder: branch };
  const name = detachedName(tree);
  return { dir: path.join(lib.cacheDir(tree), DETACHED, name), holder: name };
}

/** The folder of the tree's run records. */
const stateDir = (tree) => place(tree).dir;

/**
 * The folder of a plan's cross-check, one per intent whatever tree or branch the call runs in. Its
 * rounds and its gaps file stand beside it, so its parent folder holds all there is of a plan.
 */
const planDir = (tree, intent) => path.join(lib.cacheDir(tree), PLANS, intent, 'plan');

/** The merge slot holder a tree takes, renews and releases by default: its branch, or its detached folder's name. */
const holderOf = (tree) => place(tree).holder;

/** The git folder of a tree as `own` and the one its worktrees share as `common`, neither outside git. */
function gitDirs(tree) {
  const files = gitFiles(tree);
  if (files) return files;
  const [own, common] = lib.gitLines(tree, ['rev-parse', '--git-dir', '--git-common-dir'], { tolerate: true }).map((dir) => path.resolve(tree, dir));
  return { own, common };
}

/** The intent tree a side tree stands beside, by its note, and any other tree itself. */
function homeOf(tree) {
  try {
    if (lib.currentBranch(tree) !== 'HEAD') return tree;
    const note = JSON.parse(fs.readFileSync(path.join(gitDirs(tree).own, SIDE_NOTE), 'utf8'));
    return typeof note.tree === 'string' && fs.existsSync(note.tree) ? note.tree : tree;
  } catch (error) {
    return tree;
  }
}

/** The folder of the jobs, logs and verdict of what runs in a tree: its own, or its intent tree's. */
const homeDir = (tree) => stateDir(homeOf(tree));

/** Whether the host's config says how to make a fresh worktree ready, an empty list that it needs nothing. A config no step can read says nothing. */
function namesBootstrap(tree) {
  try {
    const { worktree } = lib.parseYaml(fs.readFileSync(path.join(tree, lib.SPECS_DIR, 'config.yaml'), 'utf8'));
    return Boolean(worktree) && Array.isArray(worktree.bootstrap);
  } catch (error) {
    return false;
  }
}

/**
 * Where a step proves a commit of `tree`, there or not yet: `<tree>.proof` beside an intent's own worktree on
 * a host whose `worktree.bootstrap` can install one. Without that list whoever installed the worktree did it
 * by hand, and a check beside it would go red on what is missing there: it stays in the tree itself, as on
 * the primary checkout, in a side tree and outside git.
 */
function proofTree(tree) {
  const { own, common } = gitDirs(tree);
  return !common || own === common || homeOf(tree) !== tree || !namesBootstrap(tree) ? tree : `${realTree(tree)}.proof`;
}

/** Whether a commit of `tree` is proven in a tree beside it. */
const apart = (tree) => proofTree(tree) !== tree;

module.exports = { SIDE_NOTE, apart, branchDir, holderOf, homeDir, homeOf, ofRepo, planDir, proofTree, real, repoMark, sameTree, stateDir };

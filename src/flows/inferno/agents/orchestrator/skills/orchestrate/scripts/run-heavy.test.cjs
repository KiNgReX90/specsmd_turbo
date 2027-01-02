'use strict';

// What the machine's build wrapper queues, and what it has to leave alone: a command is heavy by what it runs, never by the name
// of a file or an intent among its arguments.

const assert = require('node:assert/strict');
const test = require('node:test');

const { isHeavy } = require('./run-heavy.cjs');

const all = (heavy, commands) => {
  for (const command of commands) assert.equal(isHeavy(command), heavy, command);
};

test('a command is heavy by its program, its script or its subcommand', () => {
  all(true, [
    'npm test', 'cargo test', 'npm run build', 'npx playwright test', 'npm run verify:integration', 'node scripts/build-app.mjs',
    'pnpm run test:unit', 'npm --silent test', 'npm --prefix packages/cart run build', 'npx --no vitest run', 'make -j8 test', './gradlew -p cart test',
    './scripts/build.sh --fast', 'bash scripts/build.sh', 'docker build .', 'docker compose up --build', 'cmake --build out', 'ninja -C build',
    'node --test src/cart.mjs', 'node --no-warnings scripts/build-app.mjs', 'node -r ./setup.cjs scripts/build-app.mjs', 'node cli.mjs test', 'node cli.mjs --env ci build', 'node cli.mjs --env=ci build',
    'bun test', 'bun run build', 'deno task build', 'python -m build', 'yarn node scripts/build-app.mjs', 'pnpm dlx @shop/build',
  ]);
});

test('the value of an option and a later path say nothing of what runs', () => {
  const carried = '.specs-inferno/intents/gift-card-tests-in-the-cart/a.log';
  all(false, [
    `node run.cjs gate --lane x --carry ${carried} --carry ${carried}`, `node scripts/close.mjs --carry=${carried}`, `node --no-warnings scripts/close.mjs close --carry ${carried}`,
    'node run.cjs gate --lane tests', 'bun run scripts/close.mjs --lane tests', 'node -r ./tests/setup.cjs scripts/close.mjs', 'npm --prefix packages/tests run lint', 'npm run lint -- tests/cart.mjs', 'eslint src/cart.test.ts',
    'cd src/tests && npm run lint', 'npm run lint > build.log 2>&1', 'TARGET=build npm run lint', 'node /shop/.worktrees/gift-card-tests-in-the-cart/scripts/close.mjs',
  ]);
});

test('a launcher, a wrapper or a shell in front hides nothing', () => {
  all(true, [
    'timeout 600 ./scripts/build.sh', 'nice -n 10 ./scripts/build.sh', 'env CI=1 npm test', 'CI=1 npm test', 'xvfb-run -a npx playwright test', 'flock /tmp/shop.lock npm test',
    'bash -lc "cd cart && npm test"', "sh -c 'vitest'", 'docker run --rm shop/app npm --silent test', 'npx concurrently "npm run lint" "npm run build"', 'if true; then ./scripts/build.sh; fi',
    'npm run lint && npm run build', 'echo "$(npm test)"', 'node with-db.mjs -- ./scripts/build.sh', 'node with-db.mjs "npm test"', 'node with-db.mjs env CI=1 bash -c "npm test"',
  ]);
  all(false, ['bash -lc "node run.cjs gate --carry docs/tests/a.log"', 'node with-db.mjs bash -c "node scripts/close.mjs --carry docs/tests/a.log"', 'timeout 600 node scripts/close.mjs --carry docs/tests/a.log']);
});

test('a test runner that the words do not name is heavy by the files it is given, as it was', () => {
  all(true, ['pytest tests/cart', 'python -m pytest tests/cart', 'npx jest src/cart.test.ts', 'node node_modules/jest/bin/jest.js --ci tests', 'nyc mocha test/cart.js', 'vendor/bin/phpunit tests']);
  all(false, ['pytest cart', 'npx jest cart']);
});

test('the shell\'s own `test` is a probe', () => {
  all(false, ['test -f x', '! test -e dist/tests/a.js', '[ -e dist/build/app.js ]', 'test "$(cat dist/version)" = 3', 'test -f src/a.ts && echo yes']);
  all(true, ['test -f src/a.ts && npm run build', 'test "$(npm test)" = ok']);
});

test('a line the shell reader does not read is judged whole', () => {
  all(true, ['cat <<END\nnpm test\nEND', 'case $1 in a) npm run build;; esac']);
  all(false, ['cat <<END\nnpm run lint\nEND', 'test -f x && cat <<END\nnpm run lint\nEND']);
});

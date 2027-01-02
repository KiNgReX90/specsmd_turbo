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
    'npm test', 'cargo test', 'npm run build', 'npx playwright test', 'npm run verify:integration', 'node scripts/build-app.mjs', './scripts/build.sh --fast', 'bash scripts/build.sh',
    'npm --silent test', 'npm --prefix packages/cart run build', 'npm run --workspace packages/cart build', 'npm run -w cart -s build', 'npm run --if-present build', 'node --no-warnings scripts/build-app.mjs',
    'node -r ./setup.cjs scripts/build-app.mjs', 'node --test src/cart.mjs', 'node cli.mjs test', 'node cli.mjs --env ci build', 'node cli.mjs --env=ci build', 'node cli.mjs --build', 'python manage.py --no-color test', './scripts/ci.sh --verbose build', './make.sh -j8 build', 'node yarn.cjs --silent test', './mvnw.sh -q test', 'bun run build',
  ]);
});

test('behind a script or an npm script the value of an option and a path say nothing of what runs', () => {
  const carried = '.specs-inferno/intents/gift-card-tests-in-the-cart/a.log';
  all(false, [
    `node run.cjs gate --lane x --carry ${carried} --carry ${carried}`, `node scripts/close.mjs --carry=${carried}`, `node --no-warnings scripts/close.mjs close --carry ${carried}`,
    `timeout 600 node scripts/close.mjs --carry ${carried}`, `bash -lc "node run.cjs gate --carry ${carried}"`, `node with-db.mjs -- node scripts/close.mjs --carry ${carried}`,
    'node run.cjs gate --lane tests', 'node run.cjs gate --carry .specs-inferno/intents/cypress-tests/a.log', 'node /shop/.worktrees/cypress-tests/scripts/close.mjs', './scripts/close.sh --lane tests', 'bun run scripts/close.mjs --lane tests', 'node -r ./tests/setup.cjs scripts/close.mjs',
    'npm --prefix packages/tests run lint', 'npm run lint -- tests/cart.json', 'npm run lint -- --dir tests', 'node scripts/close.mjs docs/tests', 'node scripts/close.mjs --carry docs/tests/a.mjs', 'npm run jest cart', 'node scripts/close.mjs --', 'python3.12 scripts/close.py --suite tests', 'test -f dist/a.js && npm run ${LINT}',
    'cd src/tests && npm run lint', 'npm run lint > build.log 2>&1', 'TARGET=build npm run lint',
    'node /shop/.worktrees/gift-card-tests-in-the-cart/scripts/close.mjs', 'node --import /shop/.worktrees/gift-card-tests-in-the-cart/a.mjs scripts/close.mjs --cart "$CART"',
  ]);
  all(true, ['npx --no playwright-lane node /shop/.worktrees/cart/scripts/close.mjs', 'npm run spec -- tests', 'node scripts/close.mjs "$CART" tests', 'node scripts/close.mjs "${CART:-build}"']);
});

test('a form nobody but its program reads is judged whole, so no heavy work passes the queue', () => {
  all(true, [
    'yarn jest tests/unit', 'node node_modules/jest/bin/jest.js --ci tests/unit', 'php -d memory_limit=-1 vendor/bin/phpunit tests/unit', 'npm run jest tests/unit', 'node with-db.mjs jest tests/unit', 'vendor/bin/spec tests/unit',
    'flock /tmp/shop.lock ./scripts/build.sh', 'sudo -u app ./scripts/build.sh', 'timeout -s KILL 600 ./scripts/build.sh', 'docker compose exec app ./scripts/build.sh', './gradlew -p cart test',
    'python3.12 scripts/build.py', 'python -W ignore -m pytest tests/unit', 'python -m checks a.py tests/unit', 'npx vite-node scripts/build.ts', 'node node_modules/.bin/checks a.mjs tests/unit',
    'bash -euo pipefail scripts/build.sh', 'ts-node -P tsconfig.json scripts/build.ts', 'node --env-file .env scripts/build.mjs', 'pwsh -ExecutionPolicy Bypass -File scripts/build.ps1',
    'nx affected --target=test', 'make build/app', 'yarn test/unit', 'yarn checks run cart tests/unit', 'npm run ${TASK:-build}', '"$NODE" scripts/build.mjs', 'for t in tests/*.sh; do "$t"; done', 'eslint src/cart.test.ts',
  ]);
});

test('a wrapper or a shell in front hides nothing', () => {
  all(true, [
    'timeout 600 node scripts/build.mjs', 'env CI=1 npm test', 'CI=1 npm test', 'bash -lc "cd cart && npm test"', "sh -c 'vitest'", 'docker run --rm shop/app sh -c "npm test"', 'sh -c "npm run lint" tests',
    'npx concurrently "npm run lint" "npm run build"', 'if true; then ./scripts/build.sh; fi', 'npm run lint && npm run build', 'echo "$(npm test)"', 'bash -c "npm run ${TASK:-build}"',
    'node with-db.mjs -- ./scripts/build.sh', 'node with-db.mjs "npm test"', './scripts/with-env.sh ./scripts/build.sh', 'node with-db.mjs node scripts/build.mjs', 'npm run with-env -- ./scripts/build.sh',
    'node with-db.mjs node_modules/.bin/jest tests/unit', './scripts/dc.sh exec app vendor/bin/phpunit tests/unit', 'yarn run zx scripts/build.mjs',
  ]);
});

test('the shell\'s own `test` is a probe', () => {
  all(false, ['test -f x', '! test -e dist/tests/a.js', '[ -e dist/build/app.js ]', 'test "$(cat dist/version)" = 3', 'ssh shop "cd cart; test -f build/a"', 'eval "cd cart && test -f dist/build.js"', 'test -f src/a.ts && echo yes']);
  all(true, ['test -f src/a.ts && npm run build', 'test "$(npm test)" = ok']);
});

test('a line the shell reader does not read is judged whole', () => {
  all(true, ['cat <<END\nnpm test\nEND', 'case $1 in a) npm run build;; esac']);
  all(false, ['cat <<END\nnpm run lint\nEND', 'test -f x && cat <<END\nnpm run lint\nEND']);
});

'use strict';
// A host's wrapper for the checks and probes it takes to its test machine (run-check-exit.cjs). It
// says what it does, runs the command it was given in the tree it was given, brings its error stream
// back after its output, as a connection that carries the two apart may, and ends with WRAP_ENDS or
// that command's exit. With WRAP_FAILS it ends with that exit from call WRAP_FROM on, the first
// without it, up to call WRAP_UNTIL, prints WRAP_SAYS and runs nothing. Each call logs the tree and
// the variable WRAP_AS.
const fs = require('node:fs');
const path = require('node:path');

const { writeFile } = require('./test-write.cjs');

const WRAP = `#!/bin/sh
echo "\${WRAP_AS:-run} $1" >> "$WRAP_LOG"
echo 'wrapper: syncing the tree'
nth=$(wc -l < "$WRAP_LOG")
if [ -n "$WRAP_FAILS" ] && [ "$nth" -ge "\${WRAP_FROM:-1}" ] && [ "$nth" -le "\${WRAP_UNTIL:-99}" ]; then echo "\${WRAP_SAYS:-connection lost}"; exit "$WRAP_FAILS"; fi
cd "$1" && bash -c "$2" 2> "$WRAP_LOG.err"
code=$?
cat "$WRAP_LOG.err"
echo 'wrapper: the run ended'
exit "\${WRAP_ENDS:-$code}"
`;

/** Write the wrapper into `dir`: its path, its call log, and the calls it logged. */
function hostWrapper(dir) {
  const wrap = path.join(dir, 'wrap.sh');
  writeFile(wrap, WRAP, { mode: 0o755 });
  const log = path.join(dir, 'wrap.log');
  return { wrap, log, ran: () => (fs.existsSync(log) ? fs.readFileSync(log, 'utf8').split('\n').filter(Boolean) : []) };
}

module.exports = { hostWrapper };

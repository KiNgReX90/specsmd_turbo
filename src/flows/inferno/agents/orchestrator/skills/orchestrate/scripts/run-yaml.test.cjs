const assert = require("node:assert/strict");
const test = require("node:test");

const yaml = require("./run-yaml.cjs");

// --- quoted scalars ---------------------------------------------------------

test("a double-quoted scalar decodes an escaped quote", () => {
  const doc = yaml.parseYaml('finalize_check: "test -z \\"$(echo)\\""\n');
  assert.equal(doc.finalize_check, 'test -z "$(echo)"');
});

test("a double-quoted scalar decodes an escaped backslash", () => {
  const doc = yaml.parseYaml('finalize_check: "! git grep -n \\"a\\\\|b\\""\n');
  assert.equal(doc.finalize_check, '! git grep -n "a\\|b"');
});

test("a double-quoted scalar decodes a newline, a tab, a slash and a quote", () => {
  const doc = yaml.parseYaml('note: "one\\ntwo\\tthree\\/four\\\'five"\n');
  assert.equal(doc.note, "one\ntwo\tthree/four'five");
});

test("a single-quoted scalar decodes a doubled quote and nothing else", () => {
  const doc = yaml.parseYaml("note: 'it''s a\\nliteral'\n");
  assert.equal(doc.note, "it's a\\nliteral");
});

test("an escape the parser does not implement is a BAD_MANIFEST error naming the key", () => {
  assert.throws(
    () => yaml.parseYaml('finalize_check: "grep -E \\"^\\sfoo\\""\n'),
    (error) => {
      assert.equal(error.name, "RunError");
      assert.equal(error.code, "BAD_MANIFEST");
      assert.equal(error.exit, 2);
      assert.match(error.message, /finalize_check/);
      assert.match(error.message, /\\s/);
      return true;
    },
  );
});

test("a double-quoted scalar decodes YAML's code point escapes, in a value, a key and an inline list", () => {
  const read = (body) => yaml.parseYaml(`a: "${body}"\n`).a;
  assert.equal(read("a\\u2014b"), "a\u2014b");
  assert.equal(read("\\x41"), "A");
  assert.equal(read("\\U0001F600"), "\u{1F600}");
  assert.equal(read("\\U0010ffff"), "\u{10FFFF}");
  assert.equal(read("\\u00e9\\u00E9 2"), "\u00e9\u00e9 2", "either case of a hex digit, and the text after it");
  assert.equal(read("\\uD7FF\\uE000"), "\uD7FF\uE000", "the code points on both sides of the surrogates");
  assert.equal(read("\\\\u2014"), "\\u2014", "an escaped backslash before a u is no escape of a character");
  assert.deepEqual(yaml.parseYaml('"a\\x20b": ["c\\u002Cd", e]\n'), { "a b": ["c,d", "e"] });
});

test("a code point escape cut short, with a digit that is not hex or of no character stays BAD_MANIFEST and names the forms", () => {
  for (const body of ["\\u20", "\\u20G4", "\\u20 4a", "\\x4", "\\xZZ", "\\U0001F60", "\\U00110000", "\\uD83D", "\\uDFFF", "\\uD83D\\uDE00", "\\u"]) {
    assert.throws(
      () => yaml.parseYaml(`replace: "a${body}"\n`),
      (error) => {
        assert.equal(error.code, "BAD_MANIFEST", body);
        assert.match(error.message, /value of replace\..*\\xXX, \\uXXXX or \\UXXXXXXXX with exactly that many hex digits/, body);
        return true;
      },
    );
  }
});

test("quoted writes any text in printable ASCII, and the reader gives the same text back", () => {
  assert.equal(yaml.quoted("a\u2014b"), '"a\\u2014b"');
  assert.equal(yaml.quoted("\u{1F600}"), '"\\U0001f600"');
  assert.equal(yaml.quoted('say "hi" \\ ~'), '"say \\"hi\\" \\\\ ~"', "printable ASCII stays as it is");
  const text = `one\ntwo\r\tthree\0\x7f\x1b \u00a0 \u2028 \uFFFF \u{10000} \u{10FFFF} \\u2014 '#: "`;
  assert.match(yaml.quoted(text), /^[ -~]*$/);
  assert.equal(yaml.parseYaml(`a: ${yaml.quoted(text)}\n`).a, text);
});

// --- comments and inline lists ----------------------------------------------

test("a hash inside quotes is text and a trailing hash is still a comment", () => {
  const doc = yaml.parseYaml('a: "count #1 here"   # the tail comment\nb: plain # gone\n');
  assert.equal(doc.a, "count #1 here");
  assert.equal(doc.b, "plain");
});

test("a hash after an escaped quote stays inside the value", () => {
  const doc = yaml.parseYaml('a: "say \\"hi # keep\\""\n');
  assert.equal(doc.a, 'say "hi # keep"');
});

test("an inline list decodes every entry and splits outside quotes only", () => {
  const doc = yaml.parseYaml('paths: [a, "b # c", "d\\"e", \'f\'\'g\', "x, y"]\n');
  assert.deepEqual(doc.paths, ["a", "b # c", 'd"e', "f'g", "x, y"]);
  assert.deepEqual(yaml.parseYaml("depends_on: []\n").depends_on, []);
});

// --- the shapes the flow's own files carry ----------------------------------

test("maps, block lists, nested lists and block scalars still parse", () => {
  const doc = yaml.parseYaml(
    ["verification:", "  finalize:", "    - npm test", '    - "npm run check:secrets"', "  scopes:", '    "cargo test":', "      - src-tauri/**", "notes: |", "  one", "  two", ""].join("\n"),
  );
  assert.deepEqual(doc.verification.finalize, ["npm test", "npm run check:secrets"]);
  assert.deepEqual(doc.verification.scopes["cargo test"], ["src-tauri/**"]);
  assert.equal(doc.notes, "one\ntwo");
});

// --- nothing is parsed halfway ----------------------------------------------
// A header written `verification: # the cheap checks` used to read as an empty string, and
// the whole nested block under it, plus every key after it, fell out of the config with no
// error at all. A gate list nobody could see is a gate nobody runs.

test("a header with a trailing comment keeps its block and everything after it", () => {
  const doc = yaml.parseYaml(
    [
      "verification: # the cheap checks, about a minute",
      "  integrate:",
      "    - npm run check",
      "    - npm test",
      "  finalize:",
      "    - npm run build",
      "delivery:",
      "  base_branch: main",
      "",
    ].join("\n"),
  );
  assert.deepEqual(doc.verification.integrate, ["npm run check", "npm test"]);
  assert.deepEqual(doc.verification.finalize, ["npm run build"]);
  assert.equal(doc.delivery.base_branch, "main");
});

test("a line the parser cannot place stops the parse and names the line", () => {
  assert.throws(
    () => yaml.parseYaml("verification:\n  integrate:\n    - npm test\n  a line with no key\n"),
    (error) => {
      assert.equal(error.code, "BAD_YAML");
      assert.match(error.message, /a line with no key/);
      return true;
    },
  );
});

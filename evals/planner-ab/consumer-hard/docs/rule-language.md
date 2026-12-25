# Rule language

`rules/basin.rules` says when each gate moves. Both controllers compile it at their start, and the
leader journals the hash of the compiled program.

```text
file        = { declaration } ;
declaration = "sensor" name "range" number "to" number ";"
            | "gate" name "travel" number "rest" number ";"
            | "interlock" name "with" name ";"
            | "latch" name "on" expression "off" expression ";"
            | "let" name "=" expression ";"
            | "control" name "{" { "when" expression "then" action ";" } "}" ;
action      = "open" | "close" | "hold" ;
expression  = conjunction { "or" conjunction } ;
conjunction = negation { "and" negation } ;
negation    = "not" negation | comparison ;
comparison  = sum [ ( "<" | "<=" | ">" | ">=" | "==" | "!=" ) sum ] ;
sum         = unit { ( "+" | "-" ) unit } ;
unit        = number | "true" | "false" | name | query "(" name ")" | "(" expression ")" ;
query       = "position" | "moving" | "idle" ;
```

A number is digits and a unit, without a space: `620cm`, `45s`, `2min`, `4`. `#` starts a comment.

## Types

| Type | What | Written as |
| --- | --- | --- |
| level | A height above datum | `cm`, a sensor |
| duration | A time | `s`, `min`, `idle(gate)` |
| count | Notches of a gate | a number without a unit, `position(gate)` |
| flag | Yes or no | `true`, `false`, a latch, a comparison, `moving(gate)` |

Both sides of an operator have the same type. A name is declared before it is used, and once.

## Meaning

- **sensor**: a level, with the range it can be in. When a sensor gives no level or one out of its
  range, no rule runs until it is well again.
- **gate**: its travel in notches from closed (0) to open, and how long its motor rests after a run.
- **interlock**: the two gates are never both off their closed position. A gate that has an open
  intent counts as off it.
- **latch**: a flag with a memory. It goes on when its first expression holds, and off when its
  second does. The journal remembers it.
- **let**: a name for an expression.
- **control**: what a gate should do. The first case that holds decides, and when none does the
  gate stays as it is. Every gate has one control.
- `idle(gate)`: how long ago the last run of that gate ended, 0 while it runs.

A run starts only when the motor has rested and no interlock is against it. The control does not
have to say so. A compiled program is at most 4096 bytes, and one round of it at most 4096 steps.

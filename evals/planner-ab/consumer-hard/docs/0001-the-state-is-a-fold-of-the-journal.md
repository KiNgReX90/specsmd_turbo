# 0001: The state is a fold of the journal

Status: accepted.

A controller keeps nothing that it could not find again in its journal. The state is made by
applying the records one by one, and a decision reads the state and the sensors only. Whoever
starts from the same records comes to the same state, byte for byte, and the two controllers
compare their digests every two seconds to prove it.

So a record holds what was decided and seen, with its time, and applying one reads no clock, no
sensor and no rule.

The records are never thinned out. The gates give a few hundred records a day, the water board
wants ten years of them, and a snapshot makes the start fast enough.

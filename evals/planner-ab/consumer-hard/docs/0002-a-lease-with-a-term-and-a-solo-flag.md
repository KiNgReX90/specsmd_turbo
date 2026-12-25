# 0002: A lease with a term, and a solo flag

Status: accepted.

Two controllers cannot vote. The lease cell in the drive cabinet decides: it holds one record that
changes by compare-and-swap only, and both controllers reach it over the same bus as the motors. A
controller that cannot reach the cell cannot move a gate either.

- Every take of the lease starts a new term. The drive refuses a command of an older one, because
  a controller that stalls does not notice that its lease ended.
- A leader moves a gate only for a record that both controllers have on disk. When the follower is
  away, the gates still have to move, so the leader may go on alone. It says so in the lease
  record first (`solo`), and from then on only that controller can lead, until the other has
  caught up.
- When a `solo` leader breaks down for good, the gates wait for people. We chose that over a
  controller that does not know which motors ran.

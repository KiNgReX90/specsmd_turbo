# Wire protocol

The line between the two control huts, on which the leader ships its journal to the follower. This
document is the source of the protocol, and the code follows it. The two controllers are updated
one after the other, a day apart, so for that time they speak through this document only.

The line is a stream of bytes. It keeps their order, and may lose or damage any of them. Numbers
are written as in the journal format.

## Frames

| Bytes | Field |
| --- | --- |
| 2 | The mark `a5 5a` |
| 1 | The message type |
| 2 | The length of the payload, 2048 at most |
| n | The payload |
| 4 | CRC-32 of all of the above |

A reader that finds no whole frame behind a mark goes on at the next mark.

## Messages, version 1

| Type | Name | From | Payload |
| --- | --- | --- | --- |
| 1 | `hello` | follower | Lowest and highest version it speaks (1, 1), the last record on its disk (4), the term of that record (4), its checksum (4), its window (2) |
| 2 | `refuse` | leader | Lowest and highest version the leader speaks (1, 1) |
| 3 | `welcome` | leader | Term (4), the version both speak from here on (1), the last record of the follower (4) |
| 4 | `rewind` | leader | Term (4), the record (4) and checksum (4) of the `hello` it answers, the last record the leader has of that record's term or an earlier one (4), the term of that one (4) |
| 5 | `records` | leader | Term (4), the number of the first record (4), a count (1), then per record its length (2) and its bytes as they stand in the journal |
| 6 | `ack` | follower | Term (4), the last record on its disk (4), its window (2) |
| 7 | `mark` | leader | Term (4), a record (4), the digest of the leader's state after it (8) |

A controller ignores a message of another term than the one in the lease record. The payloads of
`hello` and `refuse` are the same in every version, so that two controllers can always find out
that they do not understand each other. A message type a controller does not know is reported and
dropped.

## The handshake

1. The follower says `hello` every second until it is answered.
2. The leader picks the highest version both speak, or answers `refuse`.
3. When the leader has that very record, with that checksum, it answers `welcome`, and ships what
   follows. Otherwise it answers `rewind`. The follower then drops its records after the last one
   both can have, and says `hello` again.

## Shipping

- The leader ships a record only once it is on its own disk.
- The bytes of the records on their way never exceed the follower's window. The follower drops
  what comes over it.
- The follower acknowledges a record only once it is on its own disk.
- When nothing was acknowledged for 1.5 seconds, the leader ships again from the first record that
  was not.
- When the follower has everything, the leader sends a `mark` every two seconds. The follower
  compares the digest with that of its own state after the same record, and answers with an `ack`.
  When they differ it halts, reports it, and never leads.

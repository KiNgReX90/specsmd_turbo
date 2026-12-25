# Journal format

This document is the source of the format, and the code follows it. The journals of the last ten
years are kept, and a controller must read all of them, so a format in use never changes: a new
meaning is a new record type, or a new version of one, written here first.

All numbers are unsigned and big-endian. A text is one length byte and its UTF-8 bytes. A time is
six bytes, in milliseconds.

## Segment files

A journal is a row of files `journal-<number>.log`, named after the first record in them in ten
digits. A record is never split over two files. A new file starts when the next record would take
the last one over its size limit, and the file before it is synced first.

| Bytes | Field |
| --- | --- |
| 4 | `QHJL` |
| 1 | The format of the envelope below: 1 |
| 4 | The sequence number of the first record in the file |
| 4 | The checksum of the record before it, 0 for the first record of all |
| 4 | CRC-32 of the 13 bytes above |

## Records

| Bytes | Field |
| --- | --- |
| 4 | The length of the body, 512 at most |
| 1 | The record type |
| 1 | The version of that type |
| 4 | The term it was written in, never lower than that of the record before it |
| n | The body |
| 4 | CRC-32 of all of the above, continued from the checksum of the record before it |

Sequence numbers are not written down: they count from 1, without gaps. Because the checksums are
chained, the checksum of one record stands for the whole journal up to it.

| Type | Name | Version | Body |
| --- | --- | --- | --- |
| 1 | `lead` | 1 | The controller that leads from here on (text), time |
| 2 | `rules` | 1 | The hash of the compiled rules in force (32 bytes), time. It clears every latch. |
| 3 | `survey` | 1 | Gate (text), position (1), time. The gate stands there, and no run of ours took it there. |
| 4 | `latch` | 1 | Latch (text), on (1: 0 or 1), time |
| 5 | `intent` | 1 | Gate (text), direction (1: 0 close, 1 open), position now (1), position wanted (1), time |
| 6 | `outcome` | 1 | Gate (text), sequence number of the intent (4), result (1: 0 done, 1 short, 2 not run), position (1), time |

A gate has one open intent at most. An `outcome` closes it. `short` is a run that stopped before
its target, `not run` one that never began.

A type or a version that is not in this table stops the reader. It is never skipped, because the
state after a skipped record is not the state.

## Reading after a crash

- The last file ends at the first record that does not read, and is cut there.
- A last file without a whole header is removed.
- Damage in any other place is not from a crash. The journal does not open, and people look at it.

## Snapshots

`snapshot-<sequence number>.bin` holds the state after that record. A snapshot is only a shortcut:
one that does not read, is in another version or does not fit the journal is passed over.

| Bytes | Field |
| --- | --- |
| 4 | `QHSN` |
| 1 | The format: 1 |
| 4 | The sequence number |
| 4 | The checksum of that record in the journal |
| 2 + n | The length of the encoded state, and the state as `encodeState` in `src/state/state.js` writes it |
| 4 | CRC-32 of all of the above |

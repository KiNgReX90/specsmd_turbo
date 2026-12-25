# 0003: A pulse is sent once, and settled by the position of the gate

Status: accepted.

The drive moves a gate for every pulse it accepts and cannot tell a repeated one from a new one.
The bus may lose a command, or its answer, or deliver it late. So nobody ever sends a pulse again.

1. The intent goes into the journal and is committed.
2. The pulse goes out once, with the moment after which the drive refuses it.
3. When no pulse for the intent can arrive any more, the position sensor tells what became of it,
   and the outcome goes into the journal: done, short, or not run.

After a change of the lead, step 3 waits for the fence. Only when the drive holds the new term is
a pulse of the old leader refused, and only then is the position the last word. A motor that still
runs then is stopped, since nobody is left to hold it, and its intent is settled as short.

If the gate should still be elsewhere, the rules say so again and a new intent is made.

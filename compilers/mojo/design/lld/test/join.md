# Joined native calls

The driver runs each selected call once in each native build. A shared
boundary case owns one group of consecutive calls. Take the opening count
before entering the call or group and the closing count after its cleanup,
including the boundary reset. Initialise the test boundary counter before
the opening count. A twenty second alarm applies to each call separately.

A first use of a module constant can retain its typed backing until the
process ends. On any nonzero delta, report the delta and finish the process
normally at that boundary. The same call must never run again in this build.
Continue with the next call in a fresh process. Use the exit measurement
from blocks.c in both builds. Only a positive delta followed by a clean
exit and a measured zero balance counts as process lifetime. Preserve those
measurements separately from the returned values. A missing measurement,
a negative delta, a nonzero exit balance or an abnormal exit fails the case.
Never clear a delta on the basis of a program name or a type of allocation.

A failed native instantiation belongs to the explicitly named case in its
diagnostic chain. An unattributed compiler failure stops the batch. Preserve
the last native message before a signal together with the diagnostic, so
a bounds error and an empty optional remain distinguishable.

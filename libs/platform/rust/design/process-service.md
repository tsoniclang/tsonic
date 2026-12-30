# Process service

## Terminal ownership

Follow [S1.1](LLD.md#s11-terminal-query-and-teardown). A TerminalState
owns one Lock around an UnsafeCell of Attributes. Construct the state without touching
stdin. Borrow it to update the terminal under that lock. Attributes
remains the only owner of the saved record and the restoration operation.
Retiring a state consumes it. Dropping its contents makes the same last
restoration attempt as normal slot teardown.

TerminalState promises Send and Sync through Unsafe. The saved terminal
record contains plain data. Every update enters the same lock, rejects a
recursive entry and keeps the borrow within a named Grant. Its ordinary
scope end releases the lock on either exit. Only the boolean result escapes. Final restoration has
exclusive ownership after the last lease ends.

In Rust keep a TerminalState in `slot(executor, make)` for rawMode. The service runs
synchronously without a Rust executor. Its reader returns an automatically
retired token for the same class. C# and Mojo keep the token in their
own executor slot. The end of that executor drops the token and releases
the Rust owner. No terminal attributes cross the service boundary. Do not
use a process slot for a state that must restore on executor shutdown.

The file mask lock and the signal table have process lifetime under S4.3.
Their initialization and use must work from a synchronous service entry.
The private producer supplies the signal classifier under
[signal subscriptions](../../../service/design/LLD.md#signal-subscriptions).

# Mojo platform operations

## 1. Language operations

Use the [common catalogue](../common/contracts/floor.json) and the
[common design](../common/LLD.md). For a built-in operation use its checked
language form directly. No provider function, external rule or Rust export
is necessary for an operation the compiler already supplies.

| Operation | Form | Executable case |
| --- | --- | --- |
| new, reserve, push | Empty list, `reserve(total)`, `add` with transfer | `test/storage.ts` checks count, order, a smaller reservation and the last end of each owner. |
| pop | Remove the last element by checked index. Use index zero when empty to get the ordinary failed bound. | A stored null succeeds. A subsequent empty removal fails without changing the count. |
| view | `slice(start, end)` lends the half-open range. | Read a middle range and an empty ending range. Reject reversed and long ranges. |
| replace | Exchange one checked place with a staged value. | Observe the old owner before its end and the new owner in the original place. |
| equal | Native language equality for keys | Compare equal text from different constructions, distinct normalization, integers and both truth values. |
| step | Read `position.code` and advance with `position.next()` on the original text. | `test/positions.ts` checks end, embedded zero, one four-byte scalar and a combining mark. |
| part | `text.slice(first, last)` | Check an empty suffix, a middle range, reversed bounds and a position from another text. |
| load, store | `Atomic<T>` operations | `test/sharing.ts` checks updates through two references to the same cell and the Boolean domain. |
| newMutex, lock, unlock | `new Mutex<T>`, `using` and implicit release | Check the first value, visibility after ordinary and failing exits, refusal of reentry and reacquisition. |

Each case is an ets application with a `main` and no native test driver.
Build it with the Mojo target and run its output. Check reservation in
the output too, since a source program cannot observe the capacity.
The catalogue check alone does not test the implementation.

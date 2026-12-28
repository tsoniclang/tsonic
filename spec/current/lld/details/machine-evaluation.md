# Machine operations during constant evaluation

This section implements [S4 and S6](shared-build.md) under parts 7 and
[26](../26-public-contracts.md). The evaluator reads the closed action,
its type and its operands in [the checked program](../program/checked-program.md).
It never identifies a declaration by spelling.

## Admission

One width and order matrix applies when checking a declaration, closing
static arguments and validating an instruction. Admit boolean, the eight
signed and unsigned integer widths of part 26 §6 and the registered raw
pointer only. Addition requires an integer. Check each known order even
when the other is open. Compare-exchange admits an update order
on success and any load order on failure. Check them independently,
preserve both written orders and leave any strengthening to the target.
Blame the first inadmissible argument. The two order arguments have no
runtime positions. Only the member form supplies defaults.

A run-time input cannot supply a static order (CONST03). Once the
argument is a static uint8, an order outside the operation's
domain is an argument mismatch (CALL03). Report the allowed orders at
that position using the same matrix, both in the body and on substitution.
Preserve the related call and the instantiation trail on substitution.
Use the ordinary diagnostic catalog. No order-specific code survives.

## Execution

A block has one stable identity, a capacity, a live or retired state and
one initially empty cell per position. The absent interpreter value marks
a hole, independently of a stored language null. Account for capacity
before allocation. Check a range by subtraction. Check both allocations,
all source cells and every destination outside the source before moving
any cell. Move from the high end for a right overlap and from the low end
otherwise. Retain complete cells including active alternatives. No step
between moved cells can run user code or exhaust an allowance. Never
reuse an identity. Free and implicit end both require empty storage.

A raw violation ends constant evaluation with CONST04, the reason and the
trail at the operation. No handler in the evaluated program catches it.
Ordinary bounds, conversion and user failures follow the checked edges.
A taken or ended slot becomes empty before any release. End and shrinking
a list detach the values first. The existing Shorten route ends detached
values last first, including after a failed end.

Interior projections lend the actual cell. Opening it transfers the
element once. Its ordinary end releases a still enclosed element.
A word uses a single stable scalar cell. One evaluator execution is
sequential. Use the domain width for wrapping addition, return the old
value on updates and compare before writing. No host pointer or foreign
error conversion is executed at compile time.

List and slice calls share the checked collection operations. A selected
resize clone enters the ordinary call stack with the fill loan. On return
commit exactly one new element and resume growth. A failed call keeps the
committed prefix. Without a clone use a representation copy. Replacement
moves the whole old cell without ending it and respects the checked view.

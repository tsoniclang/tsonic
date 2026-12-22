# P06 — owned inputs

This is the input part of [Ownership](../../OWNERSHIP.md#passing-and-binding).
Use [the selected call](../../CHECKER.md#2-contextual-expressions-and-calls),
[ordinary overload rules](../../GENERICS.md#overloads), [move readiness](MOVES.md)
and [handoff on both exits](../../RESOURCES.md). No target decides who owns
a value. The type of an owned parameter is its referent, not a wrapper.

## Resolve the signature once

Resolve `owned` as a type-only core declaration. Imports, re-exports and
prelude follow the same binding rules as `mut`. Authorize the grouped
outer application on one parameter, explicit receiver or function-type
input. Reject a bare convention, incorrect arity, nested convention,
result, storage, alias RHS or embedded use (SIG08). The referent still
has to be a value (SIG01). A local alias named `owned` grants no rights.

Keep ReadArgument, MutArgument and OwnedArgument distinct in a callable
identity and preserve them in every substitution, including nested
callback types. The outer modes alone never distinguish overloads. A
method receiver has its own Read, Mut or Owned mode; it does not occupy
a numbered parameter. Conformance includes both receiver and callable
modes. Operators require two read inputs; an owned operand is invalid
there (OP02). No weakening, shape-based convention or mode-only retry.

## Prepare the selected inputs

An expression supplies an owner by one of these paths:

| Source | Required checked operation |
| --- | --- |
| Already owned (new object, ordinary value result, literal) | The actual producer |
| Explicit transfer or copy | ExplicitMove or ExplicitCopy with its checked operand and authority |
| Ordinary place | Its own implicit copy operation, only if the actual type supports ImplicitlyCopyable |
| Grouping or alternative | The same rule at each result leaf; not at its condition |

Apply these decisions after selection on the ordered access traversal.
Do not recheck source expressions or reselect the call. Check the
receiver before numbered arguments, including construction, generic
calls and calls through a callable value. Record the copy on the
original occurrence (ParameterCopy, LocalCopy, ReceiverCopy, FieldCopy
or IndexCopy), not on the declaration or on an enclosing unrelated
operation. Keep the original storage type and the proven occurrence
type. Reject a disallowed bare supply (BODY04); refer to the actual
declaration. Neither a temporary nor an owned copy grants through the
call. Its acquisition still conflicts with any earlier live exclusive
grant. An explicit move consumes its source at evaluation, not when
the callee eventually starts.

```ts
function pair(first: owned<int32>, second: mut<int32>): void {
    second = first;
}
function use(): void {
    let value = 2;
    pair(value, value);
}
```

Here the first operand is an independent copy. In the opposite order a
mutable grant would still be live at the copy (ACCESS03). For a class
without implicit copy, `finish(item)` cannot silently consume a named
owner. `finish(move(item))` transfers once. An error preparing a later
input does not roll back an earlier move. Before handoff, responsibility
for prepared owners remains with call preparation; after handoff the
callee owns them on either exit. No inferred copy based on an apparent
last use.

## Alternative sources and ordered grants

For a noncopied read of a conditional or coalescing result, keep each
possible source borrowed until that call returns. Traverse the selected
source expression once. Collect direct place grants while visiting its
result arms, not its conditional test. A coalescing left operand still
needs evaluation but cannot supply an absent value. Propagate that
present-only constraint through nested alternatives down to each
individual leaf. Compare each reached access against previous inputs
immediately.
Install the collected grants together only after the result is ready.
The arms are alternatives. A fresh value, a move and a copy each supply
independent storage. They can still carry loans. Keep those dependencies
through subsequent operands and invocation. In
`consume(move(view), change(a))`, a view lending access to `a` requires
its backing even after the move. A copy of a view with a shared loan
also requires its backing. Copying an independent scalar permits a
later write to the source slot.

A projected choice carries the ordered field and element suffix to each
root using actual declarations, index decisions and storage types. Compose
prefixes in the ordinary place table. Protect the possible bases together
while evaluating a shared subscript once, not once per alternative. Release
the address protections before delivering the selected read grants. For
an owned input, copy only the selected element or field, not the receivers
of the alternative. An explicit array element is an owning destination
known before selection; an overloaded formal is not. Both publish the same
copy or transfer on the supplied expression. Charge before
each projection, delivery and overlap comparison. No enumeration of
combinations across inputs and no runtime test.

Preserve the distinction between a checked but inactive input and a
reached operation. Use existing control decisions while visiting operands.
Only inactive place occurrences need a temporary association to the
branch root. Separate inactive regions never borrow from each other or
from a live input. Within one skipped call still validate its own grant
list, copy capabilities and writable operands. A reached operation that
never returns still needs valid access to its evaluated operands. Discard
region data after the statement.

```ts
function observe(first: int32, slot: mut<int32>): void {}
function use(flag: boolean, left: owned<int32>, right: owned<int32>): void {
    observe(false ? left : right, left);       // OK: only right is borrowed.
    observe(flag ? copy(left) : right, left);  // OK: independent copy.
    observe(flag ? left : right, left);        // ACCESS03: left may be borrowed.
}
```

## Callee authority

Owned formals and the owned receiver begin ready, writable and independently
transferable. The root key is the actual source formal or the method's
receiver identity. Reuse the same readiness journal as local owners,
including loop re-entry, branches, disjoint fields and the restriction
against an open field at destruction. Moving an entire owner leaves no
whole-release obligation. A numbered formal can be reinstalled; test its
state after the RHS. Expose InitializeParameter, ReplaceParameter or
ConditionalParameterWrite at the same numbered slot. An ordinary read
parameter is not writable. A mutable loan is writable but never transferable.
Do not infer receiver privileges from method membership. Constructors keep
their distinct construction rules. Neither a borrowed `this` nor a
constructor receiver is an owner that may be moved out.

```ts
class Token {
    finish(this: owned<Token>): Token { return move(this); }
}
function relay(value: owned<Token>): Token {
    const first = move(value).finish();
    value = move(first);
    return move(value);
}
```

The receiver of `finish` is the new owner. Passing `value` directly as
receiver would need an implicit copy. A second transfer before
reinstallation reports LOCAL01, as for a local binding. A move from a
read or mutable parameter reports MOVE01.

## Executable observations and closure

Public checked uses report OwnedArgument at the selected numbered slot,
Owned on the receiver, and MoveArgument only on the explicit move itself.
The checked application and its substituted signature agree. Neither
the wrapper nor an invented runtime argument is published. Validate
operand, owner, slot, result and storage relationships independently of
the call's spelling.

For the supported scalar evaluation domain, actual owners enter as
independent activation slots. Granting exclusive access onward borrows
the callee's slot, not the caller's operand. Transfer clears the actual
slot; installation and update write it. Do not duplicate an owner, retain
a stale borrowed reference, or turn a dynamic runtime input into a constant.

Close with real public inputs for aliased core versus same-spelled user
types, invalid placements, mode-only duplicates, generic callbacks,
interface witnesses, constructors, selected methods, disallowed operator
conventions, both grant orders, conditional supply, fresh and named owners,
post-transfer reads, restoration across branches and loops, and scalar
execution including onward mutation. Compare exact checked operations and
identities. Check limited work and evaluation never publish partial data.
This contract does not introduce new loan-return, handler or cleanup syntax.

# P02 | Arrow syntax and lexical identity

[Language](../../LANGUAGE.md#syntax-boundary) defines the accepted forms,
[selection](../../GENERICS.md#overloads) owns contextual typing, and
[ownership](../../OWNERSHIP.md#closures) owns the captured environment.
A function **type** and an arrow **value** are not interchangeable.

## Tree

A literal Arrow owns its ArrowParameter children, then its result annotation
if written, then its one body (an expression or Block). Each ArrowParameter
owns a BindingName and its annotation if written. Omitted types have no
row; the checker must obtain them from a real callable context. A bare
single input and a parenthesized input have the same parameter shape.
Keep each written span, including parentheses in the enclosing Arrow.
Do not create a declared function or implicit Return for an expression.

- `value => other => value + other` associates to the right. A conditional
  in the body belongs to the innermost arrow. The expression ends at the
  enclosing delimiter, not at the first nested call's comma.
- `(value: int32): int32 => value` retains two distinct annotation sites.
  In `(task: () => int32): int32 => task()` the first arrow token belongs
  to a type. A line break before the value arrow, including in comments,
  is illegal. A line break after it does not restrict the body.
- `pick ? (left) : right` retains grouping, including when the alternative
  is `right => right`. Do not consume the conditional colon as a return
  annotation. An ordinary grouped arrow may itself be called.
- `input => { return input; }` owns that return and block. The outer
  statement continues where the arrow ended. Do not attach a following
  postfix operation directly to an ungrouped block-bodied arrow.

## Ownership and limits

Use the same pending expression stack, type reader and statement parser.
At an arrow reserve a node and an active level before entering its body.
Charge each input and name, each written annotation, and a block body
separately. Suspend the unfinished expression when entering a block;
retain active expression depth and actual unmatched braces. No recursive
statement/expression calls on the host stack.

Resolve each parameter by its ArrowParameter identity in the body only.
The lexical binding is not a slot in a surrounding function. Check duplicate
input names and direct body redeclarations, including escaped aliases.
Nested scopes shadow and restore. An outer reference still points at the
actual declaration: do not make the capture a fresh local or assume a
capture mode. Omitted result, nested returns, loans, capture movement and
contextual typing must not be certified by the parser.

Check both missing and extra delimiters, restricted line breaks, exact
node/depth cuts, nested block/expression continuations, shadowing, and a
complete following declaration after a malformed body.

## Free roots

Push the actual Arrow occurrence at its body boundary in the lexical
walk. Pop at the end of its subtree. Record a CaptureUse for a resolved
local, enclosing arrow input, named parameter or receiver from outside
the current literal. The root is the declaration node, never the spelling.
Use the declaring method or constructor as the root of `this` whether a
receiver annotation was written or not. Module values, type inputs,
fields and static parameters are not lexical roots.

For each such occurrence walk the open literals from inner to outer,
stopping before the first literal that declares the root. Charge binding
work for each retained use before appending it. Preserve lexical order.
Use `through = null` for direct use, otherwise the immediate child Arrow
through which that literal must supply the original root. Thus for
`p => () => p.x + q.x + q.y` with enclosing local `q`, the inner
literal has three uses and the outer has two indirect uses of `q`.
Only the [closure owner](../P03/CLOSURES.md) knows whether these are
distinct places, how to acquire them, or which loans they carry.
Do not traverse an empty descendant range or allocate a capture vector
for a literal without free roots.

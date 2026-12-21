# P02 | Origin map syntax

[Language](../../LANGUAGE.md) limits object type notation to field
origins. [Ownership](../../OWNERSHIP.md) defines which declaration,
result and path legally own those terms. Syntax must represent the
map before name resolution. Do not recognize a core head by its spelling.

```ts
function pair(a: Camera, b: Camera):
    origins<Stereo, {left: a; right: {field: b}}> { /* ... */ }
```

Use the ordinary type parser, including in aliases, callable signatures
and trial parses of explicit call arguments. An OriginMap covers its
braces and contains an ordered list of OriginField. Each field holds
a BindingName then the complete type-shaped term. Its span starts at
the name and ends with the term. A receiver remains SelfType, including
in `borrow<T, (a | this)>`. No new type or identity for that receiver.
The field list may be empty. Accept comma, semicolon or a line terminator
between fields, comments according to the scanner's line rules, and one
optional trailing separator. Reject missing colons, missing terms,
computed keys, optional keys, methods and adjacent fields without a
separator. Preserve duplicates and order for semantic checking.
The name follows the [member name rule](SCANNING.md#names). Compare
the decoded spelling to the declared field, not to a lexical binding
or source substring. For example `{default: source}` uses the same key
as `{def\u0061ult: source}`, not two distinct fields. The origin term
after the colon is not a property name and still needs a legal origin.

A map uses the caller's prepaid type node. Charge one active type depth
at the opening brace, including an empty map. Before consuming each
name, charge three type nodes for its field, name and term; additional
groups, unions and applications follow the ordinary type accounting.
Sibling fields reuse depth. Use the same explicit type stack, with the
current field frame resuming after nested terms. Uncommitted angle trials
cannot leak names or diagnostics or hide exhaustion.

The call lookahead for `accept<(a: A, b: A) => origins<Pair,
{left: a; right: b}>>(pair)` must cross braces and internal separators.
Balance map delimiters where a type term may start, without interpreting
their contents. A statement separator outside a map or the opening of
a following statement block still bounds that scan. Commit only after
the ordinary type parser reaches the closing angle followed by `(`.

Close with nested, empty, grouped and receiver forms, syntax recovery
and exact node and depth cuts. Grammar alone is not language admission:
the actual bound core head determines the role. Reject an origin map
in an ordinary type position, unknown/duplicate/missing fields and
unrelated origins in the owning formation checks.

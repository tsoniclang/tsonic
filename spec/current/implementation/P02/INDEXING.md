# P02 | Element selection

The [syntax boundary](../../LANGUAGE.md#syntax-boundary) and
[evaluation order](../../LANGUAGE.md#execution) govern this expression.
[Static values and shapes](../../GENERICS.md#static-values-and-shapes)
governs which receivers and indices are meaningful. Syntax alone does
not make a string indexable or prove an integer in range.

## Producer and consumer

The expression parser extends a complete operand at `[`, including after
a line break. Require one expression and a closing `]`. This is a postfix
operation like a call or member access; consume it before pending unary,
binary or conditional operations. A computed operator declaration remains
an OperatorKey, never an Index. Do not admit a bare bracket expression.
In `return` followed by a line break and `items[i]`, report `SYN12` at
`items` under the [return rule](../../LANGUAGE.md#return-boundaries).
In `return items` followed by a line break and `[i]`, extend the operand.

Use the pending expression stack and the [tree](TREE.md) admission rules.
At the opening bracket enter one level and admit one node before scanning
the subscript. Remember the first completion and start of the already
parsed base. Nested brackets add active levels; successive postfix
selections reuse the released level. Close at the matching right bracket,
preserving both delimiters in the span, with exactly two direct children:

    Index(base, index)

Neither child is a special name or literal payload. Ordinary name lookup
and angle trials apply inside each child. A speculative type list that
does not lead to a call owns no completed nodes. Assignment stays outside
the selection. The checker needs both original operands in order, not a
copy of either: evaluate the base once, then the index once, validating
the destination before the right side. Bounds evidence, place access and
disjointness belong to checking, not parsing.

## Acceptance

- `-get<T>() /* gap */ [pick ? left : right][j].x` has a UnaryMinus over
  Member. Its receiver is the second Index; the first owns Call and
  Conditional. All ranges refer to the original source.
- `a[i < f<T>(n >> 1)] += step` parses as an update of one Index with a
  Less subscript, not as type arguments on `i`. Calls nested inside
  brackets consume their own commas; an index cannot have a trailing comma.
- `a[]` reports expected Expression at `]`. `a[i,` and `a[i;` expect
  RBracket at the actual unexpected token. `a[(i]` expects RParen.
  Recovery must not consume the next complete declaration.
- A denied bracket admission stops before an invalid first index token.
  Exact depth and node budgets work; one less stops without a partial
  program. Nested access does not depend on the host call stack.
- Parsing successes alone do not certify checked indexing. Integration
  must exercise genuine fixed-array access and reject unrelated receivers
  through the public source checker, not by bypassing the checked body.

# P02 | Declaration storage and nesting

A node has a unit-local identity, kind, exact half-open range, typed
payload and ordered direct children. Source order, not parser completion
order, determines preorder identities. The exported bit belongs to the
declaration. A name belongs to an exact text interner. Parentheses are
source nodes: `((void))` retains two groups and the inner keyword. Each
type occurrence has an annotation use and resolves to the same result.
The signature retains the outer annotation for result diagnostics.

## Closing a declaration

A declaration owns a temporary flat sequence of **completion events**,
not a second syntax tree. A terminal contributes one event. An enclosing
production marks its first event and closes after its children. Its event
records the total width in events of the subtree, counting itself.
A parser can therefore enclose an already recognized left operand without
inserting a parent ahead of it or copying previous operands. A failed
production can discard its uncommitted suffix. Neither a partial prefix nor
a speculative identifier enters committed name lookup.

The fixed function contribution (function, binding name, one result root
and block) still commits at the closing brace in one request. Each
additional type group pays for one node before expanding the interior.
A failed declaration discards its local parse data, **not** its consumed
resource account. Refusal of the last group must not scan a later token.

An interface commits its declaration and name at the closing brace.
Each requirement reserves three rows before its name: declaration, name
and result root. Receiver, positional inputs, type parameters and nested
types pay their usual costs. A requirement ends at the result (including
a terminating semicolon if present), without an empty block or fictitious
statement. An applied constraint retains a TypeApplication and its actual
TypeHead and arguments; a bare one has only the TypeHead.

Pack committed rows in one iterative traversal. Start at the last event.
Stepping backwards over immediate children by each child's subtree width
discovers siblings from right to left. Push those event positions on a
single stack. Reading that suffix in reverse gives the direct children
from left to right; advance the next child position by the preceding
subtree width. Store the actual child ordinals. Pop in left-to-right
preorder. No arithmetic reconstruction of roles or children in the reader,
per-node list or recursion over the syntax. Keep top-level declarations
in their own ordered range. No event sequence or traversal stack escapes.

For `export function main(): ((void)) {}`, the completion events are
name, void, group, group, block, function. Widths are 1,1,2,3,1,6.
The committed module and its six descendants are 0–6. The function's
direct children are **2, 3 and 6**, not 2, 3 and 4. Check both intermediate
groups' exact ranges and uses, not just the leaf and exit.

## Literal generic inputs

An argument position can carry an IntegerArgument, TrueArgument or
FalseArgument leaf. A NegativeArgument spans the sign through the last
digit and owns one separately admitted Magnitude leaf for the unsigned
token. This keeps intervening comments out of the literal decoder.
The parser never guesses the domain or whether an integer is a constructor
arity. The binder and the selected declaration own that distinction.

## Limits

The fifth required `ProjectLimits` argument is the maximum active syntax
nesting depth, an unsigned count. Zero permits syntax with no nested
productions. Count a parenthesized type at its opening delimiter before
entering it. Siblings reuse active depth, not cumulative node admissions.
Depth exhaustion reports dimension `depth`, active count, request 1 and
the opening delimiter, without entering the child. Nested grouping is
iterative even under a maximum unsigned ceiling. Do not use engine stack
failure as a depth limit. A malformed or missing project ceiling is IN02.

Tests: check the same program with 0, 1 and 2 depth units; reject a node
shortage before a malformed child, and a missing closer at its real site.
A large exact-depth case must parse, check and read to the innermost
leaf without recursion in the portable implementation.

## Semantic work

The sixth required ceiling bounds cumulative work in the same request.
Reserve each complete syntax range (module included) before the bounded
linear passes for binding, headers, bodies and publication. Selection
costs one lookup and one per additional entry competitor. Charge each
alias dependency before following the edge. This is distinct from depth,
which is released on exit. A refused pass publishes nothing. For the
five-node empty main the exact work is 5 + 5 + 5 + 1 + 5 = 21.

Counting syntax alone cannot cover a one-token name standing for many
union members. Before expanding a union charge the immediate arity, then
the actual width of each nested alternative range before copying it.
Charge each planned merge pass its full flattened width before starting
the sort. Input duplicates do not make ordering free. Cached type identity
never changes the amount of syntax actually traversed. A budget error
identifies the refusing operation and its span; do not publish an earlier
partial diagnostic set.

## Module constants

Read `const` with the same binding, optional annotation and initializer
production as a local constant. Pay the same two rows at `const`, start
at `export` if present and include an explicit terminator. End immediately
after the expression at automatic termination. A `ModuleConstant` owns
the binding, optional annotation and required expression, in that order.
It has a declaration extent, not a block, call signature or activation.

## Lexical blocks and local declarations

The body block belongs to the function admission. Each additional
lexical block takes one node and one level before advancing past the
opening brace. Keep block start and first completion on the parser stack.
Include open block depth when entering a type or expression. On failure
return the unmatched brace count to declaration recovery. Store a block's
subtree width in its otherwise unused payload, so scope exit needs neither
a parent search nor a last-child walk through nested blocks.

A local declaration pays two nodes before its name: the declaration and
binding. Preserve `Let` or `Const`, the optional annotation charged at the
colon, and the initializer. Without an initializer, require an annotated
`UninitializedLet`; there is no implicit absence expression. The normal
termination rule applies to all three. Never interpret an assignment to
a local as a declaration. Keep the defining node as the identity, not an
extra module declaration or callable context.

## Statement selections

An If node owns the condition and one or two statements, in order.
Charge its node and enter depth at `if`, before reading the mandatory
opening parenthesis. Those parentheses delimit the condition; extra
expression parentheses remain GroupedExpression nodes. Reuse the general
expression parser and close the test at its own right parenthesis. Check
both braced and unbraced statements. Require a block around lexical
declarations in either arm. A missing arm before a brace, `else` or EOF
reports SYN03 expecting Statement at the actual token.

Maintain a single iterative stack of pending statement constructs. Completing
a statement gives the nearest still-unmatched If first claim on `else`.
An else-if is an If in the second arm. Close through the last actual arm;
never manufacture an empty block for an omitted alternative. Cache each
selection's subtree width like a block. Track open braces independently
of selection depth for top-level recovery. Rejected and deeply nested forms
must make progress without depending on the engine stack.

## Repetition and transfers

While and For enter the same iterative statement stack at the keyword
and use the same subtree width as If and Block. A For initializer and
update pay as statements, with the normal expression or declaration
charges for their contents. Omitted positions do not manufacture nodes.
The test is the expression itself. Break and Continue each pay for a
single statement; the nearest enclosing loop is a checked association,
not a syntax child. See [Loops](LOOPS.md) for the exact positions and
scope discipline.

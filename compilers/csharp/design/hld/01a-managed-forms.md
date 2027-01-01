# 1a. Local C# forms

These choices belong to native expression and statement construction.
[Part 4](04-functions.md) gives evaluation order and the
[entry map](LLD.md) assigns each selected definition.

## Bindings and statement placement

* Declare an authored local at its actual acquisition with its written
  name. Use `var` for a construction showing exactly the local's type.
  A payload constructor inside a union conversion shows only the payload
  type. Keep the union name there. Group a nested conversion before a
  following field, element or method consumes the converted result.
  Use a typed local where `var` would change numeric width, nullable
  type, target typing or overload selection. Declare separately only
  for a split initialization, a join, a retained home or required cleanup.
  Keep a new capture home on a repeated declaration where an old one lives.
* Nest a child at its authored position when that native operand evaluates
  once with the selected access, order, conversion, fault, cleanup and
  suspension behavior. A mandatory save cannot disappear. If a later
  child emits statements, stabilize earlier operands before those
  statements. A check with a source site stays on its actual child.
* Use direct return, throw, conditional, loop and switch syntax where
  the native construct matches the selected child and transfer. Never
  distribute a return by following a temporary back through assignments.
  For conditional arms with separate work, bind a result only in the
  chosen arm. Do not declare placeholders for absent signals.
* A confined, unretained, synchronous contiguous read input can use a
  `ReadOnlySpan<T>`. Mutable access needs `Span<T>` or a direct `ref`.
  Keep the backing for a returned range or one carried across suspension.
  External CLR signatures remain fixed by the provider. Preserve the
  precise conversion and fault origin when adapting an argument.
* Use normal struct operations without boxing. A CLR ref must designate
  the actual field. Do not replace it with a property, temporary, copied
  receiver or boxed interface receiver. Attributed fields that need a
  property projection retain storage under [part 1](01-output.md).
* A confirmed native child with no observable storage release needs no
  empty finalizer. Only the shared projection removes duties. The body
  form, suspension facts and native restrictions in [part 5](05-tasks-and-threads.md)
  determine continuation storage.

A saved argument can represent one arm by a loan before another
argument changes the original place. A parameter taking the whole
union reads the saved tag and payload once. A parameter taking a loan
keeps the descriptor. A field passed by reference to a release policy
requires storage even if no constructor appears in a selected body.

## Output text

Use these forms whenever the checked facts permit them. Spelling is derived from the checked declaration and its scope. Internal names only fill gaps or disambiguate.

| in the checked program | you write | usual form | when | lower form | reason |
|---|---|---|---|---|---|
| Operand | `return f(g(x))` | `return f(g(x));` | single next use, same checked order, no intervening effect, cleanup or suspension | local for an earlier evaluated operand | `let a=f(); g(); return a;` must call f first |
| Single binding | `let total:int32=0` | `int total=0;` | authored binding | separate temporaries only for simultaneous live versions | `[a,b]=[b,a]` needs old values |
| Type | `class Ticket` | `Ticket` | name available | stable suffix | two imports of Ticket can collide |
| Function name | `function sum()` | `sum()` | internal free name | disambiguate specializations | separate sum specializations can have the same CLR signature |
| Field | `points:int32` | `int points;` | free field name | escape keyword | `event` needs `@event` |
| Local | `let credit=f` | `var credit=f;` | free name | scoped suffix | C# prohibits some inner shadowing |
| Constant | `let n:int32=3` | `int n=3;` | exact literal | typed bit conversion only for exceptional bit patterns | NaN payloads can be lost on printing |
| Text literal | `let s="ab"` | `Text s = Text.Literal("ab");` | literal range | escaped UTF-16 units when required | a quote or newline would break ordinary syntax |
| Declaration order | `const a=f(); const b=g(a);` | source order | available checked declarations | ordered initialization method | g must follow f even across modules |

## Source positions

Use the selected definition and binding sites for declarations. Preserve
the original event for a call, operand check, default, selector, pattern
check or wait. Use the end's site for a failing duty and the installation
point for replacement. A propagated fault keeps its existing origin.
Compiler-generated labels and temporary declarations never substitute
a new site for an authored failure. Keep source maps stable through
specialization, public wrappers and layout choices.

The default writer omits positions in runtime calls. A language diagnostic
from the compiler keeps its own source path, line and column. No generated
method or batch client depends on an operation number for error handling.

## Source definitions and closed applications

Resolve the authored name in the declaring scope before considering any
closed instance. A generic family takes the declaration name, even if
a closed application appears first in selection order. A closed
specialization takes its distinguishing applied name when the family
also exists. Two generic method groups of different arity can share
the declaration name. A method specialized for a particular layout
cannot supply the name of an open group. Disambiguate two groups at
the same arity once in their common declaration scope.

When an authored type happens to be called Copy, Take or End, reserve
that word for the type. Give a generated storage operation a distinct
name only on a type where it would collide. Use that name for the
operation in all applications sharing the declaration.

## Argument delivery

After preparing all operands of a direct call, consider adjacent saved
arguments in reverse order. A selected conversion from a fresh
construction to a present union arm can occupy its argument if the
save has no identity and the invocation takes the entire claim. The
last emitted declaration must belong to that argument. Preserve a
separate binding when a later operand has emitted a statement, a
cleanup or context switch still mentions the save, or a retained
address, independent release or guard depends on it. An argument that
can stay in the call uses its original conversion and exact payload.
No constructor, conversion or read is repeated.

When a parent needs a stored projection, let it use the full path
from the owner. Do not introduce a readonly case local on the way to
that path. Ordinary reads can still share an arm under the same proof.

## Common cleanup in a protected interval

Keep each selected failure path and record its disposition even when
several operations share one native catch. Only a single ordinary
rethrow with an unchanged pending failure can join another such
rethrow. Ask the shared cleanup plan for the first effective entry
and compare with sameResidual. Match the enclosing handler and the
active native cleanup scopes. Do not cross a user handler, a change
in ownership, a different failure route, a suspension or an
unrepresented failure edge. Keep neighboring calls in the same native
block. Keep the initialization, observation and
transfer of every owner in place. The catch ends owners in the order
of the representative entry and rethrows the original failure.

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
| Text literal | `let s="ab"` | `Text s="ab";` | literal range | escaped UTF-16 units when required | a quote or newline would break ordinary syntax |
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

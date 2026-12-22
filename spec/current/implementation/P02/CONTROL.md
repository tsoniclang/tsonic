# P02 | Protected control, scoped bindings and suspension

Source: [statement and expression forms](../../LANGUAGE.md),
[failure and control flow](../../RESOURCES.md#failure-and-control-flow)
and [E01–E03](../../TESTING.md). Syntax fixes source order and lexical
identity. No target plan, implicit call or invented control operation.

## Source tree

| Written source | Node and ordered children |
|---|---|
| `throw nextError();` | Throw [expression] |
| `try { f(); } catch (fault) { g(fault); } finally { h(); }` | Try [Block, Catch, Finally]; at least one of Catch or Finally |
| `catch (fault) { ... }` | Catch [CatchParameter [BindingName], Block] |
| `catch { ... }` | Catch [Block]; no invented parameter |
| `finally { ... }` | Finally [Block] |
| `using guard = account.lock();` | Using [BindingName, initializer] |
| `await move(reading)` | Await [expression] |
| `yield move(item);` | Yield [expression] |

Throw and Yield require an operand with no intervening line terminator,
including one in a comment. Yield is a statement, not a receive expression
or delegation. Await binds like a unary operator: `await f(x).reading + y`
adds y to the awaited result of the projected call. Only ordinary
`async function` without a line break between words and `function*`
declarations introduce suspension. Keep the normal Function and its exact
signature offsets. An ordinary declaration has no suspension modifier.
For a modified declaration retain its span, export bit and whether the
modifier is the generator star. The modifier admits Yield for a star and
Await for async. Use this same decision at checking and publication.
The checked declaration reports Ordinary, Async or Generator. No async
generators, suspended methods or async arrows. An ordinary nested arrow
does not inherit suspension permission.

Use the existing iterative body and operand stack: entering Try, Catch,
Finally, a nested block or an Await operand observes the active depth.
Admit each real syntax occurrence before reading its fields. A protected
statement is complete only after each handler's own block ends. Require
braces, one catch at most, one finally at most and in that order. Clause
ranges cover their keywords through their closing braces; the optional
CatchParameter covers the name. No chained statements are absorbed by
a final handler. Recovery keeps actual brace depth, not handler count.

The statement parser keeps one control point and typed stacks for
enclosing blocks and control statements, ordinary statement tails,
expression operators and protected statements. Each suspended production
stores the point to resume. A completed for initializer resumes the test,
an update resumes the closing parenthesis and a module initializer ends
the read. Other statement tails return to their enclosing block, optional
else or control completion. Finish the current row's edits before a
nested push. An arrow block resumes the same expression stack. Pop the
outermost block without scanning past its closing brace.

## Binding and checking

The optional parameter is visible only in its own handler block. That
block cannot redeclare it; a nested block may shadow and restore it.
Treat it as the exact root for nested closure uses. It owns the error,
including on rethrow. The unbound catch form consumes the error.
Do not introduce any bindings in the protected body or finally.

A Using declaration is block-local only. Distinguish a contextual
`using` followed on the same line by a name from an ordinary value
reference such as `using(x)`. No explicit guard type, pattern or second
binding. Its identity is the Using occurrence, visible under the ordinary
block rules. Checking requires an actual lock acquisition after ungrouping;
spelling is neither necessary nor sufficient. The binding is frozen;
the lock operation determines which accesses the guard mediates.

Never publish unrecognized control as an ordinary expression. The
control owner checks a handler only for edges from the protected body,
keeps pending exits distinct through finally, checks overwritten pending
owners and records the actual transfers. The suspension owner checks
the enclosing callable, operation and required result types; a target
retains their meaning without assigning language policy.

The shared cursor keeps the next boundary and its operation. Each
entered block, branch, loop or protected statement owns one frame on
the corresponding typed stack. Save the enclosing boundary on entry
and restore it on exit. A sibling branch or handler section changes
the boundary in place. Process a reached boundary before reading the
next statement even when several ends share an offset. A jump from
inside another region updates the innermost loop's one live frame.

## Required controls

- Both single clauses and the paired form; nested try in each arm.
  Reject a missing handler, repeated or reversed clauses, missing braces,
  a typed or empty catch parameter, and return or throw without the
  required source form. Preserve the following declaration on recovery.
- Handler shadow/restore, duplicate binding, use outside, rethrow, guard
  duplicate, unbraced guard and same-spelled ordinary call.
- Await across member, call, unary and binary precedence; async with a
  comment newline, yield without an operand, delegation and crossing a
  callable boundary. Observe each checked effect and only the exact
  originating expression, not a synthesized user-visible statement.
- Depth/node/work limits inside protected arms and suspension operands.
  Witness lexical identity and failure/cleanup order independently of the
  syntax checks before admission.

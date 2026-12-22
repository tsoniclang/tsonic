# P02 | Return statements and expression boundaries

[Language](../../LANGUAGE.md#syntax-boundary) specifies forms and order.
[Values](../../VALUES.md) defines the operations. This contract covers their
boundary with the checked body for return expressions, not every statement.

## Parsing

Reserve a Return node on the keyword. Scan the next token and apply the
[return boundary](../../LANGUAGE.md#return-boundaries) before reading an
operand. When a line terminator intervenes, including inside a comment,
use the expression-start predicate and exclude a contextual `using`
declaration. Report `SYN12` on the complete starter token before binding,
result checking or admission of an expression node. Otherwise leave the
next statement intact. A semicolon belongs to the return. With an implicit
terminator the span ends at the last operand or at the keyword.

A block closes over all its statements. Its own node is still part of
the declaration admission.

Keep pending operators on an explicit stack. Each holds the start and
first completion event of its operand. A left-associative incoming operator
closes any pending operator of equal or higher precedence up to a group or
pending conditional arm. A question starts the consequent, the matching
colon starts the alternative, and consecutive alternatives associate to
the right. A group closes on its actual right parenthesis and preserves
both delimiters. Count one expression node and one active level before
entering an operator or group. A leaf takes one node. A conditional uses
one level across both arms. Denied work cannot scan the next operand.

For `!a === b || c && d ? e : f ? g : h`, the test is the disjunction of
`(!a) === b` and `c && d`. The alternative of the first conditional
is a second conditional. Preserve string token ranges *and* the decoded
text; no consumer parses escapes again.

When a grouped name in a consequent is followed by a colon, distinguish
the alternative from an arrow result annotation under the scanner mark.
Remember an opening parenthesis, a possible single parameter, a known
input list or another form. An arrow introducing a function type in
the annotation does not start the expression body. Ignore punctuation
inside nested delimiters and pair nested conditional colons before
choosing the outer alternative. Restore the original scanner position.

A pending question has the left operand's start and first event but
no completed operator form until its colon. An unparenthesized arrow
parameter produces one binding-name event. On a successful expression
read an empty operator stack means completion. A nonempty one suspends
only at the opening brace of an arrow body, with the arrow itself still
on top. A failed read never requests a block.

## Body decisions

Store a checked action as its closed role, result type and position in the
role's payload column. Roles without additional data need no payload row.
A column admits only its own roles. Access its row through the owning body
tables and limit the borrow to the read or update. Keep call selection,
refinements, capture plans and suspension data in their typed rows.

Preparation and installation have different orders. A constructor can
reserve its payload before checking arguments and install its action after
them. Mark both the prepared payloads and the installed sites before a
trial. Rewind each in reverse order, including payloads prepared for a
decision that failed before installation. Promoting a read to a copy
retains its position. Publication transfers the selected tables and exposes
the existing operation names through the checked reader.

## Literal selection

IntegerLiteral and FloatLiteral retain only their exact source range in
syntax. Charge the token width once before preparing its magnitude. Keep
pending literals in the checking traversal, not in the runtime type table.
Grouping and a single direct prefix sign preserve a pending operand. Use a
second prefix as an ordinary operation on its selected input.

Use exact [scalar rules](../../VALUES.md#from-token-to-number). Nonzero
integers at or above 2^1024 exceed every domain. For decimal floating
spelling, keep 800 significant digits and whether any discarded digit
was nonzero. This is sufficient: a binary64 rounding boundary below one
is a dyadic rational with an odd numerator below 2^54 and a denominator
at most 2^1075. Its terminating decimal therefore needs fewer than 800
significant digits; larger boundaries and binary32 need no more. An
omitted tail can change rounding only at an exact midpoint. Adjust scale
by the discarded length **before** classifying overflow or underflow.
Saturate the written exponent only beyond the maximum possible offset by
the token. With 800 digits a net scale outside ±1200 is decisive. Divide
exactly in units of the selected format's last place, clamped at the
subnormal step. Compare twice the remainder with the divisor, and round
an exact tie toward the even result. Reject a carry to infinity.

Candidate checks make no body decisions. Prefer a fitting default domain
to a fitting nondefault; prefer exact over injection within the same
rank. Select the unique best arm inside a union before comparing
parameters. Charge its width before each traversal. Commit the actual
selected argument types once. Report NUM01 for an unrepresentable
literal at its requested domain and NUM02 for ambiguous literal injection;
failed overloads still report the call's own mismatch or ambiguity.

The Numeric use has the exact selected type. Its literalHigh() and
literalLow() are unsigned 32-bit words of the selected value. Integer
bits use the selected width in two's complement; unused upper bits are
zero. Floating bits use the selected IEEE format. LiteralSign means the
sign is **already in** those bits. Positive and Negate act on established
values. No consumer reapplies a literal sign or rounds a token again.

## Built-in operations

After a completed operand the scanner can compose adjacent angles into
shifts and comparisons. It cannot do this at a type closer. In decreasing
precedence: calls, prefix, multiplicative, additive, shifts, ordered
comparisons, equality, bitwise AND, XOR, OR, logical AND, logical OR or coalescing,
conditional. Adjacent coalescing and logical operators require grouping in
both directions. A conditional arm begins a fresh grouping boundary. No chained numeric comparison or integer truthiness.

A single known numeric destination, including a fixed direct or callable
formal, can contextualize literal-only arithmetic. An established operand
determines the peer literal's type. A comparison's boolean result never
types its inputs. Select the shift count independently in uint32. Return
the Arithmetic use with operator(), operandDomain(), arithmeticPolicy()
and its actual result type. Operand order remains the source child order.
Wrapping and Checked apply to integer operations with an overflow mode,
Exact to operations without one, IEEE to floating operations. Conversion
also supplies its rule, including truncation with a mandatory range test.

Only a bound core overflow operation opens a checked expression. It
has a value role and no type role. OverflowTarget and CheckOverflow
share its actual definition. The lexical body includes argument
expressions, not called bodies. A nested checked expression owns its own
arithmetic. Reject NUM03 when the scope has no applicable operation.

For [statically known operands](../../GENERICS.md#constant-expressions)
use the selected operations, never text analysis. Traverse on demand
under the semantic work limit, charging before visiting each occurrence.
Check structural eligibility in **both** arms but compute the selected
arm only. An ordinary invocation anywhere disqualifies the expression;
a reached arithmetic fault supplies no constant result, not a fabricated
number. Memoize requested subexpressions in their checking context, not
every source operation or a global table. A known count outside the
left domain's width is NUM04 at the count with the left operand related.
Retain the runtime operation even for a valid known count.

## Coalescing

Treat `value ?? fallback` as two ordered children with one read of value.
If value is absent, execute fallback. Otherwise keep the actual value,
including false, signed zero or empty text. Check both children even if
one will not run. A procedure result on either side is BODY03. The
fallback alone cannot prevent continuation when a present result is
possible; on an absence-only left side it is mandatory.

Form the present type from the canonical alternatives at the left
operand. Exclude only the root absence arm, preserving order and exact
nominal arguments; the empty remainder is Never. Charge the input width
before filtering. Keep the original operand type as well as the
Coalesce decision's `presentType()` and joined result. A result
destination or, if unavailable, a single established present numeric type
can contextualize a pending fallback. Apply the ordinary conditional join,
including its prohibition on implicit cross-domain conversion. A return
needs an owned selected result, not a read loan. Constant eligibility
covers both operands and execution takes only the selected continuation.

## Checked source

Keep the immutable decisions in `check/operations` separate from the
context builder and its site and entry tables in `check/contexts`.
Check each child under its actual position in source order using an
explicit stack. Select one operation for each occurrence, including
branches not evaluated at runtime. Grouping preserves the position.
Logical and equality operands and conditional tests need readable values.
A return needs an owned result. That requirement propagates through
the chosen arms but not to a conditional test. Resolve names in their
lexical scope before considering the outer absence spelling.

During selection, use the occurrence to locate its installed operation.
Transfer each fresh decision into the site table once. A suspended closure
already has an installed decision. On resumption verify its occurrence
and read the installed closure directly. Keep unresolved method families
on their call visits until selection.
Check copy eligibility before installing a borrowed call result as an
owned delivery. Record that choice on the installed invocation. A later
owned input can require replacing a read with its copy operation. Finish
reading the old row before replacement and use the replacement for any
further access. Install capture plans and exclusive suppliers by editing
their own closure or invocation slot. Keep the operation table private
throughout construction. No decision depends on a seed object's address.

- ParameterRead and ParameterCopy identify the actual formal and type.
  A copy requires implicit copy capability. FunctionValue identifies the
  selected declaration and entry; it does not represent an invocation.
- True, False, Absence and String identify the literal decision. Both
  absence spellings have one value. CheckedNode.stringValue() supplies
  decoded text. Each use retains the source token or expression node.
- Group, Not, AndThen, OrElse, Equal, NotEqual and Conditional retain
  their actual operand order and typed result. AndThen evaluates its
  right operand only on true; OrElse only on false. Conditional evaluates
  only its chosen arm. A consumer never infers these decisions from text.
  For AndThen, OrElse and Coalesce retain the possible sources of normal
  delivery in operand order. Then means the left supplies the result,
  Else the right. Either permits both and Neither has no normal result.
  This differs from the truth of the Boolean result. For `flag && stop()`
  with `stop(): never`, only the left can deliver, yet a true flag must
  still call stop.
- Return retains the required result type. A present operand retains
  its own type before interface delivery or union injection. Apply the
  [destination rule](../../GENERICS.md#interface-values) once. Use exact
  canonical arm identity and sorted inclusion, never structural or
  textual comparison. Charge
  the compared widths before traversing a nontrivial inclusion and charge
  the width before checking a union's copy capability.
- An exit distinguishes Normal at the block from Return at its specific
  statement. The exit source, containing block, scope and context must
  agree. Check later ordinary statements even after an unconditional
  return; they do not replace that exit.

BIND04 reports an unresolved value at its name. BODY02 relates a wrong
return to the declared result. BODY03 identifies an incompatible operand
or conditional arm. BODY04 relates a prohibited implicit copy to the
borrowed input. BODY05 relates a bare unselected function family to the
declaration. Never assign a guessed operation after failure or publish
a partial body.

Exercise the same cases through installed declarations. Include a
shadowing parameter and module function, a copied and a read occurrence,
invalid unreachable operands, string escapes, distinct contexts, dynamic
short-circuit order, and exact and insufficient work, depth and node
budgets. Runtime order is also an execution requirement on the JS target.

## Calls and ordinary expression statements

A postfix call binds before prefix operations. Save its callee's complete
range on the operator stack at the opening parenthesis. Close pending
operators inside each argument at comma or right parenthesis; never pop
through grouping or a conditional waiting for its colon. Retain the callee
as child zero and the actuals in source order. Empty and trailing-comma
lists are distinct from missing arguments. A statement may discard a
completed ordinary expression. Preserve the statement and its expression;
a newline before a continuing call does not end that expression.

### Explicit arguments

A postfix call with explicit arguments has child zero for the callee,
then one TypeArguments list, then the runtime operands. The list owns
its angle brackets and direct type roots in order. It has a checked use
but no value type. The invocation reader indexes **only** runtime operands.
Use the same first-operand rule for checking, ranking, access and publication.

For a literal in a generic slot of a call, defer its domain to candidate
selection. A speculative fit cannot publish a StaticArgument. Commit only
the winner's typed term and preserve the argument node. Inside the body,
StaticRead refers to the lexical binder and has its ordinary scalar type;
the template cannot supply a concrete value. Resolve a closed read from
that exact instance's substitution. A static input introduces no runtime
parameter, implicit evaluation of the call, or new operand. For example,
`scale<3>(sample())` fixes the shift, not the result of `sample()`.

After an operand, a single opening angle may start a list or be less-than.
Find a possible matched closer followed by an opening parenthesis using
tokens (including separate right angles), not a search through raw text.
An earlier unmatched opener cannot form a type around an inner call.
Skip impossible openers as a range so a flat row of comparisons cannot
start a nested type parse at every sign. Lookahead has no declaring or
reporting authority. Restore the exact line, byte and unit positions.
Use the ordinary type parser for the possible list. Commit only for a
complete list followed by the actual opening parenthesis. Otherwise restore
the angle, completion events, decoded text and node account, leaving no
trial diagnostic. A real resource refusal stays terminal. The list node
and each type root have their own admission; opening the call reuses the
depth released on closing the list.

For example, `left < select<Box<T>>(arg)` has an outer comparison,
a call and one type argument. In `left < next() > (arg)`, the type
parse cannot consume `next()`. Retain two relational operators regardless
of whether their value types will subsequently be legal.

### Selection

Resolve a grouped or bare lexical function family once, leaving its name
pending until the inputs are known. A parameter, conditional or returned
callable is instead an actual evaluated operand. Check every independent
child left to right even when another operand has failed. No call requests
the body it selects. For example, two modules can import one another's
functions and call in both directions. Publication closes the source
endpoints against actual completed entries.

For established types and fixed positional parameters use the following slice
of [overload resolution](../../GENERICS.md#overloads):

1. Debit one candidate unit per visible declaration before examining it.
   Filter by value arity. For a generic trial charge its binder vector,
   check the explicitly supplied prefix by kind and require an explicit
   head for every constructor slot. Expose applications of that head
   before matching. For example, a supplied `Wrap<X> = Box<X>` exposes
   the Box input; `Erased<X> = int32` leaves no equation for X.
   Match typed arguments first, traversing matching nominal or application
   heads and callable inputs and result. Visit each structural pair once
   per trial and debit nested widths before descent. Bind only the
   candidate's free parameters; require identity on repetition. A never
   operand supplies no equation. Then use pending literal defaults for
   unbound direct parameters. Two such defaults must agree. Test transfer
   capabilities and explicit interface claims after applying enclosing
   and own arguments. Keep failures private to the trial. Do not use the
   desired result, guess a constructor or add an obligation to the caller
   for a rejected candidate.
2. Debit the input width before testing each matching signature, also for
   callable values. Test identity, union inclusion or
   [nominal interface delivery](../P04/RESOLUTION.md#interface-delivery-and-invocation)
   for value fit.
   Use the ordinary relation meter for further traversal. Do not issue
   speculative errors, transfers or return-context conversions.
3. Prefer exact to either nonexact fit at each position. A provisional winner can
   be displaced by a dominating candidate, but publish only after it
   dominates **every** other viable signature. A unique maximum in this
   finite partial order must dominate all others. Charge each comparison's
   width before reading slots. Never total up the ranks. For example,
   exactness vectors (1,1,0) and (0,0,1) tie; (1,1,1) beats both.
4. A SourceCall and its FunctionTarget share one selected declaration
   and family position. A ValueCall has the actual callee use instead.
   Read the callee and the ordered arguments by `callee()` and
   `argumentAt(slot)` in the call context. `argumentAccess(slot)` describes
   the selected formal's access; plain parameters take ReadArgument.
   `callableType()` supplies the signature, `type()` the result.
   A ValueCall cannot provide `entry()` or `declaration()`. A bare function
   passed as a value remains FunctionValue, not an invocation.

5. Check access **only for the selection**. An exclusive slot reports
   MutArgument; an [owned slot](../P06/OWNED.md) reports OwnedArgument.
   `parameterAccess` on the instantiated signature and
   `argumentAccess` on the invocation must agree. A method exposes
   `receiverAccess` (Read, Mut, Owned or Static) separately. Use actual lexical
   binding identities and ordered field projections, not names or
   expression equality. Require initialized writable storage through
   the entire path and the exact selected referent. ACCESS01 identifies
   a non-writable operand, ACCESS02 an inexact writable type; relate the
   selected source formal when present. A direct parameter destination
   uses ParameterPlace. Its assignment retains the actual slot, never a
   new local. Use ReplaceParameter for ready storage; an owned parameter
   can instead require InitializeParameter or ConditionalParameterWrite.
   Select the operand position once and preserve it through grouping.
   A receiver, callee, plain write, compound update and ordinary value are
   mutually exclusive. Use declared storage for a plain write. An update
   also reads the current view and needs that value initialized. Keep
   result ownership separate from position. A destination alone grants
   no permission to write.
6. For a statement containing a non-read input, move or compound update,
   check its selected operations in evaluation order on a bounded stack.
   Hold the receiver and addressable arguments until their own call
   returns. Reading an already-evaluated temporary is not a loan of the
   operands that produced it. Keep a compound reservation across its RHS;
   for a plain projected assignment protect the strict base prefixes
   from invalidation but allow self-read. Report ACCESS03 on the later
   overlap and relate the live grant. Charge access work before visiting
   operands, scheduling child ranges and comparing grants and projection
   paths. No body lookup, call retries or runtime overlap test. Derived
   result loans need their own lifetime beyond the call.

For the [five binary slots](../../GENERICS.md#operator-declaration)
look up both independently typed nominal operands, left first. Use one
family if they coincide, otherwise view the two disjoint declaration
ranges in sequence without copying. Literal-only arithmetic depends on
its peer: identify it bottom-up in the syntax pass, without looking up
any names. Check the independent operand first, even for a literal-only
left child. This changes no runtime order. Only a single known input can
supply context to that computation; with competing slots, use its own
default, not the destination of the enclosing expression. Thus a return
type cannot select a different overload for `value + (1 + 2)`. Rank with the same candidate, literal
and tie rules as a call. Never reverse the argument order for a right-owned
slot. An OperatorCall records the actual declaration, signature, entry
and two operands; it has no callee node, receiver or arithmetic policy.
An OperatorUpdate reserves the destination exactly as for a built-in
compound update. Check that the selected result fits the original storage
(BODY02 otherwise), without retry. The statement is void; a never-returning
selection has no normal edge. A surrounding `checked` scope can protect
nested scalar operations, not the selected method itself.

The core `is` requires exactly one pattern and one read operand. Keep
the actual PatternTarget, annotation and subject use in the TypeTest.
The pattern does not contextually convert the subject: `is<int64>(3)`
tests an int32. The callable type consumes the actual subject type and
returns boolean. An exact pattern is the normalized type (patternType()),
never its spelling or a target's storage test. Retain matchedType()
and remainingType() as disjoint normalized subsets for a closed test. [Values](../../VALUES.md#closed-alternatives-and-absence)
governs partitioning and wildcards. Type arity is SIG03, a void pattern
is SIG01 and a void expression is not a supplied value (CALL03).

The binder uses the same resolved callee as call selection, through grouping
and renaming, before classifying any `_` inside its type arguments. A local,
parameter or unrelated function called is grants no such syntax. Outside
that pattern a TypeName uses ordinary lookup. Inside it `_` occupies one
whole argument, never a head or an alternative by itself. Record its call
owner and a Wildcard term, not a declaration or inferred type variable.
No executable value or storage type can contain that term.

Use the normal alias substitution and retain the normalized pattern.
SIG10 rejects a misplaced wildcard at its own span or an invalid expansion
at the enclosing pattern. A wildcard may stand for a constructor argument
but cannot be applied as a constructor. Partial applications in a pattern
must normalize to nominal heads. Permit alternatives at the root and
require exact identity for a fixed argument, even when that argument
is itself a union. Walk nested pairs iteratively and once per distinct
pair within a match; charge before the comparison and each child range.
Collect each input alternative once even if more than one pattern matches.
Never construct the projection from a term containing a wildcard. An
unknown match in an open template preserves the input on both edges.
An unresolved match is possible but not certain. Use possibility for
pattern compatibility on a claim. Only a certain match removes an input
from the other edge. An interrupted comparison supplies no answer to
either consumer.

CALL01 reports a non-callable operand. CALL02 reports a supplied arity
without a matching signature; CALL03 identifies an actual rejected at its
formal. CALL04 reports incomparable or equally good candidates. CALL06
identifies an inconsistent or undetermined type argument and relates
the conflicting input or unsolved binder. An invalid
selected result is BODY02 at the return, never permission to retry.

Track normal continuation separately from the existence of a typed use.
In a straight-line block the first reached return or statement without a
normal continuation determines the exit. `NoReturn` identifies the owning
statement. A never-producing call in a mandatory argument prevents the
enclosing statement from completing, but one on the right of `&&` alone
does not. A conditional with a completing test can continue if either
branch can. A void procedure does complete normally but supplies no
value for an absence test. Check later statements independently, even
after abrupt control. General ownership, effect and cleanup alternatives
follow the [checked invocation contract](../../LLD.md#example-a-selected-invocation).

## Construction

`new Box<Pair<boolean, string>>()` is a Construct with a ConstructorTarget
and zero value arguments. The target children are a ConstructorName in
the value namespace followed by the explicit type arguments in order.
Count the construction as an active expression, the target and name as
two nodes, then reserve the first type root when entering the angle
brackets and each additional root after its comma. Nested type syntax
includes the enclosing expression depth. Do not count these types as
runtime operands or send them through constant evaluation.

Resolve type arguments in the surrounding lexical environment using the
ordinary annotation operation. Resolve the target through the same value
scope as a call, without treating it as a function. Require an actual class
constructor binding, including after a re-export. Missing values retain
BIND04 and erased imports LINK06. A present but nonconstructible value is
CALL05, with its source definition if available. Check type arity (SIG03)
and value arity (CALL02) independently. A fieldless class without an
explicit constructor accepts no value arguments. A bare call to a class
value is not construction.

Publish the selected class and exact nominal result on construction,
target and name. The target expresses selection, not a first-class
function. Reconcile the actual value binding, nominal owner and each
type argument with the source before publication. No synthetic source
function or executable entry stands for a default constructor.

## Field places

Select a field from the actual receiver class. Preserve the selected
declaration on the name and projection, and the instantiated field type.
A read and an implicit copy into owned storage are distinct uses. Never
interpret a read-only receiver as writable because the field is mutable.

Construction starts with no initialized fields. For a straight-line
assignment to a field of the new receiver, bind the place first, check
the RHS with the selected field type, then record initialization or
replacement on success. A write is an effect, not an expression producing
a new owner. Reads observe the state before the write. Check the first
normal return before visiting unreachable code, or normal fallthrough at
the block. An exit with no normal continuation does not deliver an object.
Branch joins and exceptional cleanup obey the flow and resource rules;
do not infer them by walking one syntactic sequence.

FIELD01 identifies a normal completion missing a field, including an
absent constructor. FIELD02 is inaccessible member or initializer;
FIELD03 is an unavailable or escaping receiver; FIELD04 is
a missing member; FIELD05 is a read before initialization; FIELD06 is a
forbidden write including a second write to a readonly field. Relate
each to its declaration where present. A failed check or limit never
publishes an incomplete receiver.

### Member calls

A class used to qualify a static method must be visible as a value. It
selects a namespace, not a live instance. The qualifier retains its class
declaration and supplies no value (Void). Do not apply the class's
binders when reading a static member, even in a concrete generic body.
An instance call selects from the class, the declared bounds of a
parameter or the applied interface's requirements. Keep the selected
declaration through substitution; [P04](../P04/RESOLUTION.md) owns
implementation linking. Resolve visibility and
receiver availability before positional argument fit. During construction,
a method can observe the receiver only after every field is ready;
a field read requires just that field. In a straight-line constructor a
cursor over the initialized prefix need never revisit a completed field.

Keep the receiver expression once, including any parentheses, and the
method declaration and callable signature on the selection and call.
For static methods there is no receiver argument. Check ordinary argument
fit and report its actual formal as for a direct call. Parentheses do not
turn the method into a free function or the class into a value. BODY05
rejects detaching a method. A callable stored in a field remains a value
call with no method receiver.

## Local storage

At each block entrance, install all direct bindings. Reject duplicates,
including collisions with parameters at the body level. A nested local
can shadow a parameter. Check both ends of the current scope's preorder
interval: an enclosing declaration may occur *after* an inner block.
It shadows outer names for the entire enclosing scope but is not a
duplicate in the inner block. Restore displaced names on leaving each block.
Resolve references by site, including callee and constructor names;
a future local cannot fall through to the prelude. Types have their own
namespace. Resolve local annotations through the same type formation as
the containing header, with the ordinary storage requirement.

Check an initializer before establishing its binding. Use the annotation,
when present, for contextual literals and the same value fit as a return.
Otherwise infer from the checked value. Record the chosen type on both
the declaration and its name. A local occurrence resolves to that exact
declaration. Distinguish a read, implicit copy and writable destination.
An uninitialized declaration reserves storage, not a result: even
`let x: never;` alone has normal continuation. In contrast an initializer
that never completes prevents the next statement from executing.

A straight-line assignment to an empty slot initializes it; a write
to live storage replaces it. Never mark a destination live before the
right side has been checked. Require definite initialization at a read
and on every input of a flow join. LOCAL01 identifies unavailable
storage, LOCAL02 a write to an immutable binding, LOCAL03 an attempt
to infer storage from a void operation. Relate each use to its original
binding. Apply normal BODY02 type and BODY04 implicit-copy rules.

### Direct updates

For a compound assignment keep exactly the written left and right child.
The checked operation supplies the arithmetic operator, domain and policy
and has Void result. A destination is not a copy. Plain installation can
initialize an empty slot. Updating also needs the old value, so rejects
an empty slot before publishing an operation. Check exclusive permission
on the full path, including readonly projections and const roots. The
initial write to a constructor's own readonly field does not authorize a
later update, nor writing a field of some other object.

Contextualize a right literal from the selected domain, except that shift
counts use uint32. Reuse ordinary scalar rules for shift ranges and
numeric faults. Keep the destination evaluated once; read before the
right operand and install only after success. No synthesized read of a
copy, duplicate receiver, or reconstructed expression in the target.

Immutable scalar references in a constant demand follow the actual
checked local initializer. Charge the crossed edge before opening it.
Cache the result per body, with eligibility of an unexecuted initializer
distinct from an evaluated value. A use reached later must still obtain
the value. Do not expand a shared initializer tree per path or issue a
fixed count for mutable storage, a runtime call or a fault.

## Explicit constant requests

Resolve the ordinary value binding before interpreting `comptime`.
A user function of that name is an ordinary function. The core operation
takes one expression and no type arguments. Pass the contextual type
through to a literal without changing an already typed operand. Retain
the exact core declaration on the `ComptimeTarget` and the target on
`Comptime`. The latter has the input's type, not a callable signature.
Read its value through the same constant readers as a module definition.
Every executable context requires that value; no runtime call or writable place exists.
An open definition checks the operation and records the request without
inventing a value. Use the [actual instance](SIGNATURES.md#required-values-in-selected-instances)
of the enclosing declaration for both the operand and its answer.
For `comptime(is<T>(1))`, equal callable signatures alone cannot identify
the answer. A failure dependent on a concrete argument includes the selecting
site after the operation's ordinary related locations.

Record initializer requests in selection order. Complete module types
before following values. A reached request can supply an enclosing value;
an independently written request in an unchosen arm must also complete.
For example `true || comptime(1 / 0 === 0)` fails but
`comptime(true || 1 / 0 === 0)` succeeds. Check all syntax in both.
In a function use only completed module constants. Never restart a failed
module initializer. An immutable local input requires the whole initializer
to meet the static expression rule, including the constituents that need
not execute. A cached failure or dynamic result cannot supply that input.
Keep ordinary calls outside the required evaluation boundary at runtime.

## Evaluating checked source calls

The scalar evaluator enters a selected direct function only for a required
request, not while checking the eligibility of a previously computed local.
For example `const n = f(); return comptime(n);` inside a function
cannot retroactively execute f. An explicit request around f itself can.
Use the [declaration demand order](MODULES.md#dependencies-between-calls-and-initializers).

Each invocation owns its arguments and local slots, indexed by formal
position and declaration identity, not the name. A new binding resets its
slot on every entry. Do not memoize per-expression results inside a
function: two iterations, two recursive calls or two invocations of
the same selected body need not see the same storage. Initializer
dependencies are outside this storage. Preserve signed and floating
bits, use the selected arithmetic policy, and install a compound update
only after its calculation succeeds. A scalar type test looks up the
actual scalar domain in the selected partition. An int8 payload does
not become a uint8 payload when the bits happen to agree.

The static method qualifier selects an owner; it is not an argument.
An exclusive scalar parameter takes an existing slot belonging to an
active evaluation. Pass the same owner and slot through reborrows;
do not copy in and write back on return. Keep the original argument's
whole versus payload decision. An explicit request cannot borrow runtime
storage. Check its operand's grants independently before evaluating it,
including calls on unchosen branches. Do not propagate those grants
to the surrounding runtime call.

Use iterative expression and control cursors. A call consumes arguments
left to right, runs the checked block, then resumes its caller with the
returned value. An if executes exactly one arm. A loop initializes once,
tests before the body and runs its step after normal body completion or
continue, never after break. Follow the selected loop target. No cursor
after a reached return can induce another operation. Reject a reached
unsupported action; do not evaluate unselected operands or let a void
completion become a materialized scalar. A dynamic shift fault reached
in a called function is CONST04, distinct from a statically invalid
operand that already makes the body ill-typed.

## Copy requests

An ordinary owned destination checks the capability of its actual source,
not the destination. ParameterCopy, ReceiverCopy, LocalCopy and FieldCopy
distinguish implicit copies from reads of the same storage. A fresh result
does not request a second copy. Use the resolved [capability](SIGNATURES.md#explicit-class-capabilities).

The value-only core `copy` selects one read operand. Its CopyTarget
and ExplicitCopy use the same core identity; the selected signature maps
the exact input type to itself. No widening before the copy, invocation
of a user constructor, or manufactured executable entry. CAP04 rejects
a source without explicit copy permission. Preserve known scalar values
in constant demands, including exact invalid shift counts. The copy use
remains in the checked source even when an implementation can elide the
physical copy. The target must demonstrate independent mutation.

## Selections and normal joins

Choose the order of arms once after visiting the discriminator. For a
conditional, the first split edge is the first result arm. For a binary
choice the first edge evaluates the right operand and the second returns
the left. Logical OR takes the first edge on false, AND on true and
coalescing on absence. Use this same order to compose logical facts, to
switch arms and to report normal delivery in source operand order.

Carry the completed child's logical facts once in the expression walk.
Grouping and negation forward them to the enclosing test, which accounts
for negation parity. Before descending into another operand, transfer
the test facts to its choice or discard them. The choice keeps its
discriminator facts across both arms. A logical join returns the combined
facts to the walk. A statement branch owns the facts used on its edges.

Keep a pending split across a suspended child or argument inquiry. If
the child fails and checking abandons the statement, unwind unfinished
expression splits from inner to outer. Rewind changes to each split's
entry mark and restore its reachability and enclosing boundary before
checking the next statement. A failed arm supplies no normal join.

Use one source cursor for body checking and exit validation. A Branch
decision checks its discriminator once; its children after the test are
statement edges, never extra arguments to that test. On an established
boolean scalar fact expose Then or Else, on an unknown result Either,
on a test with no normal completion Neither. Do not fold runtime calls,
or replace the original expression and its evaluation. Check syntax,
bindings and types even on unchosen arms. Reachability is distinct from
the state of a binding. An unreachable read has no predecessor requiring
an initialization proof; it must still have a real binding, a valid type
and the required permission.

Keep sparse state by actual local binding and constructor field. Empty,
Partial and Ready distinguish no, possible and definite installation.
Save only the slots changed under a selection, not the whole environment.
A binding introduced inside an arm does not contribute an outer slot.
On finishing the first arm, retain its changes only if it continues;
restore the original state before entering the alternative. An omitted
alternative has the incoming facts. At the join, discard terminating
predecessors, use the sole normal result when only one arm continues,
and otherwise intersect definite and union possible installations.
Reapply to the enclosing selection once per changed slot. Charge flow
work before traversing each affected log range. A stopped pass cannot
publish the completed prefix.

A read, update or grant on a live edge requires Ready. After an earlier
conditional installation a plain write produces ConditionalLocalWrite
or ConditionalFieldWrite; it is neither unconditional initialization
nor unconditional replacement. Readonly storage cannot be initialized
when even one continuing predecessor already installed it. Check the
whole receiver on each reachable constructor return and fallthrough.
Count ready fields on the current path, undoing counts with the same
changes; charge before enumerating missing fields for diagnostics.
Keep the original control structure for the ordered cleanup obligations
in [Resources](../../RESOURCES.md).

Keep separate sparse cells for initialization and the current alternative
set of each tested binding. An empty set removes a control edge, not a
source check. Merge sorted canonical root arms for exact pattern tests;
nested type arguments are not expanded into more root cases. In an open
template preserve the pattern and subject, a safe upper bound for each
edge and all uncertainty except exact identities. Repartition on concrete
substitution. Subtracting T from `T | int32` leaves at most int32,
possibly nothing. Equality to the canonical absence value and negation
use the same two edges. A tested call result can make an edge impossible
without turning a later call into a narrowed access.

Keep branch facts in a finite sequence, with room for the first fact
and separate storage only for additional facts. Apply newest first.
For a logical expression, the right operand supplies the final fact for
each place that it tests. Before restoring the skipped edge, record the
evaluated type of each remaining left place. Process those additions
then the right facts against the skipped state. Negation exchanges both
the types and their proof spans. Charge each visited fact in order.

A stable place begins at an actual binding, parameter or receiver.
Intern projections under their parent using the selected field declaration
and the instantiated storage type. Use this same identity in conditional
facts, writable argument checks and prefix overlap; never compare path
spellings. A temporary has no reusable place. The same field declaration
on different roots, siblings or different cases of a generic class is not
one fact. On a whole write, reset that place and every tracked descendant.
After overwrite cleanup has selected the old occupant, an exact assignment
on the normal edge establishes the case set of its delivered value. Use
the checked delivery type. The proof starts at the write and carries no
dependency on an earlier test of the destination. Join it with other
reachable cases in the same flow journal. Unknown indices and possible
writes cannot establish a replacement case. A payload or mutable receiver
preserves the enclosing case but can invalidate descendants.
This includes operator writeback. Maintain the
sparse descendant index as refinements are first installed, not by scanning
every local after each call. Debit each traversed child range.

An access exposes both the type on the current edge and the binding's
original storageType(). The latter governs a whole-slot write and scalar
constant ownership. A conditional read of the int32 case of a union does
not make the union initializer an int32 constant. For an exclusive argument
record argumentPlace(slot) at the actual selected grant, including across
grouping. On a selected mutable method call or compound assignment,
`receiverPlace()` or `updatePlace()` gives the corresponding grant. The
field selector name retains the instantiated field type, not the flow
type of the projection. An exact whole-slot grant invalidates the case before the next
operand. An exact singleton non-absence payload grant protects the whole
case but may change only that payload. No grant for a subset containing
several arms. Use the same branch undo log for flow types, joining by union
over continuing predecessors only. Charge before examining alternatives,
changing grant-dependent facts or replaying changes.

Apply the same edge rules inside an expression. For `?:` restore the
incoming facts between arms. Enter the right operand on true for `&&`,
false for `||`, and absence for `??`. The other edge skips that operand.
A nonreturning test supplies no incoming edge. Check an unchosen arm in
its own environment and do not export writes from it. Keep the distinction
between the two resulting boolean edges when passing a logical result
through parentheses, negation or to a containing test. For example,
after `if (x===null || y===null) return;` both bindings are present.
The edge from a right operand must use the facts **after** its effects:
`x!==null && clear(x)` cannot restore knowledge of x if clear took the
whole slot. Join alternatives per binding; do not infer correlations
between distinct places once paths merge.

Each Block has a lexical scope, including an empty or unreachable block.
Allocate block identities in declaration and source preorder after the
module scopes. Record the binding in the block's resolution slot and the
inverse block and owning declaration for that scope. The function entry
designates the outer block. Looking up an occurrence under a sibling
block is invalid even when both have the same owner.

Maintain an ordered terminal sequence for the body and each nested
loop region. On block entry mark the
next terminal; on leaving record the end and whether its closing edge is
reachable. When a block and branch finish at the same source boundary,
close the innermost one first. Each scope observes exactly its subrange
of reachable abrupt exits (including loop transfers leaving the scope),
followed by one Normal at that
block if reachable. This represents every exited lexical scope without
copying a return once per enclosing block. A child's Normal does not
leave the parent. Validate the scope identities, sources, subranges and
control edges in the original checked context. A later unreachable return
cannot stand in for an actual site. Read the range lazily; a different
context cannot borrow these exits.

## Loops and stable call choices

The [loop cursor](LOOPS.md) specifies the header roles, scope crossings,
flow join and dependency boundary for overloaded calls. The same exact
place and argument-grant rules apply to a repeated statement.

# 4. Functions

## 1. Files

Each file in an emitter folder has the ending `.ts`. The pattern service
is needed only for a program that uses patterns.

emit/module orders declarations. emit/body and emit/routine construct methods. emit/control owns branching and jumps, emit/operations dispatches checked operations, emit/adapters owns calls across boundaries and emit/values constructs expressions.

| Folder | Units |
| --- | --- |
| src/runtime/patterns/ | Pattern.cs holds immutable data. PatternCreate.cs builds instructions. PatternMatches.cs splits and replaces, PatternRewrite.cs calls a borrowed function and PatternIterator.cs advances lazy searches. PatternSearch.cs chooses starts, PatternSteps.cs handles captures, execution and repetition, PatternSets.cs indexes PatternData.cs. |

## 2. Method boundary

A capture of a language error stores the text value or the checked loan
of that value. Its copy and end operations are the ordinary text operations.
On throw, take the message and freeze it in the managed exception. On entry
to a language catch, restore the message to its native slot. A rethrow in
generated cleanup propagates the exception directly.

A function value carries a body or external key. Use bit 32 of the
descriptor key for the external domain so every 32-bit position remains
available. Native constants have no environment. Known calls go directly
to the selected adapter. A mixed call dispatches by the full key among
reached bodies and adapters of the closed function type.

Write one ordinary static method per reached instance. Use explicit
receiver first for a method, then the already ordered parameters. Use the
same signature for all call sites of this instance. Include the capture
environment for an arrow. Map the checked receiver access and each slot
independently by [part 3](03-loans-and-releases.md). A by-value struct copy
at machine level is a transfer when the source slot loses ownership. Clear
the old storage. Only a source copy creates an additional owner. A returned
loan denotes the original location through every call.

`void` needs no result. A function with no ordinary exit has no continuation
at the call. Where C# requires a trailing statement even after an exhaustive
switch or a call that never returns, put a compiler invariant failure there.
Do not construct a default result. A throwing method uses [the same failure
path](03-loans-and-releases.md#6-failure-and-control) even when reached
through a value, foreign adapter or operator. Async and iterator methods
use [part 5](05-tasks-and-threads.md).

Consume only selected instances, including recursive calls, methods of
generic types and the operators supplied for numeric bounds. One exact
field layout and set of calls per instance. No CLR constraints, generic
dictionary lookup or dynamic binder reproduces Tsonic type checking.
A required value such as an extent or static argument can use any
expression the shared evaluator knows, including calls and a fitting
integer of another width. It needs no `comptime` marker at the use. The
compiler has already dealt with inferred types, `ast`, `code` and origins. `OpenCompute`,
`Quoted`, `RequirementTarget`, `EvaluationTarget`, an unresolved shape,
a hole or a constant without a value in published Core is a compiler defect.
An ordinary function also used during evaluation can still have a runtime
body. Use that body when reached.

## 3. Evaluation and control

Emit reached operations in Core order. The emitter can combine an
expression with its sole use only with permission from the shared nesting analysis.
Use `lateNesting(contents, verified)` for C# because a ref argument can
read through the passed address inside a call. Fold adjacent reads only
when the consumer uses that slot once. Leave ownership transfers, address
bindings and releases in place.
If one nested operand must be named, also name its earlier nested operands
in order. Use `spares(operation)` only for the unused test, negation or
read loan it names. Independently, `spare(copy)` permits lending the
unchanged place for a reading input instead of physically copying it.
A native conversion or a different representation can still need a copy.
The printer makes none of these decisions. Preserve
even an unused result's effects, including bounds, conversions, cleanup
and throws. Keep independent storage for a result needed by a finalizer.

| Core | C# action |
| --- | --- |
| `Move`, `Copy`, `Borrow`, `Write` | Apply the closed transfer and the edge flags of parts 2 and 3. A loan for a compound update keeps its saved location. `Pin` and `Unpin` emit nothing. |
| `Arithmetic`, `Unary`, `Compare`, `Not`, `Convert` | Use the exact domain, rule, policy and possible failure from Core. Respect identity, text and position comparisons. |
| `Bound`, `Find`, `Split` | A checked length comparison, a single table search with its absence mode, or two views with the given access. Allow a split at the end. Keep the resulting entry or offsets. |
| `Test`, `Widen` | Use the active tag and the supplied members. A collapsed union has a constant answer. Omit an unused test. Map tags by member identity when widening and transfer the live payload once. |
| `Begin`, `Complete` | Reserve unfinished storage. Initialize fields by the written operations. Expose the whole value at completion. Part 3 covers abandonment of a prefix. |
| `ArrayBuild`, `ArrayFill` | Place prepared elements in order, or construct the specified zero for each element. Raw zeroing needs a valid zero representation. |
| `Unpack`, `UnpackList` | Section 4. |
| `Join` | Take the prepared parts in order and use part 2 to size and produce one text. Keep every source alive until its last use. |
| `ClosureBuild`, `InterfaceBuild`, `Call` | Sections 5 and 6. |
| `Start`, `Await`, `Yield`, `Advance`, `Background` | Part 5 owns each transfer, including the closed edge. |
| `Scope`, `Protect` | Emit the verified regions of part 3, including the handler input and pending error. |
| `Choose` | Branch once on the saved operand. Run only the chosen block, including its writes to any common result. |
| `Loop`, `Leave` | Use destinations tied to loop ids for the body, step and exit. Route a continue through the step, including a test there. Route a break, return or throw through every intervening region. |

For example, in `rows[index()] += amount()`, save the receiver and index,
check bounds at the Core site, read the original value, evaluate `amount()`,
perform the selected addition and only then write back. No second index
call on success or failure. The allowed reads of a waiting loan still see
the original value. Short circuiting, optional operations, default
arguments, spread, source `switch` and conditional expressions follow
their lowered calls, constructions and branches. Do not reschedule them
to put declarations first.

## 4. Destructuring and loops

`Unpack` consumes a completed value into slots in layout order. No hook
runs for the container. End its empty storage after detaching all parts.
The ordinary slot lists release any ignored parts. Borrowing patterns use
the provided projections instead.

For `UnpackList`, use the supplied count for a list and the extent for an
array. Traverse source positions once, assigning the ordered `named` slots.
A missing named list element becomes the null arm. Preserve the order of
the gaps in `others.skipped`. Elements from `width` onward go to `others.tail`
when present and otherwise to `skipped`. Prepare destination storage before
detaching elements. The source gives up each element once, including
elements that will be released. Empty tails and absent slots are different.

A loop over a collection uses the supplied indexing, lookups or loan
projections. A call through `Indexed` can target a hidden language module.
Hide its synthetic source location with `#line hidden` as specified in part 1.
Generate a release action for each owned list or array delivery even
when no struct declaration has that id. A slice delivery always carries
the address and count, including when an interface takes the descriptor.
No cleanup of a descriptor can release the backing collection. Its implementation
takes the loan as its first parameter even if `receiver` is null. Call
`count` once before this loop and `at` at each head, preserving the
error edge. Text uses native units for traversal and advances by character
width. Maps and sets use insertion order. A sequence uses `Advance`.

## 5. Calls

Read the callee before evaluating arguments. A write in an argument cannot
change the saved callee. Stage each supplied input once in Core order,
including multiple uses of one temporary and a receiver. Apply the take
and release plan even for an inlined native operation. An argument failure
before the call leaves earlier live temporaries subject to their own lists.
The callee owns transferred inputs on entry, including a constructor or a
method that fails immediately. Native adapters own any values that need
conversion until the exact foreign handoff of [part 6](06-libraries.md).
Keep a result private until the successful edge installs it.

| Target | Binding |
| --- | --- |
| `InstanceId` | Resolve in this body's call table. Direct static method. |
| `ExternalId` | One validated link, static type arguments, receiver and exact conversions. Never retry another overload after failure. |
| `SlotTarget` | Use the slot index of the first input's delivery. Pass the concrete receiver or the explicit first argument according to that method. |
| `ValueTarget` | Take or lend the saved function as checked. A `known` target admits a direct call with the same environment. Otherwise use the closed callable alternatives. |
| `BuiltInTarget` | Dispatch by operation id. Parts 2 and 3 own collection, numeric, position, text, replacement, error and storage behavior. Section 7 owns patterns, part 5 shared primitives and part 6 the nonthrowing `unknown` operations. |

## 6. Environments and interface deliveries

For named functions and arrows use the shared body number as the implementation
identity. For an indirect call emit one static dispatcher per callable
type used indirectly. Its cases come from reached arrow constructions and function constants of
that type. Use the type's parameter and result access including loans.
An impossible identity signals a compiler invariant failure. A known
target still consumes the prepared inputs once.

For a function value store an implementation identity and, if present,
the address of the environment. A captureless function needs no allocated
environment. `ClosureBuild` takes the supplied captures in order, with
the transfer already selected for each place. Store a borrowed location
as a loan. A moved value belongs to the environment. Keep partial and
whole ownership distinct during assembly. Repeated calls see the same
mutable captures. A call requiring exclusion borrows the actual environment
for change. Never copy it to a delegate target to obtain mutability.

The unmanaged `Binding` descriptor holds the shared body number, a
payload pointer and a managed function pointer for release. A call borrows
the descriptor. Each generated environment has one field per capture.
Use `Address<T>` for loans and the slot representation for owned values.
Bind capture slots by reference on entry. Exclude them from the ordinary
local storage finalizer. Only the descriptor's last owner ends the fields,
in reverse order. Every erased payload carries its closed step operation.
Push the stable environment onto the existing pending stack before visiting
its owned fields. Free the heap block only when that frame has completed.
Caller storage needs no corresponding free. The first eight frames use
stack storage and growth transfers frames to a native block. No individual
closure or box requires a separate work stack for recursive children.

Use shared `Stays` to place a bounded environment in stable caller storage
where permitted. Use owned storage for an escaping environment. Its end
runs the capture actions, including their failure path, then frees storage.
A closure returned from an async call must retain whatever is independently
owned. No deferred use of the dead stack. Apply the same rule to a method
bound to a receiver and to values kept by external callbacks.

`InterfaceBuild` records the selected delivery and a location holding an
owned value or its existing loan with the given access. Use a `Binding`
with the delivery index and the address of the concrete receiver. Borrowed
descriptors travel by value in inputs, results, fields and captures. They
carry no release obligation. A read union made from an interface loan
saves the delivery in the loan itself so that a temporary binding can expire.
A union borrowed from an owner can still project its binding from the payload
address. A slice delivery carries the base and length and reconstitutes the
typed slice at dispatch. Owned payloads use the step operation for their concrete type.
A consuming call takes the descriptor, extracts the concrete owner and
frees the empty box before handing the owner to the implementation. A singleton
delivery needs no test. For several deliveries generate a switch with
one typed call per distinct implementation. Generate corresponding end
actions by actual payload. A loan never releases its supplier. A foreign
delivery uses a rooted native handle and the link's receiver conversion.
Only a native boundary that needs a CLR delegate or interface builds an
adapter. Every emitted alternative follows from closed reach and outside
suppliers. An impossible tag is a compiler or memory invariant failure.

## 7. Patterns

Use the shared `patterns` reader for literal and dynamic patterns. Compile
its runtime subset into the target runtime, with no dependency on a running
compiler. Compile that subset once while preparing the backend's runtime
sources. It must have no dependency on the matcher it helps construct.
Reuse its validated representation for literals. A malformed
literal is a source finding, a bad dynamic construction a language error.
Keep the grammar, flag checks, exact repetition limits and name rules at
that one reader. Emit only data and instructions needed by the reached
operations, including the shared Unicode 17.0 tables from shared part 24.

The packaging script builds a private library from the transitive dependencies
of the two shared reader entries and the same platform catalog as the command.
Its generated module, exports and data live under
`Tsonic.Generated.PatternReader`. The script checks the generated headers
before isolating the names. The library shares the application's runtime and
fault constants. Reject a dependency on the matcher or another package.
The command supplies the installed file inventory to the emitter. Only
`Pattern.Create` includes it. An unprepared bootstrap refuses dynamic
construction with `CSHARP_PROJECT` and the runtime preparation step.

The matcher implements ECMA-262 edition 15 §22.2 in Unicode mode without
Annex B. Only flags `i`, `m` and `s` are accepted. `System.Text.RegularExpressions`
is a separate imported API. Instructions consume whole scalars in UTF-16
and use explicit alternatives, direction, cursor, repeat state and capture
restore points. Follow leftmost choice, greediness, assertion isolation,
reverse matching in lookbehind, capture reset per repeat, backreferences
and zero-progress termination. Compare large repeat bounds exactly. Keep
backtracking storage separate from the CLR call stack and return it even
on a failed callback. There is no implicit change in result after a timeout.

A compiled pattern is immutable. A search owns its cursor. `find` validates
the starting position against the whole text and keeps the prefix visible.
A match owns the original text and optional ranges indexed by number and
name. Extract group text on demand. `findAll` owns its input and searches
on request. After an empty match advance one scalar and accept the final
empty match once. `replace` and `replaceAll` insert literal text, including
`$`, or call the supplied callback immediately in match order. Discard an
unfinished result if it throws. `split` excludes groups and follows §22.2.6.14
for empty matches. For example splitting one supplementary character by
`/(?:)/` gives one element, while replacement by `-` surrounds it with dashes.

### Generated control flow diagnostics

Collect the jump targets of each routine before printing. Emit only
referenced labels, keeping the interruption save and restore operations
even when a label is absent. Omit a redundant unreachable sentinel after
a terminal statement. C# can still prove an arm unreachable by constant
folding or find an unused temporary after simplification. Limit CS0162
and CS0219 suppression to the generated method file. Do not modify the
application project or suppress diagnostics in a provider.

A generated layout includes all declared fields even when this program
only reads their zero values. Scope CS0649 suppression to generated type
files. Keep diagnostics for user and supplier fields enabled.

## Closed interface slots

Use `ProgramRows.requirementAt` and the closed signature of the requirement
for each interface slot. The signature includes the declared receiver mode
and result origins, even if no concrete class is reached. Only deliveries
supply target bodies. Consult each concrete signature for the receiver
adaptation at its call. Do not infer a slot contract from delivery order.
Use the same requirement for a single-method delegate conversion.

For a direct call whose sole argument is an adjacent owned copy of a
Shared list element, inspect the entire closed callee before removing a
claim. Only a single payload read, release of that same plain owner and
return of the read value qualify. The list keeps its claim through the
read. Preserve the checked index and all surrounding failure edges. Any
other operation, hook, escape or indirect invocation keeps the full call.
A non-owning union result still crosses by value. The CLR can inline its
construction and remove the aggregate when the caller tests its tag.

## Generated code, runtime and providers

No unsafe type declarations. Mark only a declaration whose signature needs a pointer, or the smallest statement block containing the pointer operation. C# has no unsafe expression modifier. Where a signature requires unsafe, keep safe computation outside the pointer primitive. Each remaining unchecked operation states the proof that permits it on the adjacent line. A call to Unsafe or MemoryMarshal requires the same review even where the C# grammar permits it in a safe scope.

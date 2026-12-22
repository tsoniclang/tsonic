# Frontend implementation contract

> This chapter describes the compiler before the redesign. The [high-level design](HLD.md) and the [low-level design](lld/README.md) apply to new code. Each section here is removed when the part that replaces it is complete.

This is the low-level design. The names below define the responsibilities
and required data, not a request to create empty files. [Checker](CHECKER.md)
specifies the analysis algorithms. [Language](LANGUAGE.md) specifies meaning.
The [owner map](MODULES.md) separates the decision modules. All algorithms
must satisfy [Self-hosting](SELF-HOSTING.md) from their first implementation.

## 1. Package shape and dependencies

```text
project/node -> project/input -> check/session -> checked/public
                                      |
                         syntax -> binding -> signatures
                                      |
                              body contracts
                              /      |       \
                         expressions flow   evaluate
                              \      |       /
                           selected operations
                                      |
                              checked/finalize
```

The diagram shows data and scheduling, not permission for cyclic imports.
Keep the following dependency direction. Each owner has an explicit entry,
its immutable model inputs and positive/negative tests that can be run
without invoking a downstream product. Parallel folders for interfaces and
implementations are unnecessary.

| Module under `src/` | Operations to own | Allowed lower-level inputs |
| --- | --- | --- |
| `platform` | Fixed-width seed types, immutable text operations, owned vectors and keyed storage | Host primitives only; no project, IO, SDK or compiler decisions |
| `model` | Source units, ranges, diagnostic and result types, typed identities | Typed primitive operations only; no services |
| `project/input` | Validate supplied inventory, root, binding identities, core selection and limits | Model |
| `syntax` | Scan, parse, enumerate direct children, recover at a boundary | Model and immutable source |
| `binding` | Resolve specifiers, build source closure, own the core catalog for the admitted prelude setting, index scopes, link imports, select canonical symbols, resolve names | Model, inputs, syntax |
| `types` | Intern types, substitute, compare closed alternatives, describe layouts symbolically, check kinds and scalar semantics | Model and resolved declarations |
| `signatures` | Resolve contracts and bodies' header dependencies, bind symbolic input and result paths | Binding and types |
| `check/operations` | Typed use records, calls, effects, places and local demands | Model, types and signatures |
| `check/expressions` | Check an expression/statement using expected position; select operations and edges | Operations, bindings and signatures |
| `flow` | Access, capabilities, obligations, cleanup, effect summaries and convergence | Operation and contract models |
| `evaluate` | Execute eligible selected uses at compile time and materialize constants | Operation model, scalar semantics, typed evaluation inputs |
| `check/session` | Drive interdependent work and budgets, hold private state and diagnostics | All producers; does not choose operators or invent results |
| `checked` | Define read interface over source models; finalize completed results | Model and exact completed records, not resolver implementations |
| `index.ts` | Export `checkSource` and the public types | Project input, session, checked |
| `project/node` | Read files, configuration and package inventory, render errors, invoke entry | Node services and public source contracts; never imported by the pure entry |

Modules that need further work return a typed demand and retain local
continuation state. The session schedules the owner and resumes that exact
request. A normal direct call suffices when there is no cycle. Do not build
a general query runtime, string event bus, one interface per function, or
a global mutable context with every service. Separate code by model and
operation when it grows, not by arbitrary line ranges.

## 2. Input and outcomes

Entry: `checkSource(project: SourceProject): Outcome`. The root is either
an application with a single module identity or a library with an ordered
range of exported modules. Use concrete nominal result and payload types:

| Outcome | Only payload | Producer |
| --- | --- | --- |
| Accepted | Owned CheckedProgram | Finalization after closure |
| Rejected | Nonempty ordered diagnostics | Source checker |
| Invalid | Nonempty input issues | Project admission |
| Limited | First limit issue | Session account |

The representation must express exactly one variant, never a mutable
record with several nullable slots. Expected failures are results.
Assertions are reserved for internal invariant defects and may not produce
accepted output. Use the implementation subset in [Self-hosting](SELF-HOSTING.md),
not object-literal types masquerading as nominal records.

`SourceProject` contains root, available modules (package instance, module
identity, logical path, diagnostic path, text), package-scoped dependency
and alias mappings, core role identities, source-side foreign contracts,
prelude choice and explicit finite limits. No pre-resolved authored edges.
A mismatched input key, duplicate ID, malformed external
contract encoding or missing root is an input failure. An unbound name,
unresolved authored import or contract contradicting a real signature is
a source failure. Do not silently discard duplicate rows or rescan the disk.

The adapter enumerates the explicit project and selected package inventory
without parsing language syntax. Starting at the roots, the binding layer
resolves each parsed specifier against that immutable input by the
[language rules](LANGUAGE.md). Key resolution by importing module and
decoded specifier, retain every occurrence for diagnostics and edge role,
and follow one canonical destination. Missing and ambiguous destinations
are source errors at the authored edge. Never key by absolute host path.
Only reached source belongs to the project closure. Each unit is parsed
once. A caller cannot supply a replacement AST. In-memory and file clients
provide the same data, not separate checking implementations. No emitter,
recursive disk discovery or generated metadata is needed for checking.

On entry validate external data before trusting shape, counts or references.
Use owned typed storage for retained input rows, immutable strings and
read-only borrowed views for already owned data. Never publish caller-owned
mutable arrays or unchecked objects. An accepted program keeps no dependency
on a future read from the input provider. No serialization format is required
for this in-process boundary.

## 3. Syntax and binding

- Decode valid UTF-8 once in the adapter. Source spans are half-open UTF-16
  offsets into the exact supplied text, including CRLF and non-BMP positions.
  Retain a line-start index for reporting. String **values** obey the language
  scalar rule independently of diagnostic offsets.
- A scanner returns kind, start/end, preceding line-break state and raw literal
  location. Skip trivia without losing its span. Keep malformed strings
  opaque. Report an [unknown escape](LANGUAGE.md#quoted-strings) at the
  backslash and following character. Malformed numeric and Unicode escapes,
  invalid numeric separators and unterminated constructs retain their token
  spans. No IEEE conversion in scanning.
- Apply the [return rule](LANGUAGE.md#return-boundaries) before binding.
  A line break, including one in a comment, followed by an expression
  starter after `return` is an error at that starter.
- Recursive descent for declarations/types and precedence parsing for
  expressions. Split a closing generic `>` from adjacent closers in type
  context. A speculative type-argument parse commits only at a legal
  continuation, otherwise restore token and diagnostic position. Distinguish
  `x < y`, `a >> b` and `f<Box<T>>(x)`. Bound depth before descent. Recovery
  consumes at least one token or unwinds to a synchronizing delimiter;
  recovered nodes cannot receive complete answers.
- Nodes have one owner file, exact span, kind, ordinal and kind-specific
  children in source order. Integer identities cannot be confused across
  file, declaration, type, node, instance, loan and context domains. Decoded
  names are distinct from raw text; do not duplicate source strings for
  every token. No binding, parent mutations or backend fields on syntax.
- Build the module dependency graph and identify strongly connected
  components (mutually reachable groups). Allocate all headers of a component
  before looking through aliases. Resolve forwarding chains to their original
  declarations and keep each local alias edge for diagnostics. A cycle with
  no defining export is not a value. Missing, duplicated or inaccessible
  members never fall through to a same-named global.
- Index module, type, value, generic/static, member, receiver, parameter,
  field-origin, block and capture scopes. Parameter origins resolve only
  within the enclosing signature. A class field's origin words see its
  constructor parameters, not arbitrary locals. Verify a canonical core
  symbol at use time, including an alias target and legal syntactic role.
  Shadowing an operation cannot activate the corresponding intrinsic.

## 4. Identity and checked data

Use session-owned ordinals internally with distinct static types. A public
reference also proves membership in that exact completed program. A node
is not a type, and an equal ordinal from another build cannot name either.
Public access is read-only by construction: private storage and readers,
not runtime freezing, structural casts or repeated deep copies. A handle
from an unrelated session, wrong file or wrong specialization is invalid,
not equivalent to an absent property.

| Identity or record | Required content and invariants |
| --- | --- |
| Declaration | Module, defining syntax, symbol and kind. Distinguish overloads by actual declaration; imported aliases point to it. |
| Type | Exact built-in domain, or declaration and ordered type/static arguments, or normalized closed alternatives, or a callable signature, or a symbolic parameter/application. No erased `number`. |
| Interface delivery | Supplying use and selected destination, applied interface, actual access and payload origins. A new concrete supplier binds its verified claim and closed implementations; forwarding retains the existing evidence. |
| Value argument | Selected type and exact value, not token spelling or lossy numeric hash. Static `uint32(4)` and `int32(4)` are not the same input. |
| Specialization | Defining declaration, containing instance, ordered kind-tagged type, constructor and static substitutions. Include lexical enclosing substitutions for nested bodies. Never key on runtime argument values. |
| Use | Original occurrence plus its checking context (declaration/template, concrete instance or required evaluation). One selected meaning per use. Temporary trial states do not enter publication. |
| Call | Checked endpoint, receiver or callable access, substitution, ordered actual-to-formal access and transfer, result type/origin substitution, invocation and later completion effects. Retain the exact dependency specified by that endpoint. |
| Place | Root owner or grant, ordered projections, exact storage type, access mode and requirements. Keep index-use identity and bound evidence separately from a computed constant. A payload projection names its containing place and proved active arm. |
| Loan | Granting access, place possibilities, parent grant, supporting owners and scopes, observable end uses. Analysis-local identity; publish only consequences needed at source boundaries. |
| Cleanup | Exit reason and originating source, pending destination/result, ordered operations on still-owned paths, guard releases, continuations through handlers/finally. Preserve distinct failure sites. |
| Evaluation | Typed immutable value, original request, exact instance and referenced declarations. No interpreter heap pointer or host closure. |
| External use | Exact contract and role, selected instance, operation-level acknowledgement where required, source obligations. No target ABI or runtime handle. |

Canonical equality is typed structural equality on these bounded keys, not
a concatenated spelling, hash collision assumption or identity of an
unrelated clone. Keep transient work private. An owned index may accelerate
one lookup where measurements justify it; never reconstruct a decision by
comparing printed text.

### Decisions shared by subsystems

- Distinguish a bound, an interface value type and the private self
  parameter of a requirement. They share one declaration, not one type.
  A **witness** is the proof linking a specific implementing class and
  interface application to the actual methods. Create it at a selected
  delivery, never by inspecting the receiver at a later call. The public
  proof is not a mandated runtime object. See
  [P04](implementation/P04/RESOLUTION.md#interface-delivery-and-invocation).
- The source of a decision is unique. Binding records the free lexical
  occurrence, its declaration and any nested creation through which it
  passes. Only the selected body fixes the projection. Capture formation
  applies the plan in the creator before its next operand. No move in a
  private trial, no deferred creation after a later argument. A constant
  initializer may contain a block-bodied arrow; use those real scope
  ranges without manufacturing an entry for the constant.
- The committed body must be checked before a required evaluation can
  invoke it, **including a literal with no captures**. Only capture
  acquisition depends on the free-root count. A trial selects a signature;
  its discarded body is not evidence for execution. See the
  [invocation schedule](implementation/P03/CLOSURES.md).
- Rewind a partial check by decisions actually made, not by every
  syntax position below the first unfinished expression. A preview
  selecting an outer callback need not have entered its nested callbacks.
  Pair each new action with its source ordinal while the declaration
  is open. Restore the mark by popping the same suffix from both and
  clearing only its use references. Do not modify committed prefix
  actions from a trial. Discard the ordinal scratch space at closure;
  no extra reverse map belongs to a checked program.
- A value call reports `callableAccess()` as Mut if any supplier
  requires exclusive invocation. Its `exclusiveCallableCount()` and
  `exclusiveCallableAt()` identify those exact checked occurrences
  within the callee in source order. Execute only the selected supplier.
- Borrowing a call result and consuming an independent copy are distinct.
  Record the latter once on the selected call. The evaluator follows
  the actual caller location for a loan and detaches only a selected
  copy, never because the host representation happens to alias. The same
  rule holds when a destination is selected after checking the operand.
- A constructor's body has a void return destination, but the selected
  construction produces the object. Its signature maps each borrowed
  field path to formal sources, distinguishing a loan **of** the
  argument from a dependency carried **by** it. The caller substitutes
  the actual argument. Initialization installs that reference; a later
  write through a mutable field changes the referent, not the source
  relation. A read-only field cannot be used to write through it.
  Evaluation and the checked reader use the same field access and
  path relation. For each carried origin, `originInputDepth()` gives
  the number of trailing result fields selecting the incoming path.
  Zero forwards an intact abstract input. Null gives no field selection.
  Never copy or discharge a borrowed field as an owner.
- A contract-only declaration is not an executable entry. The literal
  arrow in the resolved unsafe operation is an inline acknowledgement,
  not a closure or control-flow boundary. Use the ordinary selected call
  and its grants; bind the permission only to that occurrence. See
  [external calls](implementation/P08/EXTERNAL.md).
- An intrinsic payload has no fabricated source field. Its projection
  is a child of the actual owner's place. A protected payload additionally
  depends on its exact using binding through every derived loan. See
  [standard resources](implementation/P08/LIBRARY.md).
- A function's declared result and its body's return destination are
  different for suspension. Retain both at their owners, not as an
  erased task or an invented generator invocation. The source modifier,
  not the return type alone, governs the body and failure timing.
  [Suspension](implementation/P08/SUSPENSION.md) shares the ordinary
  initialization joins, call grants, storage and exit machinery. The
  provider owns the machine, scheduling and close synchronization.
- Thread transfer and concurrent access require separate stored-component
  and operation checks. Neither is a level in the copyability hierarchy.
  Retain actual invocation and cleanup dependencies until selected bodies
  are complete. Follow the selected supplier, not a name or signature.
- Unscoped retention is a demand on actual carried origins, including
  through forwarding formals. Roll back call edges alongside abandoned
  decisions. Do not manufacture a loan for a transferred fresh value.
  Scope and temporary cleanup come from one inventory, with lexical
  release order and executable closed hooks as distinct observations.
  An actual required evaluation may inspect the selected prefix of the
  body currently being checked. The operation, its release slot and any
  continuation demands belong to the same attempt. Remove all three
  on retry, not just the operation; no trial may execute a user hook.
  Distinguish inline layout edges from ownership edges: a reference
  object's owned children still participate in cleanup. Specialization
  projects the same source slots to their closed obligations before
  execution. Readers and evaluation share that projection.
  See [unwind](implementation/P07/UNWIND.md) and
  [materialization](implementation/P05/MATERIALIZATION.md).
- A read-result operator used for compound assignment must deliver an
  independent value to the saved place. Use the selected signature's
  result, not the statement's void type, for that decision.
- Syntax retains the written head and argument positions. Only binding of
  the head selects a core convention. The same rule applies to renamed
  collections, access modes and origin annotations. In an origin position
  a name resolves to the exact input, `this` is the existing SelfType,
  and a map associates ordered fields with nested terms. Never infer the
  convention from text. A map elsewhere is not an object type.
- One callable type records the ordered parameter modes, referent types,
  result mode and per-path formal origins. Keep receiver identity distinct
  from argument zero. Substitution preserves those relationships. At a call
  translate each advertised dependency to actual storage, not just the
  branch observed in a particular body. The type of an arrow input comes
  from that invocation, not the enclosing function's numbered slot.
- An owning destination may be known immediately (a fixed array element)
  or only after selection (an overloaded formal). Record one copy or
  transfer on the supplied occurrence. A projection of a choice retains
  the ordered field and element path for each possible root. Protect the
  bases while evaluating a shared index once; retain only actual read
  grants through a call, never an already-delivered independent copy.
  See [places and handoff](implementation/P06/OWNED.md).
- A closure creates a value in one invocation and runs its body in another.
  Keep lexical bindings but separate control flow, ownership state, exits
  and scope ranges. Creation effects belong to the creator; invocation
  effects do not. Overload trials must not supply either set of effects.
  Their rollback covers pending work, decisions, origin and failure
  obligations and provisional findings, never spent budget.
- A fact query can read a known scalar under a required expression without
  making an evaluation request. It cannot execute source, manufacture a
  return proof from an unknown condition or publish a constant. Only a
  selected request can materialize an immutable result. Its active type
  is distinct from the declared result union. Read numeric words as such,
  a bounded index with its extent, and aggregate children in source order
  without projecting a runtime storage representation.
- Evaluating an eligible body obeys the same protected control and
  finally continuations as its ordinary execution. A language fault
  escaping the required request is a request failure. A handler cannot
  intercept a type error, invalid static count, refused budget, missing
  authority or forbidden execution. In particular, a nonconstant shift
  operand reached during evaluation does not turn into a static count.
- The source modifier on a named function, not a result called Task,
  determines when its body can run. Preserve the distinction at direct
  calls and on actual callable values. A nested ordinary arrow never
  inherits suspension authority. An ownership handoff before a delayed
  body starts already entails a close obligation.

## 5. Read surface

`CheckedProgram` is a concrete owner, not an open implementation interface.
Named operations expose read access to exact variants or typed ranges.
Use a count and indexed reads for sequential traversal; the names below
denote typed ranges owned by that program, not allocated arrays, iterators
or callback visitors. Every use of a range is bounded by its owner.

| Operation | Success result |
| --- | --- |
| `root()` | CheckedRoot |
| `modules()` | ModuleRange |
| `source(module: ModuleRef)` | SourceUnit |
| `core(binding: CoreRef)` | CheckedCore: compiler-owned declaration, not a fabricated source unit or executable body |
| `link(node: NodeRef)` | CheckedLink: immediate module and original type and/or value declaration family of a named edge |
| `declarations()` | DeclarationRange in definition order, including bodyless external declarations |
| `declaration(binding: DeclarationRef)` | CheckedDeclaration |
| `implementation(head: NodeRef, requirement: DeclarationRef)` | Actual class method selected for this constraint head and exact interface requirement |
| `type(identity: TypeRef)` | CheckedType |
| `entries()` | EntryRange |
| `entry(identity: EntryRef)` | CheckedEntry |
| `contexts(node: NodeRef)` | ContextRange |
| `use(node: NodeRef, context: ContextRef)` | CheckedUse |
| `exits(scope: ScopeRef, context: ContextRef)` | ExitRange |

Handle-taking operations return a typed result with either the indicated
payload or a ReferenceIssue. Reads yield immutable values or borrowed
views supported by this program, not independent clones. Validate program
membership and the **relationship** between handles before reading a row.
An actual context for one body is not proof of a use in another. Reject
crossed pairs even when both handles are individually valid. Do not return
undefined, choose the first context or silently re-check. An entry owns its root
syntax, complete substitution and execution contract. A source unit exposes
ordered nodes, spans, child relationships and text. A checked declaration
exposes its binding and signature. A use references its actual syntax and
context; the same node can have a template use and several concrete uses.
Each executable child is reached through its actual enclosing entry. Returning
the same decision must never trigger further checking, IO or emission.

For a nominal class, `fieldCount()` and `fieldAt(position)` enumerate field
declarations in storage order. `fieldAccess()` on each declaration distinguishes
owned storage from a read or mutable loan. `fieldType(position)` on the class
type returns the projected component type for materialized storage. A generic
template or an unexpanded indirect type can return null. Projection stops at
indirection boundaries. A consumer must never infer the missing projection
from source text. On a `ConstantRead`, `constant()` retrieves the checked
value of the named definition directly.

`CheckedUse` is a closed discriminated family, not a record of nullable
possibilities. Common source identity plus:

| Kind | Variant payload a consumer must get |
| --- | --- |
| Declaration, type or annotation | Binding, kind, type/static meaning or selected compiler role. No runtime expression. |
| Literal or constant | Original syntax, exact selected domain and bits/value. A required evaluated call also keeps the originating checked operation. |
| Read, write, transfer, copy or capture | Source/destination paths, authority, type, selected copy/transfer operation and effects. No unrestricted raw pointers. |
| Borrow or projection | Actual place, read/exclusive grant, supporting origin map, static/dynamic extent rule. |
| Unary, binary, compound | Built-in operator/domain and overflow policy **or** exact selected callable; ordered uses and update destination where present. |
| Construction or invocation | Constructor/receiver, argument roles and endpoint as above, result use, normal and error dispositions. |
| Delivery to an interface | Source operation remains inspectable. Its delivery exposes the destination, concrete witness or forwarding, grants and obligations. No synthetic conversion syntax. |
| Protected region | On Try, `catchReachable()` and `finallyReachable()` read actual entry edges. `resumesPendingExit()` says whether a pending exit can pass the finalizer (true without one). `continuesNormally()` says whether execution can reach the following statement. |
| Branch, short circuit or type test | Evaluated discriminator, concrete partitions and conditional continuations. Use `branchOutcome()` on Branch, Conditional, Coalesce, AndThen and OrElse. For the binary forms Then denotes delivery from the left and Else from the right. Preserve reached evaluation even when only one side can deliver normally. |
| Block, loop or abrupt exit | Scope identities, source action, destination and ordered exit obligations. No target blocks. |
| Function value, suspension or deferred action | Input/capture contracts, actual environment origins, continuation-live owned storage and close obligations. On Await and Yield, `reachesSuspension()` distinguishes a possible suspension with empty live storage from an operation that cannot reach its suspension point. |

Every executable construct and relevant declaration, including a compiler-only
position, has one classified use per applicable context. Punctuation and
trivia are syntax, not fake operations. Unselected overload attempts have no
entry. The target emits concrete runtime entries only; the same program can
be inspected at template and compile-time uses. Expose independent module and
entry order, not traversal side effects.

### Example: a selected invocation

The following is the required distinction between values, locations and
transfers. The referenced models have the contents in sections 4–5. Fixed
records and distinct opaque references keep the implementation honest;
do not encode this as optional metadata on a syntax node.

| Nominal decision | Payload required only on this variant |
| --- | --- |
| ReadArgument | UseRef and ReadAccess |
| MutableArgument | UseRef and ExclusivePlace |
| OwnedArgument | UseRef and Acquisition |
| TemporaryAcquisition | OwnerRef |
| MoveAcquisition | OwnedPlace |
| CopyAcquisition | ReadAccess and CopyRef |
| SourceEndpoint | DeclarationRef and exact source EntryRef |
| TemplateEndpoint | Selected source template in an open caller, with no execution entry in that context |
| RequirementEndpoint | DeclarationRef and RequirementRef (open template only) |
| InterfaceEndpoint | Receiver UseRef, applied interface TypeRef and exact requirement DeclarationRef. The receiver supplies the verified implementation. |
| ExternalEndpoint | DeclarationRef and ContractRef |
| CallableValueEndpoint | Callee UseRef, environment access (read or exclusive) and capture dependencies |

An Invocation row contains SignatureRef, exactly one endpoint,
its receiver argument or absence, an ordered argument range, ResultBinding
and ExitContract. Acquisition and Endpoint are closed alternatives of the
corresponding named rows. No per-argument heap object is part of the
contract. Keep related variable-length facts in typed indexed storage.

UseRef resolves the original occurrence and context. The tuple of actuals
has exactly the selected explicit formals' length; receiver is separate.
ReadAccess is a readable place or a lifetime-bounded temporary. ExclusivePlace
requires a validated grant and real addressable source. OwnedPlace requires
available owned storage. A copy records explicit versus implicit selection
in its operation. ResultBinding distinguishes no result, owned result with
carried origins, shared loan, exclusive loan and no normal exit. ExitContract
states immediate effects separately from any task/sequence completion.
An unresolved RequirementEndpoint cannot occur in a closed invocation.
An InterfaceEndpoint is closed when its interface, slot, receiver and
signature are closed; it does not promise one executable entry. An operator
resolved to a function uses the same invocation record, not a second
operator ABI. An intrinsic with no callee body has its own checked kind.

For `function run(f: () => int32): int32 { return f(); }`, two callers
can supply different arrows to the same entry. The endpoint of `f()`
references the use of f in this body, not either arrow declaration, a
fictional external symbol or an unresolved requirement. The callable's
signature and environment govern access and captured effects; the same
ExitContract covers the actual invocation. Check the relationship to this
context, just as for other argument uses. Keep actual function creation
dependencies on the supplying uses. Never key an instance by callback value.

For [`read(pick(flag))`](GENERICS.md#interface-values), both return
operands in `pick` retain their construction decisions. Each contributes
its own witness for Shape. The use in `read` has one InterfaceEndpoint
for `Shape.area`. The entry for `Tile.area` is reachable from the Tile
delivery, not an unconditional callee of `read`. Crossed receiver,
requirement, claim, specialization or session identities must fail
validation. A consumer can follow both supplies without invoking the
checker again or enumerating classes by name.

For `advance(pixel.red)`, the invocation refers to the actual `advance`
entry, a null receiver, one exclusive place rooted at parameter `pixel`
with its declared field `red`, no result, and a write on the normal path.
The caller's later read is a separate use. A record with the right int32
but pointing to a literal or sibling field cannot be constructed from the
selected input. Verify this through the public reader, not by inventing
an independently serialized operation with the expected shape.

## 6. Scheduling and closure

1. Validate the inventory. Parse and resolve from the roots, then bind all
   headers of the resulting closure. Check declaration well-formedness,
   visibility, conformance, modes and origin references.
2. Check template bodies against symbolic parameters; create typed demands
   for dependent types, constants and operations. Run required constant
   work when its selected inputs are ready. Evaluate no ordinary runtime call
   during checking. Signatures are available before recursive bodies finish.
3. Seed concrete non-generic declarations and precisely requested instances.
   Instantiate bound operations and resolve requirements. Close concrete
   interface deliveries over their method and release dependencies.
   Forwarding a receiver keeps its evidence. Never rerank a template's
   chosen declaration or demand an entry per callback or receiver value.
   Check each exact key once, add dependency edges even when it is in progress,
   and process to closure. A recursive signature can be used; uncomputed
   effects cannot be treated as final. Reject effect or value cycles that
   cannot reach sound finite answers as specified in [Checker](CHECKER.md).
4. Finalize with all input bodies covered, all demanded closed entries typed,
   every concrete static obligation discharged, flow and error exits complete
   and selected targets linked. No dangling reference, demand in progress or
   unresolved concrete type. Library templates retain only named parameter
   obligations. A library client supplies the defining source closure; no
   independently invented binary interface or template serialization.
5. Return the result. Stable enumeration: canonical module order, source
   order inside each module, then canonical instance argument order. A driver
   chooses a target only after acceptance. Target failure leaves the checked
   program valid for another consumer.

## 7. Diagnostics and failure isolation

Each diagnostic has a stable category and code, primary file/span or input
key, actual operation, useful expected/actual facts and ordered related
locations (such as the earlier loan, selected declaration, pending cleanup
or specialization request). Render text outside the checker. Distinguish
invalid syntax, unknown binding, kind mismatch, unsatisfied capability,
ambiguous selection, selection dependent on its own effects, invalid
constant, overlap, escape, missing completion,
invalid suspension and unsupported target. Suppress cascades requiring a
missing fact, never an independent sibling error. Do not republish a helper's
diagnostic for each dependent caller. Sort by canonical file, primary range,
category and defining cause. Make scheduling and read order unobservable.

A resource limit reports the charged work and request chain; there is no
partial program. A target cannot convert a diagnostic into a warning or
recover by invoking the previous checker. Preserve renderer independence:
a bare library consumer can inspect the same structured outcome as a CLI.

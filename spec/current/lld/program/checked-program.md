# The checked program

A target receives a finite, closed description of one program. It supplies an implementation for each selected operation and follows the checked answers for that occurrence. A declaration identifies a function. A call names its selected target, prepared inputs and possible result. A departure identifies the remaining cleanup and its destination. An operation can require several native instructions. Different operations can share an instruction if every effect, cost guarantee and exit is preserved.

Read the example first. Sections 2–4 give the vocabulary, section 5 gives control and cleanup, section 6 gives evidence and section 7 gives the enclosing tables. Only a well-formed program can be published. A target can read the execution rules directly. It needs no syntax tree, overload search, type inference or second ownership check.

## 1. Level and assumptions

Assume that a provider honors the closed signature, retention, failure and thread behavior of each selected external. Use distinct activations and preserve the order of effects, including before failure. A language failure follows its checked route. Host resource exhaustion, process termination and corrupted foreign state are outside those routes. A text or list too large for the platform is resource exhaustion, including at a native boundary. Exceeding the maximum uint32 collection count terminates execution without wrap, a catchable fault or additional cleanup.

### One body from source to departures

The caller gives run one ticket. At the start of each round, run asks whether to continue. If so it checks the next step, starts a task and waits for it. A false test leaves the loop. A failed check skips the task. An error from the task leaves the loop with the same cleanup still due. On immediate close the wait relinquishes its outstanding work. In all four cases run calls record once, then ends the ticket. Only the destination differs. A successful run returns to its caller, an error goes to the caller’s error path and a close returns to the closer.

Take these signatures as the imported part of a closed program. `more(): boolean` and `record(): void` always return normally. `check(): void` can raise an error. `tick(): Task<void>` returns a task normally. Its execution can succeed or fail. It can be closed without error. `Ticket` is an owner with a nonthrowing observable end. All four calls are synchronous at entry, have no inputs, retain nothing from this activation and need no receiver. The only asynchronous result is the task.

```ts
export async function run(
    ticket: owned<Ticket>
): Task<void> {
    try {
        while (more()) {
            check();
            await tick();
        }
    } finally {
        record();
    }
}
```

Here is the entire body. The labels at the left identify operations. The number after @ is the source line in this example. Brackets give complete blocks. `–` means absent. Names stand for table identities. The input place `ticket` is owned and has the only end at root exit. `b` and `t` are temporary slots for the boolean and task. `e` is the error slot for failure of the body and `p` the saved error slot of the finalizer. All have owned mode. Each spelling used as a place denotes the corresponding slot with an empty path. The function has no captures, no result slot, no constants and no deliveries through an interface. The module exports run as its sole entry. It has no main. Its body returns void to the task.

```text
Instance run(Task, inputs=[ticket], rootScope=R, root=R, error=e)
R [ 0@4 Protect(body=[1], handler=–, finalizer=(pending=p, body=[12])) ]
    1@4 Scope(T, [2])
      2@5 Loop(L, body=[3,7], step=[])
        3@5 Scope(G, [4,5])
          4@5 Call(b, more, [])
          5@5 Choose(b, yes=[], no=[6])
            6@5 Leave(BreakExit(L))
        7@5 Scope(B, [8,9])
          8@6 Call(–, check, [])
          9@7 Scope(A, [10,11])
           10@7 Call(t, tick, [])
           11@7 Await(–, t)
   12@9 Scope(F, [13])
     13@10 Call(–, record, [])
```

Slot scopes are R for ticket, e and p, G for b and A for t. Fresh entries reset G, B, A and F. The two empty blocks below are distinct. Read `n+` as Edge(n, completed), `n!` as Edge(n, failed). A destination pointing at an operation means Next within a block or First at block entry. A composite enters its named first child without an extra edge. Each row below expands once per indicated context. A right arrow with no action has an empty action run. Context is empty except where shown.

```text
EnterBody → First(R) → 0 → 1 → 2 → LoopBody(L) → 3 → 4
4+ → 5                   5.yes → First(yes)      5.no → First(no) → 6
First(yes) → Empty(yes) → Completed(5)    5+ → Completed(3)   3+ → 7 → 8
6.left Breaking(L) → AfterLoop(L) → Completed(2)
2+ → Completed(1)            1+ → Finalizer(N)
8+ → 9 → 10                 10+ → 11
11+ → Completed(9)           9+ → Completed(7)   7+ → LoopStep(L)
LoopStep(L) → Empty(step) → LoopBody(L)
8! Raising(e) → Finalizer(E)       11! Raising(e) → Finalizer(E)
Suspend(11) → Paused(11,H)        11.closed ClosingBody(–) → X → Finalizer(C)
H = (point=11, live=[ticket], waiting=–, outstanding=t, ready=–,
     deliveries=[Value→11+, Error→11!], close=11.closed)
N = (protect=0, reason=Normal,        resume=Completed(0), parent=–, closing=–)
E = (protect=0, reason=Raising(p),    resume=D→CallerError(p), parent=–, closing=–)
C = (protect=0, reason=ClosingBody(–),resume=D→Closer(–), parent=–, closing=(11,–))
For W in [N,E,C], context=(W,W.closing)
    Finalizer(W) → 12 → 13     13+ → Completed(12)    12+ → ResumeWaiting(W)
0+ → D→Caller(Void)
X = RunEnd(Release(t,Task<void>,Always,false)) in A, then –,
    failure=Impossible(ResolvedEffect), changes=[]
D = RunEnd(Release(ticket,Ticket,Always,false)) in R, then –,
    failure=Impossible(ResolvedEffect), changes=[]
```

In N, E and C the resume field names a route with that reason and the shown work and destination. On error move the current error into p before entering F. On resume pop W and restore its saved route. At every arrow leave exactly the scopes whose brackets are exited, innermost first. The break leaves G, the failed check leaves B and T, and error or close at 11 leaves A, B and T. F ends before resuming. Only D leaves R. There are no guarded ends, replacements or lost results. 11.closed owns X before C. In E and C the start at 12+ owns the exit of F and the resumed exit of R. In N the start at 0+ owns the exit of R. Immediate task completion uses the same value or error edge without H.

Every operation is reachable. Every operation except 6 has a possible ordinary completion. Direct errors occur only at 8 and 11. The body has WrittenFailurePossible. Failures of the other calls are excluded by ResolvedEffect. Sites inappropriate to the operation have no execution. In section 6 notation the data uses are Put b at 4, Read b at 5, Put t at 10, Take t at 11, End the wait’s holding t in X on close and End ticket in D. No other operand, loan, conversion, address requirement or cross-thread transfer occurs. There is no Write, so no prefix answer is needed.

### What the target supplies

Would two correct targets have to agree for the program to mean the same thing? Make that decision explicit here. Can they choose differently while keeping every language guarantee? Leave it to them. If a writer must recognize a sequence of smaller steps to recover the operation it needs, the split went too far. If it must decide the order of effects or what is still owned on failure, the operation says too little.

For example, `m.has(k)` becomes one search and a presence test. A writer can use a boolean for the entry when only presence matters. It never has to discover a search in a loop. `xs.clear()` stays one operation with a checked order of ends and a destination on failure. A target may need several instructions or a helper to carry it out. An optional improvement such as counting bytes without building an intermediate slice must also have a correct path without the improvement.

Every target must be able to express the following for the program it accepts. These are capabilities, independent of the names or instructions a platform provides.

| Required behavior | How a target can provide it without a direct form |
| --- | --- |
| Store a value, reach its parts and retain an identity while it is needed | Use fields, indexed storage or handles. Keep the base and path stable for a loan. |
| Call a function and return to the right invocation, including recursion | Keep distinct activations on the native stack or in explicit frames. |
| Sequence effects, choose a block, repeat it and leave at the selected boundary | Use conditional branches, loops and a saved destination when a direct exit is unavailable. |
| Compute at the specified integer width and apply the selected overflow rule | Use a wider representation and explicit narrowing, checks or arithmetic helpers. |
| Distinguish success from failure, retain the error and run the remaining cleanup | Pass an explicit outcome and branch to the checked destination. |

No `goto` is required. Regions already identify enclosing destinations. A closed instance needs neither native generics nor overloads. Emit the selected body with a distinct name. Explicit captures and deliveries allow a function and environment or dispatch table without closures or inheritance. Test a tag and select its payload without pattern matching. A saved frame and a resume point suffice without native async functions or generators. An explicit outcome works without exceptions. Explicit ends and ownership transfers work without a collector or destructors.

A feature can require thread creation, synchronized access or a library provider. A target unable to preserve a required behavior must identify the unsupported use, its location and the missing capability. A missing or inconsistent shared answer prevents publication.

### Where targets may differ

For the same checked program, inputs and external contracts, only these differences in observable behavior are permitted. A required capability that the target cannot supply calls for a refusal identifying the use. Native storage, instruction selection and internal scheduling grant no further exceptions.

- **Floating point.** A default fused multiply with add or subtract may round once instead of twice. Operand order is fixed. Reassociation is forbidden. Floating power uses the platform operation. Its last digits and results for one raised to NaN and for positive or negative one raised to an infinite exponent can differ.
- **Scheduling and lifetime.** Respect the execution thread, synchronization and ordered effects of each activation. Relative progress of independent tasks and threads, including whether an already completed await yields, follows the platform. Call main once on the first thread and wait for its returned task. A timer, socket or listener alone cannot prolong the drain on Mojo, C# or Rust. An explicit process exit does not wait. On Mojo, C# and Rust the program drains its background tasks until the first unaccepted failure. A failure of main, of a background task or of an end is offered to the thread's listener. An accepted failure is handled, and the program goes on as if that work had completed. The first failure that nobody accepts starts the shutdown, which cannot be undone: close main if it still waits and the remaining tasks, then exit with status 1. In `function main(): void { failLater(); saveLater(); }` an accepted failure of `failLater()` lets `saveLater()` complete, and an unaccepted one closes it. End remaining handlers and apply the mode in force to work started by any end, including a handler's end. Keep loop services available until neither a task nor a handler remains. Node stays alive for pending host work. A pending promise alone cannot keep it alive.
- **Device kernels.** A kernel body has no failure route. A failed check inside it follows [part 25](../25-kernels.md): record the first error, give zero or skip the store, and continue through every barrier. The next wait on the host delivers the error with its source position. In `gpu.each(n, at => { dst[at.index] = a / b; })` a zero divisor stores zero at each valid place and the wait fails. The rules for failures in this part apply to host code, including the launch and the wait.
- **Task disposal.** Mojo, C# and Rust immediately close on the owning thread. JavaScript refuses a known ordinary release without await or transfer. An exceptional exit, an active close even without error, or a statically unknown release leaves the promise observed without joining or cancelling it. This includes a stored task at a generator’s clean close. An ordinary release after a jump has ended closing follows the ordinary rule. End any late value once on its thread. A late failure has no waiting caller. The same close and failure paths must be safe on every target.
- **Asynchronous iteration.** Immediate close on Mojo, C# and Rust consumes outstanding work. JavaScript waits for the iterator return on early exit from a waiting loop. A return queued behind a request can wait indefinitely. A nonwaiting release cannot await that return. Before the first request every target ends outstanding inputs by Start.closed, even on an exceptional exit. Thus discarding `id(rows(open()))` ends the unstarted producer’s inputs even after ownership passes through id, without a refusal or a test of its origin. For a collision between the escaping body error and failure closing its active async iterator, JavaScript preserves the body error. Other targets take the close error. On break or return all take the close error. Subsequent failing ends use the ordinary last error.
- **Foreign results.** JavaScript refuses a known task or callable `then` where promise resolution would change a result or item. Opaque external shapes follow native promise resolution. Capture a library failure's message when program code receives it. For a native promise this is the await delivering the failure. A provider change before that point can be visible. An earlier rejection observer alone is not delivery. For `const t = provider(); await tick(); await t` a change from early to late before the last await delivers late. Replace any unpaired surrogate in that message by the replacement character. A foreign error without a message is delivered all the same. Its text is the name of its type where the platform supplies one, as in `Opaque` for a payload-free error struct of Mojo, and otherwise a fixed sentence of the target. A program must not rely on that text. Preserve that text through every later transfer. Language fault messages and program-created errors have the same meaning everywhere.

Rows have stable identities within a published program. A copied identity names the same row. `Run<T>` stores an ordered list of identities.

### Published vocabulary

The productions below are closed. Every nested record, including one in an unreachable block, satisfies the same grammar. The source site of an origin serves only for attribution. The role distinguishes, among other uses, an implicit copy from an explicit one for the prefix proof.

### Rows

A record lists its components. A bar separates alternatives. Brackets enclose a finite ordered table, `?` permits absence and `Id<T>` names a row of T in its owning table. Runs preserve order and multiplicity. Types in the grammar are logical. A field may be a total query over other rows. It does not require another stored table.

    Program      = (Declarations, Values, Code, Interface, Sites)
    Declarations = ([Module], [ClosedType], [Layout], [Cleanup], [TypeEvidence])
    Layout       = ClassLayout | RecordLayout | InterfaceLayout
    Values       = ([ModuleConstant], [Constant])
    Constant     = Scalar | Text | Pattern | Absence | Aggregate | FilledArray | Callable
    Callable     = (type: TypeId, target: Id<Instance> or Id<External>)
    Code         = ([Instance], [Closure], [Delivery], [External])
    Instance     = (origin, module, name, application, form, signature, code: Verified)
    Closure      = (origin, owner, type: TypeId, form, signature, code: Verified)
    Interface    = ([Entry], main: Id<Instance>?, [ExportedAlias], [Attribute], Kernels, runtime: [Entry])
    Kernels      = (hosts: [KernelInstance], devices: [KernelInstance], inputs, exclusive,
                    [FixedFunction], [KernelBinding], [KernelLaunch])
    Sites        = (names, declaration origins, operation origins, source positions)
    Verified     = (Body, Evidence)
    Body         = (inputs: Run<Slot>, captures: Run<Slot>, result: (type,mode)?,
                    slots: [Slot], places: [Place], rootScope: ScopeId, root: Block, error: SlotId?)
    Block        = [OperationRow]
    OperationRow = (origin: Origin, operation: Operation)
    Operation    = one of the rows of section 3
    CallTarget   = Id<Instance> | SlotTarget | ValueTarget | Id<External> | BuiltInTarget
    TypeId       = Id<ClosedType>
    ExecutableBuiltin = one of the built-in rows of section 3
    Evidence     = (ordered uses, conversions, control answers, effects,
                    reach and completion, live places, supports, frames, permissions)

**Typed reads.** In the compiler, `at(run, position)` on Program, Body or Verified gives the typed id from the run of that owner. The entire run must fit in its pool and the position must be less than the count of the run. Check the extent before adding offsets, including when copying a run. An adjacent identity cannot satisfy an invalid position. `Body.operation(block, position)` gives an operation id. The logical `row(id)` query has one typed name per table, so a caller gets the indicated row without a cast.

- Body uses `row`, `slot`, `place`, `step`, `taken`, `member`, `capture`, `element`. The first gives the operation row. Use `slotCount`, `operationCount`, `scopeCount`, `loopCount` and `placeCount` for their extents.
- Verified uses `block`, `start`, `route`, `action`, `release`, `remaining`, `replacement`, `flag`, `change`, `exit`, `proof`, `closing`, `waiting`, `support`, `livePlace`, `frameRow`, `delivery`, `use`, `prefixRow`, `source`. Append `Count` to each of these names for the table size. For example, `startCount()` includes FailedEnd starts and `frameRowCount()` counts frames. The `frame(start)` and `prefix(write)` queries have their separate meanings in section 6.
- `runtimeFunctions()` and `runtimeFunction(position)` give the separate list of checked private functions. Each row uses the same module, export spelling, instance and origin as an entry. `runtimeSource(instance)` tests membership by instance identity. These functions are candidates for [part 24](../24-native-targets.md#runtime-providers), never choices of a library caller.
- Program uses `instance`, `closure`, `external`, `delivery`, `module`, `constant`, `value`, `component`, `input`, `field`, `requirement`, `part`. `entry(position)` and `alias(position)` follow declaration order. Plural table queries in section 7 give counts for indexing. `name(id)` on Program gives a declaration name. A written slot name is part of the slot row.

Use these productions by reference, without a second inventory of their fields.

- [Section 7](#7-declarations-values-and-entry-points) gives the fields of the program tables, including applications, signatures, layouts, fields and requirements, constants and their components, deliveries, external rules, entries, names and sites. A closed type is a concrete type with all type and static arguments supplied. Type evidence carries the declared copy and finish properties and the thread proofs obtained for that type. Exported aliases, checked attributes and kernel declarations retain their subjects. No output selection, provider binding, native layout or launch strategy is implied.
- [Section 2](#2-slots-and-places) defines slots, paths, steps and operands. [Section 3](#3-operations) defines the discriminants and fields of operations and targets. Blocks occur only as the root and the named children of those operations. Scope and loop identities refer to the corresponding enclosing rows. A function value can have a known instance, closure or external, or no known target. A constant callable names only a declared function or external.
- [Section 5](#5-control-releases-and-failure) defines the control rows including pending work and failure. [Section 6](#6-verified-bodies) defines the remaining evidence and the domain of each answer. `Body.result` describes a possible result type and mode. A control `Result` describes an actual waiting transfer, including its slot. A generator's `Start` operation and a control `Start` row belong to distinct tables.
There are 36 operations and 84 possible built-in targets. Split has both destinations. Membership and an optional loan use a single Find. All callable references have a closed signature. No location requires the source text to execute.

### Field vocabulary

Each alternative below is a tag. Arguments follow in parentheses. An id identifies one row of the indicated kind. A name, diagnostic message, feature or external id is text, never an extra tag. The names of alternatives are local to their production.

```text
NumericDomain   = Int8 | Int16 | Int32 | Int64 | Int128 | UInt8 | UInt16 | UInt32 | UInt64 | UInt128
                | Float16 | BFloat16 | Float32 | Float64
NumericOperator = Add | Subtract | Multiply | Divide | Remainder | Power
                | BitAnd | BitOr | BitXor | ShiftLeft | ShiftRight | ShiftRightUnsigned
                | Positive | Negate | Complement
ArithmeticPolicy = Exact | Wrapping | Checked | IEEE
ConversionRule  = Preserve | IntegerModulo | RoundInteger | TruncateOrFault | RoundFloat
Relation        = Equal | NotEqual | Less | LessEqual | Greater | GreaterEqual
CompareSubject  = NumericDomain | Truth | Text | Position | Identity | ExternalValue
Comparison      = Below | Through
PrimitiveKind   = NumericDomain | Boolean | String | Never | Absence | Void | Entry
LibraryFamily   = Array | List | Slice | Index | Shared | Weak | Atomic | Mutex | Guard
                | Task | Sequence | AsyncSequence | Error | Map | Set | Position
                | RegExp | Match | Unknown
Category        = Value | Owner | Handle
OriginRole      = Acknowledged | Written | Transfer | ImplicitCopy | Temporary | Argument
                | Receiver | Result | Closing | Condition | Omitted | Suspension
AttributePlace  = Function | Class | Record | Method | Field | Constructor | Parameter
CoreMarker      = inline | align | packed | cname | deprecated | native
WriteEffect     = None | Contents | Replace
Condition       = AboveMinimum | Residual(text)
AllowedValue    = Text(text) | Number(decimalText) | Truth(boolean)
OriginExtent    = Leaf | Common | Subtree
SlotName        = (text: string?, origin: Origin)
FunctionEnd     = (closure: ClosureId?)
```

A Primitive carries a PrimitiveKind. Entry is a search or traversal position tied to one collection. Library carries a LibraryFamily and its ordered arguments. Array takes the element and a static uint32 extent. Map takes key and value. Error, Position, RegExp, Match and Unknown take none. All other families take one argument. A class without a native category has an ordinary program layout. Value denotes a native value, Owner a native resource and Handle an object whose copies retain identity.

The slot name can be absent. A present name can lack text for an input taken apart by a pattern. The two levels of absence also matter for `FunctionEnd?`. An absent answer gives no nonthrowing proof. A present answer with no closure identifies a function without an environment, including an arrow with zero captures. Its call still identifies the body. Its end needs no environment work unless the target retains storage. A closure id identifies the supplying environment whose end is known to be nonthrowing.

### Scalar operations

Positive, Negate and Complement are unary. The other NumericOperator alternatives are binary. The four ordering operators Less, LessEqual, Greater and GreaterEqual occur as Relation in Compare. Compare selects numeric order, truth equality, text equality, position order in equal texts, identity equality or [external value equality](../14-descriptions.md#5-three-categories-of-a-class). Truth, text, identity and ExternalValue admit only Equal and NotEqual. ExternalValue uses two values of one checked closed external type. Its comparison subject is `compareExternal`. The identity flag of a class retains its original meaning.

Exact preserves the mathematical result at the selected width. Wrapping reduces to the low W bits of a W-bit integer. Checked faults on an unrepresentable result. Integer division truncates toward zero. A zero divisor faults for both division and remainder. The signed minimum divided by minus one wraps to the minimum or faults under Checked. Its remainder is zero in both cases. Integer power uses a uint32 exponent, giving one at zero. Complement and the three binary bit operations act on W bits. Shift counts are uint32 and fault at or above W. Checked left shift checks the product by the power of two. Right shift extends the sign of signed inputs. ShiftRightUnsigned supplies zeros and retains the input width and type. On an unsigned input the selected row uses ShiftRight.

IEEE uses the named floating format with nearest rounding, ties to even. Preserve subnormals, signed zero, infinities and NaN. NaN payloads are unobservable. Text comparison by Unicode scalar order is a separate built-in operation.

Floating remainder uses a truncated quotient and the sign of the dividend. A zero divisor or infinite dividend gives NaN for remainder. A finite dividend modulo infinity yields the dividend. Ordered comparisons on NaN are false, equality is false and inequality true.

Preserve is an exact conversion within a domain. IntegerModulo converts between integer domains using Wrapping or Checked. RoundInteger rounds the exact integer once to the target float. TruncateOrFault converts a finite float toward zero and faults for a nonfinite input or a truncated value outside the integer range. RoundFloat rounds to the destination floating format. The three conversions involving a changed floating domain use IEEE.

### Well-formedness

Publication requires all the following checks. Take declared external contracts as premises. Check all rows for shape and identity, including unreachable rows. Check execution obligations at every possible entry, step and exit. P1 through P8 cover values, ownership, backing, access, order, departures, suspension and threads respectively.

Only `verify` constructs a `Verified` body. It proves P4 and P8 on each closed body, including each closure and each closed application. Complete the joint loan and thread checks across bodies before publication. Assembly takes the same bodies and evidence without changing them. A change to a body or to a premise of its proof requires verification again.

Check P1, P2, P3, P5, P6 and P7 on the closed tables before delivery. In particular check that each read, borrow or take has a present source and that each saved loan has exactly the supports established for it. A target may rely on all eight promises.

| Promise | Check on the program |
| --- | --- |
| P1, P5 | Every id, run, type, position, origin and member belongs to its declared domain and program version. Body and summary versions agree. Layouts, names and applications agree. Each required layout, constant component, field, capture, requirement and delivery exists with the right type and order. A callable target and every delivery agree with their full signatures, including receiver, modes and result origins. Main, exports, aliases, attributes and kernel declarations identify valid subjects. A legal cycle of type or call references does not permit a cyclic block tree or a circular constant value. |
| P1 | Each slot belongs to an active scope or the body. Inputs and captures start present. Each read has a value of the indicated type. Each step fits its base. Prove bounds, entry presence and arm membership where needed, or execute the prescribed check first. Invalidate a refinement on a possible conflicting change. A whole construction is used only after completion under section 3. |
| P2 | Track each present owned part. A take empties it. A copy requires its copy permission. Each store accounts for the old part and commits the incoming part once. A path ending an obligation has exactly one recipient or end for it. Check partial construction, required finish, pending results and undelivered values under the same rule. |
| P3, P4 | For every usable loan, including one in a stored value, trace the actual backing, path, indices and required parent rights through the last use or end. Prove access for simultaneous uses and transfers together. A possibly overlapping change requires exclusion. Check suspension of parent access, stability during a hold and the declared sources of returned loans. |
| P5 | One ordered tree owns each operation occurrence. A Taken refers only to a temporary or constant. Its children, operand modes and arity match its form. Temporaries are defined before use and taken at most once per entry of their scope. Match every ordered use to its step, including implicit reads and handoffs. A jump names an active loop. No target may invent a second evaluation of an operand. |
| P6 | For each start of section 5 require exactly one answer. Check an impossibility against the actual premise of its proof kind, independent of the claim. For a possible departure check reason, pending context, scope intervals, action order, guards, flag changes, failure suffix and destination against the block tree and the remaining duties. Check arrival with its payload against the recipient. Recompute escaping effects including cleanup and handlers. |
| P7 | Body form permits each pause. Each possible delivery and close has its own valid entry and owns exactly its outstanding work. Check the saved places, support, stability, permissions and pending transfers for every such entry. A value cannot be delivered again after transfer or disposal. |
| P8 | Validate the selected call, callback, captures, result, background transfer, lock and thread crossing against the declared contract and obtained thread evidence. Check repeated lock identity through aliases. No synchronous guard crosses a suspension. |

Start with the declared entries of each body. Check that the evidence covers the initial state and is closed under every step and its departures, including loop back edges, recursive calls under their signatures and matching returns. Check every claimed exclusion and permission. A may answer covers every possible result, a must answer holds for every applicable input and an exact answer agrees with the defining rows. For a required possibility with no proof of exclusion keep the path. Neither an omitted answer nor a circular appeal to the same unproved permission is evidence. An unsupported optional optimization grants no permission. A missing required answer or a failed check prevents publication. Agreement with the source and the behavior of a foreign implementation require separate tests.

#### Obligations at a particular step

The fields and mode of an input determine the right needed at its use. A read has a present value and read access to the part observed. A change has exclusive access to the affected part. A take has a transferable present value. A put has a vacant destination. A lend has a live source and the stated right. A result slot has the closed result type and mode. A taken constant supplies the indicated value without an owner to empty. A stored right always has live supporting storage, including at its last end. P1 and P5 govern the input types, membership and order in every following check. P2 governs duties, P3 and P4 govern rights, P6 governs each exit and P7 and P8 also apply to every suspension and thread crossing.

- **Transfer and copy.** For Move, a stored value and every handoff including the set of inputs of a call, follow all carried rights through fields, elements, captures, interfaces and active arms. No movable owner contains a loan into itself. Compare all rights available together to the recipient, including sibling paths and external backing. Overlap permits two reads or a reborrow whose parent stays unavailable to that recipient. It excludes independent rights if one can change the common storage. Reject installation into the same movable owner. In `o.v = new View(o.k)` report LOAN02 at `o.v` with `o.k`. For incompatible independent editors offered together report ACCESS03 at the offer, such as `o` or `move(o)`, with the place supplying the conflicting editor. Two fields lending the same outside list for independent iteration and change also preclude that transfer. An independent read from outside is allowed. A copy has the required permission for the active value and duplicates no unique right. Every published Copy denotes a full copy. Its origin records ImplicitCopy for an implicit source copy. Only that role can supply an implicit prefix.
- **Borrow and hold.** The referent type in storage can be broader than the alternatives that remain possible. Prove any narrowing at the loan site before publication. A change loan keeps the stored type. A read loan can exclude only proved absent arms. Pin stabilizes the entire path until the matching Unpin or earlier departure. No intervening action, even through a pre-existing alias, can invalidate it. Reads and changes within the path remain possible when they preserve that identity and respect all live rights. Pin creates no right to the contents. Check the same stability for a waiting change loan until it is exercised.
- **Checks.** A proved safe operation has the proof for the actual operands and current state. Acknowledgement of a Bound is local to that access and proves nothing. A strict comparison protects an element. An inclusive comparison admits an insertion point and cannot protect an element. Find admits exactly three combinations of (fails, misses), namely (false,false) for presence, (true,false) for required presence and (false,true) for an optional loan whose element excludes null. A failed required check cannot yield a usable entry. For a Test the arms are precisely the matching stored alternatives, possibly none. Split has two temporary destinations. Prove a skipped check even at equality with the count. The result of an optional lookup can be null only for absence.
- **Construction.** A direct field store into the root of Begin fills or replaces that field. A longer path enters a completed subvalue. Complete requires all fields. The constructor result instead completes at delivery after all finalizers. The whole end including its hook is due on failure once the last field arrived. ArrayFill with positive extent requires a zero of its element type. An unpack destination accounts for each part with an end. Widen maps every reachable input alternative to a compatible output payload or absence. A loan for change never widens. A read keeps the original backing and active arm.
- **Control.** Start occurs only at the beginning of a sequence body. Each Scope and Loop has a distinct mark. A branch producing a value fills the same result on each completing arm. Protect has at least one of handler and finalizer. Each of its present children contains a Scope. The return slot of every delivered result matches the signature. A result displaced on every path need only match its own cleanup. No path reached by a close can suspend again while closing, including after a loop back edge. A valid departure cannot discard an owner requiring explicit finish.
- **Traversal (P1–P6).** Match `Loop(body=[Scope(round,[Advance, bindings…, body…])], step=[])` with end block `[Leave(BreakExit(this loop))]`. One request occupies that position. Its private loopSlot in the immediately enclosing scope is installed once and used only by the traversal, its projections and cleanup. Match the Item to the closed type, with waits true exactly for an asynchronous producer. Check origin, order, type, access and fresh empty round destinations, even in dead code. An Element or Entry position is immutable and valid only for the stated projections of that same source on success, including restoration. Require the same entry for the key and value. Protect borrowed sources against overlapping mutation, move or relocation for the entire loop, including an unused binding or immediate break. Disjoint split rights survive.
- **Suspension (P3, P4, P7, P8).** For each live grant verify [support, exclusion, identity after movement and every exit](../09-concurrency.md#5-what-lives-across-a-suspension). Retain all backing, required parent rights, indices, cursors and stability intervals used on resumption, failure or close. Prove exclusion through callbacks and reentry. Check every reaching grant even for named or repeatedly assigned holders. For each saved place require exactly the supports recorded by the loan analysis for this suspension and continuation. Check their identities against the operation’s live supports. Saving the backing alone cannot replace the grant. Reprojection must reproduce the place and authority without repeating source effects.
- **Traversal (P7, P8).** Check occupancy on each outcome and back edge. Apply the same crossing proof to source, item and dependent loans. Preserve guard and thread exclusions. Produced items cannot carry loans. An asynchronous producer cannot deliver items requiring explicit finish. A synchronous sequence of such items requires finishing each one and complete traversal.
- **Occupancy replay (P1, P2, P6).** Independently read the checked rows of the program. Start inputs and captures occupied and local destinations vacant. Propagate presence over starts, routes and actions even for slots without cleanup. Check each read, lend and take in order, including the root of a projected path. A take empties its source slot, except that a returning Leave [keeps the result pending](#6-verified-bodies) until delivery or loss. A write fills its destination at Install on either outcome. At a join a plain value is present only if present on every incoming path. No flag is needed for this test. For a cleanup duty retain equal states, otherwise join Vacant and Occupied only at the slot’s own ByFlag. Revisit a start when its joined state changes. Set or clear the flag at the cut that changes presence. At each replayed start match the published presence changes exactly to the fills and consumptions there. Reject an extra assignment of either value. A field that stays present through replacement keeps its flag and arrival rank on both outcomes of the old end. At a flagged end inspect the same flag. Consume before a failure can occur. Account for the transfer of the result and of a frame holding separately from the emptied body slot. Reject an end, take or loss of a vacant owner, a fill of an occupied owner outside replacement, a mismatched flag and a scope exit that abandons a live duty. Use the published cleanup information and evidence alone. Share continuations by action and input state and inspect sparse changes, without enumerating paths or combinations of flags. Departure validation checks the selected part and the source, bounds and order of EndRemaining against their operation. An end of a part does not empty the containing slot.
- **Routes.** For each possible local context match each successor to the block tree. Check the ordered intervals, actions, payloads and destination in each Select arm. Unreachable requires absence from the reachable set. ExcludedArm and ProvedCheck require facts at that site. ResolvedEffect requires a settled effect for this body or end. NoSuchOutcome requires that this operation or work has no such outcome. Flag changes at one cut cannot assign conflicting values. No waiting link can be unbound, resumed at a different entry or used after it is popped.

### Execution

An activation starts at its root with the prepared inputs and captures. Its state consists of the current point, occupied parts and values, live rights, pending transfers and outstanding deliveries. Perform the steps of [section 3](#3-operations) in [block order](#4-order). At the specified departure use [section 5](#5-control-releases-and-failure) in the current activation. Keep the successful prefix of the operation. Enter the selected destination with exactly the state left by the prefix and the intervening actions. A caller continues only on the specified delivery. A wait preserves the activation for the permitted requests, results, failures or close. The rules do not impose a schedule between independent threads.

The compile-time evaluator can execute this meaning on its permitted subset. An ordinary closed call, a branch, a loop, a transfer, an allowed collection or text operation and synchronous cleanup use the same steps and outcomes. The evaluator's storage and cost accounting are private. Its resource limit or refusal is no result of the program. A comparison requires the same inputs and applicable numeric and text rules. Use independently specified expectations for the evaluator itself. Element, Entry and Scalar use the same order, projections and exhaustion in evaluation. Charge for requests, skipped positions and text decoding. A permitted device traversal retains the control and storage requirements of its loop.

The evaluator stops at a reached external, a task or producer call, Start, Background, Await, Yield, Advance with Produce, thread or synchronization work, resource operations, shared or weak handles, pattern and Unknown calls or floating power. Ordinary list, text and error operations remain available. Exercise excluded behavior separately with ordered native traces of calls, transfers, failures and cleanup.

## 2. Slots and places

A **slot** is storage of one body.

| `Slot` field | Meaning |
| --- | --- |
| role | `InputSlot(position)`, `CaptureSlot(position)`, or one of the constants `localSlot`, `constantSlot`, `temporarySlot`, `loopSlot` and `resultSlot`. A `constantSlot` is a `const`: a name that gets its value once, where it is declared. An instance can know its value, and never that of a `localSlot`. Where a name is lent, moved or left out because nothing uses it, both are the same. A `loopSlot` is what a loop over values keeps from round to round: its source and the progress associated with that traversal. Ordinary numeric loops can also retain a counter. A loan in it is certain until its scope ends. The error of a handler is a local, or a temporary if it has no name. The `Protect` names it. |
| type | type of the value, or of the referent if the slot holds a loan |
| content | PassingMode. An owner has Own. A loan has Read or Change. |
| name | SlotName? identifying the declaration, with the null cases given in the field vocabulary. |
| scope | the scope that owns it |

A receiver is input 0. There is no other special case for it.

The root has its own rootScope even when its block is empty. EnterBody initializes it once. The optional error slot is an owned root local of Library(Error), needed for a current failure. It starts empty. The operation or failing action binds its error there. Move it into the saved pending slot before a finalizer, into the handler slot after initializing the handler scope, or to the recipient on escape. Clear the previous home at transfer. A later failure replaces the current error after accounting for the displaced payload.

A **place** is a root and steps: `Place { root, steps, type }`. The root is a slot or a module constant. Each step carries the type that results from it.

| `Step` | From | To |
| --- | --- | --- |
| `FieldStep(position)` | object or record | the field at this position of its layout |
| `SharedStep(name, type, fields)` | union | field of the active alternative. Each possible member has a MemberField(member, position) with a concrete field position. An excluded member is never selected. |
| `ElementStep(index, bound)` | array, list or slice | Element at a constant or slot index. An optional Bound position identifies its check. A current Element from Advance proves its own projection on this source directly. |
| `EntryStep(entry, key)` | map or set | The key if key is true, otherwise the value. The entry comes from a successful Find or the current Entry of Advance for this source. |
| `ArmStep(arm)` | union whose active arm is known | its payload |
| `TargetStep` | slot or field that holds a loan | the referent |
| `PayloadStep` | `Shared` or guard | the value inside |

At publication each `ElementStep` with a bound names a strict `Bound` in this body that precedes the use on every way to it. Match the index and the limit. For an array the limit is its extent. For a list or slice it is the count of the very place before the step. Without a bound, require one of these proofs.

- An array index is a constant within the extent or has the matching `Index` type.
- The current `Element` comes from `Advance` on this source.
- For a position with a default, the read is in the true arm of the test that the same position is less than the count of this list or slice.

`x: mut<int32>` is a slot with content `Change` and type `int32`. `x += 1` reads and writes the place `x` followed by `TargetStep`.

There are two kinds of input to an operation:

- `Operand`: a place or a constant. The operation reads it at the moment when it runs.
- `Taken`: a temporary or a constant. The operation takes it: an owner in it now belongs to the operation, a loan in it is used. A named place is never taken directly; a `Move`, `Copy` or `Borrow` into a temporary comes first. A constant can stand where a loan for reading is expected.

In each entry of its scope a temporary starts vacant, is filled at most once and is taken at most once. It is filled exactly once on paths delivering its value. An exhausted or failing request leaves its output vacant. Loop slots can be filled again on the next round. The current error slot and each finalizer’s saved error slot have role `localSlot`. Each can be reused after transfer.

The rows fix each scope boundary, the destination of each Borrow and the transfer or copy into a result. A writer follows those choices. For example a plain list parameter `xs: int32[]` is a Read input of Library(List, [Primitive(Int32)]). An owned parameter uses Own.

## 3. Operations

Each operation row has an origin. A failure in the last column is direct unless the row explicitly names cleanup. The separate control rows also account for cleanup on every departure.

`SlotId`, `PlaceId` and other suffixed ids name rows in their owning body or program. `Run<Slot>` is a run of slot identities. Inputs called Operand are read where the step says read. A Taken transfers at its take. A numeric domain fixes bit width, signedness or floating format. The operator, relation, conversion rule and arithmetic policy select the precise scalar operation including overflow and rounding. The right operand of a shift or integer power is uint32. A Compare subject selects a number domain, character, boolean, text, position or identity. A true fails allows the check to fail. For a check with a failure field this field is the same logical answer used by fails(operation) for that check. There is no separate choice of effect. Result types and modes come from the referenced slots. Marks identify the exact scope and loop. A Pin names the path whose stability begins here. Unpin pairs with its hold even on targets where neither emits an instruction. The two Bound comparisons distinguish equality without arithmetic on the length.

    KnownCallable = Id<Instance> | Id<Closure> | Id<External>
    Exit = ReturnExit | ThrowExit | BreakExit | ContinueExit
    Capture = (value: SlotId, source: PlaceId, use: Origin)
    NamedElement = (position: uint32, slot: SlotId)
    OtherElements = (skipped: SlotId?, tail: SlotId?)
    SlotTarget = (position: uint32)
    ValueTarget = (callee: SlotId | ConstantId, known: KnownCallable?, exclusive: boolean)
    BuiltInTarget = (operation: ExecutableBuiltin, type: TypeId, view: TypeId?)
    Handler = (error: SlotId, body: Block)
    Finalizer = (pending: SlotId, body: Block)
    ReturnExit = (value: SlotId?)
    ThrowExit = (error: Taken)
    BreakExit = (loop: LoopId)
    ContinueExit = (loop: LoopId)

### Language faults

At the first failing check create an owned Error with the exact message below. The error remembers its originating operation. Only its immutable text is readable. Preserve the text through cleanup, catch and rethrow. A thrown Error, a callback failure and a failed awaited operation deliver the supplied error unchanged.

| Check that failed | Message |
| --- | --- |
| Index or collection bounds | `The index is out of range` |
| Required key missing | `The key is not in the map` |
| Integer division or remainder by zero | `Division by zero` |
| Float cannot convert to integer | `The value does not fit the type` |
| Shift count at least the width | `The shift count is out of range` |
| Checked integer arithmetic or integer conversion | `The result does not fit the type` |
| Lock reentry by its owner | `The lock is already held` |
| Condition and guard belong to different mutexes | `The condition belongs to another mutex` |
| Position from another text | `The position belongs to another text` |
| End before start under the operation’s checks below | `The end is before the start` |
| Empty split separator or empty search text for replace-all | `The separator is empty` |
| Unknown group name or number | `The pattern has no such group` |
| Invalid dynamic pattern or flags | Exact reason of the first mistake from the shared pattern reader, without a host prefix |

Text is a sequence of Unicode scalars. A position keeps its text alive. Each position check compares those scalar sequences by value, including when the texts were built separately. Use full default Unicode 17.0 case mappings without locale or normalization. Trim U+0009–000D, 0020, 0085, 00A0, 1680, 2000–200A, 2028, 2029, 202F, 205F and 3000 at either end.

Patterns use ECMA-262, 15th edition (2024), section 22.2 in Unicode mode, without `v` or annex B. Unicode properties and case matching use Unicode 17.0 on every target. Use the same reader for dynamic patterns and literals. A dynamic pattern may be empty or contain unescaped slashes and line breaks. Read the pattern first, then the flags i, m and s, each at most once. Compare repetition bounds exactly. Limit group depth to 256 and group count to 32767. A literal is already checked. A dynamic error uses the reader's reason even if a native engine would accept the input.

### Steps of an operation

| Notation | Meaning at each step, in order |
| --- | --- |
| `p`, `x`, `r` | A resolved place, an input and the result slot. Project a place with the steps of section 2. Resolve its root, index, active arm, address and any loan used to reach it once. A constant has no vacancy to track. A missing result has no store. |
| `read p` | Observe the indicated part. Reading just a count, address or tag does not read every element. |
| `change p` | Change the affected part. Other parts retain their values unless they alias it. |
| `take p` | Empty the old place and transfer its value with every remaining duty and right. Taking a loan transfers the right alone. Taking a constant gives its value. |
| `put p` | Fill the destination and transfer the named value with its duties and rights. |
| `lend p` | Give the stated right to p. Suspend conflicting use of the parent right. A right independent of a wrapper survives the end of that wrapper. |
| `end p` | Consume the indicated value once. Clear its presence before its hook or disposal can fail. Run the hook, then the remaining parts in release order. Continue after failure as in section 5. End a loan by giving up its right. An ordinary end cannot discharge required finish. |
| `give v` | Put v in r on success. For a new value establish all its parts and duties. For a transfer use the taken value. For a copy keep each copied loan subject to the same backing and restrictions. |
| `check` | At that step only, branch on the named condition. On failure retain the changes already made, put no result and transfer the error to `failed`. A proved successful check has no such branch. |
| `next` | Continue at `completed`, including a scope end there. No direct failure unless indicated. A failure of cleanup at any departure uses section 5 separately. For `yes`, `no`, `ended`, `left` and `closed` use the named way instead. |
| `each` | In written order unless a row gives another order. Before a step, earlier producers still own unconsumed temporaries. After it, only the indicated recipients do. A failure before a handoff cannot cause the callee to release a caller temporary. |
| Operation | Fields | Steps and ownership | Control and failure |
| --- | --- | --- | --- |
| `Move` | `result: SlotId, place: PlaceId` | Take place, empty the containing union too for an arm, give the taken value with its restrictions. | next |
| `Copy` | `result: SlotId, place: PlaceId` | Read place. Give an independent copy, or acquire another claim to the same Shared payload. Preserve copied rights. | next |
| `Borrow` | `result: SlotId, place: PlaceId, access: PassingMode, view: TypeId` | For verification `view` is the type known at the loan site, always the stored type for change. Read the place identity and required active arm. Lend place at access with the checked supporting rights. Give that loan. | next |
| `Write` | `place: PlaceId, value: Taken, view: TypeId?` | For verification `view` describes the old value if more is known than the type of the place. Resolve place. Take and hold the incoming value. At Replace use the previous duties supplied for this occurrence. Change place by Install after the required old ends, including on failure. Give up any right stored by the old value at its end. | next after success. After installation follow the failed disposal suffix if present. Failure while preparing the input precedes Write. |
| `Pin` | `result: SlotId, place: PlaceId` | Read the path dependencies of place. Put a Read temporary of the type of place in result. It holds stability until Unpin or departure from its scope, which relinquishes the hold without ending its referent. No native pin is implied. | next |
| `Unpin` | `pin: SlotId` | Take pin and end that hold. | next |
| `Arithmetic` | `result: SlotId, operator: NumericOperator, domain: NumericDomain, policy: ArithmeticPolicy, left: Operand, right: Operand, fails: boolean` | Read left, read right, check operator in domain and policy if fails, give computed value. | next or failed at check |
| `Unary` | `result: SlotId, operator: NumericOperator, domain: NumericDomain, policy: ArithmeticPolicy, operand: Operand, fails: boolean` | Read operand, check operator in domain and policy if fails, give value. | next or failed at check |
| `Compare` | `result: SlotId, relation: Relation, subject: CompareSubject, left: Operand, right: Operand` | Read left then right at the given subject. For positions check that both belong to equal texts. Give comparison. Identity comparison reads identities. | next or failed at position check |
| `Not` | `result: SlotId, operand: Operand` | Read operand, give its negation. | next |
| `Convert` | `result: SlotId, from: NumericDomain, to: NumericDomain, rule: ConversionRule, policy: ArithmeticPolicy, operand: Operand, fails: boolean` | Read operand, check rule and policy if fails, give converted value. | next or failed at check |
| `Bound` | `index: Operand, length: Operand, comparison: Comparison, fails: boolean, acknowledged: boolean` | Read index then length once. Below tests index < length and Through tests index ≤ length, both unsigned. Use the original count. If fails, test in evaluation and test builds, and in ordinary output unless acknowledged. Attribute failure to the operation origin. | next or failed at the executed check before handoff. Retain the failure route even if the check is omitted. |
| `Find` | `result: SlotId, map: PlaceId, key: Operand, fails: boolean, misses: boolean` | Read map then key. Search once. On a miss fail if fails, otherwise give a missing entry. The misses mode supplies a null result on the absent branch of an optional loan. On a hit give an entry tied to the map. | next or failed before any change |
| `Test` | `result: SlotId, place: PlaceId, arms: Run<TypeRow>, shape: TypeId?, view: TypeId` | Only a template can have a shape. The view gives the type known at this test for verification. Read the discriminant of place. Give true if the active type belongs to arms. A single stored type uses the same test. | next. A known result still evaluates the source. |
| `Begin` | `result: SlotId, type: TypeId` | Put an incomplete owner in result. All fields start absent. A first store assigns the next arrival rank. Replacement preserves that rank even on failed disposal. | next. On failure during partial construction end present fields in reverse arrival order. |
| `Complete` | `object: SlotId` | Change object from partial to complete with all its field owners and rights. | next |
| `ArrayBuild` | `result: SlotId, type: TypeId, elements: Run<Taken>` | Take each input, put it at its index, give the completed fixed array or list of the result type. | next. An earlier element expression failure precedes these takes |
| `ArrayFill` | `result: SlotId, type: TypeId` | Put a permitted zero in each element and give the array. | next |
| `Unpack` | `value: SlotId, parts: Run<Slot>` | Take value. Parts are in layout order. Take each field and put it in its corresponding part slot. End empty storage. | next. A part without a source binding still has a destination for cleanup |
| `UnpackList` | `value: SlotId, count: SlotId?, width: uint32, named: Run<NamedElement>, others: OtherElements` | Width counts pattern positions. The named run lists position and destination in increasing index order. There is no count destination for an array. Take value. Read and put count if requested. At each present index take once to its named slot, tail, skipped group or the unclaimed remainder, in that priority. Tail starts at width. Put null for absent named list elements. End the remainder in reverse position order and then the empty storage. If residual positions can own values that need an end, a hidden skipped slot takes those positions. Without that slot only the immediate disposal of storage remains. | next. A skipped owner carries any required end. Its possibly failing end belongs to that owner’s exit. |
| `Split` | `first: SlotId, second: SlotId, source: SlotId, at: Operand, fails: boolean` | Take the source loan, read at and count, check at ≤ count if fails. Lend the two disjoint ranges, put first then second, retain the parent restriction while either requires it. | next or failed at check. On failure end the taken right and produce neither loan |
| `ClosureBuild` | `result: SlotId, body: ClosureId, captures: Run<Capture>, exclusive: boolean` | Each Capture names its prepared slot, original source and the origin of a use in the arrow. Take each capture value and put it into its environment field. Give the closure with those loans and duties. The source records provenance. Do not read the source again. `exclusive` gives the checked invocation access of this arrow before it joins another value. Carry the typing decision through lowering and specialization. A write or take needs exclusive access. Moving a capture into an environment does not by itself require exclusive invocation. | next. End fields in reverse capture order when the environment ends |
| `InterfaceBuild` | `result: SlotId, delivery: DeliveryId, value: SlotId, access: PassingMode` | Take value and put it in the selected delivery, retaining its access and origin. Give that view or owner. | next |
| `Widen` | `result: SlotId, from: TypeId, to: TypeId, value: Taken` | Take the value with its checked conversion. For a union read the actual alternative. For a weaker callable or interface contract keep the supplier and its cleanup. Keep the original backing of a read loan. | next. No new owner for a view |
| `Join` | `result: SlotId, parts: Run<Taken>` | Take each prepared text, number or boolean part, read the values in order, give the joined text and end consumed parts. | next. No conversion repeats the source expressions |
| `Call` | `result: SlotId?, target: CallTarget, inputs: Run<Taken>` | The receiver, if any, is input zero. Read the already evaluated callee. Hold it through the invocation with the required access. Invoking a function value does not take its owner. A computed callee stays a temporary until its checked end. Take each input including receiver. Transfer inputs to the selected body or built-in at entry. Give the returned value and instantiate its declared origins using those actuals. | next for normal return. On invocation failure the callee accounts for every accepted input, the caller has no result and uses failed. A Task body runs on the calling thread to its first actual suspension or terminal exit before Call returns the task. Sequence and AsyncSequence give a producer with inputs held. Execution of its statements begins only on first request. Later errors belong to the task or request, including an async error before the first pause. |
| `Start` | – | Before any statement the producer owns its inputs. | wait. First request transfers the inputs into the body once and goes next. An earlier close takes closed and ends the inputs without entering the body. Detach each duty before its end. Follow FailedEnd on failure. Subsequent close has no work. |
| `Background` | `value: SlotId` | Take the task and put it under the current thread's background obligation. | next. No caller wait or end |
| `Await` | `result: SlotId?, task: Taken` | Take task. The wait owns it and any undelivered answer. On delivery consume the task once and give the answer. On error consume the failed task. On close relinquish the outstanding task once. End an unread result before unwinding. A later result cannot resume this activation. End it once on the owning thread, or on another only for a transferable result. A failure during close follows the closing route. | next, failed or suspended with resume to success or error and a closed way |
| `Yield` | `value: Taken` | Take value into the producer's item slot. Transfer to the requester once. While unclaimed the producer owes the end. | wait for next request, then next. On closed dispose an undelivered item before continuing cleanup |
| `Advance` | `source: SlotId, item: Item, end: Block` | Ask once for the next item as specified under Traversal. | completed with one item or ended into end without one. Only Produce permits request failure. Only Produce with waits permits suspension and closed. |
| `Scope` | `mark: ScopeId, body: Block` | Enter body with its own flags initialized. On departure end remaining owners of that scope. | next on normal completion, otherwise carry the departure through the scope |
| `Choose` | `test: Operand, yes: Block, no: Block` | Read test. Enter exactly the indicated block. Only that block writes any common result. | yes or no, then next on fallthrough |
| `Loop` | `mark: LoopId, body: Block, step: Block` | Enter body. On body fallthrough enter step. On step fallthrough reenter body. End each departed scope before the next entry. | consume the matching break at loop exit and continue at its checked target. Other transfers pass out |
| `Protect` | `body: Block, handler: Handler?, finalizer: Finalizer?` | Enter body. On handler entry put the error into its slot. Save the pending transfer before the finalizer, using pending in the enclosing scope for a saved error. A saved return keeps its result slot. Resume or displace the transfer under section 5. | next on ordinary completion. Handler errors bypass that handler. |
| `Leave` | `exit: Exit` | For return keep the prepared result slot for delivery or disposal, absent for void. For throw take the error. Break and continue retain the named loop. | left with the indicated reason. No fallthrough. |

### Traversal

```text
Item = Element(at: SlotId) | Entry(at: SlotId) | Scalar(value: SlotId)
     | Produce(value: SlotId, waits: boolean)
```

Evaluate the source once. Complete preparation, including any slice checks, and install the source before entering the loop, even when empty. For every traversed source held by loan the read loan lasts for the whole loop. This includes arrays, lists, slices, maps, sets and text. Keep the owners supporting the loan through all exits. For a sequence move in the producer and end other preparation temporaries before entry.

A fresh activation starts before the first item. Each request selects one item or reports exhaustion, without requesting a successor in advance. On `completed` bind the item in a new round and run its pattern and body. Exhaustion takes `ended` into the end block with no item and no further request. An item containing null is a success. A single traversal visits the selected prefix once, counting gaps and decoded units as work.

| Item | Source and order | Uses and output |
| --- | --- | --- |
| Element | Read an array, list or slice in increasing order from zero below its extent fixed at entry. | Read source. On success put the current relative uint32 position in at. Borrow `source.TargetStep.ElementStep(at, null)` for reading. Keep the exact offset and backing of the view. |
| Entry | Read live entries of a map or set in insertion order, skipping gaps. Removal followed by reinsertion places the key last. | Read source. On success put the present entry in at as Own of Primitive(Entry). Borrow `source.TargetStep.EntryStep(at, true)` for the key and, for a map, then `EntryStep(at, false)` on the same base for the value. There is no program pair. A transient native pair preserves these accesses. |
| Scalar | Read text in Unicode scalar order from left to right. | Read source. On success put the owned `char` in value. A native storage offset or surrogate half is never an item. |
| Produce | Take the owned sequence in delivery order. | Take source. On success put the producer back into source once and then put the owned item into value. On exhaustion or failure consume the producer without a result. Only a waiting request can suspend and receive close. |

The Borrow and Write steps in the bindings are separate operations. The request itself never takes or copies a stored collection element. Transfer a produced item to its binding or, for delegation, to Yield. Progress belongs to this loop activation. **The current position stays valid through its last use in the round, including cleanup. It is distinct from progress toward the next item.** A nested traversal has its own progress and position.

On fallthrough or a surviving local continue, finish the round, enter the empty step, then request again. On every outward departure apply section 5. End untransferred items before leaving the source. Close a still-owned producer once. A failed item end still owes the remaining work. A failed request has consumed the producer. There is no producer close for Element, Entry or Scalar.

While Produce waits, its outstanding request alone owns the producer. The source slot is vacant. Closing consumes that request and accounts for any late answer once. After delivery, a pause in the body keeps the restored producer if needed for another request or cleanup. Save every still-present source needed on resumption or disposal in `Frame.live` with its progress. Independently save the live current positions in `LivePlace.indices` with their backing and loan paths, including finalizer uses. Restore outer before inner without repeating a request.

An ordinary numeric loop remains explicit. So does a loop over a user implementation of `Indexed`. Call `count()` once and `at(i)` once for each reached index, even for an unused binding. Either call can have effects or fail. The count gives no proof that an item is present. Independent indexing and lookup retain their ordinary checks.

**Union conversion.** In `Widen`, from describes incoming storage and to describes destination storage. Convert the active arm using the closed mapping. For example, after a test excludes A, storage of type A | B | C can supply B | C.

When substitution merges alternatives, use the mapping from each reachable alternative to its remaining payload or absence. An identity conversion preserves representation and transfer mode.

An owned input gives an owned result.

A loan for reading gives a loan for reading. It names which arm is there and lends the value of this arm where it is:

    function either(x: A): borrow<A | B, x> { return x; }

A read loan preserves the identity and addressable backing of the actual object. An arm can be represented by a tag alongside a loan of its value. A class implementing an interface can be lent through that interface without creating a new owner.

A compound assignment lends its destination for change after evaluating each index once. TargetStep follows that right. The waiting loan permits other reads until the store. The final Write changes the original place.

**Held places.** Resolve an assignment destination before its right side and an array before its index. Pin reads only place identity, even for an incomplete receiver. Write uses the selected destination after Unpin. Delaying the native address calculation cannot repeat any selection, index or source effect. For `s.red = value` the protected case executes

    pin = Pin(s); value; Unpin(pin); Write(s.red, value)

For `a[index]` the corresponding sequence is Pin(a), index evaluation, Unpin, Bound, then the access. A waiting change loan already supplies the necessary stability.

For a constructor, complete the object at delivery after finalizers. If construction fails after the last field arrives, run the whole end including the hook.

**Targets of a call**

| `Target` | Data |
| --- | --- |
| `InstanceId` | a selected function, method, constructor or operator in the target table of the body |
| `SlotTarget` | position in the interface of the first input |
| `ValueTarget` | Read the prepared slot or constant without taking the callee. Hold the call access from callee evaluation through the inputs and invocation. For repeatable calls this leaves the function owner in place. For consuming calls the prepared owner was taken before argument evaluation and ends after the call, including all failure paths. `exclusive` records whether invocation can change captures. Preserve it through relocation. At a mixed choice a read of the selected function retains the changing arm’s exclusive support through invocation, as in [part 6](../06-closures.md#7-calls-through-a-value). It grants no right to replace a function or borrow a read-only position for change. `known` names its instance, closure or external, or is null for a dynamic call. |
| `ExternalId` | the external operation |
| `BuiltInTarget` | operation from the following table and the closed type it operates on. For replace value use the declared type of the place. The optional `view` gives verification the known type of the value being replaced. |

### Bounded inputs

[Bounded inputs](../14-descriptions.md#bounded-native-inputs) use a
`Call` with an `ExternalId`. Each affected parameter carries exactly one
checked access. `Fresh` identifies the callback introducing a region.
`Receiver` requires that region on the actual receiver and hands off
the owned job. `ExclusiveGuard` reborrows the complete live guard.
Use the selected signature and arguments, including the receiver, to
validate the link. Never branch on a declaration name. No additional
operation number or special library family is required.

Read `program.external(id).rules.input(i).bound` by call position,
including the receiver. Read `rules.parameter(i).bound` by declaration
position, excluding the receiver. The first method parameter is therefore
`input(1)` and `parameter(0)`. The value is null or a `BoundedInput`. Compare
by `same` with `boundFresh`, `boundReceiver` and `boundExclusiveGuard`
from `source/external`. A `Fresh` invocation binds the only callback
parameter to a new region. The selected `Receiver` call uses that
parameter as its receiver. The region is particular to the invocation,
not the type, source site or thread. For each closure supplier use
`ClosureBuild.body` to read `program.closure(id).signature` and `code`.
Read `body.capture(program.at(build.captures, i))` for the prepared value,
original place and use. Preserve borrowed referents in the worker ABI
through join. Use `functionSource` in `program/rows/function-source`
with the current body's `Fillers` and `argument(body.rows, call, i)`.
For a build operation use `buildAt`. An instance is a named function,
a slot refers to a forwarded input or capture, and null gives no unique
whole-value supplier. Check all alternatives at forwarding edges.
Do not assume a preceding instruction is the supplier or convert a
borrowed callback to one with static lifetime.

For cross-body forwarding construct `new Suppliers(program, selection)`
from `program/targets/suppliers` once for that selection.
`carriesJob(body, slot)` answers the [job convention](../09-concurrency.md#scoped-threads)
for a BodyList number and SlotId. `resolve(program, selection, body, value)`
takes the call's `Taken` and returns a list of `Supplier` rows, or null
when a complete set cannot be proved. A row's `body` owns its `value`
and `source`. A closure source is its build OperationId. A named source
is the InstanceId and its actual constant remains in `value`.
`operation` and `position` identify the supplying operation and operand
in that body. For a direct constant query, `operation` is null and the
caller already has the precise use. Never mark all uses of a named
function because one of them supplies a job.

At the worker call follow the checked captures, their support and slice
ranges. Include owned and borrowed roots in `SharedOwners` before
spreading exposure along `TypeContents.exposure()`. Include concrete
implementations, captured environments, payloads, storage behind loans
and owners below those referents. A reached `Shared` or `Weak` selects
synchronized counts for its payload across both forms. A reached lock or
atomic must synchronize. Do not seed from unused declarations. Validate
worker effects, the unique transfer and loan ends against the same region.
A guard input preserves initialization and its one release on both edges.
The provider owns the [join and wait](../09-concurrency.md#scoped-threads).

### Steps of built-in calls

| Constant | Inputs taken at call entry | Work in order after entry | Failure or special control |
| --- | --- | --- | --- |
| All calls | Take actuals once in column order. `own` transfers the value. `read` or `edit` passes the right to read or change the indicated referent. A constant or scalar passed by value supplies the same read without borrowing its storage. A question mark permits an omitted argument. | The call owns the inputs until it transfers or ends them. End temporary rights on return or failure except those carried by the result. Keep any dependent backing. End unused owned inputs on both ways. A result is put only on success. | Ordinary success goes next. `none` excludes a direct error. `failed` is the error of the call. A failed end follows its own FailedEnd. Cleanup of the result or other temporaries has its own way. |
| `builtShared` | own value | Put value in fresh shared storage. Give its first strong owner. | none |
| `builtAtomic` | own value | Put the initial scalar or address into a fresh atomic. Give the atomic. | none |
| `builtMutex` | own value | Put value in a fresh unlocked mutex. Give the mutex. | none |
| `builtError` | own message | Put message in a new error. Give the error. | none |
| `builtErrorText` | read error | Read message. Give text. | none |
| `builtWeaken` | read strong | Acquire and give one weak claim. Do not extend payload lifetime. | none |
| `builtUpgrade` | read weak | Acquire and give a strong claim atomically if alive, otherwise give null. | none |
| `builtLoad` | read atomic | Give the observed T. | none |
| `builtStore` | read atomic, own T | Put T. Give void. | none |
| `builtAtomicExchange` | read atomic, own T | Put T and give the old T. | none |
| `builtCompareExchange` | read atomic, own expected T, own desired T | Give the old T. Replace it with desired exactly on equality, in the same atomic step. | none |
| `builtFetchAdd` | read atomic, own integer T | Give old T and add modulo `2^width(T)` in the same operation. | none |
| `builtLock` | read mutex | Exclude a repeated lock on the same known payload. Acquire the lock. Lend its protected access through the guard. Give guard with one unlock due. | failed on acquisition error, without guard or unlock |
| `builtCount` | read collection | Read live count. Give the number. | none |
| `builtAdd` | edit list, own item | Change length and any relocated storage. Put item at old length. | none |
| `builtInsert` | edit list, own index, own item | The preceding Through Bound has admitted the position including the end. Change the suffix, shift it up, put the item and increase count. | the preceding check can fail before handoff. Exceeding the maximum representable count during growth is a platform limit. |
| `builtAppend` | edit list, own extra, read source | Read source extent and extra room needed. Change list and put copies in source order. Preserve source. | none |
| `builtAppendOwned` | edit list, own extra, own source | Change list. Take and put each source item in order. End emptied source storage. | none |
| `builtPop` | edit list | If empty give null. Else change count, take last and give it. | none |
| `builtRemove` | edit list, own index | Check bounds. Change suffix. Take element, shift later ones down, decrease count and give element. | failed before change on bad index |
| `builtExchange` | edit collection, own i, own j | Check both indices. If distinct change those elements, take both and put them in opposite positions, keeping their duties. | failed before change on bad index |
| `builtClear` | edit collection | Detach the live parts and leave the collection empty. End them from last to first as in section 5. Retain capacity where the target controls it. | FailedEnd after all ends if one fails. The collection stays empty. |
| `builtReserve` | edit collection, own capacity | Change backing if needed. Keep every element and its duties. Invalidate dependent addresses if relocation is possible. | none |
| `builtResize` | edit list, own size, read fill | Change length. On growth put copies of fill in order. On shrink detach suffix and end last first. | FailedEnd on failure after all ends. New length remains |
| `builtPart` | read source, own start?, own limit? | With no bounds lend the whole source. With only start, require start ≤ count and use count as the limit. With both, require start ≤ limit first, then limit ≤ count. Lend the selected interval for reading. Give slice. | before lending, fail with Order for a reversed explicit interval or Bounds for a checked endpoint above count |
| `builtPartToChange` | edit source, own start?, own limit? | Apply the same defaults and ordered checks as `builtPart`. Lend the selected interval for change. Give slice, restricting the parent. | failed as for builtPart before lend |
| `builtMap` | none | Give new empty map. | none |
| `builtSet` | none | Give new empty set. | none |
| `builtGet` | read map, read key | Read matching entry. Give a permitted copy of its value or null. | none |
| `builtPut` | edit map, own key, own value | Look up key once. On a miss append the new entry. On a hit keep its key and insertion rank, end the duplicate key claim, hold the new value and end the old value. Then install the new value once, also if the old end failed. | next after installation or FailedEnd with the saved error after installation |
| `builtReplace` | edit map, own key, own value | Look up key. Append on a miss. On a hit keep the stored key and end the duplicate. Take old value if present, put new value and give old or null. | none |
| `builtTake` | edit map, read key | If absent give null. Else change membership, detach entry, end key claim and give taken value. | none |
| `builtInclude` | edit set, own key | If present end incoming duplicate and give false. Else change membership, put key and give true. | none |
| `builtExclude` | edit set, read key | On miss give false. On hit change membership, detach and end stored key and give true. | none |
| `builtFound` | own entry | Read presence. Give boolean. | none |
| `builtJoin` | read parts, read separator | Read elements and separator in order. Give joined text. | none |
| `builtIsEmpty` | read text | Read length. Give emptiness. | none |
| `builtByteCount` | read text | Give count of UTF-8 bytes. | none |
| `builtCharacterCount` | read text | Give character count. | none |
| `builtCompare` | read left, read right | Read characters in order. Give comparison. | none |
| `builtContains` | read text, read part | Search. Give presence. | none |
| `builtStartsWith` | read text, read prefix | Compare prefix. Give boolean. | none |
| `builtEndsWith` | read text, read suffix | Compare suffix. Give boolean. | none |
| `builtSplit` | read text, read separator | Check separator. Give owned list of pieces in order. | failed on empty separator |
| `builtReplaceAll` | read text, read old, read new | Check pattern. Read matches left to right. Give replaced text. | failed on empty search text |
| `builtTrim` | read text | Give trimmed text. | none |
| `builtUpper` | read text | Give uppercase text. | none |
| `builtLower` | read text | Give lowercase text. | none |
| `builtToBytes` | read text | Give new list of UTF-8 bytes. | none |
| `builtStart` | read text | Give initial position tied to text. | none |
| `builtEnd` | read text | Give final position tied to text. | none |
| `builtFind` | read text, read part, read from? | Check supplied position. Give first matching position or null. | failed on foreign position with third input |
| `builtFindLast` | read text, read part | Search backwards. Give last matching position or null. | none |
| `builtSlice` | read text, read first, read last? | Check each position against the text value, then their order. Give the half-open interval, defaulting last to the end. | failed on foreign or reversed bounds |
| `builtOffset8` | read text, read position | Check equality of the text values. Give UTF-8 byte offset. | failed on foreign position |
| `builtAt8` | read text, own offset | Give position at a UTF-8 boundary including the end or null. | none |
| `builtOffset16` | read text, read position | Check equality of the text values. Give UTF-16 offset. | failed on foreign position |
| `builtAt16` | read text, own offset | Give position at a valid boundary or null. | none |
| `builtAfter` | read position, read text | Read at position and test prefix. Give following position or null. | none |
| `builtNext` | read position | Give next position or null. | none |
| `builtPrevious` | read position | Give preceding position or null. | none |
| `builtCharCode` | read character | Give its scalar number as uint32. | none |
| `builtCode8` | read character | Give its only UTF-8 unit as uint8. | conversion range above U+007F |
| `builtCode16` | read character | Give its only UTF-16 unit as uint16. | conversion range above U+FFFF |
| `builtCode` | read position | Give character number or null. | none |
| `builtParse` | read text | Parse in selected number type. Give number or null. | none |
| `builtFromCode` | own number | Give one-character text or null. | none |
| `builtFromBytes` | read bytes | Decode UTF-8. Give text or null. | none |
| `builtRegExp` | read pattern, read flags? | Check pattern and supplied flags. Give compiled expression. | failed on invalid pattern or flags |
| `builtTest` | read expression, read text | Search. Give presence. | none |
| `builtMatch` | read expression, read text, read from? | Check optional position. Search. Give first match or null. | failed on foreign position with third input |
| `builtMatches` | read expression, read text | Acquire owned expression and text for producer. Give sequence with those duties. | none |
| `builtSwap` | read text, read expression, read replacement | Replace first match. Give text. | none |
| `builtSwapAll` | read text, read expression, read replacement | Replace successive matches. Give text. | none |
| `builtRewrite` | read text, read expression, read function | Invoke once on first match if any, on this thread. Take callback result into output. Give text. Retain no callback. | failed on callback failure. End partial output, keep callback effects |
| `builtRewriteAll` | read text, read expression, read function | Invoke once per successive match on this thread. Take each answer into output. Give text. Retain no callback. | failed on first callback failure. End partial output, keep callback effects |
| `builtDivide` | read text, read expression | Split in match order. Give list of texts. | none |
| `builtMatchText` | read match | Give matched text. | none |
| `builtMatchStart` | read match | Give initial position. | none |
| `builtMatchEnd` | read match | Give final position. | none |
| `builtGroup` | read match, own index | Check group number. Give text or null if unmatched. | failed on unknown group |
| `builtGroupStart` | read match, own index | Check group number. Give initial position or null if unmatched. | failed on unknown group |
| `builtGroupEnd` | read match, own index | Check group number. Give final position or null if unmatched. | failed on unknown group |
| `builtNamed` | read match, read name | Check group name. Give text or null if unmatched. | failed on unknown group |
| `builtNamedStart` | read match, read name | Check group name. Give initial position or null if unmatched. | failed on unknown group |
| `builtNamedEnd` | read match, read name | Check group name. Give final position or null if unmatched. | failed on unknown group |
| `builtUnknown` | own value | Put value with its closed type in Unknown. Give the wrapper. | none |
| `builtAsText` | read unknown | Check tag. Give text or null. | none |
| `builtAsTruth` | read unknown | Check tag. Give boolean or null. | none |
| `builtAsNumber` | read unknown | Check tag. Give requested numeric projection or null. | none |
| `builtIsAbsent` | read unknown | Read absence tag. Give boolean. | none |
| `builtReplaceValue` | edit place, own value | Change whole referent. Take old value with all rights. Put new one. Give old without ending it. | none |

### Atomic call facts

`a.store(v, Release)` and `a.store(v)` have the same receiver
and value inputs but different synchronization requirements. A normal
load followed by a store cannot express `a.fetchAdd(1)`. Keep one
`Call`. Its `BuiltInTarget.operation` selects the row above. Its closed
receiver type supplies the payload type, width, signedness or pointer
identity. Keep `view` absent.
`BuiltInTarget.orders: AtomicOrders | null` is present exactly for
loads, stores and atomic updates. It has `success: MemoryOrder`
and `failure: MemoryOrder | null`, with failure present exactly for
compare-exchange. The five identities and legal pairs are in
[part 9](../09-concurrency.md#ordered-atomic-access). Store the resolved
orders, including defaults. A comparison mismatch returns normally.
Order constants occupy no runtime operands. Constructor initialization precedes publication
and has no order pair. No 128-bit payload reaches a writer.

Verify the row against the shared domain and order tables, input count,
modes, exact closed types and result. Reject an order on a collection
exchange, a missing mismatch order, a release load, an unregistered
pointer nominal or a pointer arithmetic update. Test the default pair,
distinct success and mismatch orders, and a throwing desired expression
with observable cleanup before entry. Each reached access is observable,
including an unused load or update result. No allocation, suspension,
loan, additional release or language failure arises from the operation
itself. Never fold an access during constant evaluation.

For `fetchAdd` return the old value observed by the one update.
Rust `fetch_add`, Mojo `fetch_add` and JavaScript `Atomics.add` do so
directly. For C# `Interlocked.Add`, subtract the saved increment from
the returned sum in unchecked arithmetic at the element width. Never
reread the cell. A widened carrier must preserve the specified width
on every operation, including comparison after wrap.

Rust uses typed atomics where supported, including AtomicPtr.
C# uses Interlocked or a synchronized cell and a full barrier where
needed. Mojo uses width-correct ordered primitives or a synchronized
cell. Use a common synchronization domain for wide fallback cells and
preserve ordering with native operations. JavaScript may use ordinary
local storage only under the single-thread proof. Refuse a reached
operation without an implementation at target selection with its source
site and missing guarantee. Raw pointers retain the import restriction
of part 30. Never infer orders from source text, argument count or a
target's available instructions.

### Results

Read with [scalar operations](#scalar-operations), [text, patterns and faults](#language-faults) and the steps above. Call names omit `built` unless ambiguous.

| Operation or call | Observable result |
| --- | --- |
| Compare, Find, map and set keys | Signed zeros compare equal. Order positions by boundary in equal texts. Identity compares the same object or payload. Keys use exact integer, truth or scalar sequence equality. |
| ArrayFill | Zero extent needs no default. Otherwise initialize each element independently to numeric zero (positive for floats), false, null for nullable types or a filled array recursively. |
| Part, PartToChange, Split, Exchange | Use source-relative half-open ranges. Split at i yields [0,i) then [i,count), including empty halves. Exchange checks i before j even when equal. |
| Reserve | Request capacity for the current length plus the additional count without changing length or order. Use checked size arithmetic. Grow once if short and capacity is controlled. Otherwise only evaluate inputs. |
| Shared, Atomic, Mutex, Weaken, Upgrade, Load, Store, AtomicExchange, CompareExchange, FetchAdd, Lock | Close upgrades atomically at the last strong release before ending the payload once. Apply the [atomic call facts](#atomic-call-facts) to each ordered operation. Unlock releases to the next acquisition. Other owners wait. Same-execution reentry including callbacks fails before waiting. No poisoning or rollback. |
| Background, entry | End the result once. Report task or result-end failure as uncaught on that thread, subject to its listener, even after main returns. Bypass the caller’s catch. Uncaught program failure exits with status 1 and a line `Error: <text>` on standard error. Library errors may retain the platform name. Location and trace may surround the line. In `function main(): void { failLater(); }`, a later unhandled failure of `failLater()`, or of `send()` in its place, is reported and exits 1. |
| Join, builtJoin | Concatenate in order. No parts give `""`. Only builtJoin inserts separators, exactly between neighbors. Spell `true`, `false` and unpadded decimal integers without leading plus. |
| Join of a float | Spell `0`, `-0`, `NaN`, `Infinity` and `-Infinity` literally. Otherwise use the fewest significant decimal digits rounding back in the original format, then nearest, then last digit even. Prefix minus for negatives. Use fixed notation for chosen magnitudes in [10⁻⁶,10²¹). Else use one leading digit and `e` with signed unpadded exponent. Use a point only before fractional digits. For `x = -0.0`, interpolating `${x}` and `n=${x}` gives `-0` and `n=-0`. Interpolating `1.0e-6`, `1e-7` and `float64(0.00000015)` gives `0.000001`, `1e-7` and `1.5e-7`. |
| Parse | Match the entire input. D means one or more ASCII digits. Integers take `[+-]?D` including leading zeros. Floats take `[+-]?D(\.D)?([eE][+-]?D)?`. Round once in the requested format, nearest with ties to even, preserving signed zero. Invalid syntax or overflow gives null. `int32.parse("+0010")` gives 10. `int32.parse(" 1")` and `int32.parse(" 1 ")` give null. |
| Unknown, AsText, AsTruth, AsNumber, IsAbsent | Project only the requested kind. Numbers must fit exactly across numeric types, without rounding or coercion. Only floats admit −0, infinities and NaN. Failure gives null. IsAbsent tests the inner absence tag (foreign null or undefined), distinct from an absent wrapper. `Unknown.from(int32(1)).asNumber<float64>()` gives 1 and `Unknown.from(3).asNumber<float64>()` gives 3. For float64 a of 3, 3.5, 1.5 or −0, `Unknown.from(a).asNumber<int32>()` gives 3, null, null or null respectively. |
| Text equality, builtCompare, Contains, StartsWith, EndsWith | Compare scalar sequences without normalization. Lexicographic comparison gives −1, 0 or 1, shorter equal prefix first. Empty text occurs at every boundary. |
| builtFind, FindLast, After, Next, Previous, Code | Search inclusively from the given position or start. Last empty match is at end. After skips the matching prefix. Step one scalar forward or back. Code reads the following scalar. Give null when unavailable. |
| ByteCount, CharacterCount, Offset16, At16, FromCode, ToBytes, FromBytes | Count UTF-8 bytes, scalars and preceding UTF-16 units respectively. At16 accepts only scalar boundaries including both ends. FromCode accepts 0–0x10FFFF excluding surrogates. Use strict UTF-8 without BOM processing. Invalid offsets, scalars or bytes give null. |
| builtSplit, ReplaceAll on text | Use leftmost nonoverlapping matches. Keep all pieces including empty ends and gaps. Insert replacements literally without rescanning. No hit gives one unchanged piece or unchanged text. |
| RegExp, Test, Match, Matches | Omitted flags mean none. Search afresh from zero or the given boundary with earlier context visible. Take the first match. Matches searches on request. Continue at the exclusive end, advancing one scalar after an empty match or stopping if already at end. |
| Match and group accessors | Retain the input and half-open ranges, including captures outside the match. Group 0 is the whole match. Nonparticipation gives null for all three queries. An empty capture gives `""` and equal positions. |
| Swap, SwapAll, Rewrite, RewriteAll | Use Match or Matches. Copy untouched spans and tail. Insert literal text or callback answer once per hit. `$` has no special meaning. After an empty hit advance only the search, keeping the skipped scalar for output. `"a".replace(/(a)/,"$1")` gives `"$1"`. Both `"a".replace(/a/,"$&")` and `"a".replaceAll(/a/,"$&")` give `"$&"`. Replacing all `/(?:)/` in `😀` with `-` gives `-😀-`. |
| Divide | Omit captures. Empty input gives `[]` if matched and `[""]` otherwise. Else start piece and search at zero. Seek only starts before end. For an empty match at piece start advance search one scalar. Otherwise emit up to the match and set both starts to its end. Append the tail, including an empty tail. `"a,b".split(/(,)/)` gives `["a","b"]`. `"aba".split(/(b)/)` gives `["a","a"]`. Splitting `😀` on `/(?:)/` gives `["😀"]`. |

### Capacity and cost

**List construction and capacity.** Build the leading elements once. Append each subsequent spread or individual element when its prepared input is available. The extra argument of an append counts the remaining individual elements. Where capacity is controlled, a fresh allocation for a literal beginning with its only spread has exactly the final size. This rule applies to new storage for that literal. A permitted reuse of an existing allocation can retain spare capacity or grow geometrically. The original prefix, the order of evaluating the remaining inputs and every failure duty must be preserved.

**Repeated growth.** Require linear work in initial size plus appended units exactly for a chain of successful replacements with [canGive](#prefix-links) true. Count bytes or native text units and list elements, excluding operand evaluation and separately requested copies. Keep native text or the existing text and list types. At Replace use native concatenation with this bound or grow unique storage geometrically. If shared, copy once into private storage and keep that storage unique until shared again. Preserve existing views. With false use ordinary Copy and Join or ordinary list construction at native cost. No second storage representation, linked chunks or deferred builder.

## 4. Order

A block runs its operations in order. Use the child, sibling and departure rules of [section 5](#5-control-releases-and-failure).

A delayed operand whose value can change is first saved in a temporary at its original evaluation point.

A full expression that owns temporaries has a `Scope` of its own.

## 5. Control, releases and failure

### Edges and releases

    EdgeWay = completed | failed | closed | left | yes | no | ended
    Edge = (operation: OperationId, way: EdgeWay)
    Release = (place: PlaceId, type: TypeId, when: Always or ByFlag(FlagId) or IfReady, plain: boolean)

Use completed for ordinary completion, failed for a direct failure, closed for disposal of a suspended operation, left for Leave, yes or no for Choose and ended for exhausted Advance. The completed edge of the last operation ends the block. Empty covers a block with no operation. A failed call has no result. Use the complete Start to distinguish contexts with different pending reasons.

| `when` | Meaning |
| --- | --- |
| `Always` | the owner is there |
| `ByFlag(flag)` | a `Flag` decides. See below. |
| `IfReady` | Only for the item end on Yield.closed. Test the current occupancy of Frame.ready directly. |

`plain` is true if the release does nothing except to give the storage back. A target with a garbage collector skips it. A value of an implicitly copyable type has no release at all: it owns nothing, and its storage is that of the slot.

`Flag { scope: ScopeId, start: boolean, changes: Run<FlagChange> }` remembers which parts are present. Set it to start on each scope entry, including reentry. Only an owned input starts present. The changes below use a start for an operation and an action for consumption within cleanup. Test the old values together, then update the flags. A consumed part is absent before its release can fail.

When acquisition order differs by path, Select below tests the flag that distinguishes those paths.

### The complete way out

The edge says which operation stopped. The same edge can run while different returns wait. A start also says which step stopped and what is waiting. A route is the remaining work and its destination for that start. These are immutable rows of one verified body. An id names a row of its own kind in that body. `Run<T>` is an ordered, possibly empty sequence. A question mark permits the absence stated below. The types describe the answers, without requiring one object per answer. In this section Start names a control row. The Start operation of section 3 is the initial wait of a generator.

    Site = EnterBody
         | Edge
         | Empty(block: BlockId)
         | Replace(write: OperationId)
         | Shorten(call: OperationId)
         | Suspend(operation: OperationId)
         | FailedEnd(action: ActionId)
    Start { site: Site, waiting: WaitingId?, closing: ClosingId? }
    Closing { point: OperationId, outer: ClosingId? }
    Waiting { protect: OperationId, reason: Reason, resume: RouteId,
              parent: WaitingId?, closing: ClosingId? }
    Context { waiting: WaitingId?, closing: ClosingId? }
    Reason = Normal | Returning(Result) | Raising(SlotId)
           | Breaking(LoopId) | Continuing(LoopId)
           | ClosingBody(error: SlotId?)
    Result = Void | Value(slot: SlotId, type: TypeId, mode: PassingMode)
    Answer = Impossible(proof: ProofId) | Possible(route: RouteId)
    Route { reason: Reason, first: ActionId?, to: Destination }
    Destination = First(block: BlockId) | Next(operation: OperationId)
                | Completed(operation: OperationId)
                | LoopBody(LoopId) | LoopStep(LoopId) | AfterLoop(LoopId)
                | Handler(protect: OperationId, error: SlotId)
                | Finalizer(waiting: WaitingId)
                | Paused(point: OperationId, frame: FrameId)
                | ResumeWaiting(waiting: WaitingId)
                | Caller(result: Result) | CallerError(error: SlotId)
                | Closer(error: SlotId?) | Stop
    Action { scope: ScopeId, work: Work, then: ActionId?,
             failure: Answer, changes: Run<FlagChange> }
    Work = RunEnd(step: Id<Release>) | Select(flag: FlagId, yes: ActionId?, no: ActionId?)
         | Install(write: OperationId, value: Taken, place: PlaceId)
         | EndRemaining(parts: RemainingPartsId) | Lose(result: Result)
    RemainingParts { source: SlotId, live: Whole | Range(bounds: OperationId),
            order: ReverseDeclaration | DescendingIndex }
    ScopeExit { scope: ScopeId, start: StartId, first: ActionId?, after: ActionId? }
    Replacement = FirstStore | Occupied(parts: RemainingPartsId)
                | Conditional(flag: FlagId, yes: ReplacementId, no: ReplacementId)
    FlagChange { at: StartId | ActionId, unless: FlagId?, flag: FlagId, value: boolean }
    Proof = Unreachable | ExcludedArm | ResolvedEffect | ProvedCheck | NoSuchOutcome

**One row per local transfer.** Waiting and Closing describe one activation each. The parent of a waiting row and the outer link of a closing row are parameters bound to the caller's matching links on entry. They are nullable only where the caller has no such frame. A reference to an inherited link in a saved route means that parameter. A static id names the local row, never a whole stack. Bind the payload storage of the current activation in the same way. The code for a nested finalizer can thus be shared by any number of outer pending returns.

Enumerate the starts of each local site and phase for the possible current descriptors. Where inspecting an inherited reason is necessary, return to its matching entry and use that caller's row. Do not enumerate parents of parents in advance. At a pause retain the actual bindings. Pop only by a specified resume or displacement. An inner handler that completes normally does not pop its enclosing finalizer.

| Start | State supplied | Required answer |
| --- | --- | --- |
| EnterBody | Inputs present, no pending transfer | First(root block), even for an empty body |
| Edge | The state after section 3 for that way. `left` carries its Leave reason. `failed` binds the current error. `closed` starts closing at the point before disposal of any work still held there. `yes`, `no` and `ended` name block entries. | Next operation, block, loop destination or the first outward transfer. A composite operation that falls through has a completed edge. |
| Empty | Entry to a block with no operations, with its own scope initialized if it has one | The route for ordinary completion of this block. No such site exists for a nonempty block. |
| Replace | At every Write, after computing its place and holding the incoming value | Read replaced for this start. Detach any occupied old parts. End them and Install exactly once even on failed disposal. On success enter Completed(write). |
| Shorten | The built-in call has detached the parts it must end. For a hit of builtPut these are the old value alone. | Finish the detached range on both paths. For builtPut use the installation step of EndRemaining. On success enter Completed(call). |
| Suspend | The operation actually waits. The frame owns the recorded live places and outstanding request. | Paused with the frame for this start. Select one delivery or close from that frame. |
| FailedEnd | Immediately after the failing action consumed its owner, with its error in the error slot | Use the action's failure answer. It includes the unrun suffix, any required installation and any lost result. Do not repeat completed work. |

A block has one source of ordinary completion. For a nonempty block it is the completed edge of its last operation. For an empty block it is Empty for that block. This route includes the work of leaving the block. If it finishes a finalizer normally its destination is ResumeWaiting for the current row. If the finalizer leaves by another way, that operation or failed end has its own start with the current waiting row. Its route accounts for the displaced reason. There is no additional scope or finalizer start.

A `BlockId` names one occurrence of a block. Number the occurrences in written preorder. The root block of the body is 0. Follow the operations of a block in order, and the blocks of an operation in the order of its fields, each before the blocks inside it. An empty block has a number of its own. In `if (c) {} else {}` both arms have the same empty range of operations and different numbers. Two occurrences never share a row of the block table.

Completed enters the completed edge of the named enclosing operation after its inner work has succeeded. It does not run the operation again. For example the end of either arm of a Choose leads to Completed(choose). The choose’s completed edge alone gives the following operation or the end of the surrounding block. If a Protect finishes normally through a finalizer, its saved normal route leads to Completed(protect) after popping the waiting row. A saved return instead follows its own delivery route.

**Derive the destination.** The ordered block tree and operation kinds are the only source of successors. The following rules describe how to check a proposed answer against that tree. An operation that enters its child directly uses the child written in that operation. No extra start precedes that child.

1. EnterBody enters First of the root. First enters the first direct operation or Empty if the block is empty. Scope and Protect enter their body, Loop enters its body phase, Choose uses First of its indicated arm and Advance on exhaustion uses First of its end block. That block ends in Leave. An ordinary completed operation has Next of the immediate sibling if one exists.
2. At block end use its parent. Ordinary completion of a scope body or selected arm gives Completed of that enclosing operation. Fallthrough or a matching continue from the body of a loop goes to LoopStep, from its step to LoopBody. The matching break goes to AfterLoop, which enters Completed of that loop. Unmatched reasons pass through. A jump may name only an active enclosing loop. An end of a protected body or handler first enters its own finalizer when present, with Completed of the Protect as saved ordinary continuation. End of the finalizer uses ResumeWaiting. Without that finalizer go directly to Completed of the Protect.
3. For an abrupt reason, including a new failure, visit the active enclosing phases from inside out. Append the work of each scope actually left. At a protected body intercept an error at its own eligible Handler before its finalizer. Skip that handler from its handler or finalizer, and skip handlers enclosing the suspension being closed. Run each crossed finalizer once with its exact saved outward suffix. Never re-enter the current finalizer on replacement. Apply loss at the prescribed boundary. A handled inner error leaves the outer reason in place. Resolve a replacement at the failing action with its unperformed work still attached.
4. An outward return delivers to Caller, an escaping error to CallerError and a terminating close to Closer with its optional error. Fallthrough of a void function delivers Void. Use Stop only for ordinary completion of a root with no caller or closer and no outstanding work, such as a top-level execution with no result. A pause belongs to its own suspension site. Other special sites have exactly the completions in the table above.

`replaced(start)` exists exactly for a possible Replace start. An impossible start has no replacement and the validator rejects one there. It describes occupancy before the old value is detached. FirstStore means every reaching path has a vacant place. Occupied means a value is there, or may be there when it needs no language end. Conditional tests the existing presence flag when paths disagree and an end needs guarding (part 3, section 8). Never add a flag for a target storage lifetime. The route carries the matching guarded work. FirstStore has only Install. Install is the sole store in every arm and owns the changes that establish new presence. The completed edge starts after it. On a failed old end the failure suffix still installs before delivering the error, without also entering the successful edge. A failure evaluating the incoming expression never reaches Replace.

At a wait there is one Suspend start in each context. The frame maps each delivery to an existing edge start of this operation, with its original waiting and closing context. There is no second start for resumption. Start and Yield take Request to completed. Await takes Value to completed and Error to failed. Advance with Produce and waits takes Value to completed, Error to failed and Exhausted to ended. The frame maps disposal to closed. An immediate result uses the same edge directly without suspension. Only the selected edge applies the changes for that outcome. Suspended state changes belong to Suspend. Any other Advance has no Suspend or closed start. Select one outcome per request and consume the request once. Closing owns outstanding work and unread answers until they are transferred or ended.

A producer serves one request at a time, with no preparation of the next item. Advance consumes the sole producer while pending. No second request is possible in the program. On immediate close a still-open requester receives Exhausted, even if the closer receives an error. An already transferred item belongs to its recipient. Closing an ended producer has no effect.

The owning thread orders close and resumption. Delivery to a suspended frame gives it the answer until resumption takes it. If close acts first, even after arrival but before that take, close owns the unread answer and no delivery edge runs. The thread selects one event even when both are ready. A resumed activation is no longer paused there. On close before arrival, dispose of later work as for Await. A stored failure stays available to its eventual await. Observing it to prevent a host rejection report does not consume it.

Frame.outstanding uses the operand slot id to name the wait’s sole holding of the task or producer. The body slot stays vacant. A RunEnd there reads the holding, never the empty body slot. Resumption or disposal clears it. Frame.ready names the item home at Yield, occupied only until handoff or disposal. For a constant the frame supplies a temporary item home. Use the closed type of the item at this use, including the chosen numeric type for a literal. No open constant is published. The frame keeps the identity even when the item has been claimed. Neither slot is also live in Frame.live.

If a wait owns outstanding work, its first action on closed is RunEnd of that work, including an unread answer. At Yield with an item duty the first action is RunEnd with IfReady. Claim and disposal each test and clear the same occupancy before transferring or ending the item. Only one succeeds. No second flag or FlagChange records handoff. If RunEnd fails, use FailedEnd of that action with the closing context active, then finish the remaining cleanup. Never take the operation’s failed edge for this error.

`arrival(route)` gives the exact Context after successful work and transfer at that destination. It supplies the ids used to select the next start. In a Finalizer it names the row pushed and its close. At ResumeWaiting it names the restored parent and close for entering the saved route. For a local Handler it preserves the outer waiting row. At a jump it retains the rows still active at the target. The writer never counts enclosing blocks to infer this. In `try { yield 1; } finally { while (true) { try { work(); } finally { break; } } fail(); }` the inner break keeps the outer close. In `while (true) { try { yield 1; } finally { break; } } fail();` arrival after the loop ends that close. Before arrival a failed end uses its own start with the still active context. Caller, CallerError, Closer and Stop have null waiting and closing on arrival.

Null waiting means no active finalizer. Null closing means ordinary execution. A closing record names the suspended point whose enclosing handlers are skipped. Null error in ClosingBody or Closer means a clean close. The error slots above include the body and cleanup error slots. A close with an error keeps both the error and closing state.

Impossible names the checked reason and has no executable route. A route with null first performs no work and still transfers control. A nonreturning call has no successful continuation. Stop terminates a root with no recipient or undelivered duty.

| Work | Success | Failure |
| --- | --- | --- |
| RunEnd | Test its guard. If present clear that duty before ending. | Only a performed end can fail. Replace the outstanding error and keep closing. |
| Select | Read flag once. Run the selected arm up to its null end and then the common suffix. | A failure route in an arm includes the necessary common suffix. It does not return to the choice. |
| Install | Put the held value into place. The input identifies the saved value. Do not take it a second time. | Impossible. This is the store after preparation. |
| EndRemaining | Iterate the indicated live parts in order, advancing the cursor before each end. Range uses the detached interval saved by the named call. For builtPut this is one old value on a hit. Complete its installation once at the end of that interval on either path, before leaving EndRemaining. A miss has no detached value. A list pattern partitions its source at UnpackList as specified in section 3. | Continue at the saved cursor. Collect the last error before leaving the range. Never enumerate a runtime-sized range in the checked body. |
| Lose | End the named owned result or relinquish the result loan. Void has no work. Consume only if still waiting. | Continue with the new error. The lost result is already absent. |

**Different field orders.** Use the arrival rank from Begin. Filling a vacant field again assigns a new rank. For example, with d still absent, storing a, b, a ends b before the new a on failure. Storing b, a instead ends a before b. If the replacement end fails, install the new a before unwinding. A partial construction can retain one presence flag per field and a newer-than comparison for each relevant pair. Set comparisons only on a new arrival. Keep prior comparisons available through detachment and the required Install, even on the failure route. Ignore comparisons for missing fields when selecting an end. If order is fixed, use the direct run. For variable order one valid Select graph for m fields uses m rounds. In each round test each candidate for presence and absence of any newer present field. Skip a losing candidate. Consume the winner before running its end and go to the next round. No candidate means no remaining work. At most m rounds of m candidates with m comparisons are needed. Both success and a new error continue from the next round with the corresponding reason. Share the remainder by phase and pending reason, without specializing it to the flags. This construction enumerates neither permutations nor subsets of owners.

For two fields with variable order, select between the two complete orders with a single comparison. Guard an end only if its field can be absent. If both fields are certainly present and neither has needed a presence test, there is just one flag.

When replay validates a sequence of selection rounds, check the candidate and competitor tests against their fields, the single winner and the clearing of its presence flag. Each winner returns to the next round. Its failure, if possible, must take the remaining rounds with the new reason. Verify a round for each participating field, including rounds that can find no remaining work. The sequence then accounts for all those fields. Joining the possible winners separately after each round would lose the fact that exactly one of the remaining fields ended. Do not enumerate orders or subsets.

A partial constructor publishes individual field ends in reverse arrival order, using Select where it depends on the path. Whole follows the supplied cleanup and uses ReverseDeclaration for completed fields or when no ordering is needed. Range uses DescendingIndex for detached indexed storage. Do not reverse an already ordered cleanup.

Follow then on success or a skipped guard. Null then goes to the route destination or returns from a selected arm. The failure field agrees with the answer at FailedEnd in that context. Share an action only if its own successors, guards, changes and effects agree. Null then returns to the invoking route, whose destination can differ. A FailedEnd is selected by action, waiting and closing. A failure suppresses the previous reason only after its displaced payload has been accounted for. No cycles in a run of ends. Loops and repeated suspensions return through destinations. Initialize flags on scope entry. For changes at one start test every unless against the old flags before assigning any. A flag that an unless tests has at the same cut only a change without an unless. So the changes with an unless followed by the others give the same result one after the other. Apply action changes when the action consumes its part, before an end can fail. ScopeExit spans first up to but excluding after on a route. Actions of the operation itself come before the first interval. These include disposal of outstanding work on close and the remaining work of a write through Install after an old end fails. List one interval per scope crossed by a start. If a failed end leaves more work in that scope, include it in the same interval as any lost result there. Equal bounds mean the scope has no work. The interval selects no destination.

First and Next enter the named block or operation. LoopBody, LoopStep and AfterLoop belong to the referenced enclosing loop. Handler initializes its scope, then consumes Raising and fills the named error slot once. Finalizer pushes the named waiting row. Moving the current error into its pending slot belongs to that transfer. It adds no Use to an operation or action. An inner handler consumes only its local error. ResumeWaiting pops that row and follows its saved route once with the saved reason. On replacement consume the displaced value at the loss boundary below and pop only the displaced rows. Keep the outer closing state through intervening cleanup. Clear the affected close only at the arrival specified below. Paused retains the frame. Caller transfers exactly the declared result and the loans it still needs. CallerError and Closer hand the final error to the corresponding recipient. Check destination slot types, access, remaining owners and active context on every arrival.

    if (c) break; else continue;

Inside a for loop these are different Leave starts. Both can have null first. One goes to AfterLoop and the other to LoopStep of that loop. For `try { x = fresh(); } catch { use(x); }` failure of fresh sees the prior value. FailedEnd at Replace runs Install before Handler. For `try { return item; } finally { work(); }` the result is in Returning while work runs. If work escapes with an error, Lose consumes the result on the way to the error recipient. An error handled within work does not lose it.

**Sharing work.** Follow first and then on the checked actions, including both arms of Select and the precise failure answer of each action. A list below means a run of those actions. Share a suffix only if its complete behavior agrees.

In a function that acquires `n` owners and can leave after each one, the list of each exit is one release in front of the list of the exit before it. So there are `n` rows and not `n * n / 2`:

    const a = open(1);      // an error releases nothing
    const b = open(2);      // a
    const c = open(3);      // b, then the list of the line above

Build the list from its end. Within one body, publish one ActionId for the same release step in the same scope with the same successor, even on different departures. Use the checked step (place, type, guard and plain status), flag changes, waiting and closing context, and operand evidence. If the step can fail, also require the same failure transfer, remaining actions and scope intervals at that cut. A different loan trace or failure transfer is a different fact. Compare these identities before allocating the action or its FailedEnd. Keep the start, interval and destination of each departure. A point supplies the facts above. Its position alone does not distinguish releases. Writers use the published ids.

An edge that goes out of several scopes has one exit for each, inside out. A finalizer between two of them runs between their releases. `closed` does not enter a handler. So the `closed` edge of an operation can leave scopes that its `failed` edge does not leave. A target with `finally` and a target with jumps read the same table.

**Any length.** A chain of any length can be released: the release of a type that can contain itself uses no native stack that grows with the depth. Order, exactly once and errors are those of nested releases. Closing a task or a sequence is a call, so a chain of tasks in which each one waits for the next is as long as the stack allows.

**Containers.** End an array or list from the last live position to the first. End live map entries in reverse insertion order, skipping holes. Reinsertion after removal is a new arrival. Detach one entry, advance the outer cursor, finish its value including all recursive descendants, then end the retained key claim. The pending key is work on both the success and failure paths of the value. Finish the key before selecting another entry. The latest error survives. For a set the entry is the key alone. The same order applies to ordinary cleanup, clear and replacement of the whole collection. A removed value transferred to a caller has no end here. A stepped implementation stores the pending key and continuation with its parent work. It cannot end a key while returning its value for later disposal. The evaluator alone may drop all keys together when clearing or ending a map because no permitted key has a hook and its end is unobservable, but it must finish the values in the same order even after an error.

**Expression statements.** An owned task from a stand-alone call is a background transfer. `Background` takes one task slot. No release of that task remains in the expression scope. Ordinary temporary cleanup still applies if evaluation fails before transfer. In the examples below `const t = start();` binds a task and leaves the duty with its scope.

**Closing.** Every target accounts for the same possible exits and failures. The immediate and deferred cases are listed under [Where targets may differ](#where-targets-may-differ).

**Releases that fail.** A cleanup method cannot let a written failure escape. Closing a task or a sequence can still end with an error, from a written finalizer or from a task that the platform supplies, and so can a cleanup method that closes one. The error goes the way of any other failure: the rest of the same list is released, then the scopes around it, and a handler of the source catches it.

    try { const task = start(); } catch (error) { … }   // catches an error of closing `task`

Every potentially failing cleanup has a failure continuation at its own cut, even when already unwinding. A shared suffix can implement several cuts if their postconditions, transfers and destinations agree. Preserve the committed state below.

| Releases | State at the edge |
| --- | --- |
| at the end of a scope, on its `completed` edge | the failed end has consumed its owner. Run the remaining actions of the selected failure route before entering the next scope. |
| of a `Leave` | only the work already done is past. Follow the failure route up to its handler, finalizer or escape. A handler keeps its surviving locals. For a waiting result see [loss of a result](#a-result-that-nobody-gets). |
| of the previous value of a `Write` | the new value is stored. The scope of the operation and those around it have an exit. |
| of the elements that a built-in operation such as `clear` takes out | the operation is complete. Complete the remaining ends before delivering the last error. |

Distinguish old-value disposal from subsequent scope cleanup at the same operation. On failure of old disposal the incoming value has been installed before dispatch. The stored value is still present on that path. Share remaining cleanup only after comparing destination, pending payload and closing context as well as actions.

### A result that nobody gets

For an ordinary result, if an end on the way out prevents delivery, the selected route disposes of the result where the error stops. An error handled inside a running finalizer that still resumes the return does not prevent delivery.

A constructor owns its receiver until successful delivery. Do not Lose that receiver on the way to a handler or finalizer inside the constructor. A caught failure can still use it. Only an error escaping construction ends it, in reverse arrival order while partial or by the whole cleanup once complete.

| Where the error goes | Scope of the Lose action for that result | When it runs |
| --- | --- | --- |
| out of the body | the root scope | after the list of the `left` edge |
| to a handler of the body, or it waits for a finalizer | the scope of the body of this region. If the return is written in its handler, the scope of the handler. | after the lists of all scopes that the return leaves inside of the region, and before the handler or the finalizer begins |

    function f(): Item {
        try {
            const t = start();
            return new Item(1);      // closing `t` fails: Item 1 is released now
        } catch {
            const m = new Item(2);   // and not after this one
            return new Item(3);
        }
    }

A return can have both exits, and more than one of the second kind, because another release can fail behind each region. On each path only the first of them releases it.

A `return` in a finalizer can have both for another reason. The finalizer runs after an error of an `await`, and also when the body is closed there. An error of a release goes to the handler around in the first case, and passes it in the second one:

    try {
        try { await step(); }
        finally { const t = start(); return new Item(1); }    // closing `t` fails
    } catch { … }                                             // Item 1 is released before this

What a target does with it, for every target the same:

1. Read Lose from the failure route of the exact action. On normal delivery there is no such action for this result. Do not append it to the ordinary return.
2. Test the supplied guard and clear the duty before ending the value. An earlier region might already have consumed it. A failure here replaces the earlier error.
3. A handler can store its own result. Before each fallible end select the route for this arrival, including the pending transfer and closing state. Never inherit a selector from a previous arrival.
4. A native catch around cleanup can run the indicated Lose before delivering the error. A source handler also receives errors without a pending result and cannot do this unconditionally.
5. With explicit errors, follow the supplied failure actions and destination. Keep the last escaping error.
6. A target whose own language ends values at the end of a scope or after the last use must not do that with the result slot. The slot lives in the root scope, and only the exits of the core say when its value ends.

A result requiring explicit finish cannot take a route that would dispose of it.

### Which releases can fail

A cleanup can fail through a task, sequence, function, interface payload or failing hook, including one reached through a part. Follow the checked end effect for the actual duty. The direct failure of the operation and failure of its cleanup are separate answers.

**A known function.** A FunctionEnd answer narrows the release effect of a particular owned function value. The evidence remains applicable when that value becomes an owned capture of a known closure. It establishes nothing about a later occupant of the same input or field.

**Closing.** Closing never resumes the suspended operation. Unless displaced by a finalizer, the `closed` path exits all scopes without entering a handler around the suspension. This stays so if something on the way fails:

- An error of a release, or an error that a finalizer lets out, takes the place of the one before. It passes the handlers around the suspension as well. The remaining finalizers and releases run, and the last error arrives at whoever closed the body.
- A `try` with a handler that is inside a running finalizer works as always, because the suspension is not in it.
- A finalizer around a suspension can therefore let an error out while the body is closed. Its operations that can fail have exits for all scopes around it, also for those outside of a handler that catches the error at other times.
- A `break` or `continue` ends the close only if the destination is outside the finalizer that is running because of the close. The change takes effect on arrival after the loop or at its step. A release that fails on the way still belongs to the close. Handlers work normally after arrival.
- The `failed` and the `closed` edge of one operation have the same remaining list in every scope that both leave after ending outstanding work, because in both cases the operation has taken its inputs and given no result.

        try { const child = start(); await other(); } catch (error) { note(1); }
        await last();      // not reached while closing, also if closing `child` fails

In this example the `break` exits the inner finalizer and its loop. Execution remains in the outer finalizer that is unwinding the suspension. Its error bypasses the handler, so the second wait cannot run during close.

```ts
try {
    try { await step(); }
    finally {
        while (condition) {
            try { work(); } finally { break; }
        }
        throw new Error("outer");
    }
} catch (error) { note(1); }
await last();
```

**Finalizers.** Each activation saves its transfer, destination, payload, closing extent and parent. Local handling preserves the pending transfer. Normal completion resumes it. On displacement consume the lost payload once at the loss boundary. Preserve enclosing close until an allowed transfer actually reaches its outside destination.

A target can use an unusual value of the place itself as the flag, if it has one.

## 6. Verified bodies

`Body.result` specifies a possible result type and mode. `Leave` identifies the actual slot of a pending return. The Result of section 5 describes the transfer.

Every `Verified` body in a published program satisfies the [publication checks](#well-formedness).

An answer marked **may** includes every possible case. An answer marked **must** is a guarantee on every applicable path. **Exact** describes the published rows or the result of a specified test on them. A may answer of false excludes the event. A must answer of false grants no permission. Every query requires a checked body and an id of the indicated kind in that body. A missing answer, wrong kind, wrong body or unresolved required type prevents publication. Null or an empty run has only the meaning given here. It never stands for an omitted check.

    Effect = NeverFails | ReleaseFailureOnly | WrittenFailurePossible
    Access = PassingMode
    Support { at: PlaceId, backing: PlaceId, access: Access, grant: OperationId?, parent: SupportId?,
              through: Run<Step>, needsParent: boolean }
    LivePlace { place: PlaceId, owner: boolean, parts: RemainingPartsId?,
                supports: Run<SupportId>, indices: Run<SlotId>,
                last: Run<StartId>, stableAddress: boolean }
    FrameSignal = Value | Error | Request | Exhausted
    FrameDelivery { kind: FrameSignal, start: StartId }
    Frame { point: OperationId, live: Run<LivePlace>, waiting: WaitingId?,
            outstanding: SlotId?, ready: SlotId?, deliveries: Run<FrameDelivery>, close: StartId }
    Conversion { from: TypeId, to: TypeId, possible: Run<TypeId>,
                 payload: TypeId?, absent: boolean, access: Access }
    Use { site: OperationId | ActionId, order: uint32,
          action: Read | Change | Take | Put | Lend | End,
          subject: PlaceId | SlotId | Constant, recipient: PlaceId | SlotId | Callee | Thread | None,
          access: Access, support: Run<SupportId>, until: Run<StartId> }

| Query and result | Kind | Meaning of the result, including absence |
| --- | --- | --- |
| `row(id: Id<T>): T` | exact | Read the indicated checked row of this body. This includes the Start, Waiting, Route, Action, Closing, Proof and referenced fact rows. For example `answer(s)` gives a route id on success and `row` of that id gives the first action and destination. A row of another body or kind is an error. |
| `starts(operation): Run<StartId>`, `boundaries(scope): Run<StartId>` | exact | For starts take every site of section 5 naming the operation. For boundaries take EnterBody for the root, Empty for each empty block whose innermost scope is this scope and FailedEnd for actions of this scope. Include each waiting and closing context and each checked exclusion. Empty only for no applicable site. |
| `answer(start): Answer` | exact | Possible with its route or Impossible with its proof. A possible route covers every execution of this start. |
| `arrival(route: RouteId): Context` | exact | Context after reaching the destination as defined in section 5. For a failed action use its own route. |
| `exits(start): Run<ScopeExit>` | exact | Crossed scope intervals in execution order. At ResumeWaiting continue under the same start through the saved route, including consecutive resumes, until the next start or terminal destination. A FailedEnd owns its own remaining suffix. Empty stays in the current scope. |
| `continuations(protect): Run<WaitingId>` | may | All arrivals at its finalizer. Empty for none. Each arrival has an exact parent and route. |
| `replaced(start: StartId): Replacement` | exact | For a possible Replace start only. First store, occupied previous parts or a guarded choice. An occupied value may need no language end. |
| `end(slot): FunctionEnd?`, `end(place): FunctionEnd?` | must | A proved supplier with nonthrowing release or null without that proof. Null uses the full type effect. |
| `flags(): Run<Flag>` | exact | Required presence bits and their changes. Empty if no condition is needed. |
| `fails(operation): boolean` | may | A direct error at this operation, including a called function. Excludes later cleanup. |
| Private dependencies of escaping failures | may | Project the settled predecessors of [part 8](../08-failure.md#failure-in-a-closed-selection) for [the selection](../24-native-targets.md#failure-of-selected-calls). Keep only local point numbers, call sites and matching arrival conditions needed by the exits. Absence leaves the checked answer in force. |
| `effect(): Effect`, `fails: boolean` | may | The settled escaping effect and its test against NeverFails. Include a handler reached only by cleanup. A task or sequence keeps its own execution errors. |
| `reached(operation): boolean` | may | An entry to the operation, including during cleanup. |
| `completes(operation): boolean` | may | An ordinary way to what follows. A nonreturning call can be reached and not complete. |
| `nextReached(start: uint32): OperationId?` | exact | First reached row at or after start. Null at the end. |
| `live(operation): Run<LivePlace>` | may | Union of places needed for resumption or disposal. Empty means none. A live loan supplies every possible supporting place. Retain the evaluated indices. |
| `frame(start): Frame` | exact | For a possible Suspend start, the row named by its Paused destination. Give the saved live places, waiting transfer, outstanding work, unread delivery, one edge start per delivery kind of section 5 and the exact closed start. Null for any absent optional component. No frame on an ordinary start. |
| `uses(site): Run<Use>` | exact | Ordered accesses of the named operation or action, including hidden accesses and each applicable origin. End belongs to the performing action, once even on a shared suffix. No duplicate use on the preceding operation. Empty means no access. |
| A `Widen` between two contracts on one callable or interface | exact | Publish the source as its single possible payload. Keep the original owner, call and end including failure after a successful call. The destination controls the permitted uses. Apply at arguments, fields, elements, local stores, joins and returns. |
| `conversion(widen): Conversion` | exact | Closed source and target, possible alternatives and required access. Absent says null is possible. Payload names the sole surviving non-null alternative, otherwise null. |
| `request(loop): OperationId?` | exact | First Advance of the round, or null on an ordinary loop. Read the fixed child path given in the traversal checks. |
| `prefix(write): Run<Prefix>` | exact links, must permission | The construction and prefix reads reaching this Write, as defined below. Empty if none. |

A returning Leave with a value has one Take of the prepared result slot, in the slot's mode, with recipient None. This is the handoff to the pending return. Keep the slot occupied for delivery or for a separate Lose on a displaced return. A void return has no use.

**Producer of a right.** Publish `Support.grant` from that very link of the verified chain. Null denotes a supplied right. Otherwise it identifies the reached Borrow, Pin or result-producing Call of this body that supplied this link. Check the id and operation kind on publication. A call keeps its own identity even when the ultimate backing is one of its inputs. Preserve all the chains of a use, including those of an operand being returned and the supports of a live place. Neither a selected caller nor a return origin alone identifies a position chosen within the callee. Follow [the actual projection](../24-native-targets.md#7-what-lives-across-a-suspension).

An operation or action that names a place has first one Read for each index or key operand of its steps, in the order of the steps, and then the use of the place itself. In `xs[next()] = part()` the Write has Read of the saved index, Take of the part and Put of `xs[i]`. The root of the place is part of that last subject and has no use of its own. The support says which loan the path goes through. A target reads the root and the steps from the place row to write the path, and never to find an access.

The ids in a support chain describe the place used, the actual backing and any parent right that must remain available. Null parent is an independent root. For a reborrow, parent identifies the supplying support and through gives the projection steps from it. Set needsParent when the child depends on the parent right, independently of whether the wrapper survives. A borrowed map entry keeps its map and exact position through the last dependent use, including a finalizer. Keep alternatives separate while checking simultaneous use. An empty last or until on an applicable use means the entire current operation. A live place with no parts row is a loan or a complete value. A true stableAddress requires the writer to keep the address valid. A false value still requires a valid way to reach the same backing, for example by reprojecting with the saved index. A native writer that takes an address on its own must protect that address as well.

Nonempty last and until give inclusive limits for the place or right on each path. A named start includes the necessary uses in its actions and saved continuation up to the last such use. The legal right may have to outlast a read. A failing end moves remaining duties to its own start.

### Evidence for a branch

During validation derive the restrictions on a Choose from the checked body, closed types and constant values. Reuse the [condition rules of part 3](../03-ownership.md#2-what-a-place-holds) with these inputs, independently of the checker’s incoming states. Use this search only when an owning slot or a field of the object under construction can hold an arm with no duty. No separate table of restrictions is needed.

For example, on the null way of `if (x !== null) move(x).end()`, the null arm has NoEnd. The other way still owes the transfer. Swapping the test, substituting a different place or writing x between test and use cannot justify omitting its end. An arm with no duty needs no presence bit for cleanup. Preserve that knowledge on direct transfers. An owned value that still needs an end cannot disappear at a join with a vacant place.

### Prefix links

    Prefix { step: OperationId, sources: Run<PrefixSource>, canGive: boolean }
    PrefixSource = Direct(step: OperationId) | Arm(choice: OperationId, way: yes | no, store: OperationId)

Start at the incoming value of Write. Name each linked operation once, with its supplying operations in role order. At Choose the arm key is the Choose id and the yes or no position. Give the defining stores as Arm in yes then no order, omitting an arm without a normal delivery. Use Direct elsewhere. Share steps before or after a choice. Preserve the actual test, every handoff, the active payload through owned Widen and any single-use whole temporary transfers.

For text link part zero of Join through any inner first joins to the implicit Copy supplying it. For an empty list build link the initial whole-list copying append through its full view and each later fill in order. Other parts, including branches confined to a suffix, keep their own order. A choice only in the suffix of one Join gives one prefix read and one Join.

Set `canGive` on a prefix Copy or first copying append **if and only if** every way from that read to this Replace meets all the following conditions. All other steps have false.

- The destination is the same occupied place, including owner, path, saved indices and active payload. The prefix supplies only this construction. Only forwarding, construction and cleanup use its intermediate values.
- Between the read and Replace no operation or action can change, move or invalidate the place. At Replace no loan of the old value remains and no later part of this construction still reads it. Check aliases, calls, callbacks, waits and cleanup. A finished observation such as a length is allowed, but the place itself cannot supply a later part of that same join or spread. A reader that kept its own copy may still share storage, so count that claim in the uniqueness test.
- Access is exclusive at Replace. Preserve every other claim, right, tag and end. Prove storage uniqueness separately at execution.

Require true under those conditions even across either arm of a choice, a branch within a suffix, an independent fallible call, a loop, a wait with the place protected in its own frame, or an owned Widen back to the same payload. A handler reading the old value on a path that never reaches this Write does not disqualify it. Apply the same test to the initial copy in `xs = [...xs, n]`. Give the answer for each supplying read at each Write.

Keep every operand, check and logical snapshot at its own step. Only at Replace may the destination supply the prefix instead of its copy and matching disposal. Never take it early. On failure or close before Replace keep the old value and discharge the prepared inputs normally. Apply [the growth bound](#capacity-and-cost) to the selected read.

    const first = get(xs);
    use(first, await next());

If get lends an element and this wait is allowed, every frame that resumes use keeps the supporting storage and its required right. A missing source cannot turn the loan into an owned copy. In `try { xs.clear(); } catch { throw new Error("end"); }` a failing element end can reach the handler even when clearing itself cannot fail.

Keep each operation addressable by its id. Equal answers may share storage. Reach, completion and failure alone do not identify the answer. Compare all referenced facts, including destinations and any waiting value. Empty runs may share the same zero-length representation.

A target emits only reached operations. An unreached operation supplies no call, external dependency, suspension point, live frame place, background transfer, observer or target diagnostic. A reached operation can still have no continuation. For example a nonreturning call has to execute, including evaluation of its inputs. The operation id of each stays valid.

Operation positions include unreached rows. The complete block outline and type layouts retain those identities.

`fails(operation)` is about one operation, and a target reads it where it writes that operation. `fails` of a body is read where no operation calls it: at a release, for the cleanup method of the type. Neither follows from the other: a handler can catch the error of an operation, so that the body does not fail, and a body whose operations all succeed fails if the release at its end does.

The operation order and the facts that refer to it are frozen together. Every exposed view is read-only.

## 7. Declarations, values and entry points

Tables have a stable order independent of the host. All views are read-only.

The program owns the rows. It lends declaration names, class, record and
interface layouts and cleanup plans for reading. For example, `classLayout`
gives `borrow<ClassLayout | null, this>`. Keep a loan while using a row.
A copied id, position or `Run` still refers to the same program.

| Query | Answer |
| --- | --- |
| `libraryRoot(module): boolean` | True exactly for a declared library root. A library root can expose only constants or open declarations. An imported dependency alone is never a root. |
| `modules()` | `Module` key and path for display. A target can omit declarations of the language module, identified by an empty `packageInstance` with `name` and `displayPath` also empty. |
| `types` | The interned type table. The types required by the program are closed. Their identities also name applied arguments and static values. [Unused rows](../02-functions.md#3-from-input-to-a-program) can include open types and classes without a layout. |
| `classForm(type)` | For a nominal class return its declaration's `ClassForm`, including the exact external item id or null and the checked runtime role or null. All applications, open and closed, use the same declaration. Other types give null. It grants no field, size, copy or cleanup evidence. |
| `classLayout(type)` | `ClassLayout { origin, type, name, form, fields, requiresFinish }`, for closed classes requiring layout, including those reached through signatures and type arguments. Use `classForm` for declaration evidence independent of layout. `requiresFinish` is true when the declaration itself requires explicit completion. For a closed value including its parts, `TypeContents.finish(type)` gives the `requiresFinish` answer of TypeEvidence. `form` records reference identity, the library category and whether objects can be compared. `form.external` is the id the target gave the class or null. |
| `recordLayout(type)` | `RecordLayout { type, fields }` in the field name order of the record type. |
| `fieldsOf(type)` | The same `Run<Field>` as in the class or record layout, or null for other types. Each field has a name, type and content. `frozen` records `readonly` so a target knows what outside code may change. `restricted` records `private` from the field declaration, independently of `frozen`. At the declaration a target must report a missing or differently typed public field on its native type. Private fields describe internal state. Record fields have no declaration origin and both flags are false. |
| `interfaceLayout(type)` | `InterfaceLayout { origin, type, name, external, requirements }`, also for a closed interface that only a signature mentions. Each slot has a `Requirement { external, signature }` in declaration order. Its `CallSignature` has the closed interface as receiver, the declared modes, substituted result and completed result origins. It exists even when the slot has no calls and no delivery. The interface and each requirement have their own `external` id or null. |
| `cleanup(type): EndKind` | NoEnd, Storage or the ordered Cleanup for a language end. A hook takes the complete object as its sole Change receiver and gives void. At publication reject a hook on an [external class](../14-descriptions.md#5-three-categories-of-a-class). Its platform end cannot itself fail. Failure from an owned part still counts. Run the hook before ending the remaining owned fields in reverse declaration order, array elements last first, captures last acquired first or the active union payload. Use the parts as supplied. A contained function or interface has a cleanup even if its actual payload needs no work. |
| `callableOnce(type)` | Whether invocation consumes the callable. See [consuming invocation](../06-closures.md#consuming-invocation). |
| `threadBound(type)` | Whether the class explicitly forbids transfer and concurrent access. |
| `threadQualified(type, capability)` | Whether an interface or callable retains this capability at every delivery, independent of a particular native request. |
| `threadPromise(type, capability)` | For a nominal type, the selected declaration's [trusted promise](../09-concurrency.md#class-claims) or null. Other types give null. Read the condition count with `count()`, and the zero-based class parameter position and required capability with `parameter(i)` and `capability(i)`. Empty means unconditional. The conditions are obligations, independent of native proof requests. Open and closed applications expose the same declaration. |
| `sendable(type)`, `shareable(type)` | whether an explicit native bound required and obtained this proof for this closed type. An absent proof answers false. |
| `copies(type)` | whether `x.clone()` is allowed for a value of a closed type. An implicit copy needs more, so a type with an implicit copy answers yes too. It is the rule of the check, recorded when the type gets its layout. A target never works it out from the fields: a class without `Clone` has no copy, whatever stands in it. How a copy is made stays with the target. The table below has the answers |
| `constants()`, `constant(id)` | module, `owner`, name, type and value of a module constant. `owner` is the declaration of the class in which it stands, as in the key of an instance, and null for one of the module itself. Two of one module can have the same name if their owners differ |
| `value(id)` | scalar with domain and bits, text, pattern with its text and its flags, absence, aggregate with components, filled array, or the target of a function |
| `instances()`, `instance(id)` | `Instance { origin, module, name, application, form, signature, code: Verified }`. `application` has the closed type of the class that a method or a constructor belongs to, and the closed type arguments of the function itself. The form fixes entry, suspension and result delivery. Only Constructor carries the construction slot. |
| `closure(id)` | origin, owner, signature, form and `code: Verified` of an arrow. The owner is the instance that the arrow is written in, also for an arrow inside of an arrow. A closure has neither Constructor nor Terminal form. |
| `delivery(id)` | class type, interface type, and one instance for each slot of the interface |
| `externals()`, `external(id)` | module, `declaringClass`, name, `overload`, `application`, signature and rules. One row per closed application. `overload` is the zero-based position in the complete source family in the declaring module or class, including unused declarations. A sole declaration has position zero. A free function has no declaring class. For a class member, `declaringClass` names its declaration even when no application of that class needs a layout. Read the name with `Program.name(declaringClass)`. Only instance methods and constructors have an applied owner. Only instance methods have a receiver. `constructs()` identifies a constructor. A static method has neither an applied owner nor a receiver and keeps its declared result. Several rows can have the same id in their rules, which is the one by which a target links the function. Whether it writes one body for them or several is its own choice. The receiver is the first input, and a constructor has its class as result. A call through a function value that is known names the row, too. An interface slot leads to an instance. A library supplier has a forwarding body with the same call contract. The rules have the id, the effects of the operation, and those of each input. |
| `entries()` | `Entry { root, name, instance, origin }` for each function exported by a library root. The origin names the export in that root, including a re-export under a different name. The instance keeps its own declaration origin. |
| `main` | instance id of the program, or null for a library |
| `attributes` | Checked attributes indexed by subject origin and member or parameter position, with the marker site and constant arguments. Carry the authored subject origin on each selected declaration use before closing or erasing its type. A member or parameter adds its kind and position in that declaration. Keep these keys through sharing even if two bodies or types coincide. |
| Exported aliases | Root, public name, closed type and origin, in the published order. |
| Kernels | The host and device tables below. A request selects the actual device demand. |
| `site(origin)` | package, module path, start and end in the source, in units of UTF-16 |
| `position(module, offset)` | `Position { line, column }` of an offset in a module, as `site` gives it, both from 0. A column counts units of UTF-16. Whoever shows them to people adds one to each. |
| `name(id: DeclarationId)` | the name of the declaration. A written slot name and its origin belong to `Slot.name` (section 2). |

**Which types have a copy.**

| Type | `copies(type)` |
| --- | --- |
| number, `boolean`, `string`, absence, `RegExp` | yes |
| class | yes if it is `Clone` or `Copy`. The check of the declaration has looked at the fields: a loan for reading can be in such a class, a loan for change cannot |
| record, union | yes if each field or member has a copy. A program can still copy the active member of a union without one, after a test has excluded the others. The place then has the type that is left |
| `Shared`, `Weak` | yes: a further owner or a further observer |
| array, slice, view, list, map, set, function, interface value, `Mutex`, `Atomic`, `Guard`, task, sequence, `Error` | no |

EndKind is NoEnd for an implicitly copyable value such as string, Storage for a plain end that only returns storage, and Cleanup for a language end, including a possible effect through a payload. The cleanup query supplies this distinction. A Release has plain=true exactly for Storage. NoEnd has no Release. The permission to copy explicitly does not decide any of these cases.
Layouts cover every class, interface and record reached through slots, places, signatures, declarations, other layouts and cleanup. For each closed application, ordinary or external, `program/types/layouts` includes the owner and each type argument in order before expanding components. This applies even when neither the signature nor the body mentions the argument. Type demand alone imposes no end. This includes types used only by an old end on a replacement path. The applicable duty supplies the type. A primitive needs no layout.

A signature is the closed one that callers see. Its types can be missing in the body: with `class Box {}` and `function* run(): Sequence<Box> {}`, the body of `run` gives no value and names no `Box`, and that of an `async` function has the type inside the task as its result. Every signature type has its layout even if no operation mentions it.

Ordinary, Terminal and Constructor neither wait nor yield. Terminal identifies a synchronous `@finish` method. Only it discharges its owned receiver at input zero by ending its fields. See [Published body forms](construction-and-queries.md#order-selection-and-support). Task can wait. Sequence yields. AsyncSequence can do both. A yielding body has no body result and exhausts with Caller(Void), delivering Exhausted to its requester. Its public signature gives the producer. A task body delivers its inner result.

Constructor(receiver: SlotId) identifies the root owned resultSlot of the applied class, initialized by Begin. It is the object under construction, never a caller-supplied receiver. Return keeps this slot through finalizers. Successful delivery completes it without a separate Complete. An internal catch keeps the receiver. Only an escaping loss ends it, with the duties then present.

A `CallSignature` has inputs, a receiver bit, result type, result mode and result binding. Each `Input` has a type and passing mode. The receiver bit identifies input zero as the receiver.

Instances, classes, class fields, module constants and externals have an `origin`: their declaration. `site(origin)` works for them as for operations.

For External, Effects.mayFail covers entry alone. executionMayFail covers failure delivered later by a task or request. closeMayFail covers failure of ending that work. Both are false when no such work exists. An unknown applicable effect remains possible. For tick in the example these answers in order are false, true and false.

A closed instance appears once for each distinct declaration, owner type, arguments and source site of any argument whose syntax is significant. Only what a root can reach is in the program.

**Filled arrays.** A FilledArray gives its type and an ordered run of ChangedElement(position, value: ConstantId). Unlisted elements have the zero value. Positions are strictly increasing and within the extent. Each listed value is nonzero. Use Aggregate when at most half the elements are zero. Each array constant has one form.

**Identities available to a target.** All references belong to the same read-only program.

| Identity | Where a client gets it |
| --- | --- |
| instance, constant, external, module | the lists of `Program`, and targets and place roots in a body |
| closure, delivery | the operations `ClosureBuild` and `InterfaceBuild` |
| type | slots, places, signatures, layouts. A client never forms a type. |
| slot, place, operation, flag | the body that contains them. They mean nothing in another body. |
| field | its position in `ClassLayout` or `RecordLayout` for access. No declaration id is part of a structural field. A selected source use keeps its separate subject origin and member position for [attributes](../target-access/27-attributes.md#publication). [Selection](../24-native-targets.md#2-selection) reports the request positions independently of type identity. |
| origin | an operation or a declaration. `site(origin)` locates it. Use a declaration origin to look up its attributes. The instance it belongs to is the one that owns the body. |

### Components of the program tables

The following are logical fields. A relation is a finite mapping from the stated keys to their answers. An absent key has no such selection. A declaration identity distinguishes declarations with the same spelling. Its origin identifies the original module and span. Closed arguments are types or the bits of a static value in its declared domain.

```text
Module       = (packageInstance, name, displayPath)
Origin       = (module, start, end, role: OriginRole)
Application  = (owner: TypeId?, arguments: [TypeId])
Form         = Ordinary | Terminal | Constructor(receiver: SlotId) | Task | Sequence | AsyncSequence
PassingMode  = Own | Read | Change
ClosedType   = Primitive(kind: PrimitiveKind) | StaticValue(domain,bits)
             | Class(declaration,arguments,fixed) | InterfaceType(declaration,arguments)
             | Library(family: LibraryFamily,arguments) | Union(alternatives: [TypeId])
             | Record(fields: [(name,TypeId)]) | Function([Input],result,ResultBinding)
ResultBinding = (access, [ResultOrigin])
ResultOrigin = (resultPath, access, input, carried, extent: OriginExtent, inputDepth?)
TypeEvidence = (type, copies, requiresFinish, sendable, shareable)
EndKind      = NoEnd | Storage | Cleanup(type: TypeId, hook: InstanceId?, parts: Run<CleanupPart>)
ThreadPromise = [(parameter position, Send or Sync)]
ClassForm    = (reference, category: Category?, compares, external?, device, encoded, deviceFeature?, runtime?)
Field        = (name, type, content, declaration: (origin,frozen,restricted)?)
CleanupPart  = FieldPart(position,type) | ArmPart(type) | ElementsPart(type) | PayloadPart(type)
Scalar       = (type, domain: NumericDomain | Boolean, bits: Bits)
Bits         = (word0: uint32, word1: uint32, word2: uint32, word3: uint32)
Text         = (value)
Pattern      = (type, expression, flags)
Absence      = (type)
Aggregate    = (type, components: [ConstantId])
FilledArray  = (type, changes: [ChangedElement])
Delivery     = (implementingType, interfaceType, methods: [Id<Instance>])
Attribute    = (subject, place: AttributePlace, label, member, parameter?, site, marker, library,
                arguments: [(name, text or scalar, site)], core: CoreMarker?)
```

Result origins identify a path in the result, the right conveyed, receiver or numbered input and whether the right is carried inside that input. Extent distinguishes an individual leaf, a common origin and a subtree. An input depth identifies the corresponding prefix where supplied. The result of each call instantiates these paths against its actual arguments. The receiver is input zero in the call. A result origin names the receiver separately and numbers the remaining inputs from zero. Attributes name the checked subject, including a member or parameter when present. A core marker is the corresponding recognized language attribute. Query `program.packed(type)` for the single [packed layout](../details/01-wide-and-packed.md#writer-facts-and-ownership) of a closed nominal value class by TypeId. It gives the byte cap, written field order, offsets, sizes and alignments, or null for an unpacked type. No assignment changes the layout.

Bits give a [128-bit scalar pattern](../details/01-wide-and-packed.md#2-publication-and-abi), with bits 127–96 in `word0`, bits 95–64 in `word1`, bits 63–32 in `word2` and bits 31–0 in `word3`. Unused upper bits are zero. Read the low bits of the domain width as a two’s complement integer, unsigned integer or the selected floating format. A Boolean encodes false as zero and true as one.

```text
ExternalRules = (id, described, effects, receiver: ParameterRule?, inputs: [ParameterRule],
                 places: [(number, CallRule)])
Effects       = (mayFail, executionMayFail, closeMayFail, statedWork, ends?, independent, condition: text?, unsupported: text?,
                 device?, runtime?, foreign: (symbol,archive)?, fixed, noResultCalls)
ParameterRule = (normalWrite: WriteEffect, failureWrite: WriteEffect, retained, plain, condition: Condition?, allowedValues: [AllowedValue]?,
                 calls: CallRule, byteCount?, bound: BoundedInput?)
BoundedInput  = Fresh | Receiver | ExclusiveGuard
CallRule      = (stated,later,overlapping,refusal?,kernel,foreign)
KernelInstance = (body, bindings, calls, functions, values, checks)
FixedFunction  = (body, bindings, owner, build?)
KernelBinding  = (slot, fixedFunction, next?)
KernelLaunch   = (host, operation, input, kernel, entry, devices, captures, plan)
KernelCapture  = (fixedFunction, position, valueSlot, type, useSite)
```

`archiveUses()` enumerates the declared foreign archive requests in
source order, including unused declarations. Each row carries `instance`,
`key` and the field origin. It supplies the command's package check only.
Resolve files and symbols for reached operations only.

The [authored contract](../14-descriptions.md#authored-contracts) and a
reader declaration feed the same `external(id)` queries. Map named inputs
to signature positions. Keep the receiver distinct. The declaration origin
identifies the source, including the selected overload. A source condition
on a checked body belongs to its call contract. A writer must not interpret
a `native` marker or infer an unstated permission. JavaScript accepts
ordinary native bindings and refuses a reached archive-only operation without
a supported implementation. All targets validate the signature before use.

For an [explicit source binding](../14-descriptions.md#binding-a-native-declaration)
`rules.id` names the selected reader operation, including the member
overload. The nominal layout has the corresponding reader type id.
Use the ordinary provider tables for both. The authored contract has
`described` false. Never mutate the reader's original rules.

For an external the contract identifies the provider operation, its failure and return behavior and whether calls are independent across threads. A condition is a precondition on the named use. An unsupported use carries its reason. Read the write effect of a parameter on the selected exit. Retention, plain passing and the callback rule apply to each actual separately. A numbered place can also have a callback rule. A callback rule records whether it was supplied and whether invocation can be later, overlapping, refused or on a device. The device operation contributes its declared role, feature and place flag. An absent receiver has no receiver rule.

The inputs relation identifies kernel parameters by call target and receiver-inclusive input position. The exclusive relation identifies device bodies without ordinary uses. A host instance and device instance have separate identities even with an empty environment. A body is an instance or closure. An environment is a finite chain of slot to fixed function bindings. An arrow's build operation identifies the capture site in its owner. Calls and fixed function choices are indexed by operation and, for callbacks, receiver-inclusive input position. Values index known functions by slot. Checks associate feature tests and polarity with operations. A launch names the site on its host, the kernel input, fixed function and device entry. List the entry first among its device instances. Order the captured inputs by the environment including nested functions. The plan records feature uses and accesses to paths within captures, with their roles, sites and enclosing feature guards. The target still chooses native device representation and launch mechanism.

## 8. How the vocabulary grows

A wait, an item of a sequence, a closure and a map retain their language operations. Use a native form wherever it preserves those operations. A required adaptation for one platform belongs to that writer. If two need the same adaptation, offer it as a separate, optional step over the checked program. No transformed body, particular frame layout, dispatch strategy or runtime helper becomes part of the published grammar. Derived queries over the published evidence leave the input unchanged.

Before admitting an operation, show a program whose meaning or native operation would otherwise have to be recovered. Show why the present forms or an optional projection do not suffice. Specify its fields, types, modes, ordered accesses and each success, error, suspension and cleanup path. State the affected promises and validation tests. Give the evaluator rule or exclusion and show the native forms or sourced refusal on every target. Require positive, negative and malformed-row cases, including a failing prefix when applicable. A platform optimization alone is no reason to enlarge the vocabulary.

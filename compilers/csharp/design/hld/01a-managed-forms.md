# 1a. Ordinary managed forms at the last use

Make each choice on typed statements with the closed program in hand.
Keep operation and site numbers stable when omitting a node. The printer
may shorten a qualified type when selecting a name. Never edit rendered C#.
Use ordinary, efficient C# whenever it preserves the checked program. Use a lower form only to preserve a named feature or a demonstrated cost guarantee. Missing permission selects the general safe representation. Missing meaning is a compiler error. Neither circumstances nor prior output authorize a new right, implicit copy or dropped end.

The shared program supplies order, evidence, binding and lifetime. The target selects CLR forms and proves their equivalence. The printer renders those choices. Examples omit qualifications and site arguments. A row specifying no output still constrains the consuming operation.

| Row | Required C# and evidence |
| --- | --- |
| .NET memory | Use the value directly where the connected uses only test or copy it. Keep an ordinary CLR owner for a retained location. No raw storage. |
| Forbidden names | Keep the checked source and generated-output exclusions in part 8 for all ordinary builds, including installed clients. No new exception for a shorter form. |
| Usual forms | Choose `int?`, `HasValue` and a proved payload read for a scalar plus absence across compatible local and private direct-call uses. A field address, mutable or escaping arm, foreign signature, widening or unresolved use keeps the tagged representation throughout that connected component. |
| List or span | Use `T[]` for fixed storage, `List<T>` for compatible growth and `ReadOnlySpan<T>` for a call-bounded read. Use the shared storage group. Preserve a backing object for projected locations that require it. Never materialize an array to pass a span. |
| Loops | Use `foreach` for a native array or read span when a bounded scan supplies exactly the one plain element binding at the head, with no other use of its position, no mutation of the binding and no step. Otherwise use a counted `for` when scan and sole exhaustion break head the body. Capture extent once. Advance the index at its old point, including on continue. Keep labels, steps, interrupted state and closing edges. Other loops keep the proved while or do test, or the ordered test inside the body. |
| Names and expressions | Reserve generated locals actually needed by each routine. Suffix collisions only. Print the source operand at the sole adjacent use when no write, address, control transfer or change of evaluation intervenes. Return a final scalar expression directly with its check site. |
| Invisible releases | Remove vacated storage and empty cleanup regions. Preserve catches, selector resets, partial installs, every observable end and the relative order of errors. |
| Methods | Use a struct member for a direct unretained receiver represented by that struct. Keep explicit receivers for owner indirection, retained loans, release transfers and callable or public entry contracts. |
| Empty branches | Omit effect-free empty choices. Invert the actual predicate for an isolated negative arm. Preserve reads with side effects and all failure bookkeeping. |
| Error locations | Map potentially failing operations and evaluated control expressions to their source. Restart the line after generated regions. Keep the checked-site table indexed by operation, with no empty pages. |
| Direct calls | Call a known body or the sole closed supplier directly. Drop unused plain descriptor copies only. Retain evaluations, environments, externally supplied choices and dispatch for a genuine choice. |
| Finished tasks | Where every call is paired by the shared completion proof, emit the synchronous body under its source name. Preserve the wrapper for a program entry, dispatch, external entry or any ordinary call, including a saved task. |
| Runtime names | Use the short spelling in generated routines with an import and an unambiguous name. Keep qualification across collisions, isolated namespaces and explicit boundary signatures. |

A method that constructs a private environment, boxes
a view with a private action or calls a private release group stays with
that action in M0. Do not expand the visibility of the action.

A whole local list with a plain item policy needs neither
a release instruction nor a storage finally. Keep explicit moves,
replacements, partial range cleanup and storage with an item policy.
A distributed scalar return may omit its slot when all touches form
adjacent store and return pairs. A pure operand copy may cross only
other independent pure copies to the immediate scalar expression.
Resolve imported identifiers individually inside constructed types too.

A typed use that the pass cannot account for excludes the substitution.
A missing shared fact does not authorize a second inference of ownership,
storage, readiness or failure in the backend.

## Local forms with existing proofs

Use the checked slot itself for a single stable whole-place binding of
the same CLR type. Keep a separate reference for a rebinding, projection,
retained location or different representation. Declare a plain local at
its first whole initialization when that statement dominates every use
and its block encloses them. Keep defaults across split paths and cleanup.
Move a plain constructor result straight into its adjacent destination.
Use an unchecked compound update for the exact integer read, operation
and write of one stable place, without an intervening effect. Nest an
adjacent direct scalar call at its sole argument use only when preceding
arguments are inert and no mapping, failure boundary or release changes.
Keep the source node for each surviving operation and site.

Apply a proved ready call and wait pair even in a body with another
suspension. Require a direct synchronous callee, matching slots and
an empty close path. A physical frame keeps the other waits. Omit
only each paired task home and its storage cleanup. Count callers
using those same pairs for removing private wrappers. Use the same
bounded scan transformation in a task with its own interruption state.
Never move the saved extent through a label or a cleanup.

A scalar optional local in a task may use Nullable if all touched
positions accept it, including its frame slot. Keep external signatures,
wait and cursor outputs, kept places and escaping aggregate representations intact.
A private direct-only synchronous entry may take a read span when all
its uses fit the ordinary call-bounded proof. Keep a managed slice until
that proof, including for a read before the first suspension of a heap frame.
A direct call may consume
a scalar snapshot alongside literal operands. Preserve genuine callee
and argument side effects. Use the local runtime name resolver for
small float rounding and binding release actions. Map projected reads,
explicit ends and text extension at their supplied source position.

Preserve authored names and case on every declaration and reference,
including parameters, methods and interfaces. Escape reserved words with
@. Add a suffix only for a collision in the actual CLR declaration space.
Resolve imported CLR identifiers with their original spelling.

## Output text

Use these forms whenever the checked facts permit them. Spelling is derived from the checked declaration and its scope. Internal names only fill gaps or disambiguate.

| in the checked program | you write | usual form | when | lower form | reason |
|---|---|---|---|---|---|
| Operand | `return f(g(x))` | `return f(g(x));` | single next use, same checked order, no intervening effect, cleanup or suspension | local for an earlier evaluated operand | `let a=f(); g(); return a;` must call f first |
| Single binding | `let total:int32=0` | `int total=0;` | source slot | separate temporaries only for simultaneous live versions | `[a,b]=[b,a]` needs old values |
| Type | `class Ticket` | `Ticket` | name available | stable suffix | two imports of Ticket can collide |
| Function name | `function sum()` | `sum()` | internal free name | disambiguate specializations | separate sum specializations can have the same CLR signature |
| Field | `points:int32` | `int points;` | free field name | escape keyword | `event` needs `@event` |
| Local | `let credit=f` | `var credit=f;` | free name | scoped suffix | C# prohibits some inner shadowing |
| Constant | `let n:int32=3` | `int n=3;` | exact literal | typed bit conversion only for exceptional bit patterns | NaN payloads can be lost on printing |
| Text literal | `let s="ab"` | `Text s="ab";` | literal range | escaped UTF-16 units when required | a quote or newline would break ordinary syntax |
| Declaration order | `const a=f(); const b=g(a);` | source order | available checked declarations | ordered initialization method | g must follow f even across modules |

| member | example | checked distinction | C# form or constraint |
|---|---|---|---|
| Names | `const total = sum(xs)` | SlotName.text, declaration identity and scope | Prefer the source spelling. Escape keywords and suffix actual collisions. |
| Unnamed | `const [x] = xs` | Absent name or pattern name without text | Use a stable local name or discard for an unused pattern slot. |
| Modules | `export function run(): void {}` | Module, Entry, main, alias and selection | Use the checked entry and alias in the output module. |
| ById | `export function f(): void {}` | Chosen entry id | Select by instance identity without a textual lookup. |
| ByName | `export function f(): void {}` | Chosen root and name | Resolve the indicated exported root and name before emission. |
| Origin.Acknowledged | `unsafe(() => host())` | Acknowledged use | No value or operation. Attach the acknowledged boundary to the source check. Emit no unsafe C#. |
| Origin.Written | `f()` | Written site | No value or operation. Attach the written operation site. |
| Origin.Transfer | `move(x)` | Explicit transfer | No value or operation. Attach the explicit transfer site. |
| Origin.ImplicitCopy | `const y = n` | Implicit copy proof | No value or operation. Attach the implicit copy site without granting substitution. |
| Origin.Temporary | `f(g())` | Intermediate site | No value or operation. Attach the producer site. |
| Origin.Argument | `f(x)` | Actual position | No value or operation. Attach the actual argument position. |
| Origin.Receiver | `x.f()` | Receiver position | No value or operation. Attach the receiver position. |
| Origin.Result | `return v` | Result handoff | No value or operation. Attach the result handoff site. |
| Origin.Closing | `{ f() }` | Closing brace | No value or operation. Attach the closing delimiter to cleanup failures. |
| Origin.Condition | `if (ok) f()` | Predicate | No value or operation. Attach the predicate site. |
| Origin.Omitted | `defaults()` | Missing arguments | No value or operation. Attach the omitted argument site. |
| Origin.Suspension | `await t` | Pause site | No value or operation. Attach the suspension site to delivery failures. |

| Case | Program | Required output and check |
|---|---|---|
| R7 | `let n:int32=3;` | Print 3. Use the suffix or cast needed by the CLR type. Preserve extremes, signed zero, nonfinite values and payloads. |
| R10 | `function id(x:int32){return x;}` | A fault-free output has no site table, empty switch or unused fault support. Keep sites of all remaining failures. |
| R12 | `interface Shape {area():int32}` | Keep Shape and area. Check case-sensitive near collisions, keyword escapes and references after specialization. |

## Bindings and statement placement

| member | example | checked distinction | C# form or constraint |
|---|---|---|---|
| Operand.PlaceId | `x + y` | Observe when operation runs | Read the selected storage without consuming it. |
| Operand.ConstantId | `x + 1` | Read constant | Print the literal or typed static value. |
| Taken.SlotId | `f(move(x))` | Prepared input transfers once | Pass the slot once and vacate its obligation. |
| Taken.ConstantId | `f(1)` | Constant delivery | Pass the constant directly or materialize one owned copy. |
| InputSlot | `function f(x: X) {}` | Position including receiver | Declare one formal at its input position. |
| CaptureSlot | `() => x` | Environment position | Use the actual captured variable or its owner field. |
| localSlot | `let x = a` | Writable name or handler | Declare a writable local at first definition. |
| constantSlot | `const x = a` | Single initialization per entry | Initialize once per entry. Use a local unless it is a C# constant expression. |
| temporarySlot | `f(g())` | Prepared value or loan | Nest under At.here, otherwise spill at definition. |
| loopSlot | `for (const x of xs) use(x)` | Progress or source | Keep the cursor between rounds, outside the loop body. |
| resultSlot | `return x` | Prepared transfer or constructor receiver | Return directly or keep the pending delivery through cleanup. |
| Captured owner | `() => move(x)` | Capture value mode Own | Capture once and transfer the end duty into the environment. |
| Captured read | `() => see(x)` | Capture value mode Read | Read through a readonly managed place. |
| Captured change | `() => bump(x)` | Capture value mode Change | Write through the original location, including on reentry. |
| Capture without environment | `const f = twice` | Known target and FunctionEnd | Use a static method group. No environment. |
| Storage needs | `bump(p.x)` | LoanFlow nodes, same, crosses, replaced, changed, compared, owned and outside | No statement. Addressable storage must exist at the checked use. |
| Last use | `see(p)` | LoanSources.of, lastUses and lastOperations | No statement. Later reuse still requires a separate grant. |
| Ordinary | `function f(): void {}` | Synchronous entry | Ordinary static method with receiver first if present. |
| Terminal | `@finish end(this: owned<X>): void {}` | Terminal receiver ends fields | Run the terminal receiver body, then its remaining field ends. |
| Constructor | `constructor() {}` | Begin receiver held through finalizers | Keep the receiver unexposed until construction and finalizers permit delivery. |
| Declaration | `const x = f()` | Slot and first store | Initialize at first store. No replacement end. |
| Expression | `f()` | Effects, discarded result and possible Background | Write the call. Detach only for Background. |
| Assignment | `x += n` | Pinned path, old read, computation and Write | Evaluate the place once, compute RHS, follow the checked Write. |
| Pattern | `const [x] = move(xs)` | Unpack or pattern intervals | Take the named indices and retain the checked remainder for cleanup. |
| Block | `{ use(x) }` | Root or Scope | Open a lexical block. Add a cleanup region only for observable work. |
| Statement.If | `if (ok) a(); else b()` | Choose and reached arms | Write if and else only for reached blocks. |
| Short circuit | `ok && ready()` | Choose and selected arm | Use && or or only when the right arm can stay conditional. |
| Conditional value | `ok ? x : y` | Choose, branch stores and nesting | Use ?: only for a permitted common result. Otherwise assign on the chosen edge. |
| While | `while (ok) f()` | Leading guard in Loop.body | Use while with an equivalent guard, else a leading checked break. |
| Do | `do { f() } while (ok)` | Trailing guard in Loop.step | Use do with an equivalent trailing test, else run the checked step on continue. |
| For | `for (let i = 0; i < n; i += 1) f(i)` | Initializer, guard, Loop.step | Use for where the initializer and step fit and keep order. |
| Traversal | `for (const v of xs) f(v)` | request(loop), walk, traversal or relay | Use foreach with the checked request. Use an indexed loop for an addressable element. |
| Await traversal | `for await (const v of stream) f(v)` | Produce.waits and frame | Use await foreach only if loss and close agree. Otherwise advance the checked cursor explicitly. |
| Ordered | `f(a(), b())` | nesting at site in operand order | Nest operands only in permitted order. Do not reorder effects. |
| Late | `f(xs[i], change(xs))` | Late or mixed observation requires the late proof | Keep the earlier value unless the late-observation proof covers every input. |
| Placement here | `return f(x)` | At.here, consecutive safe suffix | Nest the consecutive granted suffix here. |
| Placement saved | `use(x, bump(x))` | Keep evaluation point without grant | Store at the original evaluation point until the consumer. |
| KnownCallable.InstanceId | `const f = twice` | ValueTarget.known if present | Call the selected instance directly after all inputs are prepared. |
| KnownCallable.ClosureId | `const f = () => x` | ValueTarget.known if present | Invoke the selected delegate with its captured environment. |
| KnownCallable.ExternalId | `const f = host` | ValueTarget.known if present | Invoke the selected external adapter with its checked input rules. |
| BodyId.InstanceId | `f()` | BodyList identity | Emit one method for the demanded instance. |
| BodyId.ClosureId | `() => x` | BodyList identity | Emit one function or delegate body for this closure identity. |
| ValueTarget.unknown | `cb(x)` | No known target, keep the signature | Keep runtime dispatch through the full checked signature. |

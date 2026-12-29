# 4. Functions

the operation rules and “Results” supply operand order, checks, effects and handoffs. Use P24 readers for placement, projection and selected applications. The tables index only the JS forms.

## 1. Files

| File | Owns | Excludes |
| --- | --- | --- |
| layout/model/view | disjoint payload, end and position keys | implementation selection |
| emit/frame/source | local row ids and P0 and P24 queries | interpretation of sources |
| emit/frame/storage | JS expressions for each slot and key | |
| emit/slots/actions | bindings used in projected work, including failed ends and empty branches | selected route or cleanup work |
| emit/slots/levels | native lexical blocks | source scope checks |
| emit/slots/plan | bindings and protection from P24 `project` regions, exits and cases | route construction |
| emit/frame/next | immediate consumer only on a direct Next without intervening actions in every completing context | destination of each start |
| emit/control/depth | iterative check of target block depth | language limits |
| emit/slots/homes | for each slot the block and the operation where it is declared, and whether it is a constant | |
| emit/slots/variable | for each operation or `try` the slots that are declared before it | where a slot belongs: `emit/slots/homes` |
| emit/frame/expression | short functions that add one expression to the tree, and the block that only gives one | |
| emit/frame/frame | the state of one body: the binding of each slot, open expressions, the statements written so far | |
| emit/slots/result | gives the value of an operation to its slot: an open expression, a declaration, an assignment or a statement | |
| emit/operations/compute | operands, fault sites, and the decision to defer a wide wrapping reduction to its enclosing sum | how a number is computed |
| emit/values/number | arithmetic, comparison, conversion and their checks, and the smallest and the largest number of an integer type | places |
| emit/control/part | a complete block with the values that it ends with, and two of them as one test | |
| emit/operations/call | calls, inputs, results, the operations of a resource | the operations of lists and texts |
| emit/operations/closure | the expression for each capture, and the release of a closure | the body of the closure |
| emit/values/view | interface values, the names in their tables, and how a function gets the value inside | |
| emit/adapters/table | the constructor of the interface values of one class, with its table: the functions of the class and its release | how an interface value is made and read: that is `emit/values/view` |
| emit/operations/parts | `Unpack` and `UnpackList`: the parts of a value in the variables of their slots | the scope of a pattern, defaults and releases: lowering writes them as operations |
| emit/operations/machine, emit/operations/machine-call | close the instruction form and deliver ordered operands and results per [part 10](10-machine.md) | register package operations |
| emit/control/control | `Choose`, `Loop`, `Protect`, `Leave` | |
| emit/body | one body in operation order, including loop construction and the scalar cursor write before a possible continue | |

The files for values are in [part 2](02-values.md#1-files), those for loans and releases in [part 3](03-loans-and-releases.md#1-files).

## 2. Operations

Use each reached row once at its own position, including when it produces no visible JS. Only a `Call` with a `MachineTarget` dispatches to part 10. Keep marks on operations folded into another statement.

| Operation | JS form |
| --- | --- |
| `Move` | transfer the selected binding (part 3) |
| `Copy` | independent copy by part 2, subject to the prefix rule |
| `Borrow` | a read value or a location (part 3) |
| `Write` | Replace and its Install, including the failure suffix |
| `Pin` | retain the evaluated path without a native pin |
| `Unpin` | relinquish this hold without an end of the payload |
| `Arithmetic` | binary width-specific operation, section 12 |
| `Unary` | read one operand and normalize at its width. The successor is Next. |
| `Compare` | relation on the selected subject, section 12 |
| `Not` | `!x` |
| `Convert` | numeric conversion by rule, section 12 |
| `Bound` | unsigned Below fails on `i >= n`, Through on `i > n`. Use P0 `Bound`. Evaluate both inputs even when omitting a check. |
| `Test` | discriminant or single-type result after evaluation |
| `Begin` | reserve keys and mark fields absent |
| `Complete` | make the same storage complete. Constructors deliver directly. |
| `ArrayBuild` | array or list literal of prepared items |
| `ArrayFill` | initialized typed array or independent zero elements |
| `Unpack` | field bindings in section 10 |
| `UnpackList` | saved count and partition in section 10 |
| `Split` | the two views in section 10 |
| `ClosureBuild` | lexical bindings in section 6 |
| `InterfaceBuild` | delivery table in section 7 |
| `Widen` | `conversion(widen)` on incoming arm and access. P0 `Widen` excludes Change. |
| `Join` | ordered engine string concatenation under part 2 |
| `Call` | target, receiver and prepared actuals in section 5 |
| `Start` | native suspension, synchronous priming or async input guard per part 5 |
| `Background` | thread transfer in part 5 |
| `Await` | native wait in part 5 |
| `Yield` | item handoff in part 5 |
| `Advance` | native request in section 9 |
| `Scope` | lexical block with initialization |
| `Choose` | conditional |
| `Loop` | ordinary or request loop |
| `Protect` | native protected region with the supplied transfers |
| `Leave` | dispatch left with the indicated exit in section 8 |

## 3. Instances

One binding per published instance. Use the public signature at the boundary and `Body.result` inside. Ordinary gives a function, Task an async function, Sequence a factory or generator under [synchronous step objects](05-tasks-and-threads.md#synchronous-step-objects) and AsyncSequence an async generator. Closure builds use the same forms except Constructor, excluded by P0 body form. A made instance follows [part 1](01-output.md#8-selection) even for an anonymous record. Use its checked body and closed signature for every direct call and bound function value.

**Constructor(receiver).** For native classes follow [private classes](02-values.md#private-classes). For plain data emit an ordinary function with just the declared arguments. `Begin` creates its owned result slot. It is not the JS `this` parameter. Keep this slot across internal catches and pending returns. No synthetic Complete. Successful delivery after the finalizers returns that object. Use the escape actions of P0 constructor delivery.

For `this.b = B(); this.a = A(); this.c = C()` write stores to the reserved object as each call succeeds. If C throws and escapes, end a then b, with no whole hook. Replacing b after a keeps b's old rank. Failure after c has arrived calls the whole hook before its remaining parts. A handler inside can still use the receiver.

### Methods

Place a selected receiver body on its class when the receiver is the object, the binding can stay a receiver at its uses and no caller needs an independent function. Bind input zero to `this` and evaluate it once before the actuals. For example `p.read(n)` passes n as the first written argument. Keep the hidden result key last. An arrow can close over the receiver. A detached call must retain its evaluated receiver. Keep free functions for static and independent calls, exposed and provider conventions, address receivers and uses requiring a callable binding.

The clone selected for a list resize is a callable binding. Keep it as a free function even when every other use has a receiver. The list supplies the seed. When the selected clone also needs the executor, capture the caller's executor and supply it after the seed. A failed clone leaves the previously installed prefix intact.

Use the selected instance identity. Allocate one stable property per specialization and overload. Reserve all field and auxiliary names. Do not introduce `then`, `constructor`, `__proto__`, inherited object hooks or runtime entry names on the prototype. Keep a conflicting operation as a separate function when its spelling cannot be used. Never let promise resolution call a source method.

## 4. Order of reading

Bind InputSlot and CaptureSlot at entry. Use `let` for mutable localSlot, a single binding for constantSlot and a fresh temporarySlot per scope entry. Hold loopSlot across rounds and resultSlot through delivery or loss. Use slot names only for spelling. All roles of Origin are source marks. In particular ImplicitCopy is no independent permission to elide work.

Request `nesting(verified, Ordered)` once per body. Read `at(site)` for each ordered JS operand. Nest only a granted `here` suffix. Save earlier siblings before a named operand. Keep the original temporary on null. Apply `original` independently through the listed `via` operations, preserving checks, conversions and ends. Omit silent unused results only with `spares`. Keep reached calls.

For `f(first(), next())` with an owned first argument, bind `const a = first()` and protect it through `next()`. Once control enters f the caller cannot end a for an invocation failure. Keep callee and receiver evaluations before actuals. For `xs[i()] += g()` save the base and index and read the old element before g. Follow P0 call order.

### Expressions and names

Use the source name for each surviving binding, subject to part 1 §6. Reuse a stable binding for an unchanged temporary. Use the actual expression at the granted P24 site. Keep the original mark, exact receiver and order of operands. Save an input if the callee, another read, a fault, a pending transfer or a live owner needs it. Give a return its expression directly where delivery has no intervening action. A native transfer needs no route or waiting variable whose value no handler reads.
Take a direct return through the same frame operation as other nested inputs. Take both base and key for an address, in order. A scope opened after the producer can consume a value prepared outside it. Adjust the scope boundary before emitting its transfer.

## 5. Calls and results

Read `selection.index.target(body, operation, call)`. An instance gives a function, method or constructor. An external uses its single validated link. For a value or requirement use the selected suppliers and the calling convention of sections 6 and 7. Preserve a terminal edge. A hidden executor follows [part 5](05-tasks-and-threads.md#10-threads).

Every intrinsic call has one `MachineTarget`. [Part 10](10-machine.md) owns its complete dispatch. Pass the checked receiver first, followed by its ordered runtime inputs. Keep earlier owners protected through every later evaluation. Commit the result only on success. Use the supplied change and failure routes for a partial transfer or a failed end.

An imported receiver already has a selected function and an input mode. A projected update calls the read or change method once. Retain its loan for the entire operation. A user cursor uses a normal loop, a call to advance, an absence check and a new binding per successful round.

## 6. Function values

P24 `inside` permits local storage. JS lexical capture also works on escape. Emit an arrow for Ordinary or an async arrow for Task. The iteration contract excludes yielding arrows. Read each prepared capture slot once into a fresh lexical binding at ClosureBuild. Never read the source path again. A change capture keeps its base and saved key, including when nested. Reentering the round creates a fresh binding. For `() => row[i]` keep the supplied index even if i is later assigned.

Attach a `release` method only for an environment needing visible cleanup. For two such captures use `try { end(second) } finally { end(first) }` when these are the supplied actions. A recursive end uses the work list in part 3. For a repeatable closure the environment remains live across an invocation.

### Consuming invocation

Read callableOnce on the checked Closure.type for the body, before
any conversion at delivery. A Widen from a repeatable function to a
consuming type keeps the existing value and release method. Its single
source payload requires no union construction. Use the prepared owner
of a ValueTarget. The caller evaluates and takes that owner before the first
argument. Do not read the source position again, including after a wait.
Follow the checked release on failed preparation, normal return, failure
and cancellation. A repeatable body delivered through a consuming type
retains its ordinary captures until the environment ends.

For a consuming body, transfer its owned captures from the environment
to the capture slots at entry. Clear the environment's release right
before the body can fail or suspend. The checked body releases the
remaining slots in the supplied order, skipping moved captures on every
exit. Its owner can then end without a second capture release. An owner
dropped before invocation still releases its environment. Use the same
rule for an adapter or a direct call. Keep the usual close-before-start
guard for a suspended body with owned inputs. Do not add a flag to a
closure without a release duty.

Test a move out of one of two captures, body failure, failure evaluating
an argument, an unused owner, a repeatable supplier and a suspended
argument. Check the order and multiplicity of the observed ends.
Exercise named thread owners through explicit moves to join. Check
the same writer with scalar character comparisons, scalar codes for
numeric text and null as the absent arm of each stored type.

### Callable ends

Use an ordinary arrow for an environment with no physical end. Elide a probe only when every possible value at that end is known to have no release work. An unknown or exposed callable retains its probe. Snapshot moved captures on construction and release owned captures exactly once in checked order, including on abandonment without invocation. Keep the cell of a mutable capture. Share identical probe code where the calling convention and failure path agree.

## 7. Interface values

Read class and implementations from `delivery(id)`. Use [interface delivery](#interface-delivery) first. The following table convention applies to the remaining interfaces. For every requirement use `$mN` on the prototype by `SlotTarget` position at declaration and call. Names `value`, `release`, `step` and `then` cannot collide. `inside` never licenses a new delivery or owner.

    function Circle_view(value) { this.value = value; }
    Circle_view.prototype = { $m0: draw, release: close };

    const shape = new Circle_view(circle);
    shape.$m0(shape.value, 3);

Change uses the address convention in part 3. Keep the original pair for a mutable loan of existing interface storage. A class loan cannot create a mutable interface view. An owning box can pass its own value field by address. A read needs only its value. Use the delivery's actual end for an owner. A borrowed view never ends its referent.

Use one constructor per delivery. J9 found this faster than a `__proto__` literal or an indirect table for calls seeing few classes. A table in a field wins at eight classes. Keep one layout to avoid a second calling convention.

### Interface delivery

Use the concrete receiver directly when every selected delivery of the closed interface agrees on each slot's property, signature, passing convention, identity and end. Dispatch through the actual implementation on the prototype. For a unique compatible implementation the selected free function may take the concrete object directly. Drop the view allocation only when the same receiver can flow through every use. Keep borrowed and owned duties distinct.

Otherwise use part 4 §7 for the entire interface. Retain the table for exposed slots, adapters, address requirements, incompatible methods and dynamic cleanup. A free function installed in a delivery receives the explicit receiver. Never turn a member into an unbound JS function. Neither a shared spelling nor one observed call site proves agreement.

## 8. Control flow

Before writing, walk the checked blocks iteratively. Count the root as one and a child block, including a closure body, as one more. Skip a device-only closure without a JavaScript body. Give JS_LIMIT at the operation opening a block beyond 384. Successive alternatives share a level. If the last reached operation in the no block of Choose is another Choose, count that operation at the level of the first one. Its test preparation, arms and other nested blocks keep their usual depth. A switch can have many cases at one source level.

Follow that same chain iteratively when writing. Save the test, completed yes arm and origin of each choice. Enter its no edge once and write the preceding operations there before the next test. Finish choices from the last back to the first. Restore each origin and join the arms exactly as for one Choose, including values, transfers and changes on completion. Keep the parent's mark and cleanup context across each child. Part 1 covers printing.

Scope uses a lexical block with flags initialized on entry. Use [loops](#loops) for headers, placement, choices and callable ends. A remaining Choose uses `if` and a remaining Loop uses a labelled loop with a step block. Protect uses `try` and its actual handler or finalizer or both. Leave prepares ReturnExit, ThrowExit, BreakExit or ContinueExit and follows left. Use [part 3](03-loans-and-releases.md#7-releases) before dispatching to any destination.

Use `arrival(route)` and the exit and cleanup plan. `continuations(protect)` bounds the possible finalizer entries. Dispatch only the actual Waiting. Bind actual parent and outer links per activation. Keep distinct cases for Normal, Returning, Raising, Breaking, Continuing and ClosingBody with or without an error. A native transfer carries the case for free if it already executes the supplied work. Otherwise keep a local selector and the live payload. Use block labels and branches over those cases only. No scan of surrounding handlers.

| Destination | JS |
| --- | --- |
| First, Next | enter the block or continue at the specified row |
| Completed | continue at the named operation's completed edge without replay |
| LoopBody, LoopStep, AfterLoop | reenter, run the step, or break to the outside. A labelled block around the body permits a continue with a nonempty step. |
| Handler | catch at the selected handler, initialize its scope and transfer the current error once |
| Finalizer | enter finally with the named Waiting. Save a pending error in its slot and retain a pending result at home. |
| ResumeWaiting | restore the matching parent and follow resume once, including consecutive resumes |
| Paused | native frame in part 5 |
| Caller, CallerError | return the supplied Value or void, or throw the error |
| Closer | return to the closer or throw its final error |
| Stop | terminate with no recipient or pending work |

For `try { return f() } finally { g() }` use that JS directly if loss of the result needs no code. Otherwise retain a separate result and run Lose at its exact cut. A handler local to g leaves the pending transfer alone. When a body has handlers and a close can propagate an error, keep one bit for passing that error over native catches. Set it from the selected transfer, including FailedEnd. A Closer with an error or a saved ClosingBody with an error passes through. A Handler, an ordinary failure or a close without an error does not. A skipped catch rethrows. Once a catch is skipped all active outer catches also enclose that suspension. Local failures inside cleanup get their own transfer. Restore the saved decision only at ResumeWaiting. A replacement uses its own decision. A jump follows its checked arrival at the loop. Only the last completed edge or Empty finishes a block. Never add an extra finalizer exit.

### Choices

Only the shared `chain(program, code, nesting, choice)` in the writer interface decides which choices test the same stable place with distinct keys. Ask once for each uncovered start. Null keeps ordinary control. Write each original branch and exit in its own scope, including the final miss. Visit alternatives iteratively. Consume exactly the returned prefix for a native `switch`. Leave any following work in the default. No local search for equal operands.

Require a native strict equality with a literal on either side at every case, a direct miss between cases and arms with no risk of capturing a break aimed at an enclosing loop. Preserve the first operand evaluation and its mark. Use one block per case and break on normal completion. Keep ordinary control when a tag has no such native label, a conditional has become a value, a declaration intervenes or an exit could change target.

Keep only the reached arm on a constant condition. Preserve a scope around its declarations. A discarded strict comparison of pure operands has no action. Preserve evaluation of any effectful operands, calls, reads that can fail and checked faults at their original points.

## 9. Loops over values

Read `request(loop)`. Null keeps the ordinary scope, calls, test, body and step. Otherwise use the published Advance and its input modes.

| Item | Native loop with prepared source s | Current binding |
| --- | --- | --- |
| Element | `for (let i=0, n=s.length; i<n; ++i) { const at=i; use(s[at]) }` | array or ordinary list. For bytes use count and data. For a slice use count and `s.data[s.start+at]`. |
| Scalar | [indexed traversal](#characters) | a supplementary character gives one uint32 |
| Produce, waits false | `for (const x of s) { use(x) }` | owned item, subject to the close rule below |
| Produce, waits true | `for await (const x of s) { use(x) }` | owned delivery or suspension, as in part 5 |

Here `use` stands for actual reached bindings and body. Keep the current position separate from the next request. A round finalizer can read the same entry after a pending jump. Never prefetch. Apply the supplied item ends before any source end. Only Produce has a producer to close. Continue to this loop makes no return request.

If automatic iterator return does not implement exactly that action and its failure precedence, expand only the native iteration syntax. Use `for (;;) { const r = it.next(); if (r.done) break; const x = r.value; … }` with `await it.next()` for waits. Preserve each route at its branch. A successful request restores the producer before binding the item. Call return only at the end for a still-owned producer. A rejected request consumes it. In particular synchronous body and close failures require the close failure, unlike native IteratorClose. [Part 5](05-tasks-and-threads.md#8-async-sequences) covers the async collision.

### Loops

Ask P0 for the request of a loop. For an ordinary loop ask P24 `guard(code, nesting, loop)` with the placement used for that body. Move the supplied test into a JS header only at its indicated phase and only if its emitted statements reduce to one expression and the indicated exit. A body guard runs before the first iteration. A step guard in a do loop runs after each body, including a continue. Keep explicit control on null or when any additional work prevents the move.

For an element request, use the evaluated backing, offset and logical limit. Emit an indexed loop, for example `for (let i = 0; i < xs.length; i++)`. Do not consult a user-modifiable iterator. Use the index directly while stable. A loan, closure or action retaining an earlier position needs its original index. A continue reaches the checked step. Use the strict upper bound for the nonnegative traversal index. For an ordinary step, `i++` requires the same binding, a discarded result and proof that the increment fits. Elsewhere preserve the selected width and wrapping rules of §12. Do not invert a comparison that admits NaN.

### Characters

Evaluate the traversal source once. Start an internal index at zero. Test it against the UTF-16 length. Read `s.codePointAt(i)` once and advance by two for a code point above 65535 and one otherwise. Advance before control can leave the round. A continue cannot repeat the character. Use the same checked end of traversal as for an indexed element request.

## 10. Taking values apart

Unpack uses local bindings in layout order, even for ignored owners. UnpackList saves the requested count, scans live positions once and routes them by P0 `UnpackList`. Fill missing named list positions with null. Keep the skipped owner distinct from the unclaimed partition. Only the latter is ended here. Split reads the value behind its loan and then its prepared cut, each once. Reuse those values for the range check and both descriptors on success. Keep the shared base at the saved offset. For a shared field use the selected MemberField position.

## 11. Errors

Apply [language errors](#language-errors). Throw the same Error subclass for a check and for `ErrorAction.Error`. Name the class Error so Node prints the P0 error line. `fault.mjs` maps every check to the language fault rules. Keep origin and span outside the message. `if (i >= n) bounds(op, site, start, end)` gives exactly “The index is out of range”.

Capture a foreign error at synchronous receipt or the delivering `await` (part 5). `errorFrom` returns a Failure unchanged. Otherwise take the provider text with `toWellFormed()` once and make a new Failure. Never retain a mutable foreign message as the record. Preserve delivered errors through callbacks, ends and rethrows. `ErrorAction.Message` reads only message.

### Language errors

An in-place check invokes its throwing fault helper once. For example `if (i >= xs.length) bounds("Index", site, start, end)`. Keep `throw e` for a value, including a saved final failure. Retain handler selection, foreign conversion, source attribution, unread-result loss and the order of ends in [part 4](04-functions.md#11-errors). A later failing end replaces the earlier failure.

## 12. Numbers

`Unary` has no failure field or fault edge. For integer arithmetic only a zero divisor or a shift count outside the width can fault. Integer-to-integer conversion wraps. Float-to-integer conversion retains its own finite and range check. Preserve every checked call in a package that offers fallible arithmetic.

Use the checked scalar operations rules in operand order. Never reassociate. Use separate multiply and add or subtract and native floating power within the permitted target differences.

| Field | JS |
| --- | --- |
| Int8, Int16, Int32 | sign extension, including `x \| 0` at 32 bits |
| UInt8, UInt16, UInt32 | masks, `x >>> 0` at 32 bits |
| Int64, UInt64, Int128, UInt128 | [Modular chains](#modular-arithmetic) use bigint with `BigInt.asIntN` or `BigInt.asUintN` |
| Float16, BFloat16, Float32, Float64 | binary16 rounding, rounded high 16 bits of binary32 with sticky bits retained, binary32 rounding, native number respectively |
| Add, Subtract, Multiply | `+`, `-`, `*`. Use `Math.imul` for a low 32-bit product. |
| Divide, Remainder, Power | truncated division, `%`, exponentiation by squaring for integers. Native `/`, `%`, `**` for floats. |
| BitAnd, BitOr, BitXor, Complement | width-specific bit operations |
| ShiftLeft, ShiftRight, ShiftRightUnsigned | shift after the count check. Sign or zero extend by P0 shift type. Mask to unsigned width first for logical right shift of signed values, including bigint. |
| Positive, Negate | identity and unary minus |
| Exact, Wrapping, IEEE | preserve the exact result, reduce modulo the integer width or round in the selected floating format |
| Preserve, IntegerModulo | identity, or narrow by selected policy |
| RoundInteger, TruncateOrFault, RoundFloat | round exact integer directly, test finite truncated value against exact bounds, or round from the actual input format |
| Equal, NotEqual, Less, LessEqual, Greater, GreaterEqual | strict equality, strict inequality and native order operators. Numeric uses selected domain. Truth, Text, Identity and ExternalValue admit only equality and inequality. For ExternalValue compare the two values at the same checked closed external type using its specified equality. |

Use exact bigint intermediates wherever JS number would lose an integer bit before a check. Limit power intermediates by reducing each product at the selected width. Normalize integer zero. For narrow floats use a direct rounding helper where double rounding can change the answer. Decompose the operands and retain guard and sticky bits, including subnormals. Preserve negative zero, infinities and NaN. No implicit conversion through a narrower format.

### Modular arithmetic

Only a wrapping 64-bit or 128-bit sum or difference may absorb the final reduction of a nested wrapping sum, difference or product of the same domain. Require P24 placement inside that operand and an unnamed, unobserved temporary. For `a * b + c` use `BigInt.asIntN(64, a * b + c)` on signed inputs. Unsigned inputs use asUintN. These operations preserve congruence modulo 2^w at width w. A product always takes reduced inputs. For width w the magnitude of a partial sum of n products is less than n times 2^(2w). Do not grow intermediates by successive multiplies. Reduce before a shift, division, remainder, comparison, conversion, storage or any other use. Keep all operand and check order.

## 13. Library calls

Compile a slash literal as its published constant graph. The selected package owns interpretation of that data. Use the same call, slot and external paths as for any other package.

## 14. Tests

1. Use published programs with one case per operation and machine action, including unreachable branches and an end-only handler.
2. Check effect traces for calls, traversal, failed replacement, constructor loss and pending transfers.
3. **Numbers.** Every operation, type and policy with limits and random bits, compared with exact arithmetic on `bigint`.
4. **The interpreter of the frontend.** `test/output/evaluate/evaluate.test.mjs` writes random bodies with every operation that the compiler can compute, and with scopes, owners, loops, handlers and finalizers. Each runs in `@evaluate/*` and, emitted, in Node. Events, values and faults must be equal. The test prints its seeds. `test/support/writer.mjs` writes the control and the owners, also for the test of the releases.
5. **Interface values.** `interfaces/through-values` of the shared corpus: calls and changes through an interface, a generic class behind one, and the release of what is behind one.
6. Exercise a closed structural copy with a failed field hook and a projected change with an effectful key. Count calls and compare the release order with P0.

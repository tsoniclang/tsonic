# 4. Functions

P0 “Operations” and “Results” supply operand order, checks, effects and handoffs. Use P24 readers for placement, projection and selected applications. The tables index only the JS forms.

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
| emit/operations/compute | the operations that compute a value: their operands, the check, the result | how a number is computed |
| emit/values/number | arithmetic, comparison, conversion and their checks, and the smallest and the largest number of an integer type | places |
| emit/control/part | a complete block with the values that it ends with, and two of them as one test | |
| emit/operations/call | calls, inputs, results, the operations of a resource | the operations of lists and texts |
| emit/operations/closure | the expression for each capture, and the release of a closure | the body of the closure |
| emit/values/view | interface values, the names in their tables, and how a function gets the value inside | |
| emit/adapters/table | the constructor of the interface values of one class, with its table: the functions of the class and its release | how an interface value is made and read: that is `emit/values/view` |
| emit/operations/parts | `Unpack` and `UnpackList`: the parts of a value in the variables of their slots | the scope of a pattern, defaults and releases: lowering writes them as operations |
| emit/values/pattern | patterns and matches ([section 13](#13-regular-expressions)) | reading a pattern |
| emit/control/control | `Choose`, `Loop`, `Protect`, `Leave` | |
| emit/body | one body: operations in order, and the operations with blocks | |

The files for values are in [part 2](02-values.md#1-files), those for loans and releases in [part 3](03-loans-and-releases.md#1-files).

## 2. Operations

Use each reached row once at its own position, including when it produces no visible JS. A `Call` is the only dispatch to the table of built-ins. Keep marks on operations folded into another statement.

| Operation | JS form |
| --- | --- |
| `Move` | transfer the selected binding (part 3) |
| `Copy` | independent copy by part 2, subject to the prefix rule |
| `Borrow` | a read value or a location (part 3) |
| `Write` | Replace and its Install, including the failure suffix |
| `Pin` | retain the evaluated path without a native pin |
| `Unpin` | relinquish this hold without an end of the payload |
| `Arithmetic` | binary width-specific operation, section 12 |
| `Unary` | unary width-specific operation, section 12 |
| `Compare` | relation on the selected subject, section 12 |
| `Not` | `!x` |
| `Convert` | numeric conversion by rule, section 12 |
| `Bound` | unsigned Below fails on `i >= n`, Through on `i > n`. Use P0 `Bound`. Evaluate both inputs even when omitting a check. |
| `Find` | presence uses `has`. Required uses checked `get`. Optional uses one `get` with a missing branch. P0 `Find` excludes both bits set. |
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

One binding per published instance. Use the public signature at the boundary and `Body.result` inside. Ordinary gives a function, Task an async function, Sequence a factory or generator under [§34](../lowering.md#34-synchronous-step-objects) and AsyncSequence an async generator. Closure builds use the same forms except Constructor, excluded by P0 body form.

**Constructor(receiver).** For native classes follow [lowering §§1–2](../lowering.md#1-private-classes). For plain data emit an ordinary function with just the declared arguments. `Begin` creates its owned result slot. It is not the JS `this` parameter. Keep this slot across internal catches and pending returns. No synthetic Complete. Successful delivery after the finalizers returns that object. Use the escape actions of P0 constructor delivery.

For `this.b = B(); this.a = A(); this.c = C()` write stores to the reserved object as each call succeeds. If C throws and escapes, end a then b, with no whole hook. Replacing b after a keeps b's old rank. Failure after c has arrived calls the whole hook before its remaining parts. A handler inside can still use the receiver.

## 4. Order of reading

Bind InputSlot and CaptureSlot at entry. Use `let` for mutable localSlot, a single binding for constantSlot and a fresh temporarySlot per scope entry. Hold loopSlot across rounds and resultSlot through delivery or loss. Use slot names only for spelling. All roles of Origin are source marks. In particular ImplicitCopy is no independent permission to elide work.

Request `nesting(verified, Ordered)` once per body. Read `at(site)` for each ordered JS operand. Nest only a granted `here` suffix. Save earlier siblings before a named operand. Keep the original temporary on null. Apply `original` independently through the listed `via` operations, preserving checks, conversions and ends. Omit silent unused results only with `spares`. Keep reached calls.

For `f(first(), next())` with an owned first argument, bind `const a = first()` and protect it through `next()`. Once control enters f the caller cannot end a for an invocation failure. Keep callee and receiver evaluations before actuals. For `xs[i()] += g()` save the base and index and read the old element before g. Follow P0 call order.

## 5. Calls and results

Use the target of P0 `Call`. InstanceId selects a constructor, a method or a function. ExternalId binds a provider adapter. SlotTarget uses section 7. ValueTarget invokes its saved value, including when known identifies an instance, closure or external. A null known needs no lookup. BuiltInTarget selects the following form with its closed type. Use [part 3](03-loans-and-releases.md) for address arguments and result keys, even for an ignored result. The caller reads a result only on delivery.

Use P0 “Steps of built-in calls” and “Results” for every row. [Part 2](02-values.md) supplies native forms, section 13 patterns and [part 6](06-libraries.md#10-unknown) Unknown.

| Built-in | JS form |
| --- | --- |
| `builtShared` | share or shareAcross |
| `builtAtomic` | createAtomic or a local word |
| `builtMutex` | createMutex or createMutexAcross |
| `builtError` | Failure with captured text |
| `builtErrorText` | error.message |
| `builtWeaken` | weak claim without strong retention |
| `builtUpgrade` | upgrade or upgradeAcross |
| `builtLoad` | Atomics.load or local read |
| `builtStore` | Atomics.store or local write |
| `builtLock` | lock or lockAcross with owner test |
| `builtCount` | length, count or size |
| `builtAdd` | push or addByte |
| `builtInsert` | splice or insertByte after Bound |
| `builtAppend` | copying append with extra capacity count |
| `builtAppendOwned` | transfer append and empty the source |
| `builtPop` | present test and pop |
| `builtRemove` | checked splice or removeByte |
| `builtExchange` | two checked indices and swap |
| `builtClear` | detach then drain via Shorten |
| `builtReserve` | reserve bytes, no instruction for engine capacity |
| `builtResize` | grow with copies or Shorten detached tail |
| `builtPart` | checked slice descriptor |
| `builtPartToChange` | checked mutable slice descriptor |
| `builtMap` | new Map() |
| `builtSet` | new Set() |
| `builtGet` | copy from a hit cell |
| `builtPut` | put with Shorten on a hit |
| `builtReplace` | replace and return prior payload |
| `builtTake` | take and remove cell |
| `builtInclude` | include with presence test |
| `builtExclude` | delete stored key |
| `builtFound` | read presence of saved entry |
| `builtJoin` | join or joinPart |
| `builtIsEmpty` | empty string test |
| `builtByteCount` | countBytes |
| `builtCharacterCount` | countCharacters |
| `builtCompare` | compareText |
| `builtContains` | includes |
| `builtStartsWith` | startsWith |
| `builtEndsWith` | endsWith |
| `builtSplit` | splitText |
| `builtReplaceAll` | replaceText with literal replacement |
| `builtTrim` | trimText |
| `builtUpper` | toUpperCase |
| `builtLower` | toLowerCase |
| `builtToBytes` | encodeText |
| `builtStart` | startOf |
| `builtEnd` | endOf |
| `builtFind` | findText with optional checked position |
| `builtFindLast` | findLast or presence by [§19](../lowering.md#19-presence) |
| `builtSlice` | sliceText or proved offsets by [§17](../lowering.md#17-positions) |
| `builtOffset8` | byteOffset |
| `builtAt8` | placeAtByte |
| `builtOffset16` | placeIn |
| `builtAt16` | placeAt |
| `builtAfter` | afterText |
| `builtNext` | nextPlace |
| `builtPrevious` | previousPlace |
| `builtCode` | codeAt |
| `builtParse` | format reader in part 2 |
| `builtFromCode` | textOfCode |
| `builtFromBytes` | strict decodeText |
| `builtRegExp` | createPattern |
| `builtTest` | reset lastIndex and call the native test |
| `builtMatch` | search |
| `builtMatches` | matches generator with owned inputs |
| `builtSwap` | swap |
| `builtSwapAll` | swapAll |
| `builtRewrite` | rewrite with callback and partial output |
| `builtRewriteAll` | rewriteAll with callback and partial output |
| `builtDivide` | divide |
| `builtMatchText` | match[0] |
| `builtMatchStart` | matchStart |
| `builtMatchEnd` | matchEnd |
| `builtGroup` | groupText |
| `builtGroupStart` | groupStart |
| `builtGroupEnd` | groupEnd |
| `builtNamed` | namedText |
| `builtNamedStart` | namedStart |
| `builtNamedEnd` | namedEnd |
| `builtUnknown` | tagged value |
| `builtAsText` | text tag or null |
| `builtAsTruth` | truth tag or null |
| `builtAsNumber` | exact projection per P0 `AsNumber` |
| `builtIsAbsent` | test absence tag |
| `builtReplaceValue` | read old then store incoming |

## 6. Function values

P24 `inside` permits local storage. JS lexical capture also works on escape. Emit an arrow for Ordinary or an async arrow for Task. Part 15 excludes yielding arrows. Read each prepared capture slot once into a fresh lexical binding at ClosureBuild. Never read the source path again. A change capture keeps its base and saved key, including when nested. Reentering the round creates a fresh binding. For `() => row[i]` keep the supplied index even if i is later assigned.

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

## 7. Interface values

Read class and implementations from `delivery(id)`. Use [lowering §4](../lowering.md#4-interface-delivery) first. The following table convention applies to the remaining interfaces. For every requirement use `$mN` on the prototype by `SlotTarget` position at declaration and call. Names `value`, `release`, `step` and `then` cannot collide. `inside` never licenses a new delivery or owner.

    function Circle_view(value) { this.value = value; }
    Circle_view.prototype = { $m0: draw, release: close };

    const shape = new Circle_view(circle);
    shape.$m0(shape.value, 3);

Change uses the address convention in part 3. Keep the original pair for a mutable loan of existing interface storage. A class loan cannot create a mutable interface view. An owning box can pass its own value field by address. A read needs only its value. Use the delivery's actual end for an owner. A borrowed view never ends its referent.

Use one constructor per delivery. J9 found this faster than a `__proto__` literal or an indirect table for calls seeing few classes. A table in a field wins at eight classes. Keep one layout to avoid a second calling convention.

## 8. Control flow

Before writing, walk the checked blocks iteratively. Count the root as one and a child block, including a closure body, as one more. Skip a device-only closure without a JavaScript body. Give JS_LIMIT at the operation opening a block beyond 384. Successive alternatives share a level. If the last reached operation in the no block of Choose is another Choose, count that operation at the level of the first one. Its test preparation, arms and other nested blocks keep their usual depth. A switch can have many cases at one source level.

Follow that same chain iteratively when writing. Save the test, completed yes arm and origin of each choice. Enter its no edge once and write the preceding operations there before the next test. Finish choices from the last back to the first. Restore each origin and join the arms exactly as for one Choose, including values, transfers and changes on completion. Keep the parent's mark and cleanup context across each child. Part 1 covers printing.

Scope uses a lexical block with flags initialized on entry. Use [lowering §§5–8](../lowering.md#5-loops) for headers, placement, choices and callable ends. A remaining Choose uses `if` and a remaining Loop uses a labelled loop with a step block. Protect uses `try` and its actual handler or finalizer or both. Leave prepares ReturnExit, ThrowExit, BreakExit or ContinueExit and follows left. Use [part 3](03-loans-and-releases.md#7-releases) before dispatching to any destination.

Use `arrival(route)` and P0 “The complete way out”. `continuations(protect)` bounds the possible finalizer entries. Dispatch only the actual Waiting. Bind actual parent and outer links per activation. Keep distinct cases for Normal, Returning, Raising, Breaking, Continuing and ClosingBody with or without an error. A native transfer carries the case for free if it already executes the supplied work. Otherwise keep a local selector and the live payload. Use block labels and branches over those cases only. No scan of surrounding handlers.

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

## 9. Loops over values

Read `request(loop)`. Null keeps the ordinary body and step, including calls on user Indexed. Otherwise take that Advance and switch on Item. P0 “Traversal” establishes the structure. Emit the preparation once, including an empty source. Enter fresh round storage for each request. Preserve the completed bindings and the ended block. A native loop test may stand for the exhausted break only if it performs that route's work. Emit any remaining exhaustion actions on the done branch, with the empty round initialized.

| Item | Native loop with prepared source s | Current binding |
| --- | --- | --- |
| Element | `for (let i=0, n=s.length; i<n; ++i) { const at=i; use(s[at]) }` | array or ordinary list. For bytes use count and data. For a slice use count and `s.data[s.start+at]`. |
| Entry | `for (const e of s.values()) { use(e.key, e.value) }` for a map, `for (const k of s) { use(k) }` for a set | e is the saved map cell. Keep it through `finally`, including on continue or break. A set's present position yields only the key. |
| Scalar | [indexed traversal](../lowering.md#18-characters) | a supplementary character gives one uint32 |
| Produce, waits false | `for (const x of s) { use(x) }` | owned item, subject to the close rule below |
| Produce, waits true | `for await (const x of s) { use(x) }` | owned delivery or suspension, as in part 5 |

Here `use` stands for actual reached bindings and body. Keep the current position separate from the next request. A round finalizer can read the same entry after a pending jump. Never prefetch. Apply the supplied item ends before any source end. Only Produce has a producer to close. Continue to this loop makes no return request.

If automatic iterator return does not implement exactly that action and its failure precedence, expand only the native iteration syntax. Use `for (;;) { const r = it.next(); if (r.done) break; const x = r.value; … }` with `await it.next()` for waits. Preserve each route at its branch. A successful request restores the producer before binding the item. Call return only at the end for a still-owned producer. A rejected request consumes it. In particular synchronous body and close failures require the close failure, unlike native IteratorClose. [Part 5](05-tasks-and-threads.md#8-async-sequences) covers the async collision.

## 10. Taking values apart

Unpack uses local bindings in layout order, even for ignored owners. UnpackList saves the requested count, scans live positions once and routes them by P0 `UnpackList`. Fill missing named list positions with null. Keep the skipped owner distinct from the unclaimed partition. Only the latter is ended here. Split reads its prepared cut and creates both descriptors on success. Keep the shared base at the saved offset. For a shared field use the selected MemberField position.

## 11. Errors

Apply [lowering §25](../lowering.md#25-language-errors). Throw the same Error subclass for a check and for builtError. Name the class Error so Node prints the P0 error line. `fault.mjs` maps every check to P0 “Language faults”. Keep origin and span outside the message. `if (i >= n) bounds(op, site, start, end)` gives exactly “The index is out of range”.

Capture a foreign error at synchronous receipt or the delivering `await` (part 5). `errorFrom` returns a Failure unchanged. Otherwise take the provider text with `toWellFormed()` once and make a new Failure. Never retain a mutable foreign message as the record. Preserve delivered errors through callbacks, ends and rethrows. `builtErrorText` reads only message.

## 12. Numbers

Use P0 “Scalar operations” in operand order. Never reassociate. Use separate multiply and add or subtract and native floating power within P0 “Where targets may differ”.

| Field | JS |
| --- | --- |
| Int8, Int16, Int32 | sign extension, including `x \| 0` at 32 bits |
| UInt8, UInt16, UInt32 | masks, `x >>> 0` at 32 bits |
| Int64, UInt64 | [Modular chains](../lowering.md#24-modular-arithmetic) use bigint with `BigInt.asIntN` or `BigInt.asUintN` |
| Float16, BFloat16, Float32, Float64 | binary16 rounding, rounded high 16 bits of binary32 with sticky bits retained, binary32 rounding, native number respectively |
| Add, Subtract, Multiply | `+`, `-`, `*`. Use `Math.imul` for a low 32-bit product. |
| Divide, Remainder, Power | truncated division, `%`, exponentiation by squaring for integers. Native `/`, `%`, `**` for floats. |
| BitAnd, BitOr, BitXor, Complement | width-specific bit operations |
| ShiftLeft, ShiftRight, ShiftRightUnsigned | shift after the count check. Sign or zero extend by P0 shift type. Mask to unsigned width first for logical right shift of signed values, including bigint. |
| Positive, Negate | identity and unary minus |
| Exact, Wrapping, Checked, IEEE | preserve exact value, reduce width, check before narrowing, or round once in the named format |
| Preserve, IntegerModulo | identity, or narrow by selected policy |
| RoundInteger, TruncateOrFault, RoundFloat | round exact integer directly, test finite truncated value against exact bounds, or round from the actual input format |
| Equal, NotEqual, Less, LessEqual, Greater, GreaterEqual | strict equality, strict inequality and native order operators. Numeric uses selected domain. Position checks text before offsets. Truth, Text and Identity have no ordered case. |

Use exact bigint intermediates wherever JS number would lose an integer bit before a check. Limit power intermediates by reducing each product or checking the required products. Normalize integer zero. For narrow floats use a direct rounding helper where double rounding can change the answer. Decompose the operands and retain guard and sticky bits, including subnormals. Preserve negative zero, infinities and NaN. No implicit conversion through a narrower format.

## 13. Regular expressions

Use P0 “Language faults” and “Results” with native Unicode RegExp.

| | Form |
| --- | --- |
| `RegExp` | an object `RegExp` of JavaScript with the flags of the program and `d`, `g` and `u` |
| `Match` | the array that `exec` gives. It has the text that was searched, the groups and their places, and nobody changes it. |

- **Literal.** Use the checked Pattern expression and flags. Escape delimiters and line breaks for a JS literal or pass the expression as a quoted string. Never recover a source spelling.
- **The place** in the object, `lastIndex`, is set immediately before each `exec`. An operation that goes on after a match keeps its own place, and moves it on before it calls the program. So nothing is read from the object later.
- **`exec` gives a new array each time**, so a match needs no copy. A group that took no part is `undefined` there and becomes `null`. The names are looked up as own fields, because a match that goes to another thread gets an ordinary object for them.

| Operation | Output |
| --- | --- |
| `r.test(t)`, `r.find(t)` | [reset then test](../lowering.md#20-pattern-test), `search(r, t, 0)` |
| `r.find(t, from)` | `search(r, t, placeIn(t, from, …))` |
| `r.findAll(t)` | `matches(r, t)`, a generator |
| `t.replace(r, by)`, `t.replaceAll(r, by)` | `swap(t, r, by)`, `swapAll(t, r, by)`. Keep replacement text separate from a callback. With a function use `rewrite` or `rewriteAll`. |
| `t.split(r)` | `divide(t, r)` |
| `m.text` | `m[0]` |
| `m.start`, `m.end` | `matchStart(m)`, `matchEnd(m)`: a `Position` of the text that was searched |
| `m.group(n)`, `m.groupStart(n)`, `m.groupEnd(n)` | `groupText(m, n, …)`, `groupStart(m, n, …)`, `groupEnd(m, n, …)`. For a name `namedText`, `namedStart` and `namedEnd`. |
| `new RegExp(t, flags)` | `createPattern(t, flags)` |

Implement P0 `Swap` and `Rewrite` families by appending original spans and literal or callback text. Keep the search cursor separate from the output position. Follow `Divide` with a piece cursor. Native substitution strings and native split with captures would change results.

**Reader.** Use the same pattern reader for dynamic arguments as for literals. Only compile a checked pattern. No host exception text can replace the reader's first reason. Use the engine for the entire checked pattern vocabulary.

## 14. Tests

1. Use published programs with one case per operation and built-in, including unreachable branches and an end-only handler.
2. Check effect traces for calls, traversal, failed replacement, constructor loss and pending transfers.
3. **Numbers.** Every operation, type and policy with limits and random bits, compared with exact arithmetic on `bigint`.
4. **The interpreter of the frontend.** `test/evaluate/evaluate.test.mjs` writes random bodies with every operation that the compiler can compute, and with scopes, owners, loops, handlers and finalizers. Each runs in `@evaluate/*` and, emitted, in Node. Events, values and faults must be equal. The test prints its seeds. `test/support/writer.mjs` writes the control and the owners, also for the test of the releases.
5. **Interface values.** `interfaces/through-values` of the shared corpus: calls and changes through an interface, a generic class behind one, and the release of what is behind one.
6. **Patterns.** `test/runtime/runtime.test.mjs` and the shared cases of `patterns`.

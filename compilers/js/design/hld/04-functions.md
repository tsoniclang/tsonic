# 4. Functions

Read the shared [typed body](../../../shared/design/hld/bodies.md) by domain and body number. Its signature, declarations, children, ordered uses, events and exits are complete.

## 1. Files

| File                                          | Responsibility                                                                       |
| --------------------------------------------- | ------------------------------------------------------------------------------------ |
| emit/body, emit/frame/source                  | one body and a direct read by its selected number                                    |
| emit/frame/bindings, emit/frame/events        | native homes and direct context reads                                                |
| emit/expressions/expression                   | expression family and operand uses                                                   |
| emit/expressions/inputs                       | which inputs of a call need no copy                                                  |
| emit/expressions/places, bounds, construction | location, check and installation                                                     |
| emit/expressions/calls, closures              | transfer, invocation and capture                                                     |
| emit/expressions/machine, instruction, list   | [machine dispatch](10-machine.md) and native primitives                              |
| emit/statements/statement                     | statement family and control constructs                                              |
| emit/statements/iteration, stores, exits      | request, install and transfer                                                        |
| emit/cleanup, emit/suspension                 | [remaining work](03-loans-and-releases.md) and [resumption](05-tasks-and-threads.md) |
| emit/values, emit/adapters                    | [native values](02-values.md) and type-specific helpers                              |

## 2. Typed forms

Dispatch once by the supplied kind. The [expression](../lld/src/emit/expressions/expression.ts) and [statement](../lld/src/emit/statements/statement.ts) signatures name a writer for every form. Keep the mark on a child even when its text belongs inside the parent's statement.

| Expression                          | Native form                                                               |
| ----------------------------------- | ------------------------------------------------------------------------- |
| Literal, Read, Projection           | literal, reference, member or element                                     |
| TypeTest, Cast                      | discriminant, numeric conversion or selected delivery                     |
| Scalar, Negate, Compare             | selected operator with normalization and checks                           |
| Prefix                              | ordered effects, then result at the same execution point                  |
| Conditional, ShortCircuit, Coalesce | conditional, boolean operator or nullish test with unchosen work excluded |
| Construct, Fill, Interpolate        | [receiver, array or text](02-values.md)                                   |
| FunctionValue, Call                 | selected binding, lexical function or invocation                          |
| Start, Wait                         | [task start, background handoff and wait](05-tasks-and-threads.md)        |

| Statement                                                   | Native form                                                                               |
| ----------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Sequence, Evaluate, Declare                                 | block, expression statement, lexical declaration                                          |
| Destructure, PatternCheck, Split                            | bindings, conditional check, paired views                                                 |
| Store, Update                                               | selected location and [replacement](03-loans-and-releases.md#6-moves-stores-and-exchange) |
| Branch, Choose                                              | if, switch or ordered decisions                                                           |
| Loop, Traversal                                             | loop with selected phases, request or indexed access                                      |
| Protected                                                   | try, catch and finally                                                                    |
| ReturnValue, ThrowValue, BreakLoop, ContinueLoop, CloseBody | direct or pending transfer                                                                |
| Offer                                                       | yield and the selected delivery                                                           |

## 3. Instances

Use one ES binding per selected host number including each bound variant of a helper. Keep its public contract at the boundary and `SelectedBody.signature` and `form` inside. Ordinary gives a function, Task an async function, Sequence a generator and AsyncSequence an async generator. [Part 5](05-tasks-and-threads.md#2-the-frame) gives the exact exceptions. A closure has a separate definition.

**Constructor receiver.** For native classes follow [private classes](02-values.md#private-classes). Plain data uses an ordinary function with the declared inputs. Keep one owned receiver across internal catches and pending returns. Initialize only the supplied positions and deliver that same object on success. Write the final return only if control reaches the end of the body.

For `this.b = B(); this.a = A(); this.c = C()` write stores to the reserved object as each call succeeds. If C throws and escapes, end a then b, with no whole hook. Replacing b after a keeps b's old rank. Failure after c has arrived calls the whole hook before its remaining parts. A handler inside can still use the receiver.

### Methods

Place a selected receiver body on its class when the receiver is the object, the binding can stay a receiver at its uses and no caller needs an independent function. Bind input zero to `this` and evaluate it once before the actuals. For example `p.read(n)` passes n as the first written argument. Keep the hidden result key last. An arrow can close over the receiver. A detached call must retain its evaluated receiver. Keep free functions for static and independent calls, exposed and provider conventions, address receivers and uses requiring a callable binding.

The clone selected for a list resize is a callable binding. Keep it as a free function even when every other use has a receiver. The list supplies the seed. When the selected clone also needs the executor, capture the caller's executor and supply it after the seed. A failed clone leaves the previously installed prefix intact.

Use the selected instance identity. Allocate one stable property per specialization and overload. Reserve all field and auxiliary names. Do not introduce `then`, `constructor`, `__proto__`, inherited object hooks or runtime entry names on the prototype. Keep a conflicting operation as a separate function when its spelling cannot be used. Never let promise resolution call a source method.

## 4. Order of reading

Name a home from the selected binding. Reuse the parameter itself unless a second
location has distinct storage duties. Keep a single read in place when intervening
effects, checks, writes and lifetime cannot change the result. For a required save
use the selected expression origin or the specific JavaScript storage role. Names
never establish that two evaluations are interchangeable.

Assign parameter, capture, implicit and local homes in `SelectedBody.bindings` order. Declare at the owning child. Choose const for one value, let for a changing binding and a stable cell for an address. Preserve per-iteration lexical identity. A binding name is only a spelling hint.

Read each Use at its parent. Evaluate callee, receiver and arguments in order. Respect `observe`, `save`, `activation`, `last` and `handoff` separately. Before appending a later child's statements, bind the outstanding earlier expressions in order. Keep conditional prefixes local. No later statement may move a saved selector or change an earlier observation.

For `f(first(), next())` with an owned first argument, bind `const a = first()` and protect it through `next()`. Once control enters f the caller cannot end a for an invocation failure. Keep callee and receiver evaluations before actuals. For `xs[i()] += g()` save the base and index and read the old element before g. Follow P0 call order.

### Expressions and names

Use the source name subject to part 1 §6. Keep an unnamed native value inline only if no required save, intervening evaluation, end or escape separates it from consumption. For a location result take base and key in order. Retain the original site on a check or conversion inside a larger expression.

`Use.save` names the home in which later work finds the operand again. It does not by itself ask for a JavaScript name. Write the declaration only when one of these reads the home: a statement between the evaluation and the use, an end of the value, a loan of the home, or a second use.

| Operand | Written form |
| --- | --- |
| A loan of a whole owned local, of an input or of an unnamed loan | the name that exists already. The loan forbids a replacement of its source, so the name stays valid as long as the loan. |
| The place of `replace(x, value)` when `x` is a local without a cell | none. The place is the variable itself, and a name for it would be a copy that takes the store. The loan keeps the later inputs from changing `x`. |
| A literal, or a constant name | itself |
| A copied or moved value whose type has no observable end, at a consumer that takes the operand whole | the expression in the place of the operand. Consumers are a declaration, a store, a field of a construction, an operand of a scalar or comparison, a part of an interpolation and an input of a call. A consumer that writes a statement before its use names the operand first. An operand that only reads names, members and elements needs no name before statements that only check a bound: they change nothing, and the reading has no effect of its own. |
| A new value that is lent to a call, if the result of the call holds no loan, the type has no observable end and the callee takes no location | the expression in the place of the input. The loan ends with the call. |
| The old value of an exchange that a declaration of a constant takes | that constant, declared between the reading and the writing of the place |
| A part of a decomposition whose only reader is one of the declarations that follow directly | the local of that declaration, declared by the decomposition |
| The item of a cursor without a name of the author | the constant that holds the result of the step |
| Everything else | a declaration of the home |

Inputs with a loan content and unnamed loan homes never change, so their names can be repeated. This also holds for the base and the key of an input that the body replaces: the store goes to the place, not to the two names. A measured length is read by its own check alone and stands in that check. Assignment through such a loan writes to its location and not to the name.

The place of a loan has its key as text when it is a field. A key that is a valid name is written as the member `this.count`, every other key in brackets.

Declare a local without an initial value at its first store if that store is the next statement and has no condition. This includes a first store in a nested scope that needs no block of its own. The local is a constant if nothing else changes it. The same holds for a home without a name of the author. `Tree` records the bindings that an assignment targets, so the printer can choose the word when the body is complete. A local that the author declared with `let` and an initial value keeps its word.

A single-read list push evaluates its receiver and value as native call arguments. Preserve a save before a later argument with intervening work or a protected transfer. A dense empty list needs no element copy. A record literal keeps layout order. Only independent scalar reads and arithmetic without a fault may be reordered after their source-order prefixes.

A borrowed receiver follows the same rule as an explicit parameter. A keyed loan or a formal never replaced by the body keeps its native name. An active traversal loan of a whole owned list may reuse its local for repeated index reads. This says nothing about the elements. A native iterator still requires the shared traversal stability proof.

For a copied indexed read, a nested projection consumed immediately or a simple assignment, a plain local selector can name its own index through the check. Keep the check, its location and its failure path. Use this form only when selector evaluation, measuring the length and the successful check have no other work. A native assignment evaluates its address before its right operand. If a prefix statement, a displaced value or a conditional store intervenes, retain unstable coordinates before the intervening work. Checked scalar arithmetic in an intervening constant cannot change a name on its successful path.

A whole exchange names its place directly. A local without a cell is its own place.

### Copies of inputs

For a direct host instance combine the selected input's sourceUnchanged and the formal's readOnlyInput. Only a copied value without release work may rely on this proof. Retain the observation, save, conversion and handoff events. Shared owns the proof, including other arguments and possible aliases.

A fixed scalar task input and its initial unboxed home can share one native binding. A replacement, distinct location, cell or release obligation keeps separate storage.

For `see(b.p)` write `see(b.p)`. For `both(p, change(p))` copy the first input.

## 5. Calls and results

Read `Invocation.target`. An instance gives a function, method or constructor. An external uses its single validated link. For a value or requirement use the selected suppliers and the calling convention of sections 6 and 7. Preserve a terminal edge. A hidden executor follows [part 5](05-tasks-and-threads.md#10-threads).

Every intrinsic call has one `MachineTarget`. [Part 10](10-machine.md) owns its complete dispatch. Pass the checked receiver first, followed by its ordered runtime inputs. Keep earlier owners protected through every later evaluation. Commit the result only on success. Use the supplied change and failure routes for a partial transfer or a failed end.

An imported receiver already has a selected function and an input mode. A projected update calls the read or change method once. Retain its loan for the entire operation. A user cursor uses a normal loop, a call to advance, an absence check and a new binding per successful round.

## 6. Function values

Read `FunctionValue.captures` once in order. Use an arrow for Ordinary and an async arrow for Task. Capture a changing lexical variable directly when its native location is sufficient. Share the address cell with every loan when one is required. Bind a snapshot at creation for a value capture that can diverge. An escaping capture keeps its selected support. An environment-free callable can use the selected function binding.

Attach a `release` method only for an environment needing visible cleanup. For two such captures use `try { end(second) } finally { end(first) }` when these are the supplied actions. A recursive end uses the work list in part 3. For a repeatable closure the environment remains live across an invocation.

### Consuming invocation

Read the consuming mode on the selected callable type for the body, before
any conversion at delivery. A conversion from a repeatable function to a
consuming type keeps the existing value and release method. Its single
source payload requires no union construction. Use the prepared owner
of a callable target. The caller evaluates and takes that owner before the first
argument. Do not read the source position again, including after a wait.
Follow the checked release on failed preparation and cancellation. From
the invocation on the call owns the value, and the shared compiler plans
no end for it. A repeatable body delivered through a consuming type
retains its ordinary captures for the whole call. So the call ends that
environment itself, in a native `finally` around the invocation:
`try { action(); } finally { action.release?.(); }`. It writes that end
only if a repeatable environment with a release duty, or a value from
outside of the program, can supply the consuming type. `layout/suppliers`
answers this once for each type from the callable links of the shared
compiler. A known closure of a consuming type never needs it. A body of
an async function reads no capture of a repeatable environment after its
first wait, so the end can stand directly after the call.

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

Use the selected delivery for an incompatible interface. Emit one ordinary constant table per delivery, shared by its values. Private member names use the checked requirement position. Pass the receiver explicitly to these free functions. The wrapper has only data properties.

    const circleMethods = { draw: draw, release: close };
    const shape = { value: circle, methods: circleMethods };
    shape.methods.draw(shape.value, 3);

Use the requirement name at the contract position for the table and the call.
Resolve overloads and conflicts with `release`, `step`, `then` and `__proto__`
in the same order on both sides. Position selects the operation even when its name
must change.

Evaluate the wrapper once. Pass a mutable loan as the original base and key, including a replaceable value field. A read passes the value. Use the delivery's actual end for an owner and preserve the backing for a loan. Never install a method by mutating a prototype. See J9 for past cost observations. Measure this form with the same workloads.

### Interface delivery

Use the concrete receiver directly when every selected delivery of the closed interface agrees on each slot's property, signature, passing convention, identity and end. Call the actual declared class method. For a unique compatible implementation the selected free function may take the concrete object directly. Drop the view allocation only when the same receiver can flow through every use. Keep borrowed and owned duties distinct.

A change of interface guarantees passes the same value. Check every delivery at every receiving view supplied by shared dispatch. If one view requires a table, use that representation on both sides of each connected conversion. The method table and receiver keep their original delivery identity. This choice concerns JavaScript representation only. Shared dispatch owns the supplier set.

Otherwise use part 4 §7 for the entire interface. Retain the table for exposed slots, adapters, address requirements, incompatible methods and dynamic cleanup. A free function installed in a delivery receives the explicit receiver. Never turn a member into an unbound JS function. Neither a shared spelling nor one observed call site proves agreement.

## 8. Control flow

Use native blocks and transfers whenever they preserve the [selected exits](03-loans-and-releases.md#7-releases). Keep any return value whose loss is observable through the pending finally. A catch binds the delivered error only on a handler edge. A return, break or continue cannot leave a finalizer. A throw in a finalizer follows its own selected failure and replaces the pending transfer. An await in a finalizer uses ordinary suspension under CLOSE01. A yield in a finalizer is refused by FINALLY02 unless it belongs to another function. A yield in a protected body or handler uses ordinary suspension. A close does not enter a skipped handler. Carry breaks and continues to the supplied destinations when they leave a loop or switch outside the finalizer, labelling an enclosing native loop when required.

### Choices

Read a Choose subject once. Write a switch for compatible strict keys, ordered arms and a matching miss. Preserve source evaluation of nonconstant keys. Use ordered branches where guards, equality or arm work require them. Evaluate a short circuit's right side only on its edge. Use `??` only when the represented absence agrees, including present nullable payloads.

## 9. Loops over values

Bind `Traversal.source` once. The iterator of a library iterable gets a name of its own, also where the collection stands for the owner of the traversal. Follow `protocol`, `request`, `item`, `deliver`, `exhausted`, `waiting` and `close`. Use a native iterator only when the selected stability, item access, request and end semantics agree with JavaScript. Otherwise index the saved backing, offset and logical limit. Keep a captured index stable. Respect Lend, CopyValue and MoveValue. A cursor calls its actual `advance` and tests absence separately from the payload.

For a producer use a single next per request, optionally awaited. On explicit iteration, test `done` before binding `value`. Restore the producer only on successful delivery. End a live item before the source. A same-loop continue never closes the producer. A rejected request consumes it. Write `for (const x of range(n))` or `for await`. Its IteratorClose waits for the end and reports its failure at a break, a continue of an outer loop and a return. After a failure of the body it would keep that failure, but the last failure has to win. So use explicit iteration if the close can fail, and if other explicit work follows the end of the source on some way out. An end that the cleanup projection gives as a graph of steps also stays explicit. [Part 5](05-tasks-and-threads.md#8-async-sequences) covers async precedence.

### Loops

Use `Loop.initial`, `test`, `testAfterBody` and `step` directly. Put an expression in a header only at its indicated phase. Keep a statement prefix inside the repeated test. Use ordinary break and continue for the nearest native target. A switch intercepts a break but does not intercept a continue. Keep the authored label and an outer target. A traversal exit that must bypass exhaustion targets its enclosing labelled group. A continue must run the selected step or post-test. Use a labelled block around the body if statements must precede that phase. A continue leaves with its own ends, so `onContinue` belongs to the completed body and stands inside that block. Never invert a comparison that admits NaN.

Write the header of a counting loop as `for (let i = 0; i < n; i = i + 1 | 0)`. The step stands in the header if it is one expression without statements before it. Then a source `continue` is a native `continue`. The initial declaration stands in the header if it is one variable and no closure captures it, because JavaScript gives each round a variable of its own. In every other case the initial statement stands before the loop and the step at the end of the body. A step always reduces its result to the selected width. The engine removes the reduction where the range allows it.

### Characters

Visit the saved text by code point. A UTF-16 index advances by two for a code point above 65535 and one otherwise. Read `codePointAt` once per item and advance before the next request, including after continue.

## 10. Taking values apart

Evaluate `Destructure.source` once. For a dense ordinary array with direct declarations, compatible native iteration, identical rest copying and no intervening work, use `const [a, ...rest] = xs`. Otherwise visit parts in order, preserving selectors, defaults, field positions, bindings and acquire events. A hole cannot acquire a value. Run a separate PatternCheck exactly at its statement position. An exclusive length fails for `i >= n`, an inclusive one for `i > n`. Always evaluate the bound and index once. Respect Proven, AlwaysCheck and TestOnly.

For Split evaluate the boundary once. Deliver the two views with their prescribed mode, backing and offsets. For a shortened owned range publish the new length at the selected instant and end the detached interval in descending order.

## 11. Errors

Apply [language errors](#language-errors). Throw the same Error subclass for a check and for `ErrorAction.Error`. Name the class Error so Node prints the P0 error line. `fault.mjs` maps every check to the language fault rules. Keep the origin and span in the compiler. `if (i >= n) bounds(op)` gives exactly “The index is out of range”.

Capture a foreign error at synchronous receipt or the delivering `await` (part 5). `errorFrom` returns a Failure unchanged. Otherwise take the provider text with `toWellFormed()` once and make a new Failure. Never retain a mutable foreign message as the record. Preserve delivered errors through callbacks, ends and rethrows. `ErrorAction.Message` reads only message.

### Language errors

An in-place check invokes its throwing fault helper once. For example `if (i >= xs.length) bounds("Index")`. Keep `throw e` for a value, including a saved final failure. Retain handler selection, foreign conversion, unread-result loss and the order of ends in [part 4](04-functions.md#11-errors). A later failing end replaces the earlier failure.

## 12. Numbers

Use the selected unary operation and its own check. For integer arithmetic only a zero divisor or a shift count outside the width can fault. Integer-to-integer conversion wraps. Float-to-integer conversion retains its own finite and range check. Preserve every checked call in a package that offers fallible arithmetic.

Use the checked scalar operations rules in operand order. Never reassociate. Use separate multiply and add or subtract and native floating power within the permitted target differences.

| Field                                                   | JS                                                                                                                                                                                                                                                                                       |
| ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Int8, Int16, Int32                                      | sign extension, including `x \| 0` at 32 bits                                                                                                                                                                                                                                            |
| UInt8, UInt16, UInt32                                   | masks, `x >>> 0` at 32 bits                                                                                                                                                                                                                                                              |
| Int64, UInt64, Int128, UInt128                          | [Modular chains](#modular-arithmetic) use bigint with `BigInt.asIntN` or `BigInt.asUintN`                                                                                                                                                                                                |
| Float16, BFloat16, Float32, Float64                     | binary16 rounding, rounded high 16 bits of binary32 with sticky bits retained, binary32 rounding, native number respectively                                                                                                                                                             |
| Add, Subtract, Multiply                                 | `+`, `-`, `*`. Use `Math.imul` for a low 32-bit product.                                                                                                                                                                                                                                 |
| Divide, Remainder, Power                                | truncated division, `%`, exponentiation by squaring for integers. Native `/`, `%`, `**` for floats.                                                                                                                                                                                      |
| BitAnd, BitOr, BitXor, Complement                       | width-specific bit operations                                                                                                                                                                                                                                                            |
| ShiftLeft, ShiftRight, ShiftRightUnsigned               | shift after the count check. Sign or zero extend by P0 shift type. Mask to unsigned width first for logical right shift of signed values, including bigint.                                                                                                                              |
| Positive, Negate                                        | identity and unary minus                                                                                                                                                                                                                                                                 |
| Exact, Wrapping, IEEE                                   | preserve the exact result, reduce modulo the integer width or round in the selected floating format                                                                                                                                                                                      |
| Preserve, IntegerModulo                                 | identity, or narrow by selected policy                                                                                                                                                                                                                                                   |
| RoundInteger, TruncateOrFault, RoundFloat               | round exact integer directly, test finite truncated value against exact bounds, or round from the actual input format                                                                                                                                                                    |
| Equal, NotEqual, Less, LessEqual, Greater, GreaterEqual | strict equality, strict inequality and native order operators. Numeric uses selected domain. Truth, Text, Identity and ExternalValue admit only equality and inequality. For ExternalValue compare the two values at the same checked closed external type using its specified equality. |

Use exact bigint intermediates wherever JS number would lose an integer bit before a check. Limit power intermediates by reducing each product at the selected width. Normalize integer zero. For narrow floats use a direct rounding helper where double rounding can change the answer. Decompose the operands and retain guard and sticky bits, including subnormals. Preserve negative zero, infinities and NaN. No implicit conversion through a narrower format.

### Modular arithmetic

Only a wrapping 64-bit or 128-bit sum or difference may absorb the final reduction of a nested wrapping sum, difference or product of the same domain. Require a nested operand with no observable intermediate result, save, check or transfer. For `a * b + c` use `BigInt.asIntN(64, a * b + c)` on signed inputs. Unsigned inputs use asUintN. These operations preserve congruence modulo 2^w at width w. A product always takes reduced inputs. For width w the magnitude of a partial sum of n products is less than n times 2^(2w). Do not grow intermediates by successive multiplies. Reduce before a shift, division, remainder, comparison, conversion, storage or any other use. Keep all operand and check order.

## 13. Library calls

Compile a slash literal as its published constant graph. The selected package owns interpretation of that data. Use the same call, binding and external paths as for any other package.

## 14. Tests

1. Use published programs with one case per operation and machine action, including unreachable branches and an end-only handler.
2. Check effect traces for calls, traversal, failed replacement, constructor loss and pending transfers.
3. **Numbers.** Every operation, type and policy with limits and random bits, compared with exact arithmetic on `bigint`.
4. **The interpreter of the frontend.** `test/output/evaluate/evaluate.test.mjs` writes random bodies with every operation that the compiler can compute, and with scopes, owners, loops, handlers and finalizers. Each runs in `@evaluate/*` and, emitted, in Node. Events, values and faults must be equal. The test prints its seeds. `test/support/writer.mjs` writes the control and the owners, also for the test of the releases.
5. **Interface values.** `interfaces/through-values` of the shared corpus: calls and changes through an interface, a generic class behind one, and the release of what is behind one.
6. Exercise a closed structural copy with a failed field hook and a projected change with an effectful key. Count calls and compare the release order with P0.

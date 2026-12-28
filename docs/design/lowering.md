# JavaScript lowering

The writer uses P0 bodies and P24 selection. A choice of representation covers every producer and consumer of the closed type. No choice changes the checked calls, native boundary, order of effects, addresses, fault sites or ends. An unknown use keeps the representation that carries the obligation.

## 1. Private classes

Use the selected constructor as the class binding for its closed owner. Name it from the class, with the ordinary module collision rule. Emit `new Ticket(id)` at a construction call. A constructor and its methods share the defining module. Distinct closed instantiations have distinct bindings. Keep records as literals and keep the data convention of part 2 for a class without a unique selected constructor, outside data, provider values and types that can lose their prototype. This includes nested values passed through clone, worker and shared-memory representations. A module export of an internal binding for another generated module does not expose a data type.

At Begin the receiver of a native constructor is `this`. Store each input at its checked position. Declare fields in layout order when a reservation is needed, including a computed key for `__proto__`. Never put input evaluations in field initializers. Preserve partial storage, completion and the original receiver through local handlers and delivery. A throw after b and a have arrived ends a before b. The whole hook runs only for a complete owner. A JS constructor returns its own receiver on ordinary completion.

A copy that needs independent storage must preserve the prototype and copy each field by its selected rule. Allocate without running the user constructor. If any construction, copy or transfer cannot keep that prototype, use the plain layout for the type throughout. Never add a class at a public entry to repair an incoming object.

## 2. Methods

Place a selected receiver body on its class when the receiver is the object, the binding can stay a receiver at its uses and no caller needs an independent function. Bind input zero to `this` and evaluate it once before the actuals. For example `p.read(n)` passes n as the first written argument. Keep the hidden result key last. An arrow can close over the receiver. A detached call must retain its evaluated receiver. Keep free functions for static and independent calls, exposed and provider conventions, address receivers and uses requiring a callable binding.

Use the selected instance identity. Allocate one stable property per specialization and overload. Reserve all field and auxiliary names. Do not introduce `then`, `constructor`, `__proto__`, inherited object hooks or runtime entry names on the prototype. Keep a conflicting operation as a separate function when its spelling cannot be used. Never let promise resolution call a source method.

## 3. Change inputs and hooks

Pass a stable class object directly for field mutation when the selected loan has no whole replacement, loss of its target, required address or incompatible caller. Apply the same decision at definition, call, reborrow and hook. For `inc(c)`, assignment to `c.n` changes the object. Assignment to c itself needs its location.

Use selected LoanFlow. Seed whole replacements, outside nodes and mandatory address conventions, including unknown calls and returned locations. Follow the supplied connections towards origins, including forwards through receivers, arms, slots, captures and calls. A reborrow of a whole referent after a target step still needs its address. Stop at independent storage. A changed field alone does not require a replaceable receiver. Keep base and key on uncertain paths. A drop hook that only reads or changes fields receives the object. Preserve the owner's remaining fields and the failure continuation after the hook.

## 4. Interface delivery

Use the concrete receiver directly when every selected delivery of the closed interface agrees on each slot's property, signature, passing convention, identity and end. Dispatch through the actual implementation on the prototype. For a unique compatible implementation the selected free function may take the concrete object directly. Drop the view allocation only when the same receiver can flow through every use. Keep borrowed and owned duties distinct.

Otherwise use part 4 §7 for the entire interface. Retain the table for exposed slots, adapters, address requirements, incompatible methods and dynamic cleanup. A free function installed in a delivery receives the explicit receiver. Never turn a member into an unbound JS function. Neither a shared spelling nor one observed call site proves agreement.

## 5. Loops

Ask P0 for the request of a loop. For an ordinary loop ask P24 `guard(code, nesting, loop)` with the placement used for that body. Move the supplied test into a JS header only at its indicated phase and only if its emitted statements reduce to one expression and the indicated exit. A body guard runs before the first iteration. A step guard in a do loop runs after each body, including a continue. Keep explicit control on null or when any additional work prevents the move.

For an element request, use the evaluated backing, offset and logical limit. Emit an indexed loop, for example `for (let i = 0; i < xs.length; i++)`. Do not consult a user-modifiable iterator. Use the index directly while stable. A loan, closure or action retaining an earlier position needs its original index. A continue reaches the checked step. Use the strict upper bound for the nonnegative traversal index. For an ordinary step, `i++` requires the same binding, a discarded result and proof that the increment fits. Preserve checked or wrapping arithmetic elsewhere. Do not invert a comparison that admits NaN.

## 6. Expressions and names

Use the source name for each surviving binding, subject to part 1 §6. Reuse a stable binding for an unchanged temporary. Use the actual expression at the granted P24 site. Keep the original mark, exact receiver and order of operands. Save an input if the callee, another read, a fault, a pending transfer or a live owner needs it. Give a return its expression directly where delivery has no intervening action. A native transfer needs no route or waiting variable whose value no handler reads.
Take a direct return through the same frame operation as other nested inputs. Take both base and key for an address, in order. A scope opened after the producer can consume a value prepared outside it. Adjust the scope boundary before emitting its transfer.

## 7. Choices

Only the shared `chain(program, code, nesting, choice)` in part 24 §5 decides which choices test the same stable place with distinct keys. Ask once for each uncovered start. Null keeps ordinary control. Write each original branch and exit in its own scope, including the final miss. Visit alternatives iteratively. Consume exactly the returned prefix for a native `switch`. Leave any following work in the default. No local search for equal operands.

Require a native strict equality with a literal on either side at every case, a direct miss between cases and arms with no risk of capturing a break aimed at an enclosing loop. Preserve the first operand evaluation and its mark. Use one block per case and break on normal completion. Keep ordinary control when a tag has no such native label, a conditional has become a value, a declaration intervenes or an exit could change target.

Keep only the reached arm on a constant condition. Preserve a scope around its declarations. A discarded strict comparison of pure operands has no action. Preserve evaluation of any effectful operands, calls, reads that can fail and checked faults at their original points.

## 8. Callable ends

Use an ordinary arrow for an environment with no physical end. Elide a probe only when every possible value at that end is known to have no release work. An unknown or exposed callable retains its probe. Snapshot moved captures on construction and release owned captures exactly once in checked order, including on abandonment without invocation. Keep the cell of a mutable capture. Share identical probe code where the calling convention and failure path agree.

## 10. Protected work

Use the projected actions from part 3. If no end remains, emit the body. If there is no body, emit the selected end once. With a single normal fallthrough and no possible failure, suspension, early exit or replacement, the same end can follow the body directly if bindings keep their scope. Retain the protected region on every other path that needs it. Evaluate the returned value before cleanup. Preserve loss, installation, close before delivery, last failure and the exact handler of a failed end.

## Dependencies and library calls

Use Node built-ins and our own code for the compiler, runtime, generated projects and libraries. The compiler uses Microsoft TypeScript to read declarations and join its build. No other third-party implementation may enter directly or through another dependency. A user can choose packages for their own program. Those choices add no dependencies to the target.

Use a native Node operation first. Write a missing pure calculation once in ets and compile it for each target. If the target cannot perform the operation, use a single common library written in ets, compiled to Rust by Tsonic and delivered for Linux x64 and Apple silicon. Each fixed entry name and its boundary conditions need individual review by core, including any Node addon. Report any required handwritten Rust as a gap in ets. No C.

Check the manifest and every package and dependency edge in the lock, including local links and transitive packages. List every name. Refuse unknown packages, aliases to outside packages and missing dependency information. Check local project links and the locked Microsoft package separately. Reject third-party declaration packages as well. Use [package-local Node declarations](lld/06-libraries.md#local-node-declarations).

## 17. Positions

Use a UTF-16 offset for a private position when its construction proves a scalar boundary on the same text and the only use requires that offset. A read of the same unchanged slot or equal literal text is sufficient. In particular `s.slice(s.start, s.end)` yields s. Keep evaluation of the source exactly once. A stored, escaping or foreign position, an uncertain alias or an unknown order keeps the checks in part 2. Check each text before checking the order.

## 18. Characters

Evaluate the traversal source once. Start an internal index at zero. Test it against the UTF-16 length. Read `s.codePointAt(i)` once and advance by two for a code point above 65535 and one otherwise. Advance before control can leave the round. A continue cannot repeat the character. Use the same checked end of traversal as for an indexed element request.

## 19. Presence

Use `s.includes(t)` for the sole presence test of a nested find or findLast result. Negate it for absence. Preserve an explicit starting position with a checked offset after both texts have been evaluated. Keep a position when its identity, offset or text is needed. Use P24 placement and the checked operation family. A map or pattern search is a different call.

## 20. Pattern test

Evaluate the pattern and text in order and keep them stable. Set `pattern.lastIndex = 0` immediately before every native `pattern.test(text)`, including after a failed search, an early return or reentry. Other searches own their offsets as specified in part 4. Preserve `dgu`, group checks, empty-match advance and the literal replacement callback.

## 12. Discarded results

A native call needs no presence result when the checked call has no result reader, including action reads. Use `set.add(k)`, `xs.pop()` and `xs.splice(i, 1)` directly in that case. Preserve the index check before splice. Keep the ordinary result and its pending end when removing an owner. An empty pop is still allowed. Never discard input evaluations.

## 13–15. Exact construction

Read `storage(program, selection)` once. Ask for the group of the selected loan node of a list slot, then its needs. Unknown retains the general layout. Capacity, removal, a saved view, an incompatible forwarding use or an observable intermediate length prevents a fixed construction. A length change alone gives no proof of a final length.

An exact construction needs a private empty list or a new fixed array followed by a proved complete set of first writes. For an indexed build use a zero initial counter, the shared guard with a fixed upper bound and the same counter incremented once, with no other counter write. One unconditional insertion or write to the corresponding index must occur per round. Exclude early exits, observers, unproved calls, missing indices, foreign aliases and any failure or end that could expose a prefix. No hole may be read. The ordinary representation and its checks apply when any proof is missing.

For a plain list use `new Array(n)` and store at the index. For a completely overwritten fixed array omit the initial fill. Keep bounds and element conversions. Use a `Uint8Array(n)` for exact byte construction. If the general byte handle is needed after completion it must keep its data and logical count. Never expose capacity as a partial length. Preserve growth and outstanding views outside the proved construction.

## 32. Plain spread

Emit `[...xs]` for one complete ordinary array spread into an empty list with identity element copies, no end, no special storage and the standard array iterator. Preserve the sole source evaluation and actual copy point. Keep the part and append operation for subranges, external iterators, ownership work, other contributions and prefix reuse.

## 33. Nested arrays

Allocate each ordinary outer array at its closed extent. Initialize each row by index with a fresh recursively initialized array. No partially filled array escapes. Use an expression with a local loop where construction occurs inside another expression. Keep typed-array initialization and the P0 element zero at the leaves.

## Native files

C is forbidden. Handwritten C#, Mojo and Rust need the explicit approval of Jeswin, Claude and Ada for every file and new function, including tests. List approved files and existing unapproved files separately. The second list may only shrink. Use the shared host checkNativeFiles with a literal path, line count and SHA-256 for each file. Reject unlisted files and changed contents. The approved list also names the decision. Exclude generated output outside the repository. Do not ship a package containing an unapproved file.

## 11. Private maps

Choose once per closed map type over the selected bodies. Permit native values when keys and values are ordinary number, bigint, boolean or text scalars, lookup cannot confuse a value with absence, and there is no crossing or release work. Keep cells throughout the type if any selected use needs an entry, traversal, borrowed key or value, checked subscript, replacement returning the old value, removal or any unrecognized operation. A presence-only Find needs no cell. Find and entry traversal are the checked suppliers of entry places. Never decide from one get.

Emit `m.set(k, v)`, `m.get(k) ?? null`, `m.has(k)`, `m.size` and `m.clear()` with the usual operand and result rules. Preserve the native order of insertion, including replacement. Retain the entered key and failed replacement rules of part 2 wherever a cell is needed.

## 29. Local Shared

Use one ordinary `{ value: x }` handle for an unobserved local Shared. Copy the handle by identity, never its payload. Keep the same value location. Remove the unconditional physical count seed only for a closed handle whose payload does not cross by SharedOwners and whose handle has no external use. Read the final Releasing result after propagation through owned parts. Any visible or physical work retains the count, including Weak observation, a payload hook, a releasable child, a provider or a worker. Use one decision at construction, every copy and every end.

## 30. Imports

Group named imports with the same module request and attributes at their first occurrence. The current link emits named requests with no attributes. Preserve the order of first requests and the order of names within each request. Keep all distinct local bindings, aliases and live imports, including a named default. Leave reexports and incompatible requests separate. For example two requests for `a` and `b as c` from m give `import { a, b as c } from "m"`. Assign names in module scope as before. The printer can join adjacent equal requests. It must never reorder them.

## 22. Union tests

Use the form of each closed arm in [part 2](lld/02-values.md#4-absence-and-unions). For `int32 | null` test against null. For `string | int32` use `typeof`. For an object alongside null and a third kind, exclude null before testing for an object. Keep tags for collisions such as two numbers, two bigint types, two objects or two callable types. Unknown can contain null. Preserve its box even beside absence. A narrower or wider view uses the conversion of part 2. Never choose a different form from the current value alone.

## 24. Modular arithmetic

Only a wrapping 64-bit sum or difference may absorb the final reduction of a nested wrapping sum, difference or product of the same domain. Require P24 placement inside that operand and an unnamed, unobserved temporary. For `a * b + c` use `BigInt.asIntN(64, a * b + c)` on signed inputs. Unsigned inputs use asUintN. These operations preserve congruence modulo 2⁶⁴. A product always takes reduced inputs. The magnitude of a partial sum of n products is less than n times 2¹²⁸. Do not grow intermediates by successive multiplies. Reduce before a shift, division, remainder, comparison, checked operation, conversion, storage or any other use. Keep all operand and check order.

## 25. Language errors

An in-place check invokes its throwing fault helper once. For example `if (i >= xs.length) bounds("Index", site, start, end)`. Keep `throw e` for a value, including a saved final failure. Retain handler selection, foreign conversion, source attribution, unread-result loss and the order of ends in [part 4](lld/04-functions.md#11-errors). A later failing end replaces the earlier failure.

## 31. Native access

| JavaScript form | Selection or access | Limits |
| --- | --- | --- |
| Int8Array, Uint8Array, Int16Array, Uint16Array, Int32Array, Uint32Array | Compiler for crossing atomics and Uint8Array for bytes | Ordinary fixed typed storage missing except bytes. Clamped stores would change results. |
| Float16Array, Float32Array, Float64Array | Compiler for fixed float16 | Fixed typed f32 and f64 missing. Bfloat16 requires explicit bits. |
| BigInt64Array, BigUint64Array | Compiler for crossing atomics | General fixed typed storage missing. Reads return bigint. |
| Stable object keys | Compiler for records and reserved fields | No physical offset guarantee. |
| Indexed for and for…of | User writes either. Compiler indexes arrays and loans. | Retain the bounds of the actual view. |
| new Array(n), new Uint8Array(n) | User fixed arrays and byte reserve. Compiler for exact builds. | Keep logical length separate from capacity. |
| Map, Set | User and compiler | Keep entries for borrowed locations. Insertion status can need a probe. |
| s += x, parts.join("") | User and compiler | Preserve conversion and formatting. |
| bytes.subarray(i, j) | Compiler for byte boundaries. User slices. | A view shares storage. Copy for independent ownership. General typed views missing. |
| Atomics, SharedArrayBuffer | User Shared, Atomic and Mutex. Compiler for crossing storage. | General raw buffer and full Atomics API missing. |
| Worker | User via node:worker_threads | Separate heaps. Include delivery and startup cost. |
| DataView | Compiler for shared payloads and numeric bits | General user view missing. Preserve endianness and range. |
| structuredClone and transfer | User clone via js:globals copy and worker port transfer | General native clone and buffer transfer missing. Require explicit ownership and no surviving alias upon detachment. |
| WebAssembly | General binding missing | Separate module, memory and call boundary. SIMD library lanes alone give no instruction guarantee. |
| Generators and callbacks | User and compiler | A retained pull iterator cannot become a push callback. |
| await | User and compiler | Await of an already resolved promise still takes a microtask. |

## 27. Synchronous requests

Choose the native loop only for a dedicated internal iterator when the verified exits have no release of that slot and a failed request has no outer action to select. An exhaustive loop such as `for (const x of numbers(n)) sum += x` takes one step at a time. Never translate the loop to a callback. Keep explicit requests for a foreign source, pending close, early return with work, or a close that can replace a body failure. Use the existing request, delivery and close routes. No extra close follows exhaustion or a failed request.

## 28. Waiting requests

Keep the forms in [part 5](lld/05-tasks-and-threads.md#8-async-sequences). Wait once per request. Do not prefetch or add a promise round. Keep the first-request guard, the rejection edge and the specified choice of error when both the body and the close fail.

## 34. Synchronous step objects

Use a private iterator class for a counted pull with one yielding point. For example `for (let i:int32 = 0; i < n; i += 1) yield i` needs two scalar fields. The factory stores the start and limit. It executes no user body. A request returns the current value and advances the private position. The guard proves the increment fits. The step is total and unobservable except on the next request. Exhaustion is permanent. A return stores the limit as the position, making even an unopened iterator exhausted. Return a fresh result for every request and close. The computed method `[Symbol.iterator]()` returns the receiver. No public string can designate this method. Reserve Symbol in generated scopes.

Read the suspension facts at Start and Yield with `Verified.frame(start)`. Both need a single request delivery, no pending wait or outstanding work, and an empty route to the closer. Only Yield can have the ready item. Require exactly the input and induction places that the two frames keep, with no partial owner, address or supporting loan. The live set after Yield includes the counter. Do not derive a second live set. Match the lexical initialization, P24 loop guard, direct delivery of the counter, unit step and completion on the verified body before writing it. Share the counter proof with exact array builds. No speculative emission.

Keep a generator for waits, delegation, other live places, extra work, arbitrary control or any delivery or close this form cannot carry. Use the ordinary iterator convention for both representations. Storing and passing the object must preserve position, independent instances and early close. Measure these uses separately from an immediate loop.

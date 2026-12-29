# 4. Functions

How a verified body becomes a function of Rust: `src/emit` without the parts of bodies that wait, which are in [part 5](05-tasks-and-threads.md). Loans and releases are in [part 3](03-loans-and-releases.md).

## 1. Files

| File | Owns | Excludes |
| --- | --- | --- |
| `emit/routine` | the function of a body: its inputs, its result, its error, whether it is async | the statements |
| `emit/routine` | the inputs of a function and their names | |
| `emit/body` | one body: its operations in their order, `Protect`, `Leave` | |
| `emit/slots/space`, `emit/routine` | the variables that stand before an operation, and those that Rust cannot follow | which slots these are |
| `emit/frame/source` | the body and the answers about its slots: written at its use, only the name of a place, or a variable | |
| `emit/routine`, `emit/frame/source` | the blocks of the output, and the place where the variable of a slot is declared | |
| `emit/frame/frame` | names of slots, open expressions, statements written so far | |
| `emit/types/typing` | the type of Rust for a value, a loan, an input and a function value | |
| `emit/slots/operand` | an operand as an expression, and where a result goes | how a place is written |
| `emit/operations/compute`, `emit/values/number` | arithmetic, comparison, conversion, their checks | places |
| `emit/operations/call` | inputs, the result, the way of an error | which function: `Program` |
| `emit/types/arrow`, `emit/types/environment` | the code of an arrow, and the struct of what it has captured | |
| `emit/operations/closure`, `layout/environment`, `emit/adapters/plain` | environments and function values | the captures, which are in `Program` |
| `emit/values/view`, `emit/types/interface`, `layout/view` | trait and read representations | deciding delivery or slot order |
| `emit/control/control` | complete blocks, their results, branches, loops and jumps | releases |
| `emit/releases/ending`, `emit/control/finalizer` | Rust blocks for the checked destinations and bound waiting entries | deriving handler eligibility |
| `emit/operations/parts` | `Unpack`, `UnpackList` | |
| `emit/operations/list` | `Split`, `Bound` | |
| `emit/operations/machine`, `printer/machine` | [closed instructions](10-machine.md) | recognizing a source method |
| `emit/module`, `emit/frame/link` | what a module contains and uses | names, which the printer chooses |

See [values](02-values.md), [loans](03-loans-and-releases.md), [suspensions](05-tasks-and-threads.md) and [external calls](06-libraries.md).

## 2. Operations

Dispatch the operation steps, on each reached row. Match exhaustively.

| Checked form | Source example | Shared fact | Rust or condition |
|---|---|---|---|
| `Move` | `move(x)` | Place, arm and transferred duty | `let y = x` |
| `Copy` | `const y = n` | selected view and representation permission | [Part 2 §10](02-values.md#10-copies) |
| `Borrow` | `see(x)` | Place, access, view and support | `&a.x` |
| `Write` | `p.x = v` | Taken, view, prefix(write), Replace and replaced | `a.x = v` |
| `Pin` | `a[i] += f()` | Saved path, owner and indices | `Save the index in let i = index() where needed. No content access.` |
| `Unpin` | `a[i] += f()` | Matching hold and final use | `no expression for Unpin` |
| `Arithmetic` | `x + y` | domain, operator, policy and failure edge | `x.wrapping_add(y)` |
| `Unary` | `-n` | operator, domain, policy and operand, only next | `n.wrapping_neg()` |
| `Compare` | `x === y` | Relation and subject including identity | `a == b` |
| `Not` | `!ok` | Truth operand | `!b` |
| `Convert` | `int32(n)` | Source and target domains, conversion rule and policy | `number::convert(x,site)?` |
| `Bound` | `xs[i]` | Below or Through, fails and acknowledged | `i < n or i <= n, then the specified failure edge. Only an exact acknowledged index has the exception above.` |
| `Test` | `is<A>(v)` | Place, closed arms and view | `x.is_some()` |
| `Begin` | `const p = { x: f() }` | Incomplete owner, construction and arrival order | `let first = f()` |
| `Complete` | `const p = { x: 1 }` | Matching completed owner | `Row { x:first, y }` |
| `ArrayBuild` | `[a, b]` | Array or list and ordered takes | `vec![a,b]` |
| `ArrayFill` | `new uint8[16]()` | Extent and zero rule | `[0i32; 4]` |
| `Unpack` | `const { x, y } = move(p)` | Layout order and part slots | `let Row { x, y } = row and end omitted parts` |
| `UnpackList` | `const [a, , ...tail] = move(xs)` | Width, named indices, original count and pattern intervals | `xs.into_iter()` |
| `Split` | `const [a, b] = s.split(i)` | Source loan, at, both results and access | `xs.split_at_mut(i) after the checked cut` |
| `ClosureBuild` | `const f = () => x` | Closure identity, ordered captures and inside | `\|x:i32\| x.wrapping_add(x)` |
| `InterfaceBuild` | `const r: Reader = new FileReader()` | Delivery, value, access and inside | `Box::new(x) as Box<dyn Shape>` |
| `Widen` | `const v: A \| B = a` | conversion(widen), possible arms, payload and access | `Some(x)` |
| `Join` | `s + t` | Ordered parts and prefix at a later Write | `key.push_str(&suffix) on a granted unique prefix at Replace` |
| `Call` | `f(x)` | Resolved target, receiver first, prepared inputs and result | `f(a,b)` |
| `Start` | `function* items(): Sequence<int32> { yield 1 }` | Unopened producer inputs, first request and close | `items.start().await` |
| `Background` | `saveReport()` | Task handed to current thread | `t.background(site)?` |
| `Await` | `await read()` | Taken task, result, error, suspension and close | `child.await at the granted wait, handle.wait().await for retained work` |
| `Yield` | `yield item` | Taken item, ready and handoff | `items.give(x,end).await` |
| `Advance` | `for (const i of xs) use(i)` | Source, item and end block | `iter.next()` |
| `Scope` | `{ const x = make() }` | Scope mark, flags, body and exits | `{ let x = f(); x }` |
| `Choose` | `if (ok) f()` | Test, yes and no blocks | `if c { a } else { b }` |
| `Loop` | `while (ok) step()` | Mark, body, step and request | `loop { if !ok() { break } }` |
| `Protect` | `try { f() } finally { g() }` | Body, optional handler and pending finalizer | `match f() { Ok(x)=>x, Err(e)=>recover(e) }` |
| `Leave` | `return x` | Exit tag, result, error or loop identity | `return x` |
| `Instance target` | `read(x)` | Closed application, signature and form | `crate::main::score(x)` |
| `SlotTarget` | `reader.read()` | Requirement position and possible deliveries | `receiver.method(x)` |
| `ValueTarget` | `cb(x)` | Callee slot or constant, known instance, closure, external or unknown, exclusive | `f(x)` |
| `External target` | `hostWrite(s)` | Selected link, ExternalRules, receiver and input rules | `provider::read(x)` |
| `MachineTarget` | `xs.add(v)` | closed operation, type, optional old view and ordered inputs | [Part 10](10-machine.md) |
| `Kernel launch` | `launch(kernel)` | Launch, fixed function, device entry, captures, access and feature plan | `No implementation for device launch. Report the declared target limitation.` |

## 3. Instances

Use the closed signature and form from the program tables. Ordinary enters the Rust function directly. Task enters the eager wrapper. Sequence and AsyncSequence package a synchronous or waiting producer. Constructor(receiver) uses part 2's result storage. Closures have only the first four forms. Do not recognize a form from the return type.

Emit one function per closed instance. A missing slot name gets an id-based binding. Preserve every input position, including an ignored one with end work. Use this body's own ids even if another instance shares a native helper.

Test `made()` before reading an instance declaration. A made copy has only its closed owner, no declaration, type arguments or quotes. Intern and name it by that type, using the supplied module and the first request site for messages. Do not attach it as a source method. Direct calls, function references and the clone edge of Resize use the same selected instance id. Its inputs, failure and release obligations follow the ordinary body convention.

## 4. Order of reading

Read `nesting(verified, Late)` once for mixed Rust evaluation (the import restrictions). For every ordered use read `at(site)`. Only `here` allows nesting. Only `original` permits the source of that implicit copy through `via`. At a text Compare use each directly granted original with an empty via as a read through the existing loan binding. Keep claims on the other inputs. Retain conversions. Null keeps the temporary, as in `const n=xs.count; change(xs); use(n)`.

Three places need care:

| Place | Rust | Output |
| --- | --- | --- |
| a store, `place = value` | computes the value first and the place afterwards | The parts of the place, such as an index, that the value can change get names before. |
| a loan as an input | is an address that is read later, by the function | the same as in core: a loan is a loan. G4 of part 3 keeps the changes out. |
| a type test or a choice inside of an expression | runs at its place | nothing |

- Nest only a consecutive suffix in operand order. Include a numeric or boolean Copy in a scalar expression or test only at its granted use when it cannot fail and has no physical end. Keep the saved old value across later effects. Name earlier siblings before emitting a statement.
- Include a direct, synchronous call on scalar values in the granted suffix when its inputs and answer need no ownership work and it cannot fail. Preserve an input through a later write or failure unless its own placement is granted.
- At the return handoff read the placement of the result store too. One whole fill of a numeric or boolean result may go directly into a return expression if that leave leads straight to the caller without an action. Keep pending storage, other exits, cleanup and the original order of the first store. A placement at the handoff alone gives no permission to cross a cleanup.
- Several resumed paths can print the same Install. At each one, identify its destination by the whole checked slot before resolving the operand. Substitution is for reads. A previous expression cannot supply the destination of the current installation.
- An expression is at most 100 deep.
- **Taking inputs.** For `Pair(owner, fail())` evaluate places and earlier reads in order and preserve the checked owner until handoff. If `fail` throws, end the indicated value in the caller. For `Pair(load(), fail())` this includes the result of `load`. Name it before computing the next argument when its evaluation or end is observable. On entry to `Pair` transfer the inputs once. Failure inside `Pair` does not repeat their caller ends. Use native drop only where it implements that interval and order.
- **Slots.** Declare each local in the smallest Rust block covering every use, including support, cleanup and resumed uses. Use a single assignment at first write where possible. With a join or partial move use the storage in part 3.
- **Loans.** For `let t=c?view(a):view(b); use(t)` use `let t=if c { &a } else { &b }; use_view(t);`. If the selected backing is a temporary, declare it outside the branch. Keep its conditional initialization. A temporary argument before a later failure remains available to its failed-call route.
- Inline only Rust expressions whose order, storage and exits are identical to the emitted statements.
- **A temporary of Rust** ends with its statement. So no address is taken of a value that has no variable. Rust refuses it (E0745).

## 5. Calls and results

| Input | Declared | At the call |
| --- | --- | --- |
| read | `x: &T` | `&place`, `&*p`, `x` if it is such an input itself |
| read, a number | `x: i32` | the value |
| read, a union with an arm that is no number | the loan of the union: `x: &V`, `x: Union_1_Loan` ([part 3](03-loans-and-releases.md#4-loans-that-can-be-missing)) | the loan, made from the place or passed on |
| read, function or interface | `x: &Function_1`, `x: &dyn Shape` | borrow the owner, no end duty. For mixed deliveries see section 7 |
| `mut<T>` | `x: &mut T` | `&mut place`, `&mut *p`, `&mut list[i]` after the ordered check |
| `owned<T>` | `x: T` | `x`, or a new value |
| `Slice<T>`, `mut<Slice<T>>` | `x: &[T]`, `x: &mut [T]` | a part, or the whole |
| any of these, in an async function or a generator | [part 5](05-tasks-and-threads.md#4-await) | |

- InstanceId calls the named function. SlotTarget uses the receiver trait slot. ExternalId enters part 6. MachineTarget uses part 10. Read the selected call target before dispatch. ValueTarget borrows a repeatable callee through invocation and takes a consuming one by value under part 5 §16. A known instance, closure or external can call its adapter directly. Null uses the dynamic table. Preserve the callee owner and its scheduled end in all cases.
- The physical order of the inputs is that of `Call.inputs`. The receiver is the first one.
- **Inputs that lend to the result** use native lifetimes where expressible. Preserve the actual receiver and contributing fields. Reborrow from the original backing for the approved interval. Only erase when necessary under part 3. The declared ABI and callers must agree.
- **Result.** Use `T` or `Result<T,Failure>` according to the checked effect. For `borrow<X,x>` with a single external input use `fn get(x:&X)->&X`. Preserve independent origins on aggregates.
- Use `?` only for bare propagation. A discarded native result may drop at the statement only when its permitted end is exactly there. Otherwise retain its checked storage.
- **R3.** In `emit/releases/ending` prove bare propagation from the one possible failed edge of a completing operation. Require an ordinary fallible body, no flag updates at the start, no pending or closing context at either end, no release action and a direct CallerError for the raised slot. Keep failed ends of shortened ranges, mandatory failures, catch and finalizer transfers, tasks and generators on their checked paths. In `emit/body` retain the guarded statement at its position. For bare propagation alone omit its failure block in `tree/statement`. In `printer/statement` put one `?` on the result in that case. Otherwise match the result with the explicit exit. Keep destination storage and success work unchanged. Exercise direct return and discard, a handler, finalization, cleanup and mandatory failure in `test/output/propagation.test.mjs`.
- Give synchronous receiver methods up to 64 verified operations the ordinary Rust `#[inline]` hint. This includes the common path of an allocator-backed list insertion even with its cold growth branch. Rust still decides whether to inline. Give no automatic hint to an exported C symbol, task or generator. Test a task beside a synchronous receiver. Keep explicit attributes separate.

**R1. Local class members.** Use the checked application owner to place each
selected local class constructor and receiver method in an inherent `impl`.
The implementation stays in the defining module. Static functions have no
applied owner in the published program. Keep them with free functions. Do
not infer a class from source locations. Skip native aliases and trait
requirements. In `selection/members` resolve the home,
private worker and callable path once per selected instance. `project/emission`
passes the table to `layout/layout`. The rows are ordinary data in `tree/routine`.
An inherent implementation needs a Rust-local owner. A method of an external type stays in the generating module with the receiver first. Keep generated identifiers distinct from authored members.
Use `new` for a constructor, the source identifier for other members and the
ordinary Rust escaping rules. A collision within a closed owner needs a
disambiguator from the selected instance identity. Keep generated Clone calls
unambiguous. Use each name unchanged on all references.

`emit/routine` and `printer/module` keep the ordinary constructor slot plan,
including partial field initialization. Use `self`, `&self` or `&mut self` when
the first receiver input has exactly that storage. An associated function keeps
the explicit first operand for a pointer, a distinct representation or a frame
worker. `tree/tree` and `printer/names` keep receiver binding identity. For
sequence entry functions close the implementation before the module's ordinary
producer and traversal workers. Preserve their original module and unique local
identity in `tree/expression` and `printer/frame`.

Use explicit qualified calls with the receiver first. This preserves evaluation,
passing modes and checked loans without Rust method lookup. Apply the same path
to `emit/operations/call`, `emit/adapters/plain` and `entry`, `emit/types/interface`
and `struct`, `printer/code` and the selected project entry. Preserve
the existing error, cleanup, attribute and safety decisions. Check constructed,
read, mutable and specialized calls, trait and drop dispatch, borrowed results,
constructor failure and member spelling in the output tests.

**Row 24, a fixed C name.** Use the unique symbol and nongeneric function verified by the shared program. Retain the Rust target's collision and signature checks. Only synchronous, infallible scalar inputs by value and a scalar or unit result qualify. In `printer/attributes`, separate the symbol from the ordinary attributes. Keep the Rust implementation, internal calls, public Rust export and inline or deprecation attributes on the original function. In `printer/module`, emit one private sibling module per such entry. Put the sole `#[unsafe(export_name = ...)]` there on a public C ABI forwarder. It passes each input once, in order, and returns the ordinary function result directly. No pointer ABI, additional conversion, catch, cleanup or duplicate body. The symbol must also be unique in the final link and the foreign caller must match the declared scalar ABI. A violated link contract can resolve a call to the wrong function. An independently acknowledged operation in the source body remains subject to its own boundary.

## 6. Function values

Use a Rust closure for an immediate call with a known environment. The signature and selected capture access determine `Fn`, `FnMut` or `FnOnce`. A read of a handle never implies mutable access to the whole handle. Carry actual typed references for lent captures. A stored or mixed callable uses the typed invocation and consuming end described below.

    let mut sum = 10_i32;
    let mut add = |n: i32| {
        sum = sum.wrapping_add(n);
        sum
    };
    each(rows, &mut add)?;

This example needs exclusive access during each call. It has no escaping callback. Use a noncapturing adapter for a declared function requiring argument conversions. An infallible operation through a fallible table has the shared success proof. Never infer it from a source signature.

- Read borrows `&Function_1`. Change borrows the slot for replacement. Only the owning handle has an end.
- Build environment fields from Capture.value in order. Capture.source provides provenance only. For `let f=move(()=>n); n=9` transfer the prepared old n. Use the closure owner's module. Keep fields addressable while active, with part 3's storage for partial moves and replacements.
- Use local capture storage only with the writer interface `inside` and a stable Rust lifetime through every use. Otherwise allocate. In `for(const n of rows) last=()=>n` preserve both environments until Install. End captures last first and free storage, queuing recursive ends on the current stack.

### Row 3. Functions without an environment

For an ordinary private arrow use the writer interface `Selection.environmentFree(type)`. When proved, emit a Rust `fn` type alias.
Write the function item or the zero-capture arrow's routine directly. Only an infallible entry in a fallible table needs an adapter
that returns `Ok`. A static of this pointer type has a constant Rust initializer even for the zero-capture adapter. Use the same
physical type when naming it and reading it. Neither lazy construction nor a fixed wrapper is needed for the pointer. Preserve the
original callee and argument order at a call through the value. Invoke the pointer directly.
Keep R2's separate answer for the call result.

Request no storage end for this representation. Pass the same selection to the shared end projection for owned inputs, their
containers and lost results. Retain storage where the ABI or a suspended adapter needs it. Use row 13 when a capture or an incoming
value prevents the proof. Check the form, invocation, end and mixed cases in `test/output/deliveries.test.mjs`.

### Row 13. Owned stored functions

For a stored arrow use its own generated type in `tsonic_types`. The constructor `Function_N::new` takes one `'static` Rust closure.
It implements `Fn` on the arrow's actual Rust input types and returns the table result from R2. In particular, a supplied executor
callback returns `Result<T, tsonic_runtime::Failure>`, including for void. Call `value.call(args)` on a shared reference. A checked
end consumes the value through `TryRelease`. Dropping an ordinary Rust closure ends its Rust captures. A language environment keeps
its typed ordered end and returns that failure. No erased pointer is part of the constructor.

Use a function pointer for a plain item. Only a stored closure or mixed case needs dynamic storage. Derive the caller argument from [part 10](10-machine.md#2-selection-and-evidence). Keep the declared native ABI and the planned step protocol
for a recursive environment. A separate representation must never meet the same type in one program. Use the selected `CapturePart`
fields for the environment layout. Use `ClosureBuild.exclusive` at each selected construction, independently of ownership. Retain
`ValueTarget.exclusive` at invocation. A read scalar passed by value and a moved owner without retained loans or explicit end can
both live in the stored closure. With no exclusive construction, the body takes a shared Rust reference to the record. No local cell
or language end is needed. Keep the checked environment for a loan with retained identity, an
explicit end, an exclusive or suspended capture, or a result with loan origins. A plain noncapturing item stores its function pointer
in the same type. Keep task and sequence adapters on their checked calling convention.

Use one indirect dispatcher with the checked invocation and end conventions. An external adapter converts at its own boundary only.

Cover the stored constructor, execution, cleanup and mixed producers in `test/output/deliveries.test.mjs`.

### R2. Private call tables

Use the writer interface `Selection.failures` once for this selection.
Read `value(type)` for an arrow, `requirement(id)` for a method and
`body(number)` for an ordinary entry, including a closure. Use the same
body number for the routine, returns, direct calls, adapters, hook calls,
program start, exports and manifest. Keep the verified execution and
close contracts of delayed bodies. A Rust task adapter must start the
task at its checked position and deliver a startup error there.
For a table returning a Task use the existing `startsTask` answer for
its value or requirement. Where startup is possible the Rust adapter
returns the Result of `task::started`. This convention does not make a
later execution error an invocation error.

The call table and the individual call can differ. Use
`operation(program, number, id)` at the call. A plain table needs
neither an `Ok` nor an unwrap. A known plain operation on a mixed table
still receives its table's result. Preserve independent shortening and
release failures, handlers, control transfers and delayed execution.
The Rust writer must not scan suppliers to infer a failure contract.

A protected block precedes its handler and finalizer in the Rust tree.
Record the catch destinations and waiting numbers actually written into
the block, including those reached through a failed end. Emit a handler
only if a jump names it. Emit resume arms only for numbers saved by that
routine. A missing invocation edge cannot leave a stray error return in
an ordinary function with a plain result. This is a use of Rust labels,
without a second analysis of control flow.

Check the private chain through a function value, both orders of mixed
deliveries, boundary values, captures, method slots, task starts and
release failures in `test/output/deliveries.test.mjs`.

## 7. Interface values

A reachable interface has a Rust trait in `tsonic_types`. A reachable
`Delivery` supplies one implementation per concrete type. Its functions
are in slot order. Each slot takes its closed signature from the requirement, including the receiver mode and origins. The adapters
accept references for borrowed receivers. An owned slot takes `self: Box<Self>` and moves `*self` into the implementation once. The box then releases its allocation. Only a slot returning `Result` wraps an infallible implementation in `Ok`. Use the convention in section 6 for declarations, concrete deliveries and slice dispatch alike. An async implementation starts its task on the current loop with the release policy of its output. A generator hands back its sequence without stepping it. In either case the body can fail later, at the wait or step. A synchronous function returning the same task type already supplies the task and starts nothing in the adapter. The following example uses a public trait and an infallible cleanup.

    pub trait View_1 {
        fn call_0(&self) -> Result<f64, Failure>;
        fn call_1(&mut self, by: f64) -> Result<(), Failure>;
        fn end(self: Box<Self>) -> Result<(), Failure>;
    }
    impl View_1 for Circle {
        fn call_0(&self) -> Result<f64, Failure> { Ok(area(self)) }
        fn call_1(&mut self, by: f64) -> Result<(), Failure> { grow(self, by) }
        fn end(self: Box<Self>) -> Result<(), Failure> {
            tsonic_runtime::Release::release(*self);
            Ok(())
        }
    }

- An owned interface uses `Box<dyn View_1>`. The consuming `end` method
  lets Rust free the correct allocation even when the object is zero
  sized. No code must recover the layout from an erased pointer.
- A read loan uses a tied trait reference where expressible. Keep an erased hold lifetime-bound to its selected backing.
  A concrete read loan coerces without allocation. The static
  bound on the erased concrete type does not extend the loan. At a projected
  place, the final read TargetStep already names the object. Otherwise
  dereference the box once before taking the address.
- A mutable loan refers to the variable containing the box, so it can
  replace the implementation. A direct class call bypasses the trait.
- A fallible end returns the concrete TryRelease result through the
  error route of part 3. For a recursive interface, end takes the
  current Steps walk. Concrete recursive objects transfer their box to
  that walk. The typed deallocation follows every action on the payload,
  including on failure. Nonrecursive implementations finish directly.
- For an `Indexed<T>` with slice delivery use `Object(&dyn Trait)` or `Slice(&[T])` only for erased reads. Match at the call. Own retains the consuming box through handoff or fallible end. Change retains the box slot. Never reconstruct a box from the read.
- A public caller can supply a trait implementation even when no local class supplies one. Emit every requirement and dispatch through the receiver. Generate concrete implementations only for reachable deliveries.
- An interface as a bound of a type parameter needs none of this: the instance is closed and calls the function directly.

## 8. Control flow

| Operation | Rust |
| --- | --- |
| `Choose` | `if`, `else`; `if c { a } else { b }` as a value if both sides are short expressions |
| ordered tests granted by the writer interface | one `match` with the selected place as subject |
| remaining `Choose` linked by a final `Choose` in the `no` block | Follow the tests iteratively. Emit one labelled block of successive `if` statements. A taken arm that finishes locally leaves this block. Keep the false edge and preparation for the next test after that `if`. |
| Test | evaluate the place even for an always true or false match |
| ordinary Loop | For the body guard granted by the writer interface use `while test { … }`. Otherwise use `loop { … }`. |
| `Loop` with a step | Put the step last in the loop. When a body continue must reach that step, label the body and use `break 'next`. A continue in the step goes directly to the loop head. |
| `do … while (c)` | the same, with the test in the step |
| `Leave` of a loop | `break`, `continue`, with the label if it is not the innermost one: `break 'loop_2` |
| `switch` | save the operand once and follow the ordered `Choose` tests by the same rule |
| Caller | `return value;` or `return Ok(value);` |
| CallerError or Handler | `return Err(e);` or `break 'handler e;` |

Read `guard(code, nesting, loop)` for the checked entry, using the same Late placement as section 4. Only a LoopBody answer replaces the specified scope, choice and exit. Emit its preparation and test once per entry, inside a condition block if statements remain. Leave failed operands on their original routes. A bare true test has no exit and becomes `loop`, preserving the Rust never type on a path without a return. Keep a non-completing test with its preparation in the body if a header would introduce a Rust unit result. The remaining body starts after that scope. A LoopStep answer keeps the test after the body and step work. Null leaves all tests and edge actions in place. Never infer a guard from Rust syntax.

Before making a jump, inspect the checked destination and the origin of this route. For LoopStep from an empty body or the last completion or leave in the same ordinary loop body, finish all actions and fall through to the step. A trailing scope can fall through only if it too is last. A choice arm, traversal, failure or resumed transfer keeps its own destination. Count only actual jumps when deciding whether to label the step. For a local exit use plain `break` or `continue` wherever Rust reaches the checked destination. Preserve an explicit target across another loop or labelled block. Keep the traversal exit protocol of section 9. Drop an empty else. Invert the predicate when only the false arm does work. Evaluate a test with effects even when both arms are empty. Select only the reached block of a literal truth value.

A label is written only where a way needs it. Labels have the names `loop`, `next`, `ok`, `failed`, `choice` and `finally` with a number. Names of labels are apart from all others in Rust.

Use `chain(program, code, nesting, choice)` from `program/reads/chain` with the same Late placement as section 4. Consult the outer choice first. Before declaring temporaries or emitting operations, `frame/choices` assigns each granted test, placed observation and predicate store to the match. Keep the first observation at its granted position. Emit no comparison or temporary for a consumed operation. Preserve all preceding work including the evaluation of a switch operand.

Use Rust integer patterns at the checked width, boolean patterns, string literals on `as_str()` and single variant patterns on a closed union or option. A variant pattern ignores the payload so the arm can still borrow or move it. Keep the checked body, start and exits of each original choice. A miss takes the final false edge to the original remainder, including its first preparation. Omit a wildcard only when the native patterns exhaust the type and the remaining edge cannot run. For a null answer or a key without an equivalent Rust pattern keep ordinary control. No target search for equal tests.

For `switch(f()){case 1: return a; case 2: return b; default: return c}` the result of `f()` can feed `match n { 1 => return a, 2 => return b, _ => return c }`. A subsequent case that calls another function stays on the miss path.

For a chain assigning `x`, emit `'choice0: { if a { x = 1; break 'choice0; } let b = test(); if b { x = 2; break 'choice0; } x = 3; }`. Keep every edge action and outward transfer. Test 1,000 integer cases and 1,000 text cases with ordinary Rust stack settings. Neither writer recursion nor Rust nesting grows with the number of arms.

## 9. Loops over values

Read `request(loop)` once. Null uses section 8 including numeric and user Indexed loops. Keep count and reached at calls. Otherwise emit the named Advance per the traversal rules. Prepare source and support once. These examples abbreviate the actual Borrow and Write sites.

    // Element on a slice. The slice already includes the base offset.
    for (i, element) in source.iter().enumerate() {
        let at = i as u32;
        visit(at, element);
    }

    // Scalar
    for ch in text.as_str().chars() {
        let value = u32::from(ch);
        visit(value);
    }

    // Produce. Each next owns the producer.
    'after: {
        loop {
            let request = producer.take().unwrap().next();
            match wait(request).await {
                Item(rest, value) => {
                    producer = Some(rest);
                    visit(value);
                }
                Exhausted => break,
                Failed(e) => return Err(e),
                Closed(c) => return close_request(c),
            }
        }
        // ended block and its checked exit
    }

The wait adapter performs the first closed action under part 5. `close_request(c)` follows its outcome without ending the request again. For waits=false use part 5 §7 when the loop may consume without pausing. Otherwise match the request directly and omit Closed. A direct error return assumes bare propagation. A null item is present. Delegation uses the supplied Yield.

For Element and Scalar use `let Some(pattern) = iter.next() else { … };` at Advance. The else block is the supplied end and leaves the round. Bind the item in the pattern and set the checked position or scalar only on success. For example, `let Some((at, item)) = iter.next() else { break 'outer0; }; index = at as u32;` keeps one binding for the reference and does not move it through a second place.

The iterator holds progress. Keep the current position independently for every dependent access. For Element bind both the relative position and the reference returned by the iterator. The checked ElementStep with that private position uses the reference directly. Other indices still use part 2. Save the live bindings through suspension as in part 5. When an address cannot survive a pause, use a Rust loop with a saved cursor over the same backing. Nested loops have separate state. No second probe or advance occurs on resume.

Initialize the round on request, including exhaustion. Where initialization or work cannot fold into `for`, use `loop { init_round(); match iter.next() { … } }`. Normal exhaustion alone runs the ended block. Enclose the loop and that block in a labelled Rust block. An outward break takes the supplied cleanup and skips the exhaustion code via `break 'after`. A local continue reaches the empty step only after its route, including any finalizer. Close only a still-held producer via the supplied action. Failure and exhaustion have consumed it.

## 10. Taking values apart

| Operation | Output |
| --- | --- |
| Unpack | Take a generated struct apart with its field pattern. Include unnamed destinations. A foreign layout uses its supplied fields. Free empty storage. |
| UnpackList | Use an array pattern for a complete fixed array. For a dynamic count, gaps, a tail or remaining duties use an owning iterator. Follow the writer interface's clipped partition and destinations, including empty gaps. Keep unclaimed positions for EndRemaining. No automatic drop of observable residue. |
| Split | take the loan and perform the indicated check. Use split_at or split_at_mut. On failure neither output exists. |
| `SharedStep` in a place | a `match` over the arms ([part 2](02-values.md#4-absence-and-unions)) |
| `Test` with several arms | [part 2](02-values.md#4-absence-and-unions) |

For `const [a,b]=move(pair)` with the exact extent two, use `let [a,b] = pair;`. Require the closed extent, every position in order, no count, skipped or tail destination and no element conversion. For a generated struct include the layout destinations in order, omitting only an internal identity marker. Read the owner once. Keep every end on its checked route.

Use a binding pattern when the unpack is at the root and each ordinary slot has that single source according to Fillers. Suppress the earlier declarations in that case only. Otherwise assign to the existing slots with a destructuring assignment. If an install needs a separate storage operation, keep its individual write. Do not introduce a shadow that disappears before a join.

For `const [a,,c,...tail]=move(xs)` and length two, Rust `let mut it=xs.into_iter(); let a=it.next();` consumes the first. The second belongs to the selected gap. c is None and tail is empty. Preserve the supplied order of any ends. A failure cannot cause a second visit to a committed gap.

## 11. Errors

- NeverFails uses the direct native result. ReleaseFailureOnly and WrittenFailurePossible use Result at the escaping body boundary. Use `fails(operation)` separately for direct errors. A failed end can be the only route to a handler.
- Emit the first failed check's Failure with the operation origin and exact message from the language faults.
- Apply the foreign results, at delivery to program code. Preserve the text through transfers. Keep origin and close state separate.

**A written `try` with a handler** is the form of [part 3](03-loans-and-releases.md#7-releases), and what the handler does stands where the releases stand there:

    try { count = read(path); } catch (error) { log(error.message); count = 0; }

    'ok_1: {
        let failure = 'failed_1: {
            count = match read(path) { Ok(value) => value, Err(failure) => break 'failed_1 failure };
            break 'ok_1;
        };
        log(&failure.message());
        count = 0;
    }

Use the exit and cleanup plan, via the writer interface's projection. Read starts for each operation and boundaries for each scope. Bind the optional body error home when needed. EnterBody, Empty, Edge, Replace, Shorten, Suspend and FailedEnd index the start together with waiting and closing. For Edge use completed, failed, closed, left, yes, no or ended exactly at its corresponding event. ReturnExit, ThrowExit, BreakExit and ContinueExit use left. Impossible emits no code for any proof (Unreachable, ExcludedArm, ResolvedEffect, ProvedCheck, NoSuchOutcome).

1. EnterBody enters the root block, empty or not. Select the Start by site and actual waiting and closing contexts. An impossible answer has its supplied proof. A missing answer stops emission. On a nonempty block take the last completed edge once. Only an empty block uses Empty.
2. Read the possible route, then each ActionId. Apply the changes under the entry snapshot of guards. Select takes one arm before the shared suffix. Work and failure follow part 3. On failed work take that FailedEnd with the active context. Never also run the old success suffix.
3. At arrival adopt the destination context. First and Next enter their block or operation. Completed enters the enclosing completed edge without executing the composite again. LoopBody, LoopStep and AfterLoop name the Rust control point. A continue from the step enters the body. Never run the step a second time. Handler initializes its scope then takes its error. Caller and CallerError return the selected result. Stop has no following operation. Paused and Closer are in part 5.
4. Finalizer saves the given Waiting row with its parent, pending value or error, close and resume route. Use continuations(protect) to index its entries. Emit one Rust block for that finalizer. Distinguish arrivals with locals or typed variants only where native control joins them. An internal catch retains the outer reason. Only ResumeWaiting consumes the saved transfer normally. A replacement consumes the specified Lose or ends on its own route.
5. Render Normal as ordinary flow, Returning as the held Void or Value, Raising as the error home, Breaking and Continuing as labelled destinations, ClosingBody as close with an optional error. Use `arrival` even for a route without work.

For `try{return make()}finally{note()}` with no other cleanup, failure of make must still run note. If note fails after make succeeded and the result has a fallible end, the lost result goes through its own failure path. With a direct last-error route the Rust shape is

    let pending = make();
    match note() {
        Ok(()) => pending,
        Err(e) => match pending {
            Ok(v) => match end(v) {
                Ok(()) => Err(e),
                Err(last) => Err(last),
            },
            Err(_) => Err(e),
        },
    }

A waiting row names a local entry. Its inherited parent, closing context and payload location are bound on the actual incoming transfer. An inner handler binds only its error. At ResumeWaiting restore the saved parent and close and enter that activation’s resume route once. If another transfer displaces it, consume only the indicated payloads at the prescribed boundaries. An unbound entry, stale payload or mismatched return is an internal error.

For `try{return make()}finally{try{note()}finally{tick()}}` take make and tick as infallible. If note fails, its error waits for tick. A successful tick restores the inner exit. Only an escaping error abandons the outer result. With simple direct exits the Rust form is

    let outer = make();
    let inner = note();
    tick();
    match inner {
        Ok(()) => Ok(outer),
        Err(e) => { end(outer); Err(e) }
    }

Here end is infallible. Reuse the inner block for a different outer reason by binding the enclosing locals at entry. The inner block never switches over all combinations of callers. A pause retains these same bindings as in part 5.

No way number or unchecked unwrap is necessary here. If different pending transfers target several loops use a native enum with a variant per distinct continuation. Index the corresponding block at generation time. Do not ship the checked graph as runtime state.

## 12. Numbers

Use the exact numeric widths in part 2. Integer division and remainder check zero before the native operation. For a signed minimum and −1 the quotient wraps to the minimum and the remainder is zero. Validate a shift count before shifting. No integer narrowing or unary operation fails. Preserve floating unordered comparisons and one rounding at the destination. A runtime float-to-integer conversion checks the finite truncated value against the exact half-open bounds before casting.

| Checked form | Source example | Shared fact | Rust or condition |
|---|---|---|---|
| `NumericOperator.Add` | `x+y` | Arithmetic or Unary, domain and policy | `x.wrapping_add(y)` |
| `NumericOperator.Subtract` | `x-y` | Arithmetic or Unary, domain and policy | `x.wrapping_sub(y)` |
| `NumericOperator.Multiply` | `x*y` | Arithmetic or Unary, domain and policy | `x.wrapping_mul(y)` |
| `NumericOperator.Divide` | `x/y` | Arithmetic or Unary, domain and policy | `x.wrapping_div(y)` |
| `NumericOperator.Remainder` | `x%y` | Arithmetic or Unary, domain and policy | `x.wrapping_rem(y)` |
| `NumericOperator.Power` | `x**n` | Arithmetic or Unary, domain and policy | `x.wrapping_pow(n)` |
| `NumericOperator.BitAnd` | `x&y` | Arithmetic or Unary, domain and policy | `x & y` |
| `NumericOperator.BitOr` | `x\|y` | Arithmetic or Unary, domain and policy | `x \| y` |
| `NumericOperator.BitXor` | `x^y` | Arithmetic or Unary, domain and policy | `x ^ y` |
| `NumericOperator.ShiftLeft` | `x<<n` | Arithmetic or Unary, domain and policy | `x << n` |
| `NumericOperator.ShiftRight` | `x>>n` | Arithmetic or Unary, domain and policy | `x >> n` |
| `NumericOperator.ShiftRightUnsigned` | `x>>>n` | Arithmetic or Unary, domain and policy | `((x as u32) >> n) as i32` |
| `NumericOperator.Positive` | `+x` | Arithmetic or Unary, domain and policy | `x` |
| `NumericOperator.Negate` | `-x` | Arithmetic or Unary, domain and policy | `x.wrapping_neg()` |
| `NumericOperator.Complement` | `~x` | Arithmetic or Unary, domain and policy | `!x` |
| `ArithmeticPolicy.Exact` | `x+y` | Policy and selected width | `x + y` |
| `ArithmeticPolicy.Wrapping` | `x+y` | Policy and selected width | `x.wrapping_add(y)` |
| `ArithmeticPolicy.IEEE` | `x/y` | Policy and selected width | `x / y` |
| `ConversionRule.Preserve` | `int32(i)` | Convert.from, to and policy | `i as i32` |
| `ConversionRule.IntegerModulo` | `uint8(i)` | Convert.from, to and policy | `x as u8` |
| `ConversionRule.RoundInteger` | `float32(i)` | Convert.from, to and policy | `x as f32` |
| `ConversionRule.TruncateOrFault` | `int32(f)` | Convert.from, to and policy | `number::i32::from_float(n as f64,site)?` |
| `ConversionRule.RoundFloat` | `float32(f)` | Convert.from, to and policy | `x as f32` |
| `Relation.Equal` | `x===y` | Compare.relation | `a == b` |
| `Relation.NotEqual` | `x!==y` | Compare.relation | `a != b` |
| `Relation.Less` | `x<y` | Compare.relation | `a < b` |
| `Relation.LessEqual` | `x<=y` | Compare.relation | `a <= b` |
| `Relation.Greater` | `x>y` | Compare.relation | `a > b` |
| `Relation.GreaterEqual` | `x>=y` | Compare.relation | `a >= b` |
| `CompareSubject.NumericDomain` | `n<m` | Compare.subject | `x < y` |
| `CompareSubject.Truth` | `ok===done` | Compare.subject | `b == c` |
| `CompareSubject.Text` | `s===t` | Compare.subject | `a == b` |
| `CompareSubject.ExternalValue` | `x === y` | selected native comparison | Use the supplied value contract. |
| `CompareSubject.Identity` | `a===b` | Compare.subject | `core::ptr::eq(a,b)` |
| `Comparison.Below` | `xs[i]` | Bound.comparison | `i < count` |
| `Comparison.Through` | `xs.insert(i,v)` | Bound.comparison | `i <= count` |
| `Fault.ZeroDivisor` | `x/y` | Language error and failed or left route | `if y == 0 { return Err(e) }` |
| `Fault.ShiftRange` | `x<<n` | Language error and failed or left route | `if n >= 32 { return Err(e) }` |
| `Fault.ConversionRange` | `int32(f)` | Language error and failed or left route | `return Err(e)` |
| `Fault.Bounds` | `xs[i]` | Language error and failed or left route | `slice::check(i,n,site)?` |
| `Fault.Order` | `s.slice(q,p)` | Language error and failed or left route | `if start > end { return Err(e) }` |
| `Fault.Throw` | `throw e` | Language error and failed or left route | `return Err(e)` |

## 13. Library computations

A slash expression enters as constant data. Write calls, choices and loops of the library using the same operations and closure convention as for user code. A borrowed iterator uses its selected advance call and a normal absence test. Keep the item loan under the checked result origin through the iteration, including cleanup.

## 14. Tests

| Proof | Group |
| --- | --- |
| the text of small bodies: one for each row of sections 2, 5, 8, 9 and 12 | output |
| every shared case with calls gives the results that it states | cases |
| a function of a library as a value, an environment with captures that end in steps beside others, an owner behind an interface that slices have too | programs: `foreign` |
| all checks of numbers at the limits of each type, with and without overflow checks in the profile | runtime, cases |
| calls, loops, function values and interface values against Rust written by hand | cost |
| calls through a projected library value evaluate the receiver and lookup once | output |

**Example.**

    function total(rows: Slice<int32>, limit: int32): int32 {
        let sum: int32 = 0;
        for (const row of rows) {
            if (row === limit) throw new Error("limit");
            sum += row / 2;
        }
        return sum;
    }

    pub fn total(rows: &[i32], limit: i32) -> Result<i32, Failure> {
        let mut sum: i32 = 0;
        for &row in rows.iter() {
            if row == limit {
                return Err(Failure::new(Text::literal("limit"), "main.ts:4:31"));
            }
            sum = sum.wrapping_add(row / 2);
        }
        return Ok(sum);
    }

### Stored registration and delivery callbacks

Keep the registration, delivery and stop functions of a suspension on their selected arrow ABIs. Use the capture rights of ClosureBuild for a shared or exclusive call and the selected end for every owned record. An unused record still owes its consuming end. Use a typed trait for mixed producers. Verify immediate delivery, revocation, late delivery and cleanup on rejection.

### Body, control and callable rows

| Checked form | Source example | Shared fact | Rust or condition |
|---|---|---|---|
| `Ordinary` | `function f(): void {}` | Synchronous entry | `fn f() {}` |
| `Terminal` | `@finish end(this: owned<X>): void {}` | Terminal receiver ends fields | `fn end(self) {}` |
| `Constructor` | `constructor() {}` | Begin receiver held through finalizers | `Self { n }` |
| `Task` | `async function f(): Task<void> {}` | Inner result and execution errors | `async fn work() -> Delivery<i32> { Delivered(1) }` |
| `Sequence` | `function* f(): Sequence<int32> { yield 1 }` | Start before first request | `sequence::Sequence<T>` |
| `AsyncSequence` | `async function* f(): AsyncSequence<int32> { yield 1 }` | Request and wait | `sequence::AsyncSequence<T>` |
| `Declaration` | `const x = f()` | Slot and first store | `let x = f()` |
| `Expression` | `f()` | Effects, discarded result and possible Background | `f()` |
| `Assignment` | `x += n` | Pinned path, old read, computation and Write | `x = y` |
| `Pattern` | `const [x] = move(xs)` | Unpack or pattern intervals | `let Row { x, y } = row` |
| `Block` | `{ use(x) }` | Root or Scope | `{ f() }` |
| `Statement.If` | `if (ok) a(); else b()` | Choose and reached arms | `if b { f() }` |
| `Short circuit` | `ok && ready()` | Choose and selected arm | `p && q()` |
| `Conditional value` | `ok ? x : y` | Choose, branch stores and nesting | `if c { x } else { y }` |
| `While` | `while (ok) f()` | Leading guard in Loop.body | `loop { if !ready() { break } step() } until a shared header grant` |
| `Do` | `do { f() } while (ok)` | Trailing guard in Loop.step | `loop { body(); if !cond() { break } }` |
| `For` | `for (let i = 0; i < n; i += 1) f(i)` | Initializer, guard, Loop.step | `loop { if done() { break } body(); step() }` |
| `Traversal` | `for (const v of xs) f(v)` | request(loop), walk, traversal or relay | `for v in &xs { f(v) }` |
| `Await traversal` | `for await (const v of stream) f(v)` | Produce.waits and frame | `stream.next().await` |
| `Element` | `for (const v of xs) f(v)` | Relative index, one source | `iter.next()` |
| `Scalar` | `for (const c of s) f(c)` | Unicode scalar number | `s.as_str().chars().next()` |
| `Produce` | `for (const n of items()) f(n)` | One request, item or exhaustion | `producer.next()` |
| `Catch` | `try { f() } catch (e) { g(e) }` | Protect.handler, including cleanup errors | `Err(e) => recover(e)` |
| `Finally` | `try { f() } finally { g() }` | Protect.finalizer, pending and continuations | `finish()` |
| Local owner | `let g = gate.lock()` | ordinary local and scope end | `let g = gate.lock()?;` on a direct failure route |
| `ReturnExit` | `return v` | Pending value or void | `return x` |
| `ThrowExit` | `throw e` | Taken error | `return Err(e)` |
| `BreakExit` | `break` | Selected loop | `break with a label only for a nonlocal target` |
| `ContinueExit` | `continue` | Selected step | `continue for a step-free loop, break to the step otherwise` |
| `KnownCallable.InstanceId` | `const f = twice` | ValueTarget.known if present | `twice(x)` |
| `KnownCallable.ClosureId` | `const f = () => x` | ValueTarget.known if present | `f(x) with its bound environment` |
| `KnownCallable.ExternalId` | `const f = host` | ValueTarget.known if present | `provider::read(x)` |
| `BodyId.InstanceId` | `f()` | BodyList identity | `fn f() {}` |
| `BodyId.ClosureId` | `() => x` | BodyList identity | `let f = \|\| x` |
| `ResultMode.Value` | `return move(x)` | ResultBinding owns the result | `let x = f()` |
| `ResultMode.Read` | `return p.x` | Borrowed result origin | `&a.x` |
| `ResultMode.Mut` | `return p.x` | Exclusive result origin | `&mut a.x` |
| `ValueTarget.unknown` | `cb(x)` | No known target, keep the signature | `f(x)` |
| `FunctionEnd.absent` | `return f` | Use full type effect | `Use the full type end and its error route` |
| `FunctionEnd.empty` | `const f = twice` | Environment free supplier | `no environment end` |
| `FunctionEnd.closure` | `const f = () => x` | Proved nonthrowing supplier | `release(f)` |
| `SlotUse` | `let i = 0` | Discriminator for the five roles localSlot, constantSlot, temporarySlot, loopSlot and resultSlot. InputSlot and CaptureSlot carry positions separately. | `let i = 0` |
| `StaticConstant` | `new uint8[N]()` | Template operand with symbolic term. Resolve before publication. A reached StaticConstant is an internal error. A closed StaticValue extent is valid. | `[0u8; 4] after resolution only` |
| `Transfer` | `move(x)` | Move, Copy, Borrow, Write, Pin and Unpin. Use the selected place, ordered uses and rights. | `let y = x` |
| `Compute` | `n + 1` | Arithmetic, Unary, Compare, Not, Convert, Bound, Test and Find. Read the selected domain or test. | `n.wrapping_add(1)` |
| `Build` | `[a,b]` | Begin, Complete, ArrayBuild, ArrayFill, ClosureBuild, InterfaceBuild, Widen and Join. Preserve construction order. | `[a,b]` |
| `Parts` | `s.split(i)` | Unpack, UnpackList and Split. Keep each output and its support. | `s.split_at_mut(i)` |
| `Control` | `await t` | Scope, Choose, Loop, Protect, Leave, Start, Background, Await, Yield and Advance. Follow each contextual start. | `t.wait().await` |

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
| `emit/values/pattern`, `runtime/text/pattern` | patterns | the grammar of a pattern |
| `emit/module`, `emit/frame/link` | what a module contains and uses | names, which the printer chooses |

`build`, `array`, `constant`, `union`, `variant`, `list`, `map`, `text`, `shared`, `unknown` and `struct` are in [part 2](02-values.md#1-files), `transfer`, `place`, `release` and `flags` in [part 3](03-loans-and-releases.md#1-files), `suspend` in [part 5](05-tasks-and-threads.md#1-files), `foreign` and `callback` in [part 6](06-libraries.md#1-files).

## 2. Operations

Dispatch part 0, Steps of an operation, on each reached row. Match exhaustively.

| Operation | Output | File | Section |
| --- | --- | --- | --- |
| Move | Rust move or take. Match by value to empty an enclosing union on an arm move. | transfer | 3 |
| `Copy` | `x` if the bits are enough, else `::core::clone::Clone::clone(&x)` | transfer | [2.10](02-values.md#10-copies) |
| `Borrow` | direct place, reference, saved projection, read scalar or narrow erased address under part 3 | transfer | 3 |
| `Write` | evaluate once, Replace work and a single Install | transfer | 3 |
| `Pin`, `Unpin` | keep the stated dependency until its checked end. No extra instruction when storage already does so | body | 8 |
| `Arithmetic`, `Unary` | a method of the number, an operator, or a function of the runtime | number | 12 |
| Compare | select the exact subject and relation in section 12 | compute | 12 |
| `Not` | `!x` | compute | |
| `Convert` | `x as T`, with a check in place if it can fail | number | 12 |
| Bound | Below uses `<` and Through uses `<=`, with the check policy of part 2. | list | 11 |
| `Find` | one search in the map; with `fails` the failure, with `misses` a loan that can be missing | map | [2.8](02-values.md#8-maps-and-sets), [3.4](03-loans-and-releases.md#4-loans-that-can-be-missing) |
| `Test` | `is_some()`, `is_null()`, or `matches!` | union | [2.4](02-values.md#4-absence-and-unions) |
| `Begin`, `Complete` | one struct expression for the shared run, otherwise separate bindings and stores | body, values/build | [2.3](02-values.md#3-classes-and-records) |
| `ArrayBuild`, `ArrayFill` | `[a, b]`, `[0; N]` | array | [2.5](02-values.md#5-fixed-arrays) |
| `Unpack`, `UnpackList` | the parts into their slots | parts | 10 |
| `Split` | two disjoint slices | list | 10 |
| `ClosureBuild` | an environment and a function value | closure | 6 |
| `InterfaceBuild` | construct the named delivery with the selected loan or owned representation | view | 7 |
| `Widen` | use the checked conversion even when no union survives | union | [2.4](02-values.md#4-absence-and-unions) |
| `Join` | `join` of the runtime | text | [2.7](02-values.md#7-text-and-positions) |
| `Call` of a function of the program | `f(a, b)`, `Circle::area(&circle)` | call | 5 |
| `Call` of a function value | `unsafe { (f.call())(f.environment(), a) }?` or the known function | closure | 6 |
| `Call` through an interface | `(&*x).draw(a)?` | view | 7 |
| `Call` of an external function | the link with its conversions | foreign | [6.7](06-libraries.md#7-links-and-calls) |
| `Call` of an operation of the language | the rows of part 2 for its type; patterns in 13 | list, map, text, shared, unknown, pattern | |
| Start, Await, Yield, Background | producer gate, wait, item handoff, background transfer | suspend | 5 |
| Advance | native traversal or producer request | control | 9 |
| Scope | Rust block, scope initialization and exits | control | 8 |
| `Choose` | `if`, `else if`, `else`, or a choice | control | 8 |
| Loop | `request(loop)` selects traversal or ordinary loop | control | 9 |
| `Protect` | Rust blocks, labels and a shared finalizer for the supplied waiting continuations | body, ending | 11 |
| `Leave` | the checked destination after its actions, including a jump without work | body, ending | 8 |

### BuiltInTarget

Match by tag and closed type. Each branch uses part 0, Steps of built-in calls and Results, through the ordinary call machinery. Use Shorten for detached work.

| Tags | Rust branch |
| --- | --- |
| builtShared, builtAtomic, builtMutex | strong block, native atomic, tracked mutex |
| builtError, builtErrorText | Failure from supplied text, immutable text claim |
| builtWeaken, builtUpgrade | weak claim, upgrade per count type |
| builtLoad, builtStore, builtCompareExchange | std methods with SeqCst, returning the observed value for either outcome of the strong exchange ([2.9](02-values.md#9-shared-weak-atomic-and-mutex)) |
| builtLock | guarded lock |
| builtCount, builtAdd, builtInsert | live length, Vec push, insert |
| builtAppend, builtAppendOwned | copy elements or move them, transferring a sole owned Vec per part 2 |
| builtPop, builtRemove, builtExchange | pop, checked remove, checked swap |
| builtClear, builtReserve, builtResize | detach all, reserve total room, fill or detach suffix |
| builtPart, builtPartToChange | interval projection as shared or exclusive slice |
| builtMap, builtSet | ordered map or key-only storage |
| builtGet, builtPut, builtReplace, builtTake | copied hit, install after old end, exchange, remove |
| builtInclude, builtExclude, builtFound | insert key, remove key, test position |
| builtJoin, builtIsEmpty, builtByteCount, builtCharacterCount | separated join, emptiness, UTF-8 length, scalar count |
| builtCompare, builtContains, builtStartsWith, builtEndsWith | scalar order, search, prefix, suffix |
| builtSplit, builtReplaceAll, builtTrim, builtUpper, builtLower | str split, literal replacement, Unicode trim and full upper or lower mapping |
| builtToBytes, builtFromBytes, builtFromCode | copy bytes, UTF-8 decode, scalar decode |
| builtStart, builtEnd, builtFind, builtFindLast, builtSlice | initial and final positions, forward and reverse search, checked slice |
| builtOffset16, builtAt16, builtAfter, builtNext, builtPrevious, builtCode | UTF-16 conversions, prefix advance, next and prior boundary, scalar |
| builtParse | optional number via part 2 |
| builtRegExp, builtTest, builtMatch, builtMatches | reader, test, one match, owning match producer |
| builtSwap, builtSwapAll, builtRewrite, builtRewriteAll, builtDivide | first or all replacements, first or all callbacks, pattern split |
| builtMatchText, builtMatchStart, builtMatchEnd | full match bytes, initial and final position |
| builtGroup, builtGroupStart, builtGroupEnd | numbered group text or one boundary |
| builtNamed, builtNamedStart, builtNamedEnd | named group text or one boundary |
| builtUnknown, builtAsText, builtAsTruth, builtAsNumber, builtIsAbsent | tagged owner, text, truth, requested number, absence test |
| builtReplaceValue | `mem::replace` with old rights returned |

## 3. Instances

Use the closed signature and form from part 0, Components of the program tables. Ordinary enters the Rust function directly. Task enters the eager wrapper. Sequence and AsyncSequence package a synchronous or waiting producer. Constructor(receiver) uses part 2's result storage. Closures have only the first four forms. Do not recognize a form from the return type.

Emit one function per closed instance. A missing slot name gets an id-based binding. Preserve every input position, including an ignored one with end work. Use this body's own ids even if another instance shares a native helper.

## 4. Order of reading

Read `nesting(verified, Late)` once for mixed Rust evaluation (part 24, Files). For every ordered use read `at(site)`. Only `here` allows nesting. Only `original` permits the source of that implicit copy through `via`. At a text Compare use each directly granted original with an empty via as a read through the existing loan binding. Keep claims on the other inputs. Retain conversions. Null keeps the temporary, as in `const n=xs.count; change(xs); use(n)`.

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
| read, a union with an arm that is no number | the loan of the union: `x: *const V`, `x: Union_1_Loan` ([part 3](03-loans-and-releases.md#4-loans-that-can-be-missing)) | the loan, made from the place or passed on |
| read, function or interface | `x: &Function_1`, `x: &dyn Shape` | borrow the owner, no end duty. For mixed deliveries see section 7 |
| `mut<T>` | `x: &mut T` | `&mut place`, `&mut *p`, `&mut *at_mut(&raw mut list, i)` |
| `owned<T>` | `x: T` | `x`, or a new value |
| `Slice<T>`, `mut<Slice<T>>` | `x: &[T]`, `x: &mut [T]` | a part, or the whole |
| any of these, in an async function or a generator | [part 5](05-tasks-and-threads.md#4-await) | |

- InstanceId calls the named function. SlotTarget uses the receiver trait slot. ExternalId enters part 6. BuiltInTarget uses section 2. ValueTarget borrows a repeatable callee through invocation and takes a consuming one by value under part 5 §16. A known instance, closure or external can call its adapter directly. Null uses the dynamic table. Preserve the callee owner and its scheduled end in all cases.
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
Locality includes crate ownership. Pass the selected report to the same
decision. Under `selection/report` its report, detail and nominal kinds
belong to the runtime crate. Match their checked identities, including
the alternatives of the detail's kind. Leave their source routines in
the generating module. Check every runtime re-export for a misplaced
inherent implementation in `test/selection/report.test.mjs`.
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
and `struct`, `printer/code` and the selected project entry and report. Preserve
the existing error, cleanup, attribute and safety decisions. Check constructed,
read, mutable and specialized calls, trait and drop dispatch, borrowed results,
constructor failure and member spelling in the output tests.

**Row 24, a fixed C name.** Use the unique symbol and nongeneric function verified by the shared program. Retain the Rust target's collision and signature checks. Only synchronous, infallible scalar inputs by value and a scalar or unit result qualify. In `printer/attributes`, separate the symbol from the ordinary attributes. Keep the Rust implementation, internal calls, public Rust export and inline or deprecation attributes on the original function. In `printer/module`, emit one private sibling module per such entry. Put the sole `#[unsafe(export_name = ...)]` there on a public C ABI forwarder. It passes each input once, in order, and returns the ordinary function result directly. No pointer ABI, additional conversion, catch, cleanup or duplicate body. The symbol must also be unique in the final link and the foreign caller must match the declared scalar ABI. A violated link contract can resolve a call to the wrong function. An independently acknowledged operation in the source body remains subject to its own boundary.

## 6. Function values

A function value with an erased environment has two words: the address of its environment, and the address of a table with its code. `runtime/storage/function` has both types:

    pub struct Function<F: 'static> { environment: *mut (), code: &'static Code<F> }
    pub struct Code<F: 'static> { pub call: F, pub release: unsafe fn(*mut (), Option<&mut Steps>) -> Result<(), Failure> }

Each function type of the output has a name in `tsonic_types.rs`:

    pub type Function_1 = Function<unsafe fn(*mut (), i32) -> Result<i32, Failure>>;

    let sum = 10;
    const add = (n: int32): int32 => { sum += n; return sum; };
    each(rows, add);

    struct add_captures { sum: *mut i32 }
    unsafe fn add_closure(environment: *mut (), n: i32) -> Result<i32, Failure> {
        let captures = environment.cast::<add_captures>();
        let sum = unsafe { (*captures).sum };
        let next = unsafe { *sum }.wrapping_add(n);
        unsafe { *sum = next; }
        Ok(next)
    }

    let mut sum = 10_i32;
    let mut storage = core::mem::MaybeUninit::<add_captures>::uninit();
    let add: Function_1 = unsafe {
        Function::local(storage.as_mut_ptr(), add_captures { sum: &raw mut sum },
                        &Code { call: add_closure, release: nothing })
    };
    each(rows, &add)?;

- Rust promotes each constant `&Code { … }` to static storage. Use the runtime's borrowed `call()` and `environment()` accessors for indirect calls.
- Use the table convention below. On a fallible table use `fails(operation)` at the call. An end proof does not prove call success.
- `dyn FnMut` would require exclusive access to the handle on every call. Borrow the handle and use the checked access to each capture.
- **A declared function as a value** gets a small function with the environment as an input that it does not use. `emit/adapters/plain` writes the adapter in the promoted table. That of a function of a library has the conversions of a direct call.
  A declared function or a captureless arrow uses `Function::plain`.
  Its code table pairs the call with `nothing` and the environment is null.
  The typed adapter is a noncapturing Rust closure coerced to the
  signature of the table. A known infallible call unwraps the success
  guaranteed by the verified operation. Capturing tables pair that adapter with `end::<Environment>` or
  `free::<Environment>`. The unsafe constructors require both entries
  to agree on the erased type and allocation. Rust cannot duplicate the
  owning handle. An indirect call borrows it and passes the environment
  pointer once. Recursive environments use `end_steps` or `free_steps` to queue children before reclaiming storage. Each release returns its own failure to the caller.
- Read borrows `&Function_1`. Change borrows the slot for replacement. Only the owning handle has an end.
- Build environment fields from Capture.value in order. Capture.source provides provenance only. For `let f=move(()=>n); n=9` transfer the prepared old n. Use the closure owner's module. Keep fields addressable while active, with part 3's storage for partial moves and replacements.
- Use local capture storage only with part 24 `inside` and a stable Rust lifetime through every use. Otherwise allocate. In `for(const n of rows) last=()=>n` preserve both environments until Install. End captures last first and free storage, queuing recursive ends on the current stack.

### Row 3. Functions without an environment

For an ordinary private arrow use shared part 24 §2 `Selection.environmentFree(type)`. When proved, emit a Rust `fn` type alias.
Write the function item or the zero-capture arrow's routine directly. Only an infallible entry in a fallible table needs an adapter
that returns `Ok`. A static of this pointer type has a constant Rust initializer even for the zero-capture adapter. Use the same
physical type when naming it and reading it. Neither lazy construction nor a fixed wrapper is needed for the pointer. Preserve the
original callee and argument order at a call through the value. Invoke the pointer directly, including inside a pattern replacement.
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

Use a function pointer for a plain item. Only an owned stored closure or mixed case needs dynamic storage. When the selection
includes private driver roots, the resume and end ids from the checked plan name ordinary arrow types with this same constructor.
Never infer a driver from its spelling. Keep the declared native function contract for an external ABI, and the planned step protocol
for a recursive environment. A separate representation must never meet the same type in one program. Use the selected `CapturePart`
fields for the environment layout. Use `ClosureBuild.exclusive` at each selected construction, independently of ownership. Retain
`ValueTarget.exclusive` at invocation. A read scalar passed by value and a moved owner without retained loans or explicit end can
both live in the stored closure. With no exclusive construction, the body takes a shared Rust reference to the record. No local cell
or language end is needed. Except for the executor case in §14, keep the checked environment for a loan with retained identity, an
explicit end, an exclusive or suspended capture, or a result with loan origins. A plain noncapturing item stores its function pointer
in the same type. Keep task and sequence adapters on their checked calling convention.

Keep a single indirect dispatcher for ordinary calls and pattern replacement. The latter supplies the saved callback and the matched
value to the same call convention. Adapt its result at that boundary. Keep typed construction and typed environment parameters
independent of the existing external representation. A typed path must never enter the external representation's access scope.

Cover the stored constructor, execution, cleanup and mixed producers in `test/output/deliveries.test.mjs`.

### R2. Private call tables

Use shared part 24 §2 `Selection.failures` once for this selection.
Read `value(type)` for an arrow, `requirement(id)` for a method and
`body(number)` for an ordinary entry, including a closure. Use the same
body number for the routine, returns, direct calls, adapters, hook calls,
program start, exports and manifest. Keep the verified execution and
close contracts of delayed bodies. A Rust task adapter must start the
task at its checked position and deliver a startup error there.
For a table returning a Task use the existing `startsTask` answer for
its value or requirement. Where startup is possible the Rust adapter
returns the Result of `task::begin`. This convention does not make a
later execution error an invocation error.

The call table and the individual call can differ. Use
`operation(program, number, id)` at the call. A plain table needs
neither an `Ok` nor an unwrap. A known plain operation on a mixed table
still receives its table's result. A runtime pattern replacement accepts
a fallible callback. Adapt a plain table there without changing any
other use of the same function. Preserve independent shortening and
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
- A read loan uses a tied trait reference where expressible. An erased hold can use a private trait pointer under part 3.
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
- For an `Indexed<T>` with slice delivery use `Object(*const dyn …)` or `Slice(*const [T])` only for erased reads. Match at the call. Own retains the consuming box through handoff or fallible end. Change retains the box slot. Never reconstruct a box from the read.
- A public caller can supply a trait implementation even when no local class supplies one. Emit every requirement and dispatch through the receiver. Generate concrete implementations only for reachable deliveries.
- An interface as a bound of a type parameter needs none of this: the instance is closed and calls the function directly.

## 8. Control flow

| Operation | Rust |
| --- | --- |
| `Choose` | `if`, `else`; `if c { a } else { b }` as a value if both sides are short expressions |
| ordered tests granted by part 24 §5 | one `match` with the selected place as subject |
| remaining `Choose` linked by a final `Choose` in the `no` block | Follow the tests iteratively. Emit one labelled block of successive `if` statements. A taken arm that finishes locally leaves this block. Keep the false edge and preparation for the next test after that `if`. |
| Test | evaluate the place even for an always true or false match |
| ordinary Loop | For the body guard granted by part 24 §5 use `while test { … }`. Otherwise use `loop { … }`. |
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

Read `request(loop)` once. Null uses section 8 including numeric and user Indexed loops. Keep count and reached at calls. Otherwise emit the named Advance per part 0, Traversal. Prepare source and support once. These examples abbreviate the actual Borrow and Write sites.

    // Element on a slice. The slice already includes the base offset.
    for (i, element) in source.iter().enumerate() {
        let at = i as u32;
        visit(at, element);
    }

    // Entry. The physical position survives gaps.
    for (at, key, value) in map::entries(&map) {
        visit(at, key, value); // omit value for Set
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

For Element, Entry and Scalar use `let Some(pattern) = iter.next() else { … };` at Advance. The else block is the supplied end and leaves the round. Bind the item in the pattern and set the checked position or scalar only on success. For example, `let Some((at, item)) = iter.next() else { break 'outer0; }; index = at as u32;` keeps one binding for the reference and does not move it through a second place.

The iterator holds progress. Keep the current position independently for every dependent access. For Element bind both the relative position and the reference returned by the iterator. The checked ElementStep with that private position uses the reference directly. Other indices still use part 2. Save the live bindings through suspension as in part 5. When an address cannot survive a pause, use a Rust loop with a saved cursor over the same backing. Nested loops have separate state. No second probe or advance occurs on resume.

Initialize the round on request, including exhaustion. Where initialization or work cannot fold into `for`, use `loop { init_round(); match iter.next() { … } }`. Normal exhaustion alone runs the ended block. Enclose the loop and that block in a labelled Rust block. An outward break takes the supplied cleanup and skips the exhaustion code via `break 'after`. A local continue reaches the empty step only after its route, including any finalizer. Close only a still-held producer via the supplied action. Failure and exhaustion have consumed it.

## 10. Taking values apart

| Operation | Output |
| --- | --- |
| Unpack | Take a generated struct apart with its field pattern. Include unnamed destinations. A foreign layout uses its supplied fields. Free empty storage. |
| UnpackList | Use an array pattern for a complete fixed array. For a dynamic count, gaps, a tail or remaining duties use an owning iterator. Follow part 24's clipped partition and destinations, including empty gaps. Keep unclaimed positions for EndRemaining. No automatic drop of observable residue. |
| Split | take the loan and perform the indicated check. Use split_at or split_at_mut. On failure neither output exists. |
| `SharedStep` in a place | a `match` over the arms ([part 2](02-values.md#4-absence-and-unions)) |
| `Test` with several arms | [part 2](02-values.md#4-absence-and-unions) |

For `const [a,b]=move(pair)` with the exact extent two, use `let [a,b] = pair;`. Require the closed extent, every position in order, no count, skipped or tail destination and no element conversion. For a generated struct include the layout destinations in order, omitting only an internal identity marker. Read the owner once. Keep every end on its checked route.

Use a binding pattern when the unpack is at the root and each ordinary slot has that single source according to Fillers. Suppress the earlier declarations in that case only. Otherwise assign to the existing slots with a destructuring assignment. If an install needs a separate storage operation, keep its individual write. Do not introduce a shadow that disappears before a join.

For `const [a,,c,...tail]=move(xs)` and length two, Rust `let mut it=xs.into_iter(); let a=it.next();` consumes the first. The second belongs to the selected gap. c is None and tail is empty. Preserve the supplied order of any ends. A failure cannot cause a second visit to a committed gap.

## 11. Errors

- NeverFails uses the direct native result. ReleaseFailureOnly and WrittenFailurePossible use Result at the escaping body boundary. Use `fails(operation)` separately for direct errors. A failed end can be the only route to a handler.
- Emit the first failed check's Failure with the operation origin and exact message from part 0, Language faults.
- Apply part 0, Foreign results, at delivery to program code. Preserve the text through transfers. Keep origin and close state separate.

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

Use part 0, The complete way out, via part 24's projection. Read starts for each operation and boundaries for each scope. Bind the optional body error home when needed. EnterBody, Empty, Edge, Replace, Shorten, Suspend and FailedEnd index the start together with waiting and closing. For Edge use completed, failed, closed, left, yes, no or ended exactly at its corresponding event. ReturnExit, ThrowExit, BreakExit and ContinueExit use left. Impossible emits no code for any proof (Unreachable, ExcludedArm, ResolvedEffect, ProvedCheck, NoSuchOutcome).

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

Use part 0, Scalar operations. Int8, Int16, Int32 and Int64 use i8 through i64. UInt8, UInt16, UInt32 and UInt64 use the matching unsigned types. Float16 and BFloat16 use part 2. Float32 and Float64 use f32 and f64.

| Branch | Rust |
| --- | --- |
| Exact, Wrapping, Checked, IEEE | exact-width operator for a guaranteed result, wrapping method, checked result with fault, separately rounded floating operation |
| Add, Subtract, Multiply, Negate | corresponding arithmetic or policy method |
| Positive, Complement, BitAnd, BitOr, BitXor | identity, !, &, `\|`, ^ |
| Divide, Remainder | guard zero for integers. Handle signed MIN and −1 explicitly before / or %. Remainder gives zero. Division gives MIN under Wrapping or the checked fault. Use floating / and % for IEEE. |
| Power | integer pow by policy or platform floating powf |
| ShiftLeft, ShiftRight, ShiftRightUnsigned | check count first. Shift left at width. For checked left shift, shifting the result back at the same width must recover the input. Use arithmetic right shift for signed values, logical for unsigned. Use native right shift or shift the unsigned bits then cast back. |
| Preserve, IntegerModulo | identity, narrowing or sign change with as for Wrapping and try_from for Checked |
| RoundInteger, RoundFloat | direct single rounding to destination, using the short-format helper when needed |
| TruncateOrFault | check finite truncated value against exact half-open limits before cast |
| Equal, NotEqual, Less, LessEqual, Greater, GreaterEqual | `==`, `!=`, `<`, `<=`, `>`, `>=` on NumericDomain or validated Position offsets. Keep IEEE unordered results. Truth, Text and Identity use only equality or inequality per Compare. Use address equality on the same stable object or the provider's identity comparison for Identity and value for Text. |

## 13. Regular expressions
Evaluate rewrite operands once in order. Call the saved callback with the current match through the same indirect call printer as an ordinary call. Wrap a plain result in Ok once. Keep the typed call and reference parameter paths separate from the remaining erased cases. In printer/runtime.ts share the table result and task startup adapters between functions, methods and frames.

Compile the shared reader into the runtime. Follow part 0, Language faults and Results, for literals and dynamic inputs.

| File | Owns | Excludes |
| --- | --- | --- |
| `runtime/text/pattern_steps` | from the text of a pattern and its flags to its table | whether the pattern is right |
| `runtime/text/pattern_search` | one search from a place in a text | what is done with the match |
| `runtime/text/pattern` | RegExp, Match and their calls | |
| `runtime/text/pattern_matches` | the sequence of `findAll` | |
| `runtime/text/unicode` | the characters of each property, and the simple case folding, of Unicode 17.0 | |
| `emit/values/pattern` | the calls, and the constants of the literals | |

- **The table** is a list of `i32`: four numbers at the front, the steps, the names of the groups. A step is a kind and its numbers. Every distance counts from its own place.
- Try alternatives in order. Save forks and register history on an explicit stack. Skip to a byte only if every match must start with it under these flags. `/a/i` on `A` and `/a|b/` on `b` cannot skip to `a`.
- **`RegExp`** is an `Arc` of the table. It can go to another thread and be copied.
- One `static PATTERN_1: LazyLock<RegExp>` per literal text and flags. Only the cell has static storage. Initialize its Arc once at first use.
- **`new RegExp(text, flags)`** asks the reader of the compiler first, `src/patterns`, which this backend has compiled into `pattern_reader.rs`, and gives its reason as the error.

**`Match`** has the text that was searched, start and end in bytes, a list with the ranges of the groups, and the `RegExp` for the names. The text of a group is made when it is asked for.

| Operation | Function of the runtime |
| --- | --- |
| `r.test(t)`, `r.find(t)`, `r.find(t, from)` | `test`, `search`, `search_from` with the check that the position belongs to the text |
| `r.findAll(t)` | a `Sequence<Match>` of the runtime, which owns text, pattern and place |
| replacement, rewrite, division and group access | dispatch section 2 using match ranges and part 0, Results |

## 14. Tests

| Proof | Group |
| --- | --- |
| the text of small bodies: one for each row of sections 2, 5, 8, 9 and 12 | output |
| every shared case with calls gives the results that it states | cases |
| a function of a library as a value, an environment with captures that end in steps beside others, an owner behind an interface that slices have too | programs: `foreign` |
| all checks of numbers at the limits of each type, with and without overflow checks in the profile | runtime, cases |
| calls, loops, function values and interface values against Rust written by hand | cost |
| the engine against a list of patterns, texts, matches and groups, also random ones, which `test/support/patterns` writes with a version of Node that has Unicode 17.0 | runtime |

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

### Callback records supplied to the executor of part 5 §15

In layout/environment.ts include the incoming register and deliver types with the two existing driver arrows when the
application selects subscribe. These stored functions and the stop action share the ordinary typed form of §6. Select by
access and lifetime, independently of the names of captured types. A synchronous body can read any owned field without a
carried loan or recursive end. This includes an I/O lease beside a weak handle. Its release remains the record's duty. Use the
selected ClosureBuild.exclusive bit to exclude an arrow that can change a capture. Keep retained loans and recursive ends on
their checked representation. The borrow at invocation is of the record. Changing a payload through a lock or atomic operation
does not change the captured handle.

When any selected producer of that arrow needs a language end, store the record and its call adapter together in one box. Its
typed trait borrows the record on call and consumes the box on end. Use the ordinary reverse capture actions in
emit/types/environment.ts. TryRelease returns their combined result even if never called. Release uses the same end only under
the infallible contract. No separate copy of a handle survives the end. Keep plain items and supplied Rust closures on their
existing constructors. Carry the choice through layout/layout.ts and tree/type.ts to printer/types.ts and printer/code.ts.
Check both immediate delivery and detach over the shared and weak halves of a common Wake in test/command/host-graph.test.mjs.
Check broker registration and detach with the installed node:console program, including all four stream writes in order within
each stream.

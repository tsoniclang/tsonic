# 4. Functions

How a verified body becomes a function of Rust: `src/emit` without the parts of bodies that wait, which are in [part 5](05-tasks-and-threads.md). Loans and releases are in [part 3](03-loans-and-releases.md).

## 1. Files

| File | Owns | Excludes |
| --- | --- | --- |
| `emit/routine` | the function of a body: its inputs, its result, its error, whether it is async | the statements |
| `emit/slots/incoming` | the inputs of a function and their names | |
| `emit/body` | one body: its operations in their order, `Protect`, `Leave` | |
| `emit/slots/store` | the variables that stand before an operation, and those that Rust cannot follow | which slots these are |
| `emit/control/part` | a complete block with the value that it ends with | |
| `emit/frame/source` | the body and the answers about its slots: written at its use, only the name of a place, or a variable | |
| `emit/slots/level`, `emit/slots/variable` | the blocks of the output, and the place where the variable of a slot is declared | |
| `emit/frame/frame` | names of slots, open expressions, statements written so far | |
| `emit/types/typing` | the type of Rust for a value, a loan, an input and a function value | |
| `emit/slots/operand` | an operand as an expression, and where a result goes | how a place is written |
| `emit/operations/compute`, `emit/values/number` | arithmetic, comparison, conversion, their checks | places |
| `emit/operations/call` | inputs, the result, the way of an error | which function: `Program` |
| `emit/types/arrow`, `emit/types/environment` | the code of an arrow, and the struct of what it has captured | |
| `emit/operations/closure`, `layout/environment`, `emit/adapters/plain` | environments and function values | the captures, which are in `Program` |
| `emit/values/view`, `emit/types/interface`, `layout/view` | interface values, their traits | the functions in them |
| `emit/control/control`, `emit/control/jump` | the text of branches and loops, and the ways out of them | releases |
| `emit/releases/handler`, `emit/control/finalizer` | the blocks around what can fail; the ways through a finalizer | the lists of releases |
| `emit/operations/parts` | `Unpack`, `UnpackList`, `Split` | |
| `layout/raising` | which operations and bodies can end with an error | |
| `emit/values/pattern`, `runtime/text/pattern` | patterns | the grammar of a pattern |
| `emit/module`, `emit/frame/link` | what a module contains and uses | names, which the printer chooses |

`build`, `array`, `constant`, `union`, `variant`, `list`, `map`, `text`, `shared`, `unknown` and `struct` are in [part 2](02-values.md#1-files), `transfer`, `place`, `release` and `flags` in [part 3](03-loans-and-releases.md#1-files), `suspend` in [part 5](05-tasks-and-threads.md#1-files), `foreign` and `callback` in [part 6](06-libraries.md#1-files).

## 2. Operations

Every operation of core that can be reached has a row. An operation without a rule here is an internal error and never left out.

| Operation | Output | File | Section |
| --- | --- | --- | --- |
| `Move` | `x`, `x.field`, or `take(address)` | transfer | [3.6](03-loans-and-releases.md#6-moves-stores-and-exchange) |
| `Copy` | `x` if the bits are enough, else `x.clone()` | transfer | [2.10](02-values.md#10-copies) |
| `Borrow` | the place as an input, `&raw const place`, `&raw mut place`, the value of a number, or the loan of a union | transfer, place | [3.3](03-loans-and-releases.md#3-which-form-a-loan-gets) |
| `Write` | `x = v`, or `fill(address, v)`, with the release of the old value | transfer | [3.6](03-loans-and-releases.md#6-moves-stores-and-exchange) |
| `Pin`, `Unpin` | nothing | body | |
| `Arithmetic`, `Unary` | a method of the number, an operator, or a function of the runtime | number | 12 |
| `Compare` | the operator; for two objects `ptr::eq` of their addresses; for positions a function that can fail | compute | 12 |
| `Not` | `!x` | compute | |
| `Convert` | `x as T`, with a check in place if it can fail | number | 12 |
| `OpenCompute`, `Quoted` | internal error: a published program has none | compute | 3 |
| `Bound` | `check(i, count, place)?` | compute | 11 |
| `Find` | one search in the map; with `fails` the failure, with `misses` a loan that can be missing | map | [2.8](02-values.md#8-maps-and-sets), [3.4](03-loans-and-releases.md#4-loans-that-can-be-missing) |
| `Test` | `is_some()`, `is_null()`, or `matches!` | union | [2.4](02-values.md#4-absence-and-unions) |
| `Begin`, `Complete` | one struct expression, or a `Space` that is filled and taken | build, literal | [2.3](02-values.md#3-classes-and-records) |
| `ArrayBuild`, `ArrayFill` | `[a, b]`, `[0; N]` | array | [2.5](02-values.md#5-fixed-arrays) |
| `Unpack`, `UnpackList`, `Split` | the parts into their slots | parts | 10 |
| `ClosureBuild` | an environment and a function value | closure | 6 |
| `InterfaceBuild` | the address of the object as `*mut dyn Shape` | view | 7 |
| `Widen` | nothing if the form is the same, `Some(x)`, the arm of the wider enum, or the function from one enum to another | union, arm | [2.4](02-values.md#4-absence-and-unions), [3.4](03-loans-and-releases.md#4-loans-that-can-be-missing) |
| `Join` | `join` of the runtime | text | [2.7](02-values.md#7-text-and-positions) |
| `Call` of a function of the program | `f(a, b)`, `Circle::area(&circle)` | call | 5 |
| `Call` of a function value | `(f.code.call)(f.environment, a)?`, or the known function | closure | 6 |
| `Call` through an interface | `(&*x).draw(a)?` | view | 7 |
| `Call` of an external function | the link with its conversions | foreign | [6.7](06-libraries.md#7-links-and-calls) |
| `Call` of an operation of the language | the rows of part 2 for its type; patterns in 13 | list, map, text, shared, unknown, pattern | |
| `Start`, `Await`, `Yield`, `Advance`, `Background` | `begin`, `.await`, `give`, `next`, `background` | suspend | [part 5](05-tasks-and-threads.md) |
| `Scope` | nothing; its slots are declared inside | control | 8 |
| `Choose` | `if`, `else if`, `else`, or a choice | control | 8 |
| `Loop` | `loop`, `while` | control | 8 |
| `Protect` | labelled blocks, and the finalizer behind them | body, handler, finalizer | 11 |
| `Leave` | `return`, `break`, `continue`, or the way to a handler | leave, scope | 8 |

An operation that `spares` names has no output, and neither has one that is not reached. `emit/body` walks a block with `nextReached`. Where a block has operations that are not reached, it stops at the first of them and drops the open expressions, which nobody uses any more.

## 3. Instances

- Each closed instance is a function of its own, and each closure is one whose first input is its environment.
- **A function made by `code`** is an instance like every other. Its messages name the place of the `code`, and its name comes from the function around it ([part 1](01-output.md#6-names)). It has captured nothing, and calls of it are known.
- **`ast` never reaches a backend.** `Quoted` exists only in a body that the compiler runs. The check of a finished program refuses it before.
- A slot can be without a name. Then the binding has none either, and the printer makes one.
- An arrow with fewer inputs than its type has all inputs in core. The ones that are left out are declared as `_`.

**Generic code.** `Program` has closed instances only. What each part of the language for generic code is here:

| Part | In Rust |
| --- | --- |
| instance of a function, a class, a record | a function or a struct of its own, named with a number |
| input that is copied before the call (`T` with `ImplicitlyCopyable`) | a `Copy` of core. If `Facts.spare` names it, the call gets the place itself. |
| default of a type parameter, types that follow from a claim | nothing. The instance has the types that were found. |
| `...xs` as a list of types | nothing. The instance has one input for each. |
| union as a bound, `typefn` with an entry for each arm or each type of numbers | nothing. The instance has the arm or the type that was chosen, and the operation of this type. |
| higher kinds, `F<_>` | nothing. `F<int32>` is closed in each instance, and is the struct of that type. |
| static arguments, computed extents | nothing. The instance has the number. |
| several constructors, methods or static functions with one name | a number behind the name |
| `ast<F>` parameters | erased by the shared compiler. The other arguments retain their places and order. |
| `code` | the checked generated instance with its source origin |
| `Plain`, `typefn<[Plain]>` | a checked capability with no implicit loan, release duty or copy permission |

The shared compiler closes Tsonic generics. The Rust runtime, native library calls and lifetime parameters at exported boundaries still use Rust generics.

## 4. Order of reading

Rust computes the operands of an operator and the inputs of a call from left to right, and a value that is read is copied or moved at that moment. So `a + bump(&mut a)` reads `a` before the call, as the language says. That is different from Mojo, and `nesting` of the shared compiler, which is made for such platforms, decides what can be written at its use.

Three places need care:

| Place | Rust | Output |
| --- | --- | --- |
| a store, `place = value` | computes the value first and the place afterwards | The parts of the place, such as an index, that the value can change get names before. |
| a loan as an input | is an address that is read later, by the function | the same as in core: a loan is a loan. G4 of part 3 keeps the changes out. |
| a type test or a choice inside of an expression | runs at its place | nothing |

- An operation that becomes a statement first gives a name to every open expression that is not a constant, a place that nobody changes or a loan of one.
- An expression is at most 100 deep.
- **Taking inputs.** In `Pair(owner, fail())` the error of `fail` releases `owner` in its original place. If `owner` is planned and written as the first input, Rust has moved it already, and the handler cannot release it. So if an operation takes an owner with a planned release and a later input can fail, `emit/body` computes the later inputs first into names, in their order, together with all earlier reads that could change. Then the operation takes its inputs. An automatic owner needs nothing: Rust frees what was moved into a call that does not happen.
- **Slots.** A slot is one variable, declared where it is first written. If branches write it, it is declared before them without a value, and Rust checks that every way fills it. A slot that nothing reads has no variable.
- **A temporary that is lent out of a block.** In `(when ? name.split("/")[0] : name).split(".")` the list of the first arm is lent, and the loan is used behind the branch. Rust ends a variable with its block. So the list is declared further out, in the innermost block that contains every use of its loans ([part 3](03-loans-and-releases.md#5-rules-for-loans), G6):

      let t_5;
      let t_3: *const Text;
      if when {
          t_5 = split(&*name, &SLASH, "main.ts:2:19")?;
          t_3 = at(&raw const t_5, 0);
      } else {
          t_3 = &raw const *name;
      }

  Rust knows on which way `t_5` has a value and frees it there.
- **A computed reading argument.** Keep a single-use owned temporary in its declared slot and borrow that slot at its consuming call. The producer still runs before later arguments, including failing vector loads. The slot must have no other use, and its reading loan must have just that synchronous call as a use. Only a whole ordinary slot can stand directly. A projection could require evaluating an address again. Keep the normal address for a retained loan, a frame that can suspend or a slot with manual storage. A sequence such as `load(a).multiplyAdd(load(b), load(c))` therefore names each loaded vector once and passes references in source order. This rule depends on the use of the value and applies to other types too.
- **A temporary of Rust** ends with its statement. So no address is taken of a value that has no variable. Rust refuses it (E0745).

## 5. Calls and results

| Input | Declared | At the call |
| --- | --- | --- |
| read | `x: &T` | `&place`, `&*p`, `x` if it is such an input itself |
| read, a number | `x: i32` | the value |
| read, a union with an arm that is no number | the loan of the union: `x: *const V`, `x: Union_1_Loan` ([part 3](03-loans-and-releases.md#4-loans-that-can-be-missing)) | the loan, made from the place or passed on |
| read, a function or an interface | `x: Function_1`, `x: &dyn Shape` | the two pointers |
| `mut<T>` | `x: &mut T` | `&mut place`, `&mut *p`, `&mut *at_mut(&raw mut list, i)` |
| `owned<T>` | `x: T` | `x`, or a new value |
| `Slice<T>`, `mut<Slice<T>>` | `x: &[T]`, `x: &mut [T]` | a part, or the whole |
| any of these, in an async function or a generator | [part 5](05-tasks-and-threads.md#4-await) | |

- **A copy that nobody can see.** `Facts.spare` proves that the loan of an implicit copy for a call could have used the original place instead. Then the call gets the place.
- The physical order of the inputs is that of `Call.inputs`. The receiver is the first one.
- **Inputs that lend to the result** use `*const T` or `*mut T` in place of the references above. Use the signature's result origins, including the receiver and loans carried by aggregates or closures. Retain value forms and existing loan handles. The declaration and the caller use the same input positions. A fresh Rust reference would give the result a new tag that a later read of a neighbouring field could invalidate. Public wrappers still expose references with their declared lifetimes.
- **The result** is `T`, or `Result<T, Failure>` if the function can fail. A result that is a loan has the form of part 3. No input or result has a written lifetime: the references are only inputs, and the results are pointers.
- **A function that can fail** uses `?` only when a direct return performs its entire failure edge. Otherwise follow the planned releases, handler and finalizers ([part 3](03-loans-and-releases.md#7-releases)). A result that is not used is `let _ = …;` for an automatic value, which frees it at once.
- Give synchronous receiver methods up to 64 verified operations the ordinary Rust `#[inline]` hint. This includes the common path of an allocator-backed list insertion even with its cold growth branch. Rust still decides whether to inline. Omit the hint on exported C symbols, tasks and generators.
- **A known target.** If `ValueTarget.known` names the function behind a value, the call is written directly with the environment as its first input.

## 6. Function values

A function value has two words: the address of its environment, and the address of a table with its code. `runtime/storage/function` has both types:

    pub struct Function<F: 'static> { environment: *mut (), code: &'static Code<F> }
    pub struct Code<F: 'static> { pub call: F, pub release: unsafe fn(*mut (), Option<&mut Steps>) -> Result<(), Failure> }

Each function type of the output has a name in `tsonic_types.rs`:

    pub type Function_1 = Function<unsafe fn(*mut (), i32) -> Result<i32, Failure>>;

    let mut sum = 10;
    const add = (n: int32): int32 => { sum += n; return sum; };
    each(rows, add);

    pub struct add_captures { pub sum: *mut i32 }
    pub unsafe fn add_closure(environment: *mut (), n: i32) -> Result<i32, Failure> {
        let captures = environment.cast::<add_captures>();
        unsafe {
            *(*captures).sum = (*(*captures).sum).wrapping_add(n);
            Ok(*(*captures).sum)
        }
    }

    let mut storage = core::mem::MaybeUninit::<add_captures>::uninit();
    let add: Function_1 = unsafe {
        Function::local(storage.as_mut_ptr(), add_captures { sum: &raw mut sum },
                        &Code { call: add_closure, release: nothing })
    };
    each(rows, add)?;

- **The table is a constant.** Rust puts `&Code { … }` with constant fields into static memory, one for each place that makes a function value. No number and no list of all functions is needed.
- **A call** takes 1.34 ns, like that of `Box<dyn FnMut>` (R13). The code can always fail, because the shared compiler treats each such call so. A function that cannot fail gives `Ok`.
- **Why not `dyn FnMut`.** A changing closure needs `&mut self`. A function value can be called through a loan for reading, copied as a loan, and lie in several loans at once, while its captures are pointers to what it changes. A receiver of `dyn` can only be a reference or a `Box`, and either would promise more than the program does. The receiver `*mut Self` is not stable in Rust.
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
- **A loan for reading** borrows the two words. The plan of releases says who ends the value. `mut<F>` is a pointer to the variable, because another function can be stored there. A function value has 16 bytes, also in an `Option`.
- **The environment** is a struct in the module of its closure, with a field for each capture: a value, or a loan as in a field of a class. The field number is the capture position. An owned capture uses the
  field address directly as manual storage. A move reads the selected
  place once. A replacement follows the verified release list and uses a
  raw write, including when only some paths moved the previous value.
  The environment stays allocated across the call. LLD 6 (ARROW02)
  guarantees that each owned capture is whole at every return and failure.
  No extra release of the environment belongs at a call exit.
- **Environment in the frame** of the function that makes it, in a `Space`, if `Stays.inside` of `Program` allows it. In an async function this is a variable like every other, because its future never moves.
- **Environment in a block** otherwise. "In a block" is always correct.
- **Two ends.** `add_end` releases the planned captures, the last one first, and frees the automatic ones. `add_free` does the same and gives the block back. The table selects the release function for the storage or `nothing`.
  A release entry takes an optional active Steps walk. With recursive
  captures it enqueues the environment at its stable address, with the
  heap deallocation below it on the stack. Outside a walk the same entry
  starts cleanup through TryRelease. If the shared compiler knows the function of a value, its end is called directly. A capture that belongs to a group of [deep structures](03-loans-and-releases.md#9-deep-structures) makes `step` of the table point to its step.

## 7. Interface values

A reachable interface has a Rust trait in `tsonic_types`. A reachable
`Delivery` supplies one implementation per concrete type. Its functions
are in slot order. Each slot takes its closed signature from the requirement, including the receiver mode and origins. The adapters
accept references for borrowed receivers. An owned slot takes `self: Box<Self>` and moves `*self` into the implementation once. The box then releases its allocation. Adapters wrap infallible
results in `Ok`. The implementation selects the call convention for its slot, just as a function value does. An async implementation starts its task on the current loop with the release policy of its output. A generator hands back its sequence without stepping it. In either case the body can fail later, at the wait or step. A synchronous function returning the same task type already supplies the task and starts nothing in the adapter. The following example uses an infallible cleanup.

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
- A read loan uses `*const dyn View_1` in storage and a reference during
  a call. A concrete read loan coerces without allocation. The static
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
- **From a slice.** A slice as `Indexed<T>` has no object of a fixed size, and `dyn` needs one. If `delivery` has a slice for an interface type, the type is an enum with two arms, `Object(*const dyn …)` and `Slice(*const [T])`, and a call is a `match`. Only the interface types with such a delivery have this form.
- A public caller can supply a trait implementation even when no local class supplies one. Emit every requirement and dispatch through the receiver. Generate concrete implementations only for reachable deliveries.
- An interface as a bound of a type parameter needs none of this: the instance is closed and calls the function directly.

## 8. Control flow

| Operation | Rust |
| --- | --- |
| `Choose` | `if`, `else`; `if c { a } else { b }` as a value if both sides are short expressions |
| a chain of `Choose`, each in the block `no` of the one before | `else if`. It is followed in a loop, so a `switch` with many cases needs no deep stack here and no deep nesting in the output. |
| a test whose answer the type gives, such as the last arm of a union | no test. In a chain it is the `else`. The block that is left keeps its braces, so that its names stay apart. |
| `Loop` that begins with its condition | `while c { … }` |
| `Loop` | `loop { … }` |
| `Loop` with a step | `loop { 'next: { … } step }`. `continue` is `break 'next`, so the step is written once. |
| `do … while (c)` | the same, with the test in the step |
| `Leave` of a loop | `break`, `continue`, with the label if it is not the innermost one: `break 'loop_2` |
| `switch` | a chain of `Choose` in core, so `if`, `else if`, `else` |
| `ReturnExit` | `return value;`, `return Ok(value);` |
| `ThrowExit` | the way of a failure: `return Err(failure);`, or `break 'failed_1 failure;` |

A label is written only where a way needs it. Labels have the names `loop`, `next`, `ok`, `failed` and `finally` with a number. Names of labels are apart from all others in Rust.

A union that is tested with several `Choose` is not written as one `match`. Each `Choose` has its own test, and the optimizer makes one table of jumps from them. A `match` would need the arms as patterns that bind references.

## 9. Loops over values

| Source | Goes on by | Item | Cost |
| --- | --- | --- | --- |
| `T[N]`, `T[]`, `Slice<T>` | a number, without a check, because the source cannot change | the place of the element; a number is copied | the same as an iterator: 0.034 ns (R11) |
| class with `Indexed<T>` | a number up to `count()`; `at` is an ordinary call that can fail | the pointer that `at` returns | one call for each item |
| interface value `Indexed<T>` | the same through the trait | the same | one call through a pointer |
| `string` | `next_character` of the runtime with the offset in bytes | the number of the character | |
| `Map`, `Set` | the next entry that is not a gap | pointers to key and value in the entry | 0.48 ns without gaps (R14) |
| `Sequence<T>` | `next()`: an item, or nothing at the end; an error is `Err` | the item itself | 0.13 ns (R10) |
| `AsyncSequence<T>` | the same, after a wait | the same | [part 5](05-tasks-and-threads.md#8-async-sequences) |

An absent item is an item: the answer of `next` says that there is one, not its value.

    let mut i = 0u32;
    while i < rows.len() as u32 {
        let row = *at(rows, i);
        …
        i += 1;
    }

**Leaving a loop over a sequence.** The sequence is a planned value of the loop. After the end or an error of its own it is given up. On every other way the item is released first and then the sequence is closed, once.

## 10. Taking values apart

| Operation | Output |
| --- | --- |
| `Unpack` | `let Pair { left, right } = pair;`. No struct has a `Drop`, so Rust allows it, and no hook runs. |
| `UnpackList` | Save the list count before consuming elements. With a rest, drain the bounded prefix once, then move the original list to the tail. Otherwise consume the iterator. Gaps retain their original order in the skipped slot. A fixed array uses its owning iterator. A missing position gives `None` until the separate `Bound` or default. |
| `Split` | `split_check(…)?`, then two slices from the same address: `first_part`, `second_part` |
| `SharedStep` in a place | a `match` over the arms ([part 2](02-values.md#4-absence-and-unions)) |
| `Test` with several arms | [part 2](02-values.md#4-absence-and-unions) |

These cannot fail, except for `Split` and a `Bound` beside them. Each is one pass over what is moved.

## 11. Errors

- **`Result<T, Failure>`** is the result of every function that can fail. The facts of a body say it for operations. A release can fail too, and for a type parameter only the closed types say whether it does. So `layout/raising` adds the releases that can fail and spreads the answers from the called bodies to their callers until nothing changes. A function that cannot fail has no `Result`. Every async function and every generator has one, because it can be closed ([part 5](05-tasks-and-threads.md#6-closing)).
- **`Failure`** is a 16-byte enum holding a boxed dynamic report, a reference to a static report at a literal throw site, or a close without a report. Each variant has its own closing and offered bits. `Report` has the text and the place in the source, such as `main.ts:3:9`. `Result<i32, Failure>` has 16 bytes. The offered bit prevents a second offer to the entry handler. No stack is recorded. `error.message` is a copy of the text.
- An error that is made, goes through four calls and is dropped takes 17 ns (R6). The form in place would take 12, but would make every result that can fail 32 bytes long.
- **An error of a library** is `Err(e)` of its function. `from_native(e, place)` makes a `Failure` with the place of the call and the text that the error writes. A native file can give a `Failure` itself, which goes on unchanged ([part 6](06-libraries.md#7-links-and-calls)).
- **What nobody caught** is in [part 5](05-tasks-and-threads.md#11-an-entry-that-waits).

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

In an async function and a generator the handler begins with `if failure.closing { … }`, which goes on to the next one further out ([part 5](05-tasks-and-threads.md#6-closing)).

During slice 2 the Rust tree keeps the number of each verified continuation
within its protect operation. Zero means fallthrough. Split release lists
at the scopes crossed by each continuation. A returned value stays in its
slot until the finalizer finishes, and an error waits in a local option.
The printer uses a labeled block and emits one copy of the finalizer.
Coalescing identical routes and eliminating single-way tags are pending.

**A finalizer** stands behind its `try` once, and the ways through it are kept in two variables (`emit/control/finalizer`):

    let mut way = 0u32;
    let mut pending: Option<Failure> = None;
    let mut result: Option<Text> = None;
    'finally_1: {
        pending = Some('failed_1: {
            …
            result = Some(value); way = 1; break 'finally_1;       // return
            …
            break 'finally_1;                                      // the end of the body
        });
    }
    …                                                              // the finalizer
    if let Some(failure) = pending { …releases further out…; return Err(failure); }
    if way == 1 { …releases further out…; return Ok(result.unwrap_unchecked()); }

- `return`, `break` and `continue` of the body first release the scopes inside of the `try`, then set `way` and leave the block. The value of a `return` waits in the slot of the result.
- **An error of a release on such a way.** If a release inside of the `try` fails after a `return`, the scopes further out release what they release for this `return`, and then its result, which nobody gets. A failed release on a break or continue can cross more scopes than the jump. Follow the verified failure exits in order, including scopes absent from the successful jump. Never repeat a completed release.
- **A way over a handler.** `try { return f(a); } catch { … }` releases `a` behind the `try`, because the error of this release does not belong to the handler. With labels this needs no variable: the `return` leaves the block of the handler with `break` to a block of its own, behind which the releases and the `return` stand.
- `continuations` of `Verified` names the ways that wait. Those with the same releases further out and the same target have one number. If only one way goes on behind the finalizer, no number is written. A `match` over `way` is written for more than two.
- Behind the finalizer each way goes on as if it began there: to the next finalizer around it, or to its target.
- If the finalizer never ends, nothing is written behind it. What waited is released by the lists of the ways out of the finalizer.
- A way out of a finalizer while a body is closed is in [part 5](05-tasks-and-threads.md#6-closing).
- **Results of a `return` that waits.** Core can have several slots for them, one for each `return`, also with different types when a later one makes the value wider. Each is a variable of its own, and `way` says which one counts. The value goes to the caller only on the edge that really leaves.
- **An error that waits is dropped** when the finalizer leaves by itself. `pending` is an automatic variable, and Rust frees it with its block.
- **Slots.** Rust does not know which value goes with which way. A slot that is declared outside of such a `try` and gets a value or gives it away inside is a `Space` with a flag if its release is planned, and else an `Option`.

## 12. Numbers

| Operation | Output |
| --- | --- |
| `+ - *`, unary minus of integers | `a.wrapping_add(b)` and the others. The operators would end the program on overflow if the profile of the user asks for it. |
| `+ - * /`, unary minus of floats | native operator for `f32` and `f64`, [small formats](02-values.md#2-the-form-of-each-type) at their own width |
| bits | the operator, `!a` for `~` |
| `/`, `%` of signed integers | the check for zero if it can be zero, then `wrapping_div`, `wrapping_rem`. For minimum and −1 checked division faults, checked remainder still gives zero. Never use Rust’s overflowing division or `checked_rem` for this pair |
| `/`, `%` of unsigned integers | the check for zero, then the operator |
| `%` of floats | truncated quotient semantics. Use native `%` where available, including the sign of the dividend on zero (R11) |
| shifts | require `count < width` before any masking, then `wrapping_shl`, `wrapping_shr`, which need no second check |
| `>>>` of a signed integer | the same through the unsigned type: `(a as u32).wrapping_shr(n) as i32` |
| `**` of integers | `wrapping_pow`; with `checked` `checked_pow` |
| `**` of floats | platform power, round the result at the selected width. No constant evaluation in the backend |
| `checked(…)` | `checked_add` and the others, with the failure of the language for `None`. For `<<` test that shifting the result back by the valid count restores the input, using its signedness. Respect the lexical checked flag on each operation. |
| comparison | the operator. Two loans of objects compare their addresses with `ptr::eq`. |
| integer to integer | `as`; `try_from` with `checked` |
| integer to float, float to float | one direct rounding from the actual source. Use `as` only for exact or correctly rounded native conversions |
| float to integer | require finite, truncate toward zero, then require the integer in [min, max + 1) before `as`. Use exact powers of two for the bounds. This includes `uint32(-0.5)` giving zero |

**Checks** stay at the operation, with its source location. The failure
takes its planned edge, including releases, handlers and finalizers. A
direct `return Err(…)` or `?` requires that exact exit. Omit a check only
when proved unnecessary. A textual minus on a minimum signed literal
does not introduce an extra negation of the already typed constant.

**Rounding.** Keep operand order. Use target defaults for contraction of
a product and a following addition or subtraction. Never request fast
math, reassociation or flushing subnormals. Rust output writes the
operators separately and does not force `mul_add`.

A check, an addition and their failure cost 0.22 ns with `checked`, and an ordinary addition 0.034 (R11).

## 13. Regular expressions

[Part 19 of the specification](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/19-regular-expressions.md) says what a pattern matches: ECMA-262, edition of 2024, with the flag `u`, and the flags `i`, `m`, `s`. The crate `regex` has no backreferences and no look ahead or behind, and finds another match for some patterns, because it does not go back. So the runtime has an engine, written in Rust for UTF-8. Its steps and its search are those of the [Mojo engine](https://github.com/tsoniclang/tsonic-mojo/blob/main/docs/design/lld/04-functions.md#13-regular-expressions), which runs the list of tests in use there.

| File | Owns | Excludes |
| --- | --- | --- |
| `runtime/text/pattern_steps` | from the text of a pattern and its flags to its table | whether the pattern is right |
| `runtime/text/pattern_search` | one search from a place in a text | what is done with the match |
| `runtime/text/pattern` | `RegExp`, `Match`, and the operations of part 19 | |
| `runtime/text/pattern_matches` | the sequence of `findAll` | |
| `runtime/text/unicode` | the characters of each property, and the simple case folding, of Unicode 17.0 | |
| `emit/values/pattern` | the calls, and the constants of the literals | |

- **The table** is a list of `i32`: four numbers at the front, the steps, the names of the groups. A step is a kind and its numbers. Every distance counts from its own place.
- **The search** tries the ways in the order of the edition and goes back to the last fork when one fails. The open forks and the earlier values of the registers are in one list, so neither a long text nor 256 nested groups need a deep native stack. If the pattern begins with a character, the search looks for its first byte.
- **`RegExp`** is an `Arc` of the table. It can go to another thread and be copied.
- **A literal** is `static PATTERN_1: LazyLock<RegExp>`, one for each text with its flags in the program. The table is made at the first use, once for the process. That is how a pattern is kept in Rust by hand. **Not chosen:** a table that is computed while the program is built. Rust computes no list with an unknown length then, and a second translation of patterns in the compiler would be a second owner of the same rule.
- **`new RegExp(text, flags)`** asks the reader of the compiler first, `src/patterns`, which this backend has compiled into `pattern_reader.rs`, and gives its reason as the error.

**`Match`** has the text that was searched, start and end in bytes, a list with the ranges of the groups, and the `RegExp` for the names. The text of a group is made when it is asked for.

| Operation | Function of the runtime |
| --- | --- |
| `r.test(t)`, `r.find(t)`, `r.find(t, from)` | `test`, `search`, `search_from` with the check that the position belongs to the text |
| `r.findAll(t)` | a `Sequence<Match>` of the runtime, which owns text, pattern and place |
| `t.replace`, `t.replaceAll` with a text | the parts between and the new text, joined once |
| the same with a function | `rewrite`, which gets the function value, calls it for each match, and gives its error on |
| `t.split(r)` | the parts without the groups |
| `m.text`, `m.start`, `m.end`, `m.group`, `groupStart`, `groupEnd` | a new text; positions; the fault of the language for a group that the pattern does not have |

After an empty match `findAll`, `replaceAll` and `split` go on by one character. The limits, 256 nested and 32,767 groups, are those of the reader.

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
        let mut i = 0u32;
        while i < rows.len() as u32 {
            let row = *at(rows, i);
            if row == limit {
                return Err(Failure::new(Text::literal("limit"), "main.ts:4:31"));
            }
            sum = sum.wrapping_add(row / 2);
            i += 1;
        }
        return Ok(sum);
    }

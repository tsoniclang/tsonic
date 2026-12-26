# Measurements

What was tried by hand before the design of this backend, on 26 December 2026. The programs are the Rust that a backend could write: every loan, release and conversion is already decided, and the Rust compiler only translates. They are compared with Rust that a programmer writes for the same purpose.

**Conditions.** rustc 1.98.1, edition 2024, Linux x64, 24 processors, `-O`, times without a panic handler. At most 4 processors and 6 GB for a build. Other builds ran on the machine at the same time, with a load between 1 and 9. Each time is the best of nine rounds. Differences below 20 percent say nothing. Miri is that of the nightly compiler of the same day, installed in a folder of its own.

Each row has a number, so that the design can refer to it.

## 1. Loans

### R1. What the borrow checker accepts

Thirteen small programs that need no other check than ours, written with references:

| Program | Rust |
| --- | --- |
| two fields of one object lent for change | accepted |
| a walk along a chain with `ref mut` | accepted |
| a loan in a field, a list of loans, one of two loans chosen by a condition | accepted |
| an owner moved after the last use of its loan | accepted |
| two elements of a list | refused, E0499 |
| two elements of a fixed array with known indices | refused, E0499 |
| a loan that is returned on one path only | refused, E0499 |
| two loans in one object, one of them used longer | refused, E0503 |
| an input `n` read from the object that is lent for change by the input before | refused, E0503 |
| a method called on the whole object while a loop changes a part | refused, E0502 |
| an object that owns a list and has a loan of it | refused, E0515 |

The shared compiler refuses some of these too, for example the method on the whole object. The others are common. So references cannot be the form of every loan.

### R2. The rule that has defined behaviour

`&mut T` promises the Rust compiler that nothing else reaches the place. A wrong promise is undefined behaviour, also where the program looks right. Twelve programs follow this rule:

1. A loan that has a name, or stands in a field, a list, a capture or a result, is a raw pointer, `*const T` or `*mut T`. It is made with `&raw const` or `&raw mut` from the place itself.
2. A reference exists only as an input, for the time of one call: `f(&mut *p)`. The language guarantees that inputs for change do not overlap.
3. An element of a list is reached through `as_mut_ptr()` and the index. No reference to all elements is made while a loan of one of them lives.
4. An object in a block that a loan can point into while its owner moves is not held by `Box`, but by a pointer of ours.

| Tried | Stacked Borrows | Tree Borrows |
| --- | --- | --- |
| elements of lists and arrays, parts of a split list, fields between uses of the owner, returned and stored loans, a walk, a map, a capture, fields of two elements | defined | defined |
| a loan into a `Box` that moves meanwhile | **undefined** | **undefined** |
| the same place as an input for change and one for reading | **undefined** | **undefined** |
| a reference for change to the whole object while a loan of a part lives | **undefined** | accepted |
| `v[1] = 4` through `IndexMut` while a loan of `v[0]` lives | **undefined** | accepted |

The two models are proposals. Rust has not decided on one, so the rule keeps both.

### R3. Cost

| | ns for each element |
| --- | ---: |
| sum of a list through a reference | 0.034 |
| the same through a raw pointer | 0.034 |
| `a[i] += b[i] * k` with references as inputs | 0.073 |
| the same with raw pointers as inputs | 0.061 |

Rust refuses a reference that is made silently from a raw pointer, as in `(*p).len()` (lint `dangerous_implicit_autorefs`). The output has to write it: `(&*p).len()`.

### R19. A place inside of an `Option` or an enum

Rust has no expression for the address of what is inside of `Some`, only a pattern that makes a reference. Two loans for change of two fields inside of the same `Some`, used in turns, and the same inside of an enum:

| How the address is made | Stacked Borrows | Tree Borrows |
| --- | --- | --- |
| `match &mut *p { Some(v) => v as *mut T, … }` | **undefined** | **undefined** |
| the address from a pattern for reading, with the origin of `p`: `match &*p { Some(v) => p.cast::<T>().with_addr(address of v), … }` | defined | defined |

The second form costs nothing after optimization: a walk along 1,000 nodes that adds to each takes 1.01 ns for each node, and with references by hand 1.25 ns. `Option` keeps its 8 bytes for a pointer.

## 2. Releases

### R4. The order of Rust's own `Drop`

| Case | Language | Rust |
| --- | --- | --- |
| locals, assignment, an early error, an owner that was moved on one path, a constructor that fails | | the same |
| fields after the hook | last declared first | **first declared first**. The same as the language if the fields are written backwards. |
| elements of a list and of a fixed array | last first | **first first** |
| captures | last acquired first | **first acquired first** |
| a variable that is declared early and filled later | by the time when it was filled | **by its declaration** |

`Drop` also cannot give an error, and the release of a task can fail. Moving a field out of a type with `Drop` is refused (E0509).

### R5. Cost

| | ns |
| --- | ---: |
| two owners, one of them conditional, two calls that can fail, with `Drop` and Rust's own flags | 5.49 |
| the same with releases written by us, flags of ours and labelled blocks | 5.47 |
| make and release a chain, for each node: nested `Drop` | 30 |
| the same with a loop | 20 |

A chain of 1,000,000 nodes ends the program with a stack overflow if it is released by nested `Drop`. The loop takes 19 ns for each node.

A labelled block gives the way out of a body its place without a closure or a panic. Rust follows the control flow exactly in this form, so it knows that `count` has a value behind the outer block, and that `tx` is still there in the handler:

    let count: i32;
    'ok: {
        let failure = 'failed: {
            count = match write(&mut tx, items) { Ok(value) => value, Err(failure) => break 'failed failure };
            break 'ok;
        };
        // releases for the error
        return Err(failure);
    }

With a `Result` as the value of the block and `if let Err(…)` behind it, Rust refuses the same program (E0381, E0382), because it does not connect the value with the way.

Nothing in Rust reports a release that was forgotten. A test build can: a type with a planned release gets a `Drop` there that ends the program.

## 3. Errors

### R6. Four calls, one list made and released on the way

| | never fails, ns | always fails, ns |
| --- | ---: | ---: |
| `Result` with a boxed failure, `?` and `Drop` | 4.85 | 16.5 |
| `Result` with a boxed failure, releases written | 4.83 | 16.9 |
| `Result` with the failure in place, 32 bytes | 5.71 | 11.6 |
| `Result` with one word, a fixed text without a block | 5.18 | 5.4 |
| panic and `catch_unwind` | 4.57 | 1,728 |

`Result<(), Box<_>>` has 8 bytes and `Result<i32, Box<_>>` has 16. The [specification](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/14-descriptions.md) already says that a panic ends the program, so `panic = "abort"` is possible.

### R22. A panic of a crate when the profile unwinds

`panic = "abort"` stands in the manifest of the user, so the design cannot rely on it. Three forms with the dev profile of Cargo, each with a panic on the first thread, on a second thread, on a thread that the crate started, and in a future of the crate:

| Form | Values of the program that were released on the way | End of the program |
| --- | --- | --- |
| nothing | released, although a frame can have an element that was already taken | only on the first thread, status 101. The panics on the two other threads were lost, and the program went on with status 0. |
| a hook that ends the process | none | always, by `abort`. It also ends a program in which the crate catches its own panic. |
| a guard around each call into the crate, whose `Drop` ends the process | none. The frames of the crate are left first, as in every program of Rust. | always, by `abort`. A panic that the crate catches itself stays its own matter. |

The message of Rust with the place is printed in all three. The guard works without a hook, so also in a library, which has no start of ours. With unwinding, a call that does nothing but multiply takes 1.12 to 1.26 ns without the guard and 1.12 to 1.19 with it. With `abort` the compiler removes the guard.

## 4. Tasks

A loop of ours of about 60 lines runs `async fn` of Rust on one thread. A started task is one block: a head with its state, the result and the native future. The address of the head is the data of the `Waker`, so waking needs no count.

### R7. Closing

A closed task goes on once more with a mark in its head. The innermost wait then gives a failure "closing", which leaves the body like any error. Handlers let it pass, and finalizers run as ordinary code.

| Tried, all with the order that the specification asks for | |
| --- | --- |
| a nested body with a `catch` and a `finally`, closed while it waits | inner owner, `finally`, outer owner |
| the same, and the `finally` fails | the error arrives at the one who closes |
| a task closed while it waits for another task | the inner one is closed first |
| a loop over a sequence that is left early | the owners of the sequence are released |
| a loan of a local across a wait, 300 levels of recursion, a background task | |

Miri finds nothing undefined in either model.

**The mark on an error.** An error that a finalizer raises during closing has to pass the handlers further out as well, so the failure has a field for the mark beside its text. At the end of a finalizer the new error takes the mark of the failure that waits: `x.after(pending.closing())`. A handler inside of the finalizer still catches as always.

| Tried, with the order and the error that the specification asks for | |
| --- | --- |
| a `finally` that fails inside of a `try` with a `catch`, body closed | the `catch` is passed, the outer `finally` runs, the error arrives at the one who closes |
| the same body, not closed | the `catch` gets the error |
| the same body as a started task that another body waits for inside of a `try` | the `catch` of the waiting body is passed too |
| a sequence whose `finally` fails, in a loop inside of a `try`, body closed | the `catch` around the loop is passed |

The one who closes gets the error without the mark, because for it the error is an ordinary one. `Failure` with a pointer to the text and the mark has 16 bytes, and so has `Result<i32, Failure>`. Both programs of this trial are defined for Miri in either model.

A future that is only dropped releases its locals, but it runs no `finally` and gives no error. So this is allowed only for a body that has nothing to release and no finalizer.

### R8. Time

One `await` in a loop. "Turn" means that the innermost function waits once for the next turn of the loop.

| ns for each round | 2 levels | 12 levels |
| --- | ---: | ---: |
| ordinary calls that are not inlined | 2.9 | 11.9 |
| async, nothing waits | 2.7 | 9.5 |
| async, waits one turn, output as emitted | 10.4 | 22.4 |
| the same written by hand without failures, on the same loop | 7.2 | 18.8 |
| the same written by hand on `tokio`, one thread, `yield_now` | 85 | 101 |
| each call a task with a block of its own | 69 | 299 |

A direct `await f()` needs no block: the future of `f` stands in the future of its caller. The difference between output and hand, about 3 ns for each wait, is the failure and the test for closing.

| | ns |
| --- | ---: |
| start a task that ends at once and take its result | 9 |
| start a task with two levels and two owners, let it wait, close it | 27 |
| the same, dropped without closing | 21 |

### R9. Memory

| | bytes |
| --- | ---: |
| one waiting task with two levels and two lists of 8 bytes, 10,000 of them, lists and allocator included | 231 |
| frame of 12 nested levels | 272 |
| frame if an input of 128 bytes goes through 1, 2, 3, 4 levels | 320, 456, 592, 728 |
| frame of the deepest of 200 levels, each with a text and two calls | 12,848 |

A large input is stored again at each level. Rust does not remove these copies. Since the caller waits, the input can go down as a pointer to the place where the caller has it, and the callee takes the value out of that place or releases it there. An input of 144 bytes through 4 levels, where one level also keeps it in a variable:

| | frame, bytes | ns for each call, one turn |
| --- | ---: | ---: |
| as a value | 816 | 43 |
| as a pointer | 424 | 25 |

Miri accepts it in both models. A started task gets the value itself, because its caller goes on.

A function that contains itself needs a block for the call that closes the circle.

### R10. Sequences

A body with `yield` is an async block that puts an item into a cell and stops. No loop and no waker is needed. In a loop over 100,000,000 items the compiler removed the sequence completely, on the stack and in a `Box<dyn Future>` whose type it could see: 0.13 ns for each item, against 0.16 ns for an iterator by hand and for a plain loop. The `gen` blocks of Rust are not stable and are not needed.

### R23. The loop as a variable of the thread

One look at the variable with the test for a thread without a loop takes 1.20 to 1.32 ns together with the call around it, and the same function with the loop as an input 1.23 to 1.45. The difference is noise. On a second thread, and before the loop is made, the answer is the failure.

## 5. Values

### R11. Numbers and indices

| Sum of 1,000 numbers | ns for each |
| --- | ---: |
| index that is proven, no check, wrapping addition | 0.034 |
| iterator by hand | 0.034 |
| our check with `Result` | 0.037 |
| Rust's own check with a panic | 0.063 |
| `checked` addition with `Result` | 0.22 |

`wrapping_add`, `wrapping_div`, `wrapping_rem`, shifts, `as` from integer to float and `%` of floats give the results that the specification fixes, each tried at its limits. `as` from float to integer saturates and gives 0 for NaN, so our check stands before it. Rust writes `0.0000001` and `1000000000000000000000` for `1e-7` and `1e21`, which is not the notation of the specification. `trim` and `to_lowercase` give the specified results for U+00A0 and for a sigma at the end of a word. The Unicode version is 17.

### R26. Digits of a float

299,948 numbers: 200,000 between 2^45 and 2^53 with random bits, where numbers equally far from two short texts are frequent, and about 100,000 random patterns of 64 bits. The digits of `{:e}` were compared with those that Node gives, which follow the rule of the specification: the shortest digits, of these the nearest, and of two equally near ones the even one. 11,774 numbers differ, all of them because two are equally near. With the correction of [part 2](lld/02-values.md#7-text-and-positions) none does.

`str::parse::<f64>` accepts `inf`, `nan`, `infinity`, `.5` and `5.`, which the language does not.

### R12. Texts

| ns | 8 bytes | 100 bytes |
| --- | ---: | ---: |
| copy and release a `String` or an owned `Cow` | 9 to 14 | 9 to 15 |
| `Arc<str>` | 2.6 | 2.7 |
| `Rc<str>`, one thread only | 1.2 | 1.3 |
| a type of ours, 24 bytes, atomic count, static texts without a block | 3.6 | 3.6 |

| A literal as an owned text | ns |
| --- | ---: |
| `String::from` | 9.0 |
| `Cow::Borrowed` | 1.1 |
| the type of ours | 0.7 |

Appending a piece of two bytes takes 2.7 ns with `String` and 3.4 ns with `Cow`.

### R13. Unions, functions, interfaces

| | ns |
| --- | ---: |
| `match` on an enum that is lent as a whole | 1.50 |
| the same, lent as an enum of loans of its arms | 1.55 |
| call of a `Box<dyn FnMut>` | 1.33 |
| call of a pair of an environment and a table of ours | 1.34 |
| call through `dyn Trait`, two classes in turn, objects in blocks | 6.1 |
| the class itself, not inlined, objects in the list | 1.1 |

`Option<Box<T>>` has 8 bytes, `Option<String>` 24.

### R14. Maps

200,000 texts as keys, the same hash function in both. `IndexMap` is a list of entries in their order and a table of positions.

| ns for each entry | `HashMap`, no order | `IndexMap` |
| --- | ---: | ---: |
| insert | 95 | 58 |
| get | 36 | 33 |
| walk | 0.97 | 0.48 |
| remove | 107 | 66, but the last entry takes the place |
| remove and keep the order | | 376,000 |

So the form of `IndexMap` is right, but removing needs gaps that are closed later, as in the map of the Mojo backend.

### R15. Shared values and locks

| | ns |
| --- | ---: |
| copy and release `Rc`, `Arc` | 1.1, 4.0 |
| `Mutex` of the library: lock, add, unlock | 3.6 |
| the same with the owner compared first, so that a second lock by its owner is an error | 3.6 |
| `AtomicU64`, addition with `SeqCst` | 1.6 |

Four threads with 1,000,000 locks each gave 4,000,000.

## 6. Building

### R16. A program of 98,889 lines

Generated in the form of the output: 119 modules, 476 structs, 476 unions, 5,714 functions with raw pointers, `Result`, labelled blocks and written releases. All functions are used. The compiler itself, as emitted for Mojo, has 277,000 lines and 17,000 functions, so it is about three times as large.

| Seconds, 4 processors | one crate | eight crates |
| --- | ---: | ---: |
| `cargo check` | 4.4 | |
| no optimization | 6.6 | 5.3 |
| `opt-level = 1` | 12.9 | |
| `opt-level = 2` | 15.3 | |
| `opt-level = 3` | 17.9 | 10.6 |
| `opt-level = 3`, one unit | 32.4 | |
| `opt-level = 3`, thin LTO across crates | | 13.7 |
| native `Drop` instead of written releases | 16.8 | |
| one function changed, no optimization, incremental | 2.3 | 1.0 |
| one function changed, `opt-level = 3`, incremental | 2.5 | 1.0 |

The largest process took 0.9 GB with one crate and 0.22 GB with eight. The program has 4.6 MB, 24.6 MB with line tables and 10.7 MB without optimization.

### R25. A program of the size of the compiler

The same generator as in R16, with 267,073 lines. 4 processors, release profile.

| | Seconds | Largest process | All processes together | Program |
| --- | ---: | ---: | ---: | ---: |
| 98,000 lines, for comparison | 14.8 | 0.89 GB | 0.78 GB | 4.5 MB |
| one crate, defaults of Cargo: `opt-level = 3`, 16 units | 45.3 | 2.25 GB | 2.13 GB | 11.7 MB |
| one unit | 97.7 | 2.31 GB | 2.20 GB | 11.2 MB |
| 64 units | 48.5 | 2.12 GB | 2.00 GB | 11.8 MB |
| `opt-level = 1` | 41.8 | 2.05 GB | 1.93 GB | 12.8 MB |
| with line tables | 56.6 | 2.48 GB | 2.35 GB | 58.6 MB |
| dev profile | 20.1 | 2.10 GB | 2.00 GB | 28.0 MB |
| eight crates | 33.8 | 0.41 GB | 0.62 GB | 11.8 MB |

- Time and memory grow with the number of lines. Without optimization the memory is nearly the same, so most of it is what Rust knows about the crate and not the work of the optimizer. Fewer units or a lower level do not help. Only smaller crates do.
- The process has pages of files in its memory that the group does not count, so the third column can be smaller than the second.
- The functions are generated and all alike. Those of the compiler are longer and have more calls, so this number is no replacement for the measurement with the compiler itself.

### R17. Async functions

3,000 async functions with a loop, a text and two awaits each, 56,600 lines in **one** module: 26.6 s in all, 6.5 s of it before code is generated. One module is generated by one processor. The time for each function, 9 ms of processor time, is close to that of ordinary functions, 7 ms. With a `Box` around every call it takes 44 s.

### R20. The manifest in the root of a package

A project with `Cargo.toml` in its root, whose program has the path `out/rust/main.rs`, a native file `src/render.rs` that the output names with `#[path]`, and an installed library as a crate with a native file of its own.

| | |
| --- | --- |
| `cargo metadata` before the output exists | works |
| `cargo run` in the root | builds all of it |
| signatures of the native file, read from a crate in `target/tsonic` that names it with `#[path]` | 0.3 s |
| signatures of the native files of the library, read from its own crate | 0.3 s |

### R21. The forms together

One program has groups of failures inside each other, function values with their environment in the frame and in a block, two classes behind an interface, a union with its loan, and constants. It gives the expected order of releases, and Miri finds nothing undefined and no block that is left in either model. A function value has 16 bytes, also in an `Option`, and so has an interface value.

### R24. Sequences, crates and function values together

A second program with the forms that R21 does not have: a sequence made of an async closure whose item lies in the same block, asked to its end, closed at an item and closed before the first one; a function value inside of a closure of a crate that keeps it and drops it; the call of `std::fs::read_to_string` with its error. The output and the order of releases are right. Miri finds nothing undefined in either model and no block that is left. A first version kept the cell in a `Box` that moved with the sequence. Stacked Borrows refused it, as rule G7 says.

## 7. Reading a crate

### R18. Signatures

`rustdoc --output-format json` gives every public item with its full types, lifetimes, bounds and `unsafe`. It is an unstable option. The stable compiler refuses it, and accepts it with the environment variable `RUSTC_BOOTSTRAP=1`, which Rust does not support officially.

| Read with rustc 1.98.1 and this variable | |
| --- | --- |
| `indexmap` | 1,734 items, 2.0 MB, format 60 |
| `core`, `alloc`, `std`, from the component `rust-src` | 7.9 s, 12.2 s and 3.6 s; 62 MB, 4.8 MB and 11 MB; up to 1.3 GB of memory |

The library of the platform needs one reading for each version of Rust. No component with ready files exists for the stable version. The number of the format changes between versions, so a reader is tied to the versions that it knows. The Rust compiler checks each call in the output again, so a wrong reading ends in an error of the build and not in a wrong program, as long as the call is safe.

## 8. Not tried

- a program of the real compiler, and the cost of its nested frames
- ARM and macOS
- tasks whose work runs on other threads
- the way from raw pointers to types that may go to another thread, which needs `unsafe impl Send` for each such type
- the engine for patterns. The crate `regex` has no backreferences and no lookaround, so it cannot give the results that the specification fixes.

# 6. Libraries

How the target reads crates and describes them to the shared compiler, and how generated code calls them. The rules for descriptions are in [part 14](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/14-descriptions.md) of the specification.

## 1. Files

| File | Owns | Excludes |
| --- | --- | --- |
| `libraries/tool` | offline metadata, compiler identity and reading files | reading the answer |
| `libraries/bytes` | an input of the shared compiler from the content of a file | |
| `libraries/json` | the form in which `cargo` and `rustdoc` answer | what the fields mean |
| `libraries/cargo` | from a name to a crate, its version, its features and its folder | types |
| `libraries/document` | what `rustdoc` gives, as rows: items, types, bounds, impls | meaning |
| `libraries/homes` | the public path, the names and the ids of the declarations | |
| `libraries/lifetimes` | where a loan of an input can go | |
| `libraries/forms` | the form of a type in Tsonic, for inputs and results, with its conversion | functions, classes |
| `libraries/bounds` | what a bound of a type parameter says: an input that takes several types, a function, a trait with a form | |
| `libraries/functions` | what a function, a method or a constructor is in Tsonic, or why nothing | names, modules |
| `libraries/shapes` | structs, enums, traits and constants: category, fields, copies, threads | |
| `libraries/describe` | the answer: modules, declarations, facts, omissions | the rules of the checker |
| `libraries/native` | the functions and structs of native files against their declarations | which of them are used |
| `libraries/links` | for each id the path, the conversions and what the call needs | |
| `src/emit/adapters/foreign` | the call with its conversions | choosing |
| `src/emit/adapters/callback` | a function value as a closure of Rust | |

`tool` is the only file outside of the language. It has one native file for Node, which is used while this repository is built, and one for Rust, which is in the finished command.

## 2. Finding

- A name such as `std::fs` or `regex` is what Rust writes after `use`. Its first part is a dependency in the `Cargo.toml` of the package, under the name that it has there, or `std`, `core`, `alloc`. A `-` in the name of a crate is `_`, as in Rust.
- `cargo metadata --format-version 1 --locked --offline` gives the crates with their versions, features and folders. It needs no output, because `Cargo.toml` stands in the root (R20). If `Cargo.lock` is missing or a crate is not on the disk, the finding says to run `cargo fetch`.
- **Identity:** the name, the version and the checksum of `Cargo.lock`. A crate from a folder has the content of its files.
- **Several versions.** Cargo can build two versions of one crate. A package gets the one that its own `Cargo.toml` names, and their types are different types, as for Rust.
- An installed library of Tsonic is a crate with a `tsonic.json` beside its `Cargo.toml`.

## 3. Reading

**Preparation boundary.** Rustdoc can compile dependencies and run their
build scripts and procedural macros. Shared part 14 §6 describes this
effect. Parts 13 B1 and 21 §5 forbid compilation, writes and execution
of package code during inspection. Prepare signature data separately
with Cargo before invoking the compiler. The name and distribution of the
preparation tool are proposed, pending agreement with the shared command
owner. This is a dependency tool, outside `Target` and the launcher.

- No imports of Rust declarations and no native links means no signature
  preparation. Reading the Cargo dependency graph and checking versions
  still work from a fetched lock file. Use the resolved package id,
  dependency rename and target conditions, never a global crate name.
- For a crate requested by the author, prepare its public items with the
  selected target and resolved features. For application native modules
  use a probe crate under `target/tsonic/native` with the same dependency
  identities and paths to the originals. This probe has no generated
  application code. Use the library crate itself for an installed native
  library. Read only the selected native modules in `emit`.
- The preparation tool writes a per-package index below `target/tsonic/read`.
  Each row associates a Cargo package id and module with the signature file,
  format, compiler build, target, enabled features, resolved dependencies
  and inputs including configuration, source files and native declarations.
  Preserve separate rows for two resolved instances. Bind the row to actual
  contents, including path dependencies and inputs of generated items.
  If a build input cannot be accounted for, require fresh preparation and
  the same build environment. Never rely on a path or time alone.
- The reader checks the index against the selected graph and current inputs.
  Missing or stale declarations give RUST_LINK naming the crate or native
  file and the preparation step. An unsupported format gives RUST_VERSION.
  Register the index and selected inputs with `output.uses`. Validate the
  same inputs when building with Cargo. Preparing or fetching inside
  `check`, `build`, `installed`, `describe` or `emit` is forbidden.
- The Rustdoc invocation used by preparation for a library has this form.

    RUSTC_BOOTSTRAP=1 cargo rustdoc --lib --package <id> --locked --offline --target-dir target/tsonic/read -- -Z unstable-options --output-format json

- `rustdoc` gives every public item with full types, lifetimes, bounds, `unsafe` and its documentation (R18). It checks the types of the crate. For that Cargo runs the build scripts and macros of the crate and of everything that it needs, with the rights of the user, as `cargo build` and `cargo check` do. The author must trust these dependencies before preparation. The tool and handbook state this before describing the first invocation.
- **The option is not stable.** `RUSTC_BOOTSTRAP=1` makes the pinned stable compiler accept it. It is set only for this reading and for no build. The number of the format stands in the file. `document` knows the numbers that it can read, and another one is refused with RUST_VERSION.
- **Macros** have no signature and are left out.
- **The library of Rust** is read from the component `rust-src` in the same way, with a target folder in the cache folder of the user that has the version of Rust in its name. That takes about 24 s, once for each version of Rust, and only if a program imports it. `std` passes on many items of `core` and `alloc`, whose files are read when an item leads there.
- A change of any input above invalidates its answer and every dependent answer.
- **Public names.** An item has the shortest path through public modules and public `use` lines. If two are equally short, it is the first one in the order of the text.

Rust checks the generated calls. An incorrect lifetime or ownership description can invalidate a raw pointer even if the call type checks. Each such conversion needs the proof in part 3.

## 4. Names

- A module of the description is a module of the crate: `std::fs`, `regex`.
- The spelling of the library stays: `read_to_string`. What Tsonic cannot have as a name follows the one rule of part 14, section 7: a function `typeof` gets the form of that rule, and in the output it is written with its own name, with `r#` if Rust needs it.
- An id is the crate with its version, the path, the owner with its impl, and the name. Rust has no overloads. If one function becomes several declarations, the id has the types that were chosen as well.

## 5. Forms

| Rust | Tsonic | Conversion |
| --- | --- | --- |
| `i8` … `u64`, `f32`, `f64`, `bool` | the same types | none |
| `usize`, `isize` | `uint64`, `int64`, not behind `mut` and not inside another type | `as` |
| `char` as a result | `uint32` | `as` |
| `&str` | `string` as an input for reading; as a result a copy | `text.as_str()`; `Text::from(x)` |
| `String` | `string` | a copy of the bytes, since a text has a count beside them |
| `Text`, `Position`, `Failure`, `Unknown` of `tsonic_runtime` | `string`, `Position`, `Error`, `Unknown` | none |
| `Vec<T>`, `[T; N]`, `Option<T>` | `T[]`, `T[N]`, `T \| null` | none if `T` has none, otherwise a new list with each element converted |
| `&[T]`, `&mut [T]` | `Slice<T>`, `mut<Slice<T>>` | none. Left out if `T` has a conversion. |
| `&T`, `&mut T`, `T` as an input | read, `mut<T>`, `owned<T>` | a reference for this call |
| `&'a T`, `&'a mut T` as a result | `borrow<T, x>`, `mut<T, x>`, with the inputs that have `'a`. A number or a text is copied. | to a pointer at once |
| `Option<&T>` | `T \| null` if `T` can be copied | a copy. Otherwise left out. |
| `Result<T, E>` | `T`, `fails yes` | section 7 |
| a tuple | a record with `first`, `second`, … | field by field; `()` is `void` |
| a struct, an enum | a class or a union, below | none |
| `impl Trait`, `T: Trait` as an input | the types that `bounds` knows, below | |
| `impl Fn(A) -> R` and the like | a function type | section 7 |
| `impl Future<Output = T>`, `async fn` | `Task<T>` | [part 5](05-tasks-and-threads.md#9-results-from-outside) |
| `impl Iterator<Item = T>`, and a class with this trait | a member with the result `Sequence<T>` | a sequence of the runtime around the iterator |
| `const` with a value of a scalar or a text | a constant | |
| other `const`, `static` | a function that reads it | |
| `Box<T>`, `Rc<T>`, `Arc<T>`, `Cow<T>` with a type of a crate inside | a class of this library with its own functions | none |
| everything else: `dyn Trait` with a trait that has no form, raw pointers, generic associated types, a macro | left out, with this reason | |

**Classes.** A struct with only private fields is an `owner` with `release platform`. A struct that Rust can copy (`Copy`) is a `value`. If all of its fields are public, they are described. A struct with public fields that is not `Copy` is an `owner`, whose fields are read and written by functions that `foreign` writes in place.

- **No class of a crate is a `handle` by itself.** That two clones name the same object is not in any signature. A native file can say so in its rules.
- **`Clone`** is a method `clone()`. `Copyable` would say that the copy is independent, and Rust does not state that.
- **Private fields** of the description say what the value contains: a field `T[]` for each type parameter, and a loan for each lifetime.
- **An enum without data** is a class with constants. **An enum with data** is a union with a class for each case, and `#[non_exhaustive]` makes it an `owner` without cases.
- **Functions of a trait** that a class has are members of the class. Two with one name are left out, and those that `Deref` leads to are not described.
- **A trait** is an interface, if all of its requirements have a form. A class of the program that implements it gets an `impl` of this trait, with an adapter for each function. A requirement that cannot give an error (`Result`) is only for a function that cannot fail. Otherwise the use is RUST_LINK.

**Bounds that take several types.** `bounds` has a table for the traits of the library of Rust that are used for this:

| Bound | Type in Tsonic |
| --- | --- |
| `AsRef<str>`, `Into<String>`, `ToString`, `AsRef<Path>`, `AsRef<OsStr>`, `Into<PathBuf>`, `ToSocketAddrs` | `string` |
| `AsRef<[u8]>` | `Slice<uint8>` |
| `Into<Vec<u8>>` | `owned<uint8[]>` |
| `Into<f64>`, `Into<i64>` and the others | this type |
| `IntoIterator<Item = T>` | `owned<T[]>` |
| `Into<Option<T>>` | `T \| null` |

Every other type parameter stays one. Its bounds have these forms: `Clone` is `Copyable`, `Send` is `Sendable`, `Sync` is `Shareable`, `'static` says that no loan is inside, and `Sized` is always true. A trait of the crate that is an interface is that interface. Another trait leaves the function out, with its name.

## 6. Facts

| Fact | From |
| --- | --- |
| `requires` | `nothing` for a safe function. For an `unsafe fn` a text with the part "Safety" of its documentation. The program acknowledges it. |
| `fails` | `yes` for `Result`, otherwise `no`. A panic is no error: it ends the program. |
| `ends` | `no` for the result `!` |
| `writes` | `&mut`: `replace` after success, and after an error if the function can fail |
| `keeps` of an owned input | `yes`, unless the result, the receiver and every `&mut` input have only plain types |
| `escapes` of a loan | `lifetimes`: `no` if its lifetime stands in nothing else; `result` if it stands in the result. If it stands in another input or the receiver, or is `'static`, the function is left out. A lifetime with a bound counts as those that it outlives. |
| `thread` | `any`. What must stay on a thread is not `Send` in Rust, so no value of it leaves the thread. |
| `sendable`, `shareable` | `Send`, `Sync`, which `rustdoc` gives for each struct also if the compiler has derived them: `yes`, `no`, or `if` with a bound |
| `takes` | `any` |
| `calls` of a function | from the bound: `Fn` often, also overlapping; `FnMut` often; `FnOnce` once. With `'static` also later, otherwise only during the call. With `Send` on any thread, which the shared compiler refuses at the use. |
| `accepts` | `passes` if the function that is passed gives a `Result` whose error type is `Failure` or is chosen by the caller and comes out of the operation. Otherwise `no`. |
| `reenters` | `yes` if a function is an input or was kept, otherwise `no` |

These statements are guarantees of Rust for crates whose `unsafe` parts are right. A crate that breaks its own signature is outside of what can be proved.

## 7. Links and calls

A link has the path of the function, one conversion for each input and the result, and what the call needs: whether it fails and with which type, whether it is async, and which bounds the types have to fulfil. `selection/links` requires exactly one for each external function that is reached. Everything else is RUST_LINK.

    const text = readText(path);      // fn read_to_string<P: AsRef<Path>>(path: P) -> io::Result<String>

    let text = match native(|| std::fs::read_to_string(path.as_str())) {
        Ok(value) => Text::from(value),
        Err(error) => return Err(from_native(&error, "main.ts:3:14")),
    };

- **A function of a trait** is written with its trait, `<File as std::io::Read>::read(&mut *file, …)`. So no `use` can change which one is called.
- **Types that Rust cannot find** are written: `parse::<i32>`. The closed signature of `Program` has them.
- **The inputs are computed before** the call into names if one of them can fail or if it is a call. What stands inside of `native` is only the call of the crate with its conversions.
- **Lifetimes.** A reference made from a pointer has any lifetime that is asked for. So a class with a loan inside has the type `Iter<'static, i32>` in the output. That the loan does not live too long is proved by the shared compiler from the description.
- **Errors.** `from_native` takes the text that the error writes (`Display`), else its `Debug` form, else the name of its type. The link says which. `Failure` itself goes on unchanged with its own place.
- **Releases.** `native(|| drop(file))` stands where the plan releases a value of a crate.
- **Bounds.** `selection/arguments` compares the closed types with the bounds of the link: `Clone` for a class that may be copied, `Send` and `Sync` from the shared compiler, `Copy` for plain data. A value with a planned release cannot be an argument, because the crate would drop it without its plan. A missing bound is RUST_LINK at the use, with the names of the argument and the trait.
- **`Send`.** A struct of the output with a pointer inside is not `Send` for Rust. Where a function of a crate asks for it and the shared compiler has proved it, the value goes in as `Sent(value)`, if the type parameter is free. Otherwise RUST_LINK.

**A panic ends the program.** `native` of the runtime holds a value whose `Drop` ends the process. On the ordinary way it is forgotten. If the crate panics, Rust writes its message, leaves the functions of the crate, reaches this value and ends the process with `abort`, before any function of the program is left.

- This holds for every profile, also with `panic = "unwind"`, for an application and for a library as output, and on every thread, also on one that the crate has started (R22). It needs no hook, which a library could not set for its caller.
- A panic that the crate catches itself (`catch_unwind`, `JoinHandle`) stays a matter of the crate.
- The future of a crate is wrapped too: each step goes through `native`, and so does its release.
- It costs nothing when no panic happens, and with `panic = "abort"` the compiler removes it.
- **Not chosen:** `compile_error!` for a profile that unwinds. The tests of a Rust crate always unwind, so a library could not be tested by its user.

**Function values as inputs.** `callback` writes a closure of Rust around the two words of the value:

    each(rows, (n) => { sum += n; });       // fn each<F: FnMut(i32)>(rows: &[i32], f: F)

    native(|| each(&*rows, |n| (f.code.call)(f.environment, n)));

- The inputs of the closure get the conversions of results, and its result that of an input.
- If the crate can only take a function that gives no error, the shared compiler has checked that the function cannot fail. The closure then contains `unwrap_unchecked`.
- **An owned function** moves into the closure as `Held(f)`, a type of the runtime whose `Drop` releases the value when the crate drops the closure. An error of this release has no caller and goes to `unhandled` ([part 5](05-tasks-and-threads.md#11-an-entry-that-waits)).
- A panic in the crate while a function of the program is running ends at the `native` around the outer call. A function of the program itself never panics.

## 8. Native files

For logical module `src/render.ts`, the defaults select `src/render.rust.ts`
when present and otherwise `src/render.ts`. A common file and a target file
must agree on their public form (LINK08). The rules stand beside the file
in force as `render.rust.rules.json` or `render.rules.json`, respectively.
The native file is `src/render.rs` in either case. Ask `plan.native` for
its actual path, so `files` and `native` remain independent. A multi-target
source library cannot contain these target files or rules (FILE02).
An application can.

    // render.rules.json
    { "half": { "fails": false, "thread": "any", "requires": "nothing",
                "reenters": false, "inputs": [{}] } }


    // render.ts:   export declare function half(n: int32): int32;
    pub fn half(n: i32) -> i32 { n / 2 }

- **The native files of an application** are modules of the crate of the application, compiled in place with `#[path]`. They name each other as `crate::app_views_syserror_native`, and can use every crate of `Cargo.toml`. The editor knows them as soon as the output exists.
- **The native files of an installed library** are modules of the crate of this library. Its `Cargo.toml` names `src/native.rs` as the library, which has a line for each file:

      #[path = "fs/file.rs"] pub mod fs_file;

  So Cargo resolves the crates that these files need, and one copy of the library exists in a program. The output calls `node_rust::fs_file::open`. The name of the module is the path with `_`. A library without native files has an empty `src/native.rs`, because Cargo wants a file in every crate.
- **Features.** A library can make its larger dependencies optional, as crates do. The line of a native file that needs one then has the feature in front:

      #[cfg(feature = "tls")] #[path = "tls/peer.rs"] pub mod tls_peer;

  A feature always belongs to a whole native file, and this is the only form of the condition. `native` reads these lines, and `cargo metadata` gives the features that are on for the crate. If the program reaches a function of a file whose feature is off, the finding is RUST_LINK at its declaration, like every function that is missing:

      The function open needs the feature tls of node-rust, which is off. Add "tls" to the features of node-rust in Cargo.toml.

  A function that is not reached needs no feature. So a program that imports only `node:path` can leave out OpenSSL.
- **Reading.** The signatures of the library are read from its own crate, with the features that are on. Those of an application come from a crate in `target/tsonic/native` that has only the lines with `#[path]` and the dependencies of the application. R20 measured 0.3 s for each prototype. The reader consumes the results as in section 3.
- **Comparison.** `native` compares each declaration with the function of the same name: the receiver, number of inputs, modes, closed argument forms, lifetimes, bounds, result and failure channel. Compare the declared effects with the selected native contract and keep the source site. A difference, a missing file or a missing function is RUST_LINK at the declaration.

  | Declaration | Function |
  | --- | --- |
  | read input `x: T` (scalar values can use `x: T` directly), `mut<T>`, `owned<T>` | `x: &T`, `x: &mut T`, `x: T`, with the forms of section 5 |
  | `x: string` | `x: &Text`, `x: &str` |
  | result `borrow<T, x>` | `&'a T` with the lifetime of `x` |
  | can fail | `Result<T, E>` with any `E`, best `Failure`. A function without `Result` is allowed too. |
  | `Task<T>` | `async fn`, or a function with the result `impl Future`, also inside of a `Result` for an error before the wait |
  | `AsyncSequence<T>` | `impl Stream`-like type of the runtime: a struct with `async fn next(&mut self) -> Result<Option<T>, E>` |
  | `f: (n: int32) => void` | `impl FnMut(i32) -> Result<(), Failure>` |
  | type parameter `T` | a type parameter with bounds from section 7 |
  | input with `accepts: "kernel"` | a concrete launch value with the provider contract of part 9 |

- **Two functions with one name** in Tsonic are `fill` and `fill_1` in Rust, in the order of the source, as in the output.
- **A declared class** is a `pub struct` with the same name. The constructor is `new`. It can have a `Drop`, which runs where the plan releases the value. A class with `identity: true` implements `PartialEq`, for example with `Arc::ptr_eq`, and `===` is `==` of Rust. Without it the declaration is RUST_LINK.
- **Rules** are in `render.rules.json`, as part 14 says. A safe function of Rust needs `requires: "nothing"` there like every other: what holds for a crate by its signature is stated here by the author.
- **Types of the program.** A native file cannot name a class, a record or a union of the program, because it has no type in the output that is stable. Such a declaration is RUST_LINK. A type argument can be passed through.
- **Panics.** A native file is a part of what `native` surrounds. A failure that a program can handle is an `Err`.
- **`unsafe`** in a native file is the duty of its author.
- **Nothing runs before `main`.** Rust has no code that runs when a module is loaded. A static constructor, as the crate `ctor` or `#[link_section]` can make one, breaks the contract of a native file, which part 14 states. The reader cannot see it.

**Files for a target.** `name.rust.ts` is the form of the module `name` for this target. The shared command chooses it.

## 9. Left out

| | Reason |
| --- | --- |
| macros | They have no signature. A native file can use them. |
| functions of a crate that needs a loop of its own, such as `tokio` | They are described, but panic without their loop, which ends the program. The documentation of Tsonic says so. No signature shows it. |
| `for … of` over a type of a crate | it is a member that gives a `Sequence<T>` |
| absence inside of absence, `Option<Option<T>>` | the language cannot say it |

## 10. Unknown

Rust has `Box<dyn Any>`, which no function of a library uses for "some value of plain data". So no type of a crate becomes an `Unknown` by itself. `Unknown` of the runtime is an enum: nothing, a truth value, a number of 64 bits with its kind, a text, or a handle of a crate in an `Arc<dyn Any>`. The questions of [part 15, section 6](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/15-iteration-and-async.md#6-unknown-values) are functions of the runtime.

## 11. Functions of the interface

**Backend.** The functions of `src/index.ts` are those of `tsonic-mojo`, with these differences:

| Function | Rust |
| --- | --- |
| `createOptions()`, `selectEntry(options, position)`, `externals(program)`, `externalClasses(program)` | the same |
| `linkFunction(options, id, path)` | the whole path in Rust, such as `std::fs::read_to_string` or `<std::fs::File as std::io::Read>::read` |
| `linkValue(options, conversion)` | one for each input and one for the result, by a name of the table in section 5 |
| `linkNeeds(options, error, waits)` | how the error is written, or that it cannot fail; whether the result is a future |
| `linkClass(options, id, path)`, `linkTrait(options, id, trait)`, `linkBound(options, id, position, trait)`, `linkParameter(…)` | the same |
| `emitRust(program, options)` | a project with the generated files and a manifest, or a diagnostic with a code of the [HLD](../HLD.md#5-limits-and-refusals) |

There is no function for a loop or a state as an input, because no native function has one.

**Reader.** The functions are those of the [guide](https://github.com/tsoniclang/tsonic/blob/main/docs/guide/frontend.md) of the shared compiler, called by `command/describe` with the rows of `libraries/describe`.

## 12. Tests

| Proof | Group |
| --- | --- |
| the description of a small crate with every row of sections 5 and 6, and calls of them | libraries |
| the shared compiler accepts every declaration that the reader makes for `std` | libraries |
| lifetimes: the examples of part 14, section 8, and one for each way in which a loan can go | libraries |
| two versions of one crate in one program; a crate under another name; a crate with features | command |
| a number of the format that is not known; a package with edition 2021; no `Cargo.lock` | command |
| a native file with a wrong input, result or error, and one that is missing | command |
| native files: a failure, a result that comes later, a class with a constructor and methods, two functions with one name | command |
| an installed library of Tsonic with native files and a crate of its own | command |
| a library with an optional feature that is off: a program that does not reach its file builds, one that does gets the sentence of section 8 | command |
| a panic of a crate: [part 5](05-tasks-and-threads.md#12-tests) | programs |
| a function that a crate keeps and drops, whose release fails | programs: `foreign` |
| stale native metadata after editing a file, dependency or target, and a build script that records invocation. Check and build must leave it and the cache alone | command |

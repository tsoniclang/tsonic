# 6. Libraries

How the target reads crates and describes them to the shared compiler, and how generated code calls them. The rules for descriptions are in [part 14](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/14-descriptions.md) of the specification.

## 1. Files

| File | Owns | Excludes |
| --- | --- | --- |
| `libraries/tool` | locked Cargo metadata, compiler identity, rustdoc and signature cache I/O | reading the answer |
| `libraries/bytes` | an input of the shared compiler from the content of a file | |
| `libraries/json` | the form in which `cargo` and `rustdoc` answer | what the fields mean |
| `libraries/cargo` | from a name to a crate, its version, its features and its folder | types |
| `libraries/document` | what `rustdoc` gives, as rows: items, types, bounds, impls | meaning |
| `libraries/homes` | the public path, the names and the ids of the declarations | |
| `libraries/lifetimes` | where a loan of an input can go | |
| `libraries/signatures` | structured Rust type inputs and paths | Tsonic mapping |
| `libraries/forms` | the form of a type in Tsonic, for inputs and results, with its conversion | functions, classes |
| `libraries/bounds` | what a bound of a type parameter says: an input that takes several types, a function, a trait with a form | |
| `libraries/overloads` | what a function, a method or a constructor is in Tsonic, or why nothing | names, modules |
| `libraries/shapes` | structs, enums, traits and constants: category, fields, copies, threads | |
| `libraries/describe` | the answer: modules, declarations, facts, omissions | the rules of the checker |
| `libraries/native` | the functions and structs of native files against their declarations | which of them are used |
| `libraries/links` | for each id the path, the conversions and what the call needs | |
| `src/emit/adapters/foreign` | the call with its conversions | choosing |
| `src/emit/adapters/callback` | a function value as a closure of Rust | |

`tool` is the only file outside of the language. It has one native file for Node, which is used while this repository is built, and one for Rust, which is in the finished command.

## 2. Finding

- A name such as `std::fs` or `regex` is what Rust writes after `use`. Its first part is a dependency in the `Cargo.toml` of the package, under the name that it has there, or `std`, `core`, `alloc`. A `-` in the name of a crate is `_`, as in Rust.
- `cargo metadata --format-version 1 --locked --offline` gives the crates with their versions, features and folders. It needs no output, because `Cargo.toml` stands in the root (R20). If `Cargo.lock` is missing when needed or a crate is absent, RUST_LINK names the dependency and says to run `cargo fetch`. Never fetch from the compiler.
- **Identity:** the name, the version and the checksum of `Cargo.lock`. A crate from a folder has the content of its files.
- **Several versions.** Cargo can build two versions of one crate. A package gets the one that its own `Cargo.toml` names, and their types are different types, as for Rust.
- The shared npm reader resolves Tsonic libraries through the importing package's `package.json` and `node_modules`. The import name comes from the selected package's `tsonic.json`. Preserve the npm instance even if a Cargo package has the same name. Pure Tsonic code needs no Cargo dependency.
- A package with native Rust code ships its own `Cargo.toml` and Rust sources inside that npm package. For each such library used by the application, the user supplies a direct Cargo path dependency on the selected folder. Match the resolved path to that npm instance, including nested installs and workspace links. Use the dependency alias Cargo resolves in emitted paths. Cargo brings along the crate's native dependencies.
- For a missing or mismatched path, give RUST_LINK at the declaration with the exact command for the selected package. For example, `cargo add --path node_modules/@tsonic/node-rust`. Use the shared command quoting for the actual relative path. Include an explicit alias when two instances need different names. Preserve the project manifest. A clean checkout supports metadata after `npm install` with a prepared Cargo lock and cache, before emission.

## 3. Reading

**When a tool runs.** A program without Rust imports and native files starts
no tool. Read the local project settings directly. An import resolved through Cargo counts
as a Rust package import. Finding a Tsonic package through npm starts no Cargo tool.
Use its locked offline graph on demand. Local source paths need no
Cargo query. Reading a Tsonic source module
alone needs no Rustdoc. For an imported Rust declaration `describe` reads
the library, and for a reached native link `emit` reads that module.
Both `check` and `build` obtain the signatures themselves, on demand.
Neither compiles the generated program.

**Trust.** On a cache miss Rustdoc type checks the crate, which can execute
build scripts and procedural macros of the crate and its dependencies with
the user's permissions even during `check`.

- Resolve the package id, dependency rename and target conditions from
  the graph. Match the selected target, compiler and enabled features.
  For application native modules make a probe crate in
  `target/tsonic/read/native` with the same locked dependency identities
  and paths to the originals. Use the installed library's own crate for
  its native modules. No probe contains generated application code.
- `libraries/tool` confines inspection output and its index to
  `target/tsonic/read`, including build products of dependencies. Use
  locked, offline commands. Do not alter project files, fetch missing
  inputs or start a program. A build script is third-party code and can
  itself have side effects outside the cache.
- Each index row identifies the package instance, module, signature file,
  format, Rust compiler build, target, features, dependency graph,
  configuration, source and native inputs. Compare contents, including
  path dependencies and inputs to generated declarations. Include build
  conditions and relevant environment. An unaccounted input precludes reuse.
  Keep independent entries for distinct instances. A change invalidates the
  answer and its dependents. Publish an entry only after a successful read
  and a second check that its inputs still match.
- On a miss or stale entry, run Rustdoc before comparing declarations.
  Register the selected files with `output.uses`. A failed inspection or
  unresolved declaration gives RUST_LINK, an unsupported signature format
  gives RUST_VERSION. Never fall back to an older answer.

Each inspection registers the file list of its document once in the reader.
Collect distinct input paths across crates, native files and manifests before
reporting them to the command. Preserve each spelling so the command can check
both the supplied path and the resolved path against the output directory.

Cargo may reuse its own intermediate build products between library inspection
and the application probe. Set `build.build-dir` under
`target/tsonic/read/build`, partitioned by compiler, target, lock contents,
resolved graph and path dependency file contents. Cargo applies its own
fingerprints and locking within that directory. Each inspection still has
a fresh `--target-dir` for Rustdoc output. No intermediate grants permission
to reuse a signature. A project path containing braces bypasses this setting
because Cargo expands path templates.

For example, the library inspection includes the following arguments.

    RUSTC_BOOTSTRAP=1 cargo rustdoc --lib --package <id> --locked --offline --target-dir target/tsonic/read -- -Z unstable-options --output-format json

- `rustdoc` gives every public item with full types, lifetimes, bounds, `unsafe` and its documentation (R18). The command help and handbook state the trust rule above.
- **The option is not stable.** `RUSTC_BOOTSTRAP=1` makes the pinned stable compiler accept it. It is set only for this reading and for no build. The number of the format stands in the file. `document` knows the numbers that it can read, and another one is refused with RUST_VERSION.
- **Macros** have no signature and are left out.
- **The library of Rust** is read from the component `rust-src` in the same way, in a versioned folder below `target/tsonic/read`. That takes about 24 s, once for each version of Rust, and only if a program imports it. `std` passes on many items of `core` and `alloc`, whose files are read when an item leads there.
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
| `tsonic_runtime::F16`, `tsonic_runtime::BF16` | `float16`, `bfloat16` | none. A plain `u16` remains `uint16`. |
| `usize`, `isize` | `uint64`, `int64`, not behind `mut` and not inside another type | `as` |
| `char` as a result | `uint32` | `as` |
| `&str` | `string` as an input for reading; as a result a copy | `text.as_str()`; `Text::from(x)` |
| `String` | `string` | a copy of the bytes, since a text has a count beside them |
| `Text`, `Position`, `Failure`, `Unknown` of `tsonic_runtime` | `string`, `Position`, `Error`, `Unknown` | none |
| `Vec<T>`, `[T; N]`, `Option<T>` | `T[]`, `T[N]`, `T \| null` | none if `T` has none, otherwise a new list with each element converted |
| `&[T]`, `&mut [T]` | `Slice<T>`, `mut<Slice<T>>` | none. Left out if `T` has a conversion. |
| `&T`, `&mut T`, `T` as an input | read, `mut<T>`, `owned<T>` | a reference for this call |
| `&'a T`, `&'a mut T` as a result | `borrow<T, x>`, `mut<T, x>`, with the inputs that have `'a`. A number or a text is copied. | to a pointer at once |
| `Option<&T>` | `T \| null` if `T` can be copied | Copy a copyable value. A shared loan with one source becomes `borrow<T \| null, source>`. A stored loan similarly uses `origins<T \| null, source>`. Keep the source alive across both outcomes. |
| `Result<T, E>` | `T`, `fails yes` | section 7 |
| a tuple | a record with `first`, `second`, … through `twelfth` | reader supplies `name=conversion` for each field. Use a named struct beyond twelve. `()` is `void` |
| a struct, an enum | a class or a union, below | none |
| `impl Trait`, `T: Trait` as an input | the types that `bounds` knows, below | |
| `impl Fn(A) -> R` and the like | a function type | section 7 |
| `impl Future<Output = T>`, `async fn` | `Task<T>` | A borrowed input requires proof that the future does not capture its lifetime. Accept an explicit `+ 'static` or a precise `use<…>` containing no lifetimes. An async function captures its inputs. See [part 5](05-tasks-and-threads.md#9-results-from-outside) |
| `impl Iterator<Item = T>`, and a class with this trait | a member with the result `Sequence<T>` | a sequence of the runtime around the iterator. With reference inputs require evidence that the opaque iterator cannot retain the input loan. Accept an explicit `+ 'static` or a precise `use<…>` list without lifetime captures, including `use<>`. A captured type parameter still carries its own obligations. Omit the unresolved case with its reason. |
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

A Rust `Send` or `Sync` bound needs the corresponding positive
`Program.sendable` or `Program.shareable` proof for the closed argument.
A native class must also have Rustdoc evidence for its representation.
Rust checks the actual instantiation of the emitted call.

Every other type parameter stays one. Its bounds have these forms: `Clone` is `Copyable`, `Send` is `Sendable`, `Sync` is `Shareable`, `'static` says that no loan is inside, and `Sized` is always true. A trait of the crate that is an interface is that interface. Another trait leaves the function out, with its name.

At a Rust boundary the compiler translates a zero extent between `Empty<T>` and `[T; 0]` before input element conversion and after result conversion. A native loan uses a zero-length array reference for the duration of the call. No element is read or constructed. A Rust `const N: usize` used for an array extent accepts a closed Tsonic `comptime<uint32>` argument. Resolve owner parameters independently from method parameters. Both read and owned optional scalars use native `Option<T>` by value.
For a native `&Option<T>` over a nullable loan, copy a present payload
only when the shared copy contract and Rust representation allow it and
there is no planned release. Lend that temporary for this call only.
Refuse a returned loan whose origin is the temporary.

## 6. Facts

| Fact | From |
| --- | --- |
| `requires` | `nothing` for a safe function. For an `unsafe fn` a text with the part "Safety" of its documentation. The program acknowledges it locally. Without complete evidence, name the operation and the obligation to uphold its safety contract including any retained values and later uses. Keep the documented conditions. This cannot substitute for a missing loan or callback proof. |
| `fails` | `yes` for `Result`, otherwise `no`. A panic is no error: it ends the program. |
| `ends` | `no` for the result `!` |
| `writes` | `&mut`: `replace` after success, and after an error if the function can fail |
| `keeps` of an owned input | `yes` unless a stronger contract rules out retention |
| `escapes` of a loan | `lifetimes`: `no` if its lifetime stands in nothing else; `result` if it stands in the result. If it stands in another input or the receiver, or is `'static`, the function is left out. A lifetime with a bound counts as those that it outlives. |
| `thread` | `any` where justified by the platform contract. Keep thread affinity independent of `Send`. Missing evidence in a source declaration gives EXTERNAL02. Preserve an unsupported requirement in a crate description for LINK10 at use. |
| `sendable`, `shareable` | `Send`, `Sync`, which `rustdoc` gives for each struct also if the compiler has derived them: `yes`, `no`, or `if` with a bound |
| `takes` | `any` |
| `calls` of a function | from the bound: `Fn` often, also overlapping; `FnMut` often; `FnOnce` once. With `'static` also later, otherwise only during the call. Permit cross-thread invocation in the description where possible or unknown. The shared compiler refuses such use. |
| `accepts` | `passes` for a checked promise to return the callback failure unchanged. A native handling policy needs its own evidence. Otherwise `no`. |
| `reenters` | `yes` unless a stronger contract rules out reentry |

A Rust signature alone cannot prove every library effect. Choose the
conservative shared defaults where information is absent. A `Send` bound
permits transfer. Its absence alone cannot prove a native implementation
never invokes a callback on another thread. A result type alone cannot
prove that a returned error is the callback's original error. Use
`passes` only for a verified propagation contract. Do not infer absence
of retention from a plain result or absence of reentry from a signature
with no callback argument. A crate can use internal state. Require a
declared contract for stronger facts. Unsupported effects retain their
shared reason at use.

## 7. Links and calls

A synchronous native operation which needs the loop without taking a
callback declares a separate Rustdoc line `/// tsonic:loop`. For example,
a function reporting an error later can register a timer internally.
The reader carries this requirement through overload selection. The
command calls `linkLoop(options, site)` for that closed external. The
shared call graph propagates it to applications and exported functions.
Applications create the loop before the call. Exports require an active
loop and return a failure before entering the body if it is absent.
This marker changes neither the signature nor the failure contract of
the native operation.

A link has the path of the function, one conversion for each input and the result, and what the call needs: whether it fails and with which type, whether it is async, and which bounds the types have to fulfil. `selection/links` consumes `Supply` and requires exactly one for each reached external id, shared by its applications. A missing or repeated required link is RUST_LINK. Ignore unused links.

    const text = readText(path);      // fn read_to_string<P: AsRef<Path>>(path: P) -> io::Result<String>

    let text = match native(|| std::fs::read_to_string(path.as_str())) {
        Ok(value) => Text::from(value),
        Err(error) => return Err(from_native(&error, "main.ts:3:14")),
    };

- **A function of a trait** is written with its trait, `<File as std::io::Read>::read(&mut *file, …)`. So no `use` can change which one is called.
- **Types that Rust cannot find** are written: `parse::<i32>`. The closed signature of `Program` has them.
- **The inputs are computed before** the call into names if one of them can fail or if it is a call. What stands inside of `native` is only the call of the crate with its conversions.
- **Lifetimes.** Bind each native reference to the origins in the checked contract. Reborrow at the call, keep any borrowed result within those origins and materialize a pointer only for storage as in part 3. Keep native types such as `Iter<'a, i32>` parameterized over the actual loan. Never manufacture a `'static` reference from a local. If the relation cannot be expressed, leave it out with the reason, or give RUST_LINK for an incompatible declared link.
- **Errors.** `from_native` takes the text that the error writes (`Display`), else its `Debug` form, else the name of its type. The link says which. `Failure` itself goes on unchanged with its own place.
- **Releases.** `native(|| drop(file))` stands where the plan releases a value of a crate.
- **Closed links.** Keep a single template per declaration. For each reached application supply its type arguments in declaration order. Substitute into a fresh link, including its bounds, before checking them. Preserve input names and loan origins. Distinct applications of one declaration can need distinct conversions. For example, `take<T: Clone>(x: T) -> T` passes an `i32` directly and converts a Rust `String` in both directions. A missing or extra argument is RUST_LINK.
- **Bounds.** `selection/arguments` compares the closed types with the bounds of the link: `Clone` for a class that may be copied, `Send` and `Sync` from the shared compiler, `Copy` only for an actual Rust bit copy. A value with a planned release cannot be an argument, because the crate would drop it without its plan. A missing bound is RUST_LINK at the use, with the names of the argument and the trait. The reader supplies unconditional Rust traits through the class link. A native Copy or Clone argument must also have shared copy permission. A conditional impl alone proves neither. Use the same closed type arguments for functions and class aliases, including String for a text argument.
- **`Send`.** A struct of the output with a pointer inside is not `Send` for Rust. Where a function of a crate asks for it and the shared compiler has proved it, the value goes in as `Sent(value)`, if the type parameter is free. Prove the closed storage, release and ownership transfer safe on the destination thread too. Otherwise RUST_LINK.

**A panic ends the program.** `native` of the runtime holds a value whose `Drop` ends the process. On the ordinary way it is forgotten. If the crate panics, Rust writes its message, leaves the functions of the crate, reaches this value and ends the process with `abort`, before any function of the program is left.

- This holds for every profile, also with `panic = "unwind"`, for an application and for a library as output, and on every thread, also on one that the crate has started (R22). It needs no hook, which a library could not set for its caller.
- A panic that the crate catches itself (`catch_unwind`, `JoinHandle`) stays a matter of the crate.
- The future of a crate is wrapped too: each step goes through `native`, and so does its release.
- It costs nothing when no panic happens, and with `panic = "abort"` the compiler removes it.
- **Not chosen:** `compile_error!` for a profile that unwinds. The tests of a Rust crate always unwind, so a library could not be tested by its user.

**Function values as inputs.** `callback` writes a closure of Rust around the two words of the value:

    each(rows, (n) => { sum += n; });       // F: FnMut(i32) -> Result<(), Failure>, each propagates Err

    native(|| each(&*rows, |n| (f.code.call)(f.environment, n)));

- The inputs of the closure get the conversions of results, and its result that of an input. Resolve Fn, FnMut and FnOnce at the conversion leaf, including a function returned by a callback or held in a transferred container. A function flowing in from Rust requires a separate ownership and failure contract for its environment. Refuse it until that contract is available.
- A by-value Rust closure can capture a borrowed function when the checked
  contract limits calls to the current invocation and forbids retention.
  Rust owns the adapter. The caller retains ownership of the function.
- Compare callback inputs by position, ignoring synthetic Rustdoc parameter names.
  When Rust supplies `String` or `Option<String>` to a read parameter,
  convert to an owned temporary and lend it only for the invocation.
  An optional loan points into the converted option, never into the body
  of its map closure. Owned parameters take the converted value instead.
  The callback must return `Result<T, tsonic_runtime::Failure>` to carry
  a failure across this boundary.
- For `passes`, preserve the original failure through the closure and the enclosing call. Under shared part 14 a use with `accepts: "no"`, a cross-thread callback, missing thread information or overlapping calls that may mutate is LINK10, even when taking the function as a value. Keep unused declarations harmless. Apply the contract to nested callbacks and callbacks reached through results.
- **An owned function** moves into the closure as `Held(f)`, a type of the runtime whose `Drop` releases the value when the crate drops the closure. An error of this release has no caller and goes to `unhandled` ([part 5](05-tasks-and-threads.md#11-an-entry-that-waits)).
- A panic in the crate while a function of the program is running ends at the `native` around the outer call. A function of the program itself never panics.

## 8. Native files

Collect modules for reached native classes as well as operations before
reading the Rust project. A type may occur only in another module's
signature. The output type selection supplies those classes. Resolve each
class from its declaration module, retain its trait and field mappings,
and reject duplicate target field names with `RUST_LINK`. Unselected
types and operations impose no native file requirement.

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
- **The native files of an installed library** are modules of the crate of this library. Its `Cargo.toml` names `src/native.rs` as the library. A declaration in `src/native.ts` with this same native path is implemented by the root itself. The reader inspects each reached crate once per build and indexes all requested sibling modules from that document. The root has a line for every other file:

      #[path = "fs/file.rs"] pub mod fs_file;

  So Cargo resolves the crates that these files need, and one copy of the library exists in a program. The output calls `node_rust::fs_file::open`. The name of the module is the path with `_`. A pure source package has no required Rust root or Cargo metadata. An optional local Cargo project for development may keep its root outside `src` to preserve P6.
- **Features.** A library can make its larger dependencies optional, as crates do. The line of a native file that needs one then has the feature in front:

      #[cfg(feature = "tls")] #[path = "tls/peer.rs"] pub mod tls_peer;

  A feature always belongs to a whole native file, and this is the only form of the condition. `native` reads these lines, and `cargo metadata` gives the features that are on for the crate. Collect every reached file before reading signatures. For each dependency, report all missing features together in one RUST_LINK at the first reached declaration whose module needs a missing feature, with one Cargo command. Keep the path and rename of a local dependency. Only the user runs this command. The compiler neither changes the manifest nor adds features to the graph:

      Missing features http2, tls of node-rust. Run cargo add --path 'node_modules/@tsonic/node-rust' --features http2,tls

  A function that is not reached needs no feature. So a program that imports only `node:path` can leave out OpenSSL.
  Both [providers](../../libraries.md#2-the-crate-of-a-library) use `url` for IDNA. Node also uses `util` for decoding and `readline` for decoding and terminal widths. Its `http2` feature builds the packaged nghttp2 sources with the host C compiler.
- **Reading.** The signatures of the library are read from its own crate, with the features that are on. Those of an application come from a crate in `target/tsonic/read/native` that has only the lines with `#[path]` and the dependencies of the application. R20 measured 0.3 s for each prototype. The reader consumes the results as in section 3.
- **Comparison.** Resolve native fields by the names on the checked layout, including renamed fields. Skip private containment fields using the shared field’s `restricted` flag. Every public field requires exactly one readable native mapping. Retain the native field type with its mapping. At each reached application substitute the closed class arguments, then compare the mapped field types at the declaration before output. `native` compares each declaration with the function of the same name: the receiver, number of inputs, modes, closed argument forms, lifetimes, bounds, result and failure channel. Compare the declared effects with the selected native contract and keep the source site. A difference, a missing file or a missing function is RUST_LINK at the declaration.

  | Declaration | Function |
  | --- | --- |
  | read input `x: T` (scalar values can use `x: T` directly), `mut<T>`, `owned<T>` | `x: &T`, `x: &mut T`, `x: T`, with the forms of section 5 |
  | `x: string` | `x: &Text`, `x: &str` |
  | `x: owned<string>`, `x: owned<Position>` | `x: Text`, `x: Position` by value, including nullable forms |
  | result `borrow<T, x>` | `&'a T` with the lifetime of `x` |
  | can fail | `Result<T, E>` with any `E`, best `Failure`. A function without `Result` is allowed too. |
  | `Task<T>` | `async fn`, or a function with the result `impl Future`, also inside of a `Result` for an error before the wait |
  | `AsyncSequence<T>` | `impl Stream`-like type of the runtime: a struct with `async fn next(&mut self) -> Result<Option<T>, E>` |
  | `f: (n: int32) => void` | `impl FnMut(i32) -> Result<(), Failure>` |
  | type parameter `T` | a type parameter with bounds from section 7 |

- **Two functions with one name** in Tsonic are `fill` and `fill_1` in Rust.
  Use `External.overload` in source order, counting unused declarations.
  Use `External.declaringClass` for static and instance paths, including
  static calls with no instance. Only `constructs()` selects `new`.
- **A declared class** is a `pub struct` with the same name. The constructor is `new`. It can have a `Drop`, which runs where the plan releases the value. A class with `identity: true` implements `PartialEq`, for example with `Arc::ptr_eq`, and `===` is `==` of Rust. Without it the declaration is RUST_LINK.
- **Rules** are in `render.rules.json`, as part 14 says. The author states the Tsonic caller's obligation in `requires`. A safe Rust function may still require an acknowledged lane range or pointer displacement in Tsonic. An unsafe Rust function requires a safety condition.
- **Rust call safety.** Read `is_unsafe` from the selected Rust declaration. An absent or malformed answer is a library build error. Carry the answer through the link and use it for the adapter declaration, the native invocation and calls to the adapter. A safe declaration introduces no unsafe expression for the call. Conversions keep their own safety requirements. Never infer Rust call safety from the source obligation.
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

Use a tagged value for absence, boolean, a number with its original
format and bits, text or an opaque counted handle. A crate type has no
automatic conversion. `Unknown.from` admits exactly one allowed type,
including a handle only with the shared `Shareable` proof. No downcast
or runtime reflection is exposed. The result has no loan or release
duty and is neither sendable, shareable nor a constant. It copies
implicitly. Keep an absent value distinct from outer `None` and from
each other union arm.

Emit `isAbsent`, `asString()` and `asBoolean()` as tag tests with the specified
result. `asNumber<N>` needs an exact numeric fit, checked before any
loss of bits. Signed negative zero, infinity and NaN fit the four float
types only. Do not parse text or use a saturating round trip to test
integer limits. The common checker reports UNKNOWN01 for an unsuitable
source. These operations have no failing edge.

## 11. Functions of the interface

Explicit links accept synchronous paths such as
`native::tick`. Supply `direct` for each input and the result, including
unit. Use `none` for a plain Rust return or `failure` for a Rust result
whose error is the runtime Failure. A plain return can implement a
fallible declaration. The reverse gives RUST_LINK. A reachable operation
without exactly one link gives RUST_LINK. Unreached declarations require no link.
An external input reports `value`, `&` or `&mut` and the Rust type name.
An empty type name denotes an unavailable conversion.

**Backend.** The functions of `src/index.ts` are those of `tsonic-mojo`, with these differences:

| Function | Rust |
| --- | --- |
| `createOptions()`, `selectEntry(options, position)`, `externals(program)`, `externalClasses(program)` | the same |
| `linkFunction(options, id, path)` | the whole path in Rust, such as `std::fs::read_to_string` or `<std::fs::File as std::io::Read>::read` |
| `linkInstance(options, site, path)` | select one closed external by its position in `Program.rows.externals`. A declaration-wide link for the same operation is then ambiguous. |
| `linkActual(options, site, position, trait)` | require the trait of this type argument of a closed function |
| `linkValue(options, conversion)` | one for each input and one for the result, by a name of the table in section 5 |
| `linkCallback(options, input, bound)` | the selected native function trait at that position, with its checked callback effects |
| `linkNeeds(options, error, completion, safety)` | Supply `safe` or `unsafe` from the Rust declaration. Missing or unknown safety gives RUST_LINK. The immediate error conversion precedes task creation. A null completion denotes a synchronous result. Otherwise apply the completion conversion after the wait. Each conversion can be `none`. |
| `linkField(options, id, source, native)` | a public field of an external value class, with both its source and Rust names |
| `linkCloneOn(options, id, position)` | Each listed type argument must provide Clone for a conditional Clone implementation. Check the closed application. A specialized impl proves nothing about other applications. |
| `linkClass(options, id, path)`, `linkTrait(options, id, trait)`, `linkBound(options, id, position, trait)`, `linkParameter(…)` | the same |
| `emitRust(program, options)` | a project with the generated files and a manifest, or a diagnostic with a code of the [HLD](../HLD.md#5-limits-and-refusals) |

The command closes the reader template once per reached external site, in `application.actuals` order. `closeLink` substitutes input and result types, conversions and bounds without modifying the template. For a native file, `compareAt` also compares that site's signature. The selection pass checks the resulting native bounds against the Rust representations and the release plan. A missing bound is RUST_LINK at the use. Explicit Rust arguments preserve a type parameter absent from the inputs, such as `size::<i32>()`.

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
| npm source-only dependency without Cargo files, nested npm instances, workspace path links, native dependency with a Cargo alias | command |
| missing or wrong native dependency path gives RUST_LINK with the selected npm folder and quoted cargo add command, even with spaces | command |
| a library with an optional feature that is off: a program that does not reach its file builds, one that does gets the sentence of section 8 | command |
| a panic of a crate: [part 5](05-tasks-and-threads.md#12-tests) | programs |
| a function that a crate keeps and drops, whose release fails | programs: `foreign` |
| stale native metadata after editing a file, dependency or target, and a build script that records invocation. A cache miss reads the crate in either command. A hit executes no build script. Without imports or native files no tool runs | command |

### Reader boundary for the command

The native tool returns a flat preorder of JSON values. Each row contains a key, scalar text, kind and exclusive end row. This keeps native JSON objects out of the compiler. The reader in Tsonic owns the interpretation of rustdoc items. The tool resolves filesystem identities and locked dependency edges, records inspected inputs and supplies a content identity for the selected documentation. The version of rustdoc is part of the key. Format 60 is the first supported schema.

A cache entry is reusable only for an accounted graph. In particular build scripts, procedural macros, external source links, includes and environment-dependent declarations preclude reuse without an input trace. Keep Cargo outputs separate for each graph. For standard crates use matching installed rustdoc JSON when available. Missing documentation requires the matching toolchain sources. Never install components from the command.

The reader publishes declarations and link recipes in one traversal. The command owns conversion to Answer and application of reached recipes to RustOptions. The reader does not import command or emitter types.

### Resolution and native comparisons

A declaration uses its spelling after the shared naming rule. A reserved
identifier takes a trailing underscore. Keep the Rust spelling in the
path. A collision leaves both choices out. A method from a trait needs
the qualified path of its implementation. A trait name used in a path
must itself be public. A private type behind a public alias can use the
alias. Keep the id of the aliased item when looking up the type.

An input with a scalar type and default access has no retention fact.
State retention on owned inputs. An owned generic input can transfer a
loan inside its value to the result. State the escape to the result
when the shared origin rule carries that input. A result loan that
points inside a converted temporary has no form.

For a reached native operation the command supplies its checked input
and result forms, including the receiver, the failure and wait flags,
the native spelling in source order, bounds and the names of any
origins. Compare the forms after substituting closed type arguments
and renaming origin parameters by position. Names of fields are
significant. Use the declared effects of a native operation after
checking the Rust signature. Preserve the declaration site on any
refusal. Library features apply to files, before the name lookup.

Resolve inherited edition, rust-version and dependencies from package.workspace or the nearest [workspace]. Register its manifest, resolve paths and patches at the declaring root, merge features and check the installed runtime path and version. Use the Cargo metadata workspace root for probes.
Validate non-ASCII path segments with Unicode 17 XID_Start and XID_Continue, excluding join controls. Show the expected declaration and the Rust signature together for mismatches.

The application probe keeps the application package name, version and
locked dependency graph. Use a separate manifest with absolute path
dependencies, no application targets or application build script, and
a library root containing just the selected native module paths.
Compare the graph before using its signatures. Reject a probe that
cannot reproduce the selected dependencies. Never edit the original
manifest, lock or source. Put each probe in a separate directory to
allow simultaneous command invocations.

Class constants use static zero-input readers because the shared
external class grammar has no static data fields. The link selects the
named Rust value. For an exhaustive data enum, describe a union of
external classes named from the enum and each variant. Preserve the
case order and named fields. Treat non-exhaustive enums as opaque.
A type alias is a type declaration, with the form of its expansion.

Cargo rejects explicit feature flags on a package outside the workspace.
Use the resolved dependency selection there. For a workspace member
pass the selected features explicitly with defaults disabled. The
selected feature list belongs to the cache identity in either case.

A field accessor uses the Rust field name as its native path. Distinguish
the setter by its item id. The result recipe selects a projection
(`field-ref`), a copy (`field-copy(C)` with conversion C), or an
assignment (`field-write`). Evaluate the receiver once. A `constant`
recipe names a value directly and accepts no arguments. The receiver is a mutable loan for a write.
Borrow only a directly represented field. A converted field needs a
fresh value on read. Preserve each lifetime parameter of a foreign
owner as a private loan. Return an owner carrying a loan only where
the corresponding origin can be named.

For a public type alias introduced by a Rust use declaration, publish
the original item exactly once. A second public spelling uses passOn.
Signatures naming a type from another module use referTo. Each reference
row names the module that the command must also describe. Keep the
instance of the crate across module boundaries. The selected view
takes the requested item names and closes over their type dependencies.

### Installed standard library

From the project run `$RUSTC -vV` and `$RUSTC --print sysroot` (default `rustc`).
Inspect that installation first, even standalone, and use its precompiled
metadata when present. A rustdoc override never selects the compiler.
Then try versioned and stable Rustup roots for sources, requiring identical
full rustdoc version reports and target triples. Match the standard library's
architecture, backtrace setting and sysroot externs. Cache by compiler,
target, sources and metadata contents. Resolve public modules forwarded
from core or alloc there, preserving the defining crate's identity.

A standard module reexport with no item in the local index has a
destination in rustdoc paths. Resolve that module by its own document.
For a type reexport keep the public spelling as its Rust call path,
and ask the command to describe the defining module and pass its type
through. Unsupported destinations stay omissions.


Nested immutable references may supply a copied scalar or text. Strip
each reference separately and preserve its conversion in the link.
Copies of shared Rust references are limited to values with an
independent Tsonic representation. A private lifetime parameter on
Self can name the receiver when there is no competing input. A nested
mutation or a result referencing an unproven source remains omitted.


For method lookup on an owned type use its implementations. An
implementation on a reference belongs to that reference. For key lookup
through Borrow or Equivalent, specialize the query to the map key itself.
Retain native constraints for the closed instance. This covers text and
integer keys without assuming heterogeneous key conversions.

Project the trailing RandomState and Global defaults consistently in
declarations and references. Omit methods that expose a custom hasher
or allocator through those slots.

### Attributes

The pinned core supplies cold and must_use. Import a derive macro
directly from its public module. Rustdoc identifies local proc_macro rows
with kind derive and re-exported paths with kind proc_derive. At that
spelling use the derive when a trait shares its name. A different value
collision stays ambiguous. Use the public import path for output,
including the selected Cargo dependency alias. Keep the package instance
and selected features in the resolution key.

A derive takes no arguments and applies to a class or a record. The target
checks the native representation and refuses a duplicate implementation.
There is no derive marker taking a string. Never run a macro to discover
its contract. An attribute macro with unknown grammar, a helper without a
typed shape and a function-like macro require a native file.

Group same-name methods by generic arity and translated parameter forms.
Choose an inherent method before a trait method with the same inputs.
Retain each unambiguous call under its own id and store the qualified
trait path on the link. Equal-ranked ties remain findings. A relaxed
Sized bound admits ordinary sized instantiations. Keep native obligations
on the link. Convert usize and isize inside tuples, options and other
by-value containers as at the top level. Never borrow converted storage.
A mutable borrow of a named owner with anonymous lifetime arguments
can use its existing storage for a synchronous call. A named lifetime
connecting that payload to another argument still needs origin evidence.

When the result stores several loans, join their distinct input names
with the shared origin union and mark each source as escaping to the
result. An owner lifetime on a borrowed receiver can be shortened to
that receiver. An unresolved lifetime remains a finding. A record cannot
store a direct reference (shared part 20). In particular an optional
tuple of references needs a different interface. For an optional
exclusive loan read, change and insert again or use a Map entry.

For returned Cow<str> take into_owned and convert the resulting String
to text. For a returned NonZero integer take get and convert the integer.
For a returned integer Range read start and end into the corresponding
two-field record. Keep those operations on the link, including the
conversion of each endpoint. The regex text Replacer bound admits a text
argument where rustdoc shows the implementation for borrowed str.

An owner bound such as `T: 'a` refers to the owner's stored lifetime.
Retain it on the link when the lifetime is a parameter of this owner.
The owner stores the type argument and a loan for the lifetime. Do not
turn it into a static requirement or drop an unknown lifetime.

For a projection on Self, look up the trait by rustdoc identity. Use the
associated type only with one positive, direct implementation for the
same owner and the same parameters in order. Resolve its concrete right
side through the ordinary form reader, including loan checks. Leave
specializations, associated types with parameters, nested projections and
unresolved or competing definitions out with a reason.

A slice of owners with anonymous lifetime arguments keeps the existing
element storage and its loans. Pass the slice as one loan, mutable when
requested. This applies to vectored I/O descriptors as well as local
owners. It never turns an array of references into an array of values.
Reject named element lifetimes and elements that require conversion.
Apply the same owner lifetime check to a re-exported type as to a local
type. Its public path changes, its lifetimes do not.

For a shared input `&B` where `B: ?Sized + AsRef<[u8]>`, specialize
`B` to `[u8]`. The existing byte slice is the referent. This keeps its
origin even when a searcher stores a loan of the bytes. Require explicit
permission for an unsized referent. A sized parameter would require
another object, and a writable borrow would expose that object to change.

When reading a generic native signature, keep each conversion leaf
`param(T)` in the template, including inside tuples and containers.
At a closed call replace it with the conversion for that argument. A
temporary Rust String can satisfy a shared reference during the call.
Refuse a returned loan into that temporary, a mutable reference to it
or a slice requiring storage conversion.

For a Rust `'static` argument check the closed value and its named components using the shared TypeContents graph. An ordinary owned record of numbers qualifies. Loans, slices, opaque callbacks, interface values, suspended frames and unproven native storage block this proof. An explicit native marker can establish the bound on the external type. Check Send and Sync independently of the lifetime.

## Native ownership and initialization

Keep a native handle in its typed owner after a successful acquisition. Check the status, extent, initialization and lifetime required by the binding before exposing a Rust value. A callback borrows its registered context only for the interval guaranteed by the native library. Isolate each foreign operation, erased call, pin projection and transfer of uninitialized storage with its local safety reason. Use safe operations on typed values between those boundaries. Do not introduce a copy, extra allocation, second observable check or different release order to hide a native obligation.

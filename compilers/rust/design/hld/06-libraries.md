# 6. Libraries

How Rust provider tooling obtains declarations before checking and how the native writer binds the published external rows.
See [native bindings](06b-runtime-roles.md) for address operations and evidence.
See [native identities and omitted methods](06c-rustdoc.md) for publication of checked native members.

## 1. Files

| File | Owns | Excludes |
| --- | --- | --- |
| `reader/tool` | process execution, environment, file observations and exclusive work folders | interpreting the answers |
| `reader/metadata` | Cargo manifests, target graph, direct aliases, features and graph validity | documentation |
| `reader/request` | inspection question, variant, inputs and Rustdoc document on a miss | store and digests |
| `reader/probe` | matching direct edges to Cargo products and preparing Rustdoc arguments and environment | selecting the graph |
| `command/inspection` | `Documents` for the reader, the store, content digests, archive validation, input files and variables | what a document says |
| `command/documents` | the bytes of a document in an entry | when an entry applies |
| `reader/markers` | imported macro identity, sites, arguments and Rust path | checking source placement |
| `reader/bytes` | an input of the shared compiler from the content of a file | |
| `reader/json` | the answers of `cargo` and `rustdoc` as a table, the fields of an item that are left out | what the other fields mean |
| `reader/cargo` | manifest compatibility and toolchain requirements | selecting the graph |
| `reader/document` | what `rustdoc` gives, as rows: items, types, bounds, impls | meaning |
| `reader/loaded` | one inspected crate with its identity, input files and public paths, for every module and question of a command | starting a tool, naming declarations |
| `reader/homes` | the public path, the names and the ids of the declarations | |
| `reader/lifetimes` | where a loan of an input can go | |
| `reader/signatures` | structured Rust type inputs and paths | Tsonic mapping |
| `reader/forms` | the form of a type in Tsonic, for inputs and results, with its conversion | functions, classes |
| `reader/bounds` | what a bound of a type parameter says: an input that takes several types, a function, a trait with a form | |
| `reader/overloads` | what a function, a method or a constructor is in Tsonic, or why nothing | names, modules |
| `reader/shapes` | structs, enums, traits and constants: category, fields, copies, threads | |
| `reader/describe` | the answer: modules, declarations, facts, omissions | the rules of the checker |
| `reader/native` | the functions and structs of native files against their declarations | which of them are used |
| `reader/links` | for each id the path, the conversions and what the call needs | |
| `src/emit/adapters/foreign` | the call with its conversions | choosing |
| `src/emit/adapters/callback` | a function value as a closure of Rust | |

`tool.mjs` and `bytes.mjs` serve the Node bootstrap. The native command uses `tool.rs`. Both use the same Tsonic reader.

## 2. Finding

- A name such as `std::fs` or `regex` is what Rust writes after `use`. Its first part is a dependency in the `Cargo.toml` of the package, under the name that it has there, or `std`, `core`, `alloc`. A `-` in the name of a crate is `_`, as in Rust.
- `cargo metadata --format-version 1 --locked --offline` gives the crates with their versions, features and folders. It needs no output, because `Cargo.toml` stands in the root (R20). If `Cargo.lock` is missing when needed or a crate is absent, RUST_LINK names the dependency and says to run `cargo fetch`. Never fetch from the compiler.
- **Identity:** the name, the version and the checksum of `Cargo.lock`. For a registry crate hash the cached `.crate` archive. Require the record Cargo wrote in `Cargo.lock` with that name, version, source and checksum together. The locked metadata supplies the package identities. Never infer a package from a checksum alone. For a folder or Git checkout hash its source files.
- **Several versions.** Cargo can build two versions of one crate. A package gets the one that its own `Cargo.toml` names, and their types are different types, as for Rust.
- The shared npm reader resolves Tsonic libraries through the importing package's `package.json` and `node_modules`. The import name comes from the selected package's `tsonic.json`. Preserve the npm instance even if a Cargo package has the same name. Pure Tsonic code needs no Cargo dependency.
- A package with native Rust code ships its own `Cargo.toml` and Rust sources inside that npm package. For each such library used by the application, the user supplies a direct Cargo path dependency on the selected folder. Match the resolved path to that npm instance, including nested installs and workspace links. Use the dependency alias Cargo resolves in emitted paths. Dependencies used only inside that crate stay transitive.
- When checking a source library as the root, its own native files belong to the library target of its Cargo package. Identify that package by its resolved manifest path and inspect it as `crate` with its resolved features. There is no dependency edge to itself. The command canonicalizes the requested file before the reader compares it to the module spans of that same Cargo target, including when the package is reached through a workspace link. Synthetic modules are for application files only. Other packages still require the direct edge above.
- When a package imports a crate whose function, type or marker appears in the generated application, the application needs a direct edge to that crate. Match the producer's normal dependency by resolved Cargo package ID to an active, normal application dependency. Emit its local crate name, including a rename. A different version under the right name does not match.
- If that edge is missing, report RUST_LINK at the provider declaration with `cargo add` using the producer's requirement, path or rename. For example, an application using the platform's `libc` calls needs `cargo add libc@0.2` even when it already depends on `platform_rust`.
- For a missing or mismatched path, give RUST_LINK at the declaration with the exact command for the selected package. For example, `cargo add --path node_modules/@tsonic/platform-rust`. Use the shared command quoting for the actual relative path. Include an explicit alias when two instances need different names. Preserve the project manifest. A clean checkout supports metadata after `npm install` with a prepared Cargo lock and cache, before emission.

## 3. Reading

**When a tool runs.** Cargo owns the local manifest, workspace inheritance,
target paths and resolved dependency edges. Ask Cargo for manifest metadata
offline and without resolving the graph for a plain program. This also applies
to `check`. A source-only library needs no project manifest. The pointer class of the wrapper is a module only of a program that asks about a native module, so it brings no native file into such a library. Finding a Tsonic
package through npm and reading local source files require no Cargo queries.

Both `check` and `build` require Cargo and rustc. A program reaches the
platform even without explicit imports. When either tool is missing, give one
RUST_VERSION setup diagnostic naming the tool and the installation command
`rustup toolchain install 1.98.1`. No manifest check can be skipped.
A malformed manifest, a failed invocation and a missing required lock or crate
are errors. None of them means the executable is absent.

Resolve the locked offline graph on demand. For an imported Rust declaration
`describe` reads the library. For a reached native link `emit` reads that module.
Both `check` and `build` obtain signatures on demand. Neither compiles the
generated program. Inspect an installed provider independently of the enclosing
application workspace with an isolated manifest and lock under the inspection
cache. Keep the resolved dependency identities. Do not edit either package
or ask the user to exclude the provider.

The two host bindings give the same answers. An inspection has three
questions, for a crate of the graph, a crate of the standard library and the
native files of the application alike. `request` starts no inspection and
gives the question of the document with its place in the store. `inputs` gives
the dependency files, the outputs of build scripts and single files as rows.
`documentation` gives the document as rows. `command/inspection` asks the
second and the third only on a miss. The host decides nothing about reuse.

A document is one table. A name or a text that occurs again is stored once.
The fields of an item that no reader uses are left out: `links`, `stability`,
`const_stability`, `deprecation`, the lines and columns of a source place, and
documentation without a safety condition. The checksum of a crate outside of a
registry covers its own input files. A crate of the standard library has the
digest of its document.

Before inspection, the reader checks the toolchain once per working
folder. `toolVersion(folder, name)` in both hosts returns the output of
`-V` for rustc, rustdoc or cargo, empty on failure. Honor RUSTC for
rustc. Keep the minimum and version comparison in `reader/cargo`.
Reading standard library metadata needs the compiler identity. For a
crate or native file also require Rustdoc. The actual signature
format remains a separate check on the document. Do not cache failures
or let a probe for a different folder satisfy the check.

**Trust.** Reading a valid metadata document consumes data. Producing or refreshing Rustdoc JSON can run dependency build scripts and procedural macros with the user’s permissions, even during check. For `import { f } from "pkg"` a cold Rust binding may run `cargo rustdoc` before generating `pkg::f()`. Locked offline resolution and a separate cache do not isolate this execution. Require trusted inputs. Show the risk in command help and the handbook.

- Resolve the package id, dependency rename and target conditions from
  the graph. Match the selected target, compiler and enabled features.
  For application native modules, document a library root containing
  paths to the original files. Supply the products of the project's
  locked dependencies directly. Use the installed library's own crate
  for its native modules. No probe contains generated application code.
- `reader/request` confines inspection output to `target/tsonic/read`,
  including build products of dependencies. It holds work in progress. Use
  locked, offline commands. Do not alter project files, fetch missing
  inputs or start a program. A build script is third-party code and can
  itself have side effects outside the cache.
- The question of a document names the format of the reader, the compiler
  report, the target, the crate with its version, source and features, the
  part of the locked graph below it, the settings of Cargo from the canonical
  invocation directory through its ancestors and Cargo home, and the
  environment that these tools read. It comes from the same moment as the
  graph.
- The inputs of a document are those by which Cargo itself decides whether to
  compile the crate again: the files and `env-dep` variables in the dependency
  files of the crate, its dependencies and their build scripts, the manifests,
  and what a build script names with `rerun-if-changed` and `rerun-if-env-changed`. A script
  that names nothing counts with all files of its package. A path that is
  absent counts as absent. There is no second rule for `include!`, `env!` or
  `path` attributes, because the dependency files have them.
- Rustdoc needs as long for the dependency file of a standard library as for
  its document. There every source file and every compiled crate of the
  installation is an input, or the one document that the installation has.
- Variables that Cargo sets itself, `CARGO_*` and `OUT_DIR`, and files below
  `target/tsonic/read` follow from the other inputs and are none.
- Record the inputs, run Rustdoc, and compare the inputs again. Publish an
  entry only after a successful read with unchanged inputs.
- On a miss, run Rustdoc before comparing declarations.
  Register the selected files with `output.uses`. A failed inspection or
  unresolved declaration gives RUST_LINK, an unsupported signature format
  gives RUST_VERSION. Never fall back to an older answer.

The reader keeps each document of this command with its index of public paths.
The key is the working folder, the crate name and the producer folder. For a
crate of the standard library the key is the crate name and the compiler
report instead of a folder. Every module of that crate and every later
question use the kept document, so one command inspects a crate once. One command thereby
gives one answer about a crate, even if a file changes while it runs.

A reader starts with empty answers. Ask for a tool report, installation
folder or manifest once per working folder and invocation. Remember only
successful answers. Keep one resolved graph per canonical working folder
and target. Project imports, native source ownership and documentation
use that same graph. Compare its lock, workspace and local manifests and
Cargo settings by content before reuse. Reject a change during discovery
or inspection. A failed question can be asked again.

The tool returns the bytes of a file or the sorted entry names of a
directory in UTF-8 separated by zero bytes. The command uses
SHA-256 through the public `common:hash/digest` and lowercase hexadecimal for all content identities.
Within one reader, reuse the digest for a path only with the same
nonempty state, including device, file number, size and both times.
An absent path has the distinct answer `absent`. A recent change
requires reading the contents again.

Supply the variant as text and list the paths of Cargo settings separately.
Include the workspace manifest here whenever its text mentions `profile`.
The command hashes the variant for the store location. It adds the paths
and their digests to the question without putting settings contents there.
For registry sources, match the exact name, version and source record in
the lock. The command accepts only a cached archive whose digest equals
that checksum. Record the accepted path among the inputs before Rustdoc.

Keep the graph together with the contents of the files that decided it: the
lock, the workspace manifest, every manifest outside of the registry and the
settings of Cargo. Refuse the graph if one of them changed while Cargo ran.
Compare the contents again before and after each inspection. If they differ,
refuse with "Dependency inputs changed during documentation inspection". The
selected features and the identity of a document thereby come from one moment.

Each inspection has an exclusive work folder. In Rust, try
`inspection-PID-COUNTER` below the work root with atomic directory creation.
Retry only a name collision. A guard owns only the newly created directory
and removes it on drop, including on error. Node uses its temporary
directory primitive with the same lifetime.

Form the names of the items for the requested module only.

Each inspection registers the file list of its document once in the reader.
Collect distinct input paths across crates, native files and manifests before
reporting them to the command. Preserve each spelling so the command can check
both the supplied path and the resolved path against the output directory.

Cargo may reuse its own intermediate build products between library inspection
and the application probe. Set `build.build-dir` to
`target/tsonic/read/build`. Cargo applies its own fingerprints and locking
within that directory, so a changed compiler, lock or file needs no other
folder. Each inspection still has
a fresh `--target-dir` for Rustdoc output. No intermediate grants permission
to reuse a signature. A project path containing braces bypasses this setting
because Cargo expands path templates.

For example, the library inspection includes the following arguments.

    RUSTC_BOOTSTRAP=1 cargo rustdoc --lib --package <id> --locked --offline --target-dir target/tsonic/read/inspection-PID-N -- -Z unstable-options --output-format json

- `rustdoc` gives every public item with full types, lifetimes, bounds, `unsafe` and its documentation (R18). The command help and handbook state the trust rule above.
- **The option is not stable.** `RUSTC_BOOTSTRAP=1` makes the pinned stable compiler accept it. It is set only for this reading and for no build. The number of the format stands in the file. `document` knows the numbers that it can read, and another one is refused with RUST_VERSION.
- Keep described attribute and derive markers. Omit callable macros.
- **The library of Rust** is read from the component `rust-src` in the same way, in a versioned folder below `target/tsonic/read`. That takes about 24 s, once for each version of Rust, and only if a program imports it. `std` passes on many items of `core` and `alloc`, whose files are read when an item leads there.
- A change of any input above invalidates its answer and every dependent answer.
- **Public names.** An item has the shortest path through public modules and public `use` lines. If two are equally short, it is the first one in the order of the text.

Rust checks the generated calls. An incorrect lifetime or ownership description can invalidate a raw pointer even if the call type checks. Each such conversion needs the proof in part 3.

## 4. Names

- A module of the description is a module of the crate: `std::fs`, `regex`.
- Retain the Rust path in the provider binding even when a source declaration uses an adapted spelling. Escape Rust keywords with `r#` where available.
- An id is the crate with its version, the path, the owner with its impl, and the name. Rust has no overloads. If one function becomes several declarations, the id has the types that were chosen as well.

Keep the public path of each named type used by a translated form. A compound form carries its component paths. A published bound contributes the trait it names. Follow these paths from accepted declarations, including fields, methods and associated requirements. Resolve a same-module name in the same selection and request an external type at its public home. Respect reexports. An unrelated type with the same short name does not satisfy this dependency. A rejected member contributes no requests.

A native bound discharged by conversion, the error side of a converted Result and the implementation details of a Rust type do not declare Tsonic types. Never collect dependencies by walking all Rustdoc children of a selected item. Keep the full Rust proof for a conversion in the reader and link.

## 5. Forms

| Rust | Tsonic | Conversion |
| --- | --- | --- |
| `i8` … `u64`, `f32`, `f64`, `bool` | the same types | none |
| `tsonic_runtime::F16`, `tsonic_runtime::BF16` | `float16`, `bfloat16` | none. A plain `u16` remains `uint16`. |
| `usize`, `isize` | `uint64`, `int64` including owned containers | `as` on these 64-bit hosts. No borrowed converted storage. |
| `char` as input or result | `char` | identity |
| `&str` | `string` for read input or declared value result | `text.as_str()` or `Text::from(x)` |
| `String` | `string` | a copy of the bytes, since a text has a count beside them |
| `Text`, `Failure` of `tsonic_runtime` | `string`, `Error` | preserve the backing and failure identity |
| `Vec<T>`, `[T; N]`, `Option<T>` | `T[]`, `T[N]`, `T \| null` | Move compatible storage. For an owned conversion rebuild the same shape element by element. Never reinterpret a borrowed container with converted elements. |
| `&[T]`, `&mut [T]` | `Slice<T>`, `mut<Slice<T>>` | none. Left out if `T` has a conversion. |
| `&T`, `&mut T`, `T` as an input | read, `mut<T>`, read for a proven Plain and Copy value as in part 6C §10, otherwise `owned<T>` | a reference for this call, one Rust copy for a plain by-value input |
| `&'a T`, `&'a mut T` results | `borrow<T, x>`, `mut<T, x>` from the declared origins | Preserve the location for Change or refuse there. Only a declared read by value may copy a number or text. |
| `Option<&T>` | a nullable read with the declared sources | Preserve the source when present. A value copy requires an explicit value contract. Never copy to hide an absent origin. |
| `Result<T, E>` | `T`, `fails yes` | section 7 |
| a tuple | a record with `first`, `second`, … through `twelfth` | reader supplies `name=conversion` for each field. Use a named struct beyond twelve. `()` is `void` |
| a struct, an enum | a class or a union, below | none |
| `impl Trait`, `T: Trait` as an input | the types that `bounds` knows, below | |
| `impl Fn(A) -> R` and the like | a function type | section 7 |
| `impl Future<Output = T>`, `async fn` | `Task<T>` | Exclude captured call loans by proof. An async function captures its inputs. Require section 7's close recipe. |
| `impl Iterator<Item = T>` or implementing class | `Sequence<T>` | Apply section 7 on close. Exclude retained call loans by contract, including captured type arguments. Check callbacks separately under section 7. |
| `const` with a value of a scalar or a text | a constant | |
| other `const`, `static` | a function that reads it | |
| `Box<T>`, `Rc<T>`, `Arc<T>`, `Cow<T>` with a type of a crate inside | a class of this library with its own functions | none |
| everything else: `dyn Trait` with a trait that has no form, raw pointers without [checked facts](06a-foreign-calls.md), generic associated types, a callable macro | left out, with this reason | |

**Classes.** A struct with only private fields is an `owner` with `release platform`. A struct that Rust can copy (`Copy`) is a `value`. If all of its fields are public, they are described. A struct with public fields that is not `Copy` is an `owner`, whose fields are read and written by functions that `foreign` writes in place.

- **No class of a crate is a `handle` by itself.** That two clones name the same object is not in any signature. A native file can say so in its rules.
- **Rust `Clone`** supplies a method `clone()`. It cannot establish Tsonic’s `Clone` guarantee of an independent copy.
- **Private fields** of the description say what the value contains: a field `T[]` for each type parameter, and a loan for each lifetime.
- **An enum without data** is a class with constants. **An enum with data** is a union with a class for each case, and `#[non_exhaustive]` makes it an `owner` without cases.
- Keep trait methods with distinct generic arity or translated inputs. Omit methods reached only through Deref.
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

Each input parameter constrained by `AsRef<Path>` takes its own read-only string. Let Rust infer the type parameter from the borrowed `&str` at that position. A call to `std::fs::rename<P, Q>` uses the two path conversions in source order. Its `std::io::Result<()>` becomes a fallible void result with the original error route. Never pass `P`, `Q`, `Path` or the Rust error type to the caller as a type argument or a source dependency.

A Rust `Send` or `Sync` bound needs the corresponding positive
`Program.sendable` or `Program.shareable` proof for the closed argument.
A native class must also have Rustdoc evidence for its representation.
Rust checks the actual instantiation of the emitted call.

For a native `'static` bound include every stored Rust address,
slice and private lifetime of a foreign type through its named fields.
A source loan represented by a copied scalar or a function pointer
does not itself introduce a Rust lifetime. The source loan still
applies at every source use.

A supported generic bound has a source requirement and a separate closed Rust proof. A native Clone is no promise of an independent source copy. Send, Sync, Sized, lifetime bounds and implemented traits refer to the actual Rust form. Reject an unrepresentable native signature with its reason. Do not synthesize a lifetime from a coincident type.

At a Rust boundary the compiler translates a zero extent between `Empty<T>` and `[T; 0]` before input element conversion and after result conversion. A native loan uses a zero-length array reference for the duration of the call. No element is read or constructed. A Rust `const N: usize` used for an array extent accepts a closed Tsonic `comptime<uint32>` argument. Resolve owner parameters independently from method parameters. Both read and owned optional scalars use native `Option<T>` by value.
For a native `&Option<T>` over a nullable loan, copy a present payload
only when the shared copy contract and Rust representation allow it and
there is no planned release. Lend that temporary for this call only.
Refuse a returned loan whose origin is the temporary.

## 6. Facts

This table describes Rust provider discovery before checking. It is not input to the writer. A provider must describe its behavior faithfully or report the unsupported use.

| Fact | From |
| --- | --- |
| `requires` | `nothing` for a safe function. For an `unsafe fn` retain the Safety section, including every thread condition, for local acknowledgement by the caller. Without complete evidence, name the operation and the obligation to uphold its safety contract on the calling thread, including any retained values and later uses. Keep the documented conditions. This cannot substitute for a missing loan or callback proof. |
| `fails` | `yes` for `Result`, otherwise `no`. A panic is no error: it ends the program. |
| `ends` | `no` for the result `!` |
| `writes` | Omit the ordinary mutable input fact. The external contract supplies `contents` for `&mut [T]` and `replace` for other `&mut T` on each possible exit. A field setter states `contents` for the receiver. |
| `keeps` of an owned input | `yes` unless a stronger contract rules out retention |
| `escapes` of a loan | `lifetimes`: `no` if its lifetime stands in nothing else; `result` if it stands in the result. If it stands in another input or the receiver, or is `'static`, the function is left out. A lifetime with a bound counts as those that it outlives. |
| `thread` | In reader/links.ts give every automatically imported Rust function item, field and value operation `any`. In reader/overloads.ts keep each thread condition with the safety premise. Check Send, Sync and lifetimes independently. A written native declaration supplies its own thread fact. A missing one there gives EXTERNAL02. |
| `sendable`, `shareable` | `Send`, `Sync`, which `rustdoc` gives for each struct also if the compiler has derived them: `yes`, `no`, or `if` with a bound |
| `takes` | `any` |
| `calls` of a function | Fn permits overlap, FnMut repeated use, FnOnce at most one. None proves timing. Use the declared contract or conservative effects, including possible retention. |
| `accepts` | `passes` for a checked promise to return the callback failure unchanged. A native handling policy needs its own evidence. Otherwise `no`. |
| `reenters` | `yes` unless a stronger contract rules out reentry |

Use the standard library contract for safe synchronous file operations with only concrete borrowed paths or byte slices and no callback or remaining type parameter. Their closed conversions and the operations themselves invoke no user code. Check the standard crate identity and the closed signature at the provider boundary. Keep the conservative fact for arbitrary crates, open arguments and unknown effects.

Neither a missing `'static` bound nor a plain result proves timing. Require evidence for retention, reentry, thread and failure propagation. Use conservative shared effects otherwise. Missing Send cannot prove same-thread invocation.

[Function items](https://doc.rust-lang.org/reference/types/function-item.html) implement Send and Sync. An [unsafe function](https://doc.rust-lang.org/reference/unsafe-keyword.html) can require a particular thread even with no arguments. Only the caller can establish that the executing thread meets the documented condition. The program thread need not be the required one. An unsafe call acknowledges this obligation even inside a release that can run on another thread. This grants no right to move a thread-bound value or to extend a loan.

## 7. Links and calls

Use the writer interface Supply over selected external applications. At each used position reject `repeated(position)` or null `at(position)` with RUST_LINK at the first affected use. Instantiate the one recipe for the id against every closed signature and the checked program contract. Ignore unused links.

| Checked information | Native implementation |
| --- | --- |
| described, unsupported, condition | honor the declared and default rules. Retain the supplied reason and site on refusal. Bind a condition to the specific native use. |
| mayFail, executionMayFail, closeMayFail | At each closed link compare the entry conversion, completion conversion and explicit close adapter with their respective effects. A conversion other than `none` can fail. The explicit adapter returns Result and can fail. Give RUST_LINK at the declaration if any phase lacks its required failure edge. Null completion uses the declared runtime value. Native Drop supplies infallible close even when closeMayFail. If more work or an error is due, require the provider’s close binding at the call. Propagate its outcome before guarded destruction. |
| returns, independent, device | respect divergence and thread restrictions. For device-only execution use part 9. |
| receiver and inputs | check receiver separately. Use normalWrite or failureWrite on the selected exit. None leaves storage intact, Contents permits inner changes, Replace needs a whole-value binding. |
| retained, plain | check Rust lifetimes and actual native form. Reject an escaping temporary or incompatible plain ABI. |
| condition, allowedValues | preserve AboveMinimum or Residual and the supplied Text, Number (decimal spelling) or Truth constraints. Do not filter the program a second time. |
| calls and numbered places | Honor checked timing, overlap, positions, failure, thread and kernel role. Validate retained closures as below. |

Give both `std::io::Result<T>` and `Result<T, std::io::Error>` the same io conversion. Distinguish entry failure from completion failure. On Err capture kind() and raw_os_error() before rendering the error once. Preserve the signed code including zero. Keep a missing code distinct from zero. Pass the cause, code and site through the host conversion of part 3 §8. The package maps the native category. Use the original checked failure route. A successful result performs no error conversion.

For example, a file reader with a direct error exit can use this form.

    const text = readText(path);      // fn read_to_string<P: AsRef<Path>>(path: P) -> io::Result<String>

    let text = match native(|| std::fs::read_to_string(path.as_str())) {
        Ok(value) => Text::from(value),
        Err(error) => return Err(from_io(error, "main.ts:3:14")),
    };

- **A function of a trait** is written with its trait, `<File as std::io::Read>::read(&mut *file, …)`. So no `use` can change which one is called.
- **Types that Rust cannot find** are written: `parse::<i32>`. The closed signature of `Program` has them.
- **The inputs are computed before** the call into names if one of them can fail or if it is a call. What stands inside of `native` is only the call of the crate with its conversions.
- **Lifetimes.** Bind each native reference to the origins in the checked contract. Reborrow at the call, keep any borrowed result within those origins and materialize a pointer only for storage as in part 3. Keep native types such as `Iter<'a, i32>` parameterized over the actual loan. Never manufacture a `'static` reference from a local. If the relation cannot be expressed, leave it out with the reason, or give RUST_LINK for an incompatible declared link.
- Hold the provider error until delivery to program code, even after an earlier observation. Use the message adapter once per the foreign results. Pass an existing Failure unchanged. Refuse a missing adapter at the use.
- **Releases.** A Rust alias cannot implement a foreign trait for a foreign type. Keep the alias for the provider type. Only an owned native resource uses the runtime's transparent `Native<T>` in generated storage. Its Release runs `native(|| drop(value))` at the checked end. Native calls borrow its field or move it. Wrap a returned owner once. Map owned vectors in place with Rust's consuming iterator and collect, including a vector of NetworkRow. Require the same allocation and no element copy. Never cast a vector. For external classes use the shared copy answer. Values with an independent copy and handles keep their native form. Rust drops each copied claim once. An external link alone creates no language release duty, including under Option or in a list.
- **Type bounds and transfer.** In selection/arguments, a native bound checks
  the closed Rust trait. It cannot establish that a value crosses the call.
  Check a generic argument needing a planned end only when the signature
  actually transfers such a value in an owned input. Follow owned edges,
  stop at copied handles and retain the independent native class storage
  check below. A key-only reserve<H,T>(scope, key) receives neither H nor T.
  Test that a Send bound alone accepts T with a hook, a borrowed input
  still accepts it and a by-value input with that obligation is refused.
- **Retained items.** Rust `Drop` cannot run a checked release schedule or return a close error. At selection refuse a native class with an owned part that needs planned release. Use the writer interface’s owned edges on the closed class, including private fields. Check the part, never the native owner’s own guard. A borrowed part imposes no such duty. A copied handle retains its storage edges for escape and thread checks, but transfers no release duty to Rust Drop. Use the shared copied-handle fact. Report RUST_LINK at the first selected native call on that class, otherwise at its Type demand. No output. Test a `Deque<T>` retaining three numbered owners with a tracing hook and popping one, and a sequence whose close can fail both as `T` and in a fixed field. Allow plain numbers.
- **Bounds.** Read facts.contents for the terminal type of each binding path and validate the actual instantiation, associated items and receiver. A generated wrapper needs its own evidence. For `f<string[]>(xs)` a consumed Vec of Text can be converted element by element. A borrowed Vec of String cannot point into a Vec of Text. Use a call-local conversion only under a checked read contract that neither retains nor returns any part of it.
- **Threads.** Require both the source crossing proof and the native Send or Sync obligation. No blanket unsafe implementation for a source category. Transfer an owned message instead only if the provider contract admits that representation.

**Panic.** A provider panic outside its contract crossing into generated code ends the process. With unwinding use a native guard that aborts on unwind around each foreign entry, callback boundary, poll and native destruction, including worker execution. Cover message extraction when converting native errors. In abort mode the process already stops. A panic caught entirely inside the provider stays there. A worker panic crossing the boundary must not be mistaken for a successful join, a language error or an absent reply. Keep ordinary Err as the declared error. `read(path)` with a native Err uses `Err(from_native(e,site))` and the selected failure route.

**Function values as inputs.** `callback` writes a closure of Rust around the typed callable:

    each(rows, (n) => { sum += n; });       // F: FnMut(i32) -> Result<(), Failure>, each propagates Err

    native(|| each(&*rows, |n| f.call(n)));

- The inputs of the closure get the conversions of results, and its result that of an input. Resolve Fn, FnMut and FnOnce at the conversion leaf, including a function returned by a callback or held in a transferred container. A returned native Function must bind its environment, invocation and release contracts. Use its code table. A bare Rust closure needs equivalent evidence.
- An adapter borrowing the caller’s handle may run only during the invocation. For later calls require an owned input, permitted retention, a Rust `'static` parameter and independent backing for the actual environment, including erased loans. Keep the explicit `'static` bound of each Rust callback input in its link, including `impl Fn`, named parameters and where clauses. Check it at the selected input even if the type texts match. Rustdoc need not check function bodies. A during-only, unretained input needs no such bound. Check the thread and any Send or Sync requirement. Report RUST_LINK at a use missing that evidence.
- Compare callback inputs by position, ignoring synthetic Rustdoc parameter names.
  When Rust supplies `String` or `Option<String>` to a read parameter,
  convert to an owned temporary and lend it only for the invocation.
  An optional loan points into the converted option, never into the body
  of its map closure. Owned parameters take the converted value instead.
  The callback carries a Tsonic failure through `Result<T, tsonic_runtime::Failure>`.
  For an incompatible native error see part 6A §8.
- Pass a callback failure unchanged where required. Use the exact call rule for the allowed lifetime and overlap.
- For a callback with a selected caller executor input, use the executor declared by the native call. A callback retained beyond that call captures its own clone and lends it on each invocation. During-only callbacks borrow directly. Receiver and fresh job inputs keep their own executor conventions.
- Move an owned callback into `Held` once. The native closure may call it repeatedly as allowed. Its last owner ends it on drop and reports a failed end to the loop. For `accepts: native` the native caller receives the failure.
- A panic in the crate while a function of the program is running ends at the `native` around the outer call. A function of the program itself never panics.

## 8. Native files

The shared resolver passes the exact path of each explicit Rust source
import to the reader. A declaration in a source module by itself gives
no Rust path. Inspect the application module or installed crate with
its selected Cargo features. Resolve paths, types and operations through
the same published identities as crate imports. Retain native modules
needed by the resulting links. Validate every selected closed layout
against its fields, including a type reached only in a signature. Reject
duplicate target field names with RUST_LINK. See part 7 §14 for the
boundary between native destruction and checked release.

A native signature can depend on a private import of a public standard
type. Resolve that type through its selected declaration id. For each
used dependency publish a local reference under the spelling used in
the signature. This requires neither a new module request nor a public
re-export. Use the same id when propagating an omitted type. Reject an
ambiguous local spelling instead of binding an unrelated declaration.
For example, the Command input of prepare denotes the selected
std::process::Command regardless of import order.

- **Comparison.** Resolve native fields by the names on the checked layout, including renamed fields. Skip private containment fields using the shared field’s `restricted` flag. Every public field requires exactly one readable native mapping. Retain the native field type with its mapping. At each reached application substitute the closed class arguments, then compare the mapped field types at the declaration before output. Use the declaration supplied by the Rust reader for the receiver, inputs, ownership modes, lifetimes, bounds, result and failure channel. At each selected call, close the link with the actual arguments and check callback and close evidence.

  | Declaration | Function |
  | --- | --- |
  | read input `x: T` (scalar values can use `x: T` directly), `mut<T>`, `owned<T>` | `x: &T`, `x: &mut T`, `x: T`, with the forms of section 5 |
  | `x: string` | `x: &Text`, `x: &str` |
  | `x: owned<string>` | `x: Text` by value, including the corresponding nullable form |
  | result `borrow<T, x>` | `&'a T` with the lifetime of `x` |
  | can fail | `Result<T, E>` with any `E`, best `Failure`. A function without `Result` is allowed too. |
  | `Task<T>` | async fn or future. Drop closes it unless the binding supplies more work. Result around a future covers entry failure. |
  | `Sequence<T>`, `AsyncSequence<T>` | next or async next. Close under section 7, including unstarted and pending requests |
  | `f: (n: int32) => void` | `impl FnMut(i32) -> Result<(), Failure>` |
  | type parameter `T` | a type parameter with bounds from section 7 |

- **Native identity.** Use the selected Rust item and member paths.
  The overload and receiver belong to that selected declaration.
  A native owner can have a Drop, which runs where the plan releases
  the value. Preserve the reader's identity and equality contract.
- Put `attr(native({...}))` immediately above the declaration in `render.ts` as specified by the external contract. Read the checked operation through `external(id)`. The author states the Tsonic caller's obligation in `requires`. A safe Rust function may still require an acknowledged lane range or pointer displacement in Tsonic. An unsafe Rust function requires a safety condition.
- **Rust call safety.** Read `is_unsafe` from the selected Rust declaration. An absent or malformed answer is a library build error. Carry the answer through the link to the native invocation. A safe declaration introduces no unsafe expression for the call. A safe function that takes a raw address states the condition for that address and nothing else: the author still writes the condition, and the call stays safe. Never infer Rust call safety from the source obligation.
- **Row 24, native invocation.** For a Rust unsafe function require an explicit safety premise on the linked declaration. Shared rejects a function value requiring acknowledgement. At each direct call `emit/expressions/calls` checks the corresponding acknowledged operation origin when the declaration requires one. No other operation acquires the right. A missing origin invalidates the checked input. Keep the call to the generated adapter ordinary. No second safety table in layout.
- `emit/adapters/foreign` supplies the checked condition, or the declaration identity for a receiver or argument condition, on the native call expression. `printer/module` places that adapter in a private module beside the safe code with a private import in the crate root. No independent public entry. `printer/code` evaluates converted arguments once from left to right inside the native unwind guard. For an unsafe invocation, match the tuple of prepared arguments to extend the lifetime of borrowed temporaries through the call. `printer/foreign` writes the premise and encloses only the invocation of the selected function with the prepared operands. No other argument, conversion, result handling, cleanup or wait shares this permission. A false caller premise can invalidate the native operation. Keep the check against using a field or value as an unsafe function.
- **Types of the program.** A native file cannot name a class, a record or a union of the program, because it has no type in the output that is stable. Such a declaration is RUST_LINK. A type argument can be passed through.
- **Panics.** A native file is a part of what `native` surrounds. A failure that a program can handle is an `Err`.
- **`unsafe`** in a native file is the duty of its author.
- A native file must have no static initializer that runs before main. The reader cannot establish this from a signature.

**Files for a target.** `name.rust.ts` is the form of the module `name` for this target. The shared command chooses it.

## 9. Left out

| | Reason |
| --- | --- |
| callable macros | No signature. A native file can use them. |
| provider requiring its own executor, such as tokio | Require a compatible adapter or refuse with RUST_LINK at the reached use. Never rely on a provider panic. |
| traversal of an opaque crate type | Use a declared producer or Indexed operations. An unsupported native request gets RUST_LINK at its use. |
| nested Option without an unambiguous closed encoding | Refuse at the binding that requires it. Never collapse two distinguishable values. |

## 10. Library classes

Read the exact selected package and nominal type. An opaque library value or position crosses only through its checked representation, the same way as another declared class or variant. A host type with a similar spelling confers no language identity.

## 11. Functions of the interface

Explicit links accept synchronous paths such as
`native::tick`. Set `direct` for each input and the result, including
unit. Use `none` for a plain Rust return or `failure` for a Rust result
whose error is the runtime Failure. A plain return can implement a
fallible declaration. The reverse gives RUST_LINK. Use section 7 for Supply.
An external input reports `value`, `&` or `&mut` and the Rust type name.
An empty type name denotes an unavailable conversion.

Use the published Program and its selection for the checked interface.

| Function | Rust |
| --- | --- |
| `createOptions()` | native provider configuration |
| `linkFunction(options,id,path)` | uniform provider with the same conversions for all applications |
| `linkApplication(options,program,site,path)` | bind one closed application by its position in externals(program). Use this form throughout a table with application-specific conversions. Supply sees each provider id once. |
| Native argument bound in that recipe | require the trait at the indicated type argument path of each selected application |
| `linkValue(options, conversion)` | one for each input and one for the result, by a name of the table in section 5 |
| `linkCallback(options, input, bound)` | the selected native function trait at that position, with its checked callback effects |
| `linkNeeds(options, error, completion, close, safety)` | Bind entry and completion conversions and call safety. A close path names the immediate adapter returning Result<(), Failure> with provider errors converted. Null selects ordinary destruction for native futures and iterators. For an iterator conversion bind the close function to the iterator itself. It takes a mutable reference and returns its result before guarded destruction. Bind no close adapter to an unrelated conversion. A runtime producer already has its own close. |
| `linkField(options, id, source, native, storage)` | a public external value field with source and Rust names and its direct, mutable pointer or const pointer storage form |
| `linkCloneOn(options, id, position)` | Each listed type argument must provide Clone for a conditional Clone implementation. Check the closed application. A specialized impl proves nothing about other applications. |
| `linkClass(options, id, path)`, `linkTrait(options, id, trait)`, `linkBound(options, id, position, trait)`, `linkParameter(…)` | the same |
| `emitRust(program, options)` | a project with the generated files and a manifest, or a diagnostic with a code of the [HLD](../HLD.md#5-limits-and-refusals) |

Register one provider per id with Supply. For a template, the Rust reader closes its signature, conversions and bounds once per selected application in declared argument order. Keep the result under that provider and application. For example, take<int32> uses direct and take<string> converts String. A uniform binding supplied by the API applies to every use. Check each use before emission. Compare a native file’s concrete signature to the same instantiation. A missing application cannot borrow another application’s conversions.

For `defer(move(f))` bound to `once_with(f)`, transfer an independent callback under section 7. The next request may call it once. Dropping the iterator before next still ends it. A captured local loan cannot satisfy this binding.

The Rust reader describes provider signatures before checking. Keep its internal rustdoc records out of emission.

## 12. Tests

| Proof | Group |
| --- | --- |
| the description of a small crate with every row of sections 5 and 6, and calls of them | libraries |
| the shared compiler accepts every declaration that the reader makes for `std` | libraries |
| the checked program origin extents and roots, `slot(&mut x)` writes through, retained callbacks, failed ends, Drop and explicit close, one link for two applications | libraries |
| two versions of one crate in one program; a crate under another name; a crate with features | command |
| a number of the format that is not known; a package with edition 2021; no `Cargo.lock` | command |
| a retained callback without and with `'static`, including a named bound, and a borrowed callback used only during the call | command |
| safe item and unsafe imports with and without a Safety section have `thread=any`, refusal without the premise, acknowledged call in a sendable release, and independent thread restriction on an explicit declaration | test/reader/libraries.test.mjs, test/command/manifest.test.mjs |
| a crate changing a lent slice and an ordinary mutable value in the same client | command |
| a Task link omitting delivery or close failure permission in turn, with native Drop and plain completion as controls | selection |
| a native file with a wrong input, result or error, and one that is missing | command |
| native files: a failure, a result that comes later, a class with a constructor and methods, two functions with one name | command |
| a package supplies a crate call to the application, a renamed edge, a mismatched version and a private transitive native dependency | command |
| npm source-only dependency without Cargo files, nested npm instances, workspace path links, native dependency with a Cargo alias | command |
| missing or wrong native dependency path gives RUST_LINK with the selected npm folder and quoted cargo add command, even with spaces | command |
| a library with an optional feature that is off: a program that does not reach its file builds, one that does gets the sentence of section 8 | command |
| a panic of a crate: [part 5](05-tasks-and-threads.md#12-tests) | programs |
| a function that a crate keeps and drops, whose release fails | programs: `foreign` |
| stale native metadata after adding or editing a member configuration, changing a file, dependency or target, and a build script that records invocation. A cache miss reads the crate in either command. A hit executes no build script. Without imports or native files no tool runs | command |

### Reader boundary for the command

Both command builds use the same Tsonic reader. The host runs a process
with the supplied arguments and environment and returns its output unchanged.
It supplies file and directory contents, file identities, change times and
exclusive temporary directories. The reader releases each directory on
success and failure. A pre-existing directory never belongs to the reader.

Use the JSON library for Cargo metadata, each JSON message and rustdoc.
Build the reader's ordered table directly from the validated document.
Preserve member order, decoded strings and number spellings. Reject
duplicate decoded member names and nesting deeper than 1000. Validate
the entire document before skipping unused fields of rustdoc items.
Retain safety documentation and span filenames. The first supported
rustdoc format is 60.

The reader resolves packages by canonical manifest and normal direct
edges by alias. Cargo's normal tree for the selected application and
target supplies features. Host procedural macros and target libraries
use their own products. Apply feature options only to workspace members.
The reader constructs the inspection question from this selection, the
compiler report, settings, environment and reached dependencies. It also
accounts for source files, archives, dependency files and build scripts.
The command records these inputs and checks the content identity before
keeping a document.

A cache entry is reusable only for an accounted graph. In particular build scripts, procedural macros, external source links, includes and environment-dependent declarations preclude reuse without an input trace. Keep Cargo outputs separate for each graph. For standard crates use matching installed rustdoc JSON when available. Missing documentation requires the matching toolchain sources. Never install components from the command.

The reader publishes declarations and link recipes in one traversal. The command owns conversion to Answer and application of reached recipes to RustOptions. The reader does not import command or emitter types.

### Resolution and native comparisons

For a native file, project each supported function, struct and inherent
method twice when both descriptions are available. Retain one Rust link.
Give its typed declaration and its binding shape distinct ids that
resolve to this link. Shared selects the id at the import. Never infer
authored facts from use.

Read the binding shape from the native syntax before translating
parameter and result types. A missing direct type, an unsupported
bound or an omitted dependency cannot erase the shape. A direct
import still receives the cause of the omission. Keep the same
link and check its conversions at application. Never consume a
partial conversion list as a complete call.

Use a single storage fact for each hidden generic argument, pending
for a future and stored for an owning container. A visible field
already records the argument it holds. A constant parameter has no
stored value. Do not invent a second field for a hidden argument.
This applies to the standard wrappers as well. Only a declared
handle can lend hidden storage from a copied receiver. With only
Rust Copy evidence, omit the direct method that would lend it and
retain its binding shape for the authored contract.

Distinguish a loan of receiver storage from a returned value carrying
an open part of that receiver. For example, returning Self by value
from &self preserves the origins of its type arguments, even for a
Copy declaration. Read Self with the same type parameters as the
declaring owner. Neither constant parameters nor erased defaults carry
loans. A method's independent type parameter does not come from this.
Report the input origins and their escape facts together. A constructor
still derives its sources from the initialized fields.

Translate the receiver of a primitive method to the first argument
of a static call. Use that same name for every origin in its result.
For a scalar alias, follow the selected target's rustdoc definition
through its defining standard crate. A private spelling of the same
name supplies no evidence.

A bare `impl Sized` argument of an authored binding accepts the
caller's already sized representation directly. It does not determine
a type for an ordinary import. A `Copy` bound requires both the source
capability and the selected Rust implementation. For a callback,
require the independent `Send` and lifetime evidence of its call form.

Use the original signature for the shape. Count the formal inputs without
the receiver. Publish a struct as a class of arity zero before its members.
Use the same constructor decision as for its direct declaration. Preserve
the distinction between a method and a static function. Trait methods,
field projections, variadic promotions and alternate pointer conversions
do not introduce another binding. Leave an unsupported or ambiguous
signature unavailable. The writer must still check its conversion, safety
and instantiated bounds before emitting the call.

Keep native member names, including `File.from`, `value.delete` and `item.type`.
Escape only reserved bindings, types and parameters with a trailing underscore.
Contextual words stay unchanged, as do native paths. Project the constructor
from new with constructor syntax. Omit both sides of a collision. A trait method needs
the qualified path of its implementation. A trait name used in a path
must itself be public. A private type behind a public alias can use the
alias. Keep the id of the aliased item when looking up the type.

Publish a supported Rust trait as an interface head followed by one
member per requirement in declaration order. Keep the Rust identity
of each method and its dependencies. The requirement describes a
signature. Only the concrete operation carries the native call facts.
Omit the whole trait if one requirement lacks a form. A partial
interface would erase an obligation.

An input with a scalar type and default access has no retention fact.
State retention on owned inputs. An owned generic input can transfer a
loan inside its value to the result. State the escape to the result
when the shared origin rule carries that input. A result loan that
points inside a converted temporary has no form.

For a reached native operation read the checked signature, receiver,
origins and three failure phases from its external row. Get ABI spellings
and native bounds from the provider. Preserve `/// tsonic:loop` for part 5.
Compare the forms after substituting closed type arguments
and renaming origin parameters by position. Names of fields are
significant. Use the declared effects of a native operation after
checking the Rust signature. Locate binding failures as in section 8. Library features apply to files, before the name lookup.

Read package fields and target paths with `cargo metadata --no-deps --offline`.
Cargo applies workspace inheritance and resolves paths. Register the
workspace manifest. Require the unconditional, nonoptional runtime
dependency under its original name at the installed path with the
required version. Validate non-ASCII path segments with Unicode 17
XID_Start and XID_Continue, excluding join controls. Show the expected
declaration and the Rust signature together for mismatches.

Keep Cargo's selected features separate from workspace-wide metadata.
Ask `cargo tree` once per graph for the application package and target,
locked and offline, with normal edges, depth and explicit package and
feature fields. Resolve those rows against Cargo's package identities.
Do not include development, build-script or procedural macro implementation
dependencies in the application's target feature set. A macro is itself
a direct dependency when selected. Both crate and native inspection use
the resulting normal features. Retain the manifest and lock inputs of
the graph. Do not derive activated features from manifest syntax.

For an application probe, record the edition and direct normal dependency
names and package ids in the question. Run Cargo from the original project,
locked and offline. Select library targets by package id. Check ordinary
libraries for target metadata and build procedural macros for a loadable
host library. Group selections by product kind and workspace membership.
Only workspace members accept explicit feature switches. For those members
disable default features and supply the application's selected features
qualified by package name. With no dependencies skip this step.
Do not copy the manifest or patches. Do not compile the
application. The application's binary may not exist yet.

Read Cargo's JSON messages. For each direct dependency require a library
artifact with the selected package id and feature set. Use its target
metadata file, or the host dynamic library for a procedural macro.
Otherwise report "Cargo did not build the locked dependency NAME".
Supply each source name and product as `--extern` and the distinct product
folders as dependency search paths to Rustdoc on the temporary library
root. Use the project edition, target and environment Rustdoc flags.
Cargo normally supplies compile-time package variables. For the direct
invocation derive the manifest directory and path, package name, version
and components, authors, description, homepage, repository, license,
license file, readme and Rust version from the same metadata. Set the
probe crate name and supply the application's active feature cfgs.
For example, `env!("CARGO_PKG_VERSION")` sees the application version
even when the invoking shell has another version. The manifest is an
input to the probe. Keep unstable Rustdoc options local to inspection.
As for a direct invocation on the standard library, Cargo-specific
Rustdoc flags from configuration files do not reach this invocation.
Track dependency files and build script inputs from the Cargo messages.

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
owner as a private loan, for a data enum in the class of every case.
Return an owner carrying a loan only where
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
through. In `reader/homes.ts` map each definition path to its actual
public home by rustdoc identity. In `reader/describe.ts` resolve
a forwarded item through this index before queuing it. Bind that
item and its members through the original public reexport. A request
for a private module itself gains no access. Reject missing or
ambiguous definitions without guessing a shorter path.

Copy nested immutable references only under an independent scalar or
text value contract. Preserve each conversion in the link. A private lifetime parameter on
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
checks the representation, coalesces an identical generated derive and refuses a conflicting implementation.
There is no derive marker taking a string. Never run a macro to discover
its contract. An attribute macro with unknown grammar, a helper without a
typed shape and a function-like macro require a native file.

Group methods at discovery by generic arity and translated inputs.
Choose an inherent method before a trait method with the same inputs.
Record each distinct form under its own id with its qualified
trait path on the link. Equal-ranked ties remain findings. A relaxed
Sized bound admits ordinary sized instantiations. Keep native obligations
on the link. Use section 5's conversion rule inside owned containers.
A mutable borrow of a named owner with anonymous lifetime arguments
can use its existing storage for a synchronous call. A named lifetime
connecting that payload to another argument still needs origin evidence.

When the result stores several loans, join their distinct input names
with the shared origin union and mark each source as escaping to the
result. An owner lifetime on a borrowed receiver can be shortened to
that receiver. An unresolved lifetime remains a finding. A record cannot
store a direct reference. In particular an optional
tuple of references needs a different interface. For an optional
exclusive loan read, change and insert again or use an explicit borrowed result.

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

For a Rust `'static` argument check the concrete Rust representation, including erased addresses and the actual lifetime obligations they hide. A function or an interface value is `'static` unless its environment or an implementation has a lifetime: `Box<dyn FnMut()>` in a type argument means `+ 'static`. A part of the language type that is a loan is refused also when Rust would copy it. Require provider evidence for opaque storage. Check Send and Sync separately.

## Native ownership and initialization

Keep a native handle in its typed owner after a successful acquisition. Check the status, extent, initialization and lifetime required by the binding before exposing a Rust value. A callback has its checked ownership interval from section 7. Isolate each foreign operation, erased call, pin projection and transfer of uninitialized storage with its local safety reason. Use safe operations on typed values between those boundaries. Do not introduce a copy, extra allocation, second observable check or different release order to hide a native obligation.

See [machine actions and their native boundary](10-machine.md).

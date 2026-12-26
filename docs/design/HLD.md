# High-level design

## 1. Task

Tsonic 0.3.0 includes JavaScript, Mojo, C# and Rust. The [coverage table](coverage.md) records the scope of the Rust target.

The backend turns a checked `Program` of the shared compiler into modules of Rust, which `cargo build` makes into a native program. `Program` is closed: no open type, no choice of an overload, no decision about ownership is left. The backend decides how a value is represented in Rust and how each operation is written. It never decides whether a program is right, when something is released, or whether something is copied, moved or lent.

The shared compiler evaluates static arguments and fixed extents, including calculations that depend on generic arguments. A required constant accepts any computable expression under the shared rules, with no extra `comptime` annotation. A size can come from any integer type if it fits. A call in ordinary execution stays there. The target sees closed values. It never evaluates a size expression or fits its integer type. A literal in a conditional has the destination or peer type selected by the frontend.

**Rust as the lower level.** The output uses Rust with raw pointers, `Result` and written releases. The checks of ownership are done by the shared compiler. The Rust compiler gives types, layout, calls, async functions, code generation and the libraries. It checks again what it can follow: types, moves of variables and variables without a value.

**First condition: native first.** The backend uses the types, the memory, the scheduling, the threads, the errors and the calls of the platform. Nothing stands above native correctness and performance. It does not imitate JavaScript, Node or another target. The libraries behind `js:` and `node:` are packages of their own, `globals-rust` and `node-rust` ([plan](../libraries.md)), and nothing of them is in the compiler, in the runtime or in the values of a program. Where the platforms differ and the specification does not fix the result, the result of this platform is right, and a program must not rely on it. A form of our own exists only where the platform cannot give what the specification fixes, or for a technical reason that section 3 names.

**Second condition: the tools of the platform build.** It is that of the [specification](https://github.com/tsoniclang/tsonic/blob/main/spec/current/HLD.md#second-condition-the-tools-of-the-platform-build). For this backend the tools are `cargo` and `rustc`.

For Rust, native first means:

| | Native |
| --- | --- |
| types | `i32`, `f64`, `bool`, `Vec`, `[T; N]`, `&[T]`, `Option`, structs and enums in place |
| memory | values in place; Rust frees what a variable holds at the end of its block; no collector |
| scheduling | `async fn` of Rust on a loop for each thread that waits for external events |
| threads | those of the operating system and of `std`; atomic operations of `std` |
| errors | `Result` |
| calls | functions of Rust with references as inputs |

**Capabilities and numbers.** Plain storage is independent of copying.
Use the verified copy or move even for a type whose Rust bits can be
copied. Preserve every numeric type including `float16` and `bfloat16`.
Arithmetic uses native operations at the selected width. The shared
specification fixes conversions and number text. Portable rounding APIs
belong to their libraries.

**Native callbacks.** Use the actual `Fn`, `FnMut` or `FnOnce` bound for a callback the shared contract permits. Only the argument at a native call is wrapped in a closure of Rust. The function representation and the release plan are independent of native use. [Part 4](lld/04-functions.md#6-function-values) defines the values and [part 6](lld/06-libraries.md#8-native-files) the link.

**Build boundary.** The user sets up Cargo and owns Cargo.toml. Tsonic build writes target files, prints the next command and stops. The user invokes Cargo to fetch, compile, run or publish. Tsonic forwards no options and may invoke platform tools only to inspect imported types.

**Installation.** [Part 7](lld/07-command.md#distribution) describes the shared `tsonic` launcher and the `@tsonic/rust` backend on npm. The launcher runs the native command for `targets: ["rust"]`. Node 26.13.1 on Linux x64 builds the initial compiler. The finished native binary and its output run without Node. npm installs all Tsonic libraries. Cargo builds the output and resolves the Rust runtime and native dependencies. A Tsonic package with native Rust code also supplies a crate referenced by path from the project manifest.

**Version.** Rust 1.98.1, edition 2024. Rust promises that a later stable compiler accepts the same source, so the output is built with this version or a later one. The tests run with the pinned version. The reader of crates depends on the number of a format that changes ([part 6](lld/06-libraries.md#3-reading)), so it accepts only the versions that it knows. The output uses no unstable feature. It is a part of the crate of the user and so has the edition of their manifest. Another edition than 2024 is refused with RUST_VERSION before anything is written: the editions differ in when a temporary value ends, and the output has one form. Only signature inspection needs an unstable option. On a cache miss Rustdoc can run build scripts and procedural macros even during `check`. The backend starts no tool in a program without Rust imports or native files.

The language is described in the [specification](https://github.com/tsoniclang/tsonic/blob/main/spec/current/README.md) of the shared compiler. "Part 14 of the specification" is its low-level design with this number, and "part 4" alone is a part of this design. Ids such as R9 are rows of the [measurements](measurements.md).

## 2. From Program to the native program

The Rust backend borrows [rows and layouts](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/00-core-and-program.md#7-program)
from `Program`. A [`Kind`](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/01-source-to-signatures.md#6-types)
identifies a position in the shared type vocabulary. Use its queries for
numeric domains and library families.

Native callers use the [selected functions and public types](lld/01-output.md#6-names)
through the library root and its `types` module. The [library reader](lld/06-libraries.md)
reuses cached rustdoc results for unchanged Cargo inputs.

    Program -> exports and reach -> links -> layout -> names -> emit -> tree -> printer -> modules of Rust -> cargo build -> program

| Step | Folder | Gives | Part |
| --- | --- | --- | --- |
| what is emitted, into which file, under which name, with which link | `src/selection` | links, modules, names | [1](lld/01-output.md) |
| how each type and each loan is represented | `src/layout` | types of Rust | [2](lld/02-values.md), [3](lld/03-loans-and-releases.md) |
| operations to statements, in a form that keeps the rules for loans | `src/emit` | a tree for each module | [3](lld/03-loans-and-releases.md), [4](lld/04-functions.md), [5](lld/05-tasks-and-threads.md) |
| Rust as data | `src/tree` | | [1](lld/01-output.md#4-tree) |
| text | `src/printer` | the text of each module | [1](lld/01-output.md#5-printer) |
| the order of the steps, root file, manifest | `src/project` | the files | [1](lld/01-output.md#9-files-of-a-build) |
| the crate `tsonic_runtime` | `runtime` | | [1](lld/01-output.md#7-runtime) |
| reading crates | `libraries` | descriptions and links | [6](lld/06-libraries.md) |
| the command line | `command` | | [7](lld/07-command.md) |

The [tests](lld/08-tests.md) are part 8. [Part 9](lld/09-kernels.md) covers refusal of a GPU import.

    export function half(a: mut<int32>): int32 {        pub fn half(a: &mut i32) -> i32 {
        a = a / 2;                                           *a = *a / 2;
        return a;                                            return *a;
    }                                                   }

`/` needs no check here, because `Program` says that it cannot fail, and `/` of Rust rounds toward zero as the language does. If the divisor could be −1, the output would be `a.wrapping_div(b)`.

**What the Rust compiler checks again.** A variable that is used after a move, released twice or read without a value is an error of `cargo build` (E0382, E0381). It cannot see a forgotten release, nor an owner behind a raw pointer or in a `Space`. There the facts of the shared compiler and the tests of the order of releases are the proof. Loans are different: Rust checks nothing about raw pointers. The shared compiler has proved them. Each rule that keeps the output to the proof has one owner in the code, listed in [part 3](lld/03-loans-and-releases.md#5-rules-for-loans). The tests run the output in Miri, an interpreter for Rust that reports undefined behaviour and memory that is left.

**Generated calls.** Generated modules are private. The shared compiler proves ownership, access, aliasing and release order. Rust checks typed places, moves, references, slice bounds and calls wherever the representation exposes them. Write a safe operation whenever it has the required behaviour and cost. Isolate each remaining unsafe operation with its reason. A private routine is unsafe to call exactly when the caller owes a safety condition that its Rust types do not express. Native companions must respect the same conditions. Selected Rust entries keep their safe signatures. Erased calls require the matching live environment. Exported C symbols retain their ABI contracts.

**Size of cleanup code.** Each exit runs its releases in the order of the checked plan. Within a run each step appears once. The cost for an exit must grow at most linearly with the number of owners.

**The same structure as the other targets.** The folders, their order and the names of the files are those of [tsonic-mojo](https://github.com/tsoniclang/tsonic-mojo/tree/main/docs/design), and through it those of [tsonic-js](https://github.com/tsoniclang/tsonic-js/tree/main/docs/design). They differ where Rust has a form of its own:

| In Mojo | In Rust |
| --- | --- |
| frames of our own: a struct, a step function, ways back to a point, numbers for frames | `async fn` and async blocks. These files do not exist. |
| the loop as a hidden input of functions | a variable of the thread, so no function has a hidden input |
| numbers and branches for function values and interface values, because Mojo refuses an address in a circle | addresses in tables, and `dyn` |
| truth values for a jump over several loops | labels |
| wildcard origins, and parameters of structs for them | raw pointers, which have no lifetime |

When a file changes its owner, one representative operation is followed through all targets, for example a write that replaces a resource: its release list comes from the checked operation, layout says how the resource is stored, emit orders release and store, the printer only prints.

## 3. Native forms

| Subject | Form | Reason | Part |
| --- | --- | --- | --- |
| instances | one struct or function for each closed instance | Rust makes one copy for each instance as well | [2](lld/02-values.md#2-the-form-of-each-type) |
| classes, records, arrays, unions, function and interface values | in place. A block is used only for lists, texts, maps, `Shared`, classes that contain themselves, tasks that go on while their caller does something else, and environments that outlive their function. | the same as by hand | [2](lld/02-values.md) |
| unions | `enum` | native. Rust stores the tag in unused bits where it can. | [2](lld/02-values.md#4-absence-and-unions) |
| absence | `Option` | native | [2](lld/02-values.md#4-absence-and-unions) |
| releases that a program can see | a written call for each step of the plan of `Program` | `Drop` of Rust has another order for fields, elements and captures, and cannot fail (R4). Written releases cost the same (R5). | [3](lld/03-loans-and-releases.md#7-releases) |
| all other values | released by Rust | nobody can see when | [3](lld/03-loans-and-releases.md#7-releases) |
| the release of a type that can contain itself | a loop with a list of pending work, never nested calls | A chain of any length can be released. Nested `Drop` ends the native stack at 1,000,000 nodes. 20 ns for each node, against 30 ns with `Drop` (R5). | [3](lld/03-loans-and-releases.md#9-deep-structures) |
| a loan as an input | a reference: `x: &T`, `x: &mut T` | native, and the optimizer uses it | [3](lld/03-loans-and-releases.md#3-which-form-a-loan-gets) |
| a loan for reading of a number | the value | nobody can change the place meanwhile, and a number has no address that a program can see | [3](lld/03-loans-and-releases.md#3-which-form-a-loan-gets) |
| any other loan in a variable, a field, a capture, a result | `*const T`, `*mut T` | The borrow checker refuses 7 of 13 programs that are proved (R1). A reference that is kept would promise what the language does not. Raw pointers cost the same (R3). | [3](lld/03-loans-and-releases.md#2-the-forms-of-a-loan) |
| errors | `Result<T, Failure>` with the failure in a block | 17 ns when it fails, against 1,728 ns for a panic (R6) | [4](lld/04-functions.md#11-errors) |
| a panic of a library | the program ends, with every profile: a guard around each call into a crate | Part 14 of the specification says so. The guard costs nothing (R22). | [6](lld/06-libraries.md#7-links-and-calls) |
| async functions | `async fn` of Rust | native. A call that is awaited at once needs no block. 22 ns for a wait through 12 levels (R8). | [5](lld/05-tasks-and-threads.md) |
| generators | a scalar cursor for eligible infallible loops, otherwise a suspended future | The cursor retains only loop state. The general form preserves suspension, failure and close paths. | [5](lld/05-tasks-and-threads.md#7-sequences) |
| constants of numbers and texts, also in classes, arrays and unions | `const` and `static` | native | [2](lld/02-values.md#11-constants) |
| constants with lists | `LazyLock` | native | [2](lld/02-values.md#11-constants) |
| interface values | `dyn Trait` | native | [4](lld/04-functions.md#7-interface-values) |
| the runtime | a crate, `tsonic_runtime` | native. The backend ships it in npm. Cargo builds it once and gives one version to the program and to every library. | [1](lld/01-output.md#7-runtime) |

**Forms of our own**

| Own form | Native type not used | Reason |
| --- | --- | --- |
| `Failure` | `Box<dyn Error>` | It has the place in the source, which an uncaught error has to print, and the mark of a task that is closed (R7). |
| `Text` | `String`, `Arc<str>` | A text of the language is copied often and never changes. A copy of `String` makes a block: 9 to 14 ns against 3.6. A literal needs no block: 0.7 ns against 9.0 (R12). `Arc<str>` makes a block for a literal and cannot be extended in place. |
| `Function` | `Box<dyn FnMut>` | A capture that is changed needs `&mut self`, but a copy of the two pointers has to be possible for a loan. `Box` drops captures in another order and cannot fail. The speed is the same (R13). |
| `Block` | `Box` | A loan into an object has to stay right when its owner moves. For `Box` this is undefined (R2). |
| `Map`, `Set` | `HashMap`, `BTreeMap` | Part 18, section 3, of the specification: the order in which keys were added (R14). |
| `Shared`, `Weak` | `Rc`, `Arc` | They cannot release a value whose release can fail. One type has both kinds of count: 1.1 and 4.0 ns (R15). |
| `Mutex` | `std::sync::Mutex` | A second lock by its owner is an error of the language. The lock inside is that of `std` (R15). |
| the loop of a thread, tasks | `tokio` | A closed task has to run its finalizers, and an error of them has to arrive at the one who closes. `tokio` drops a task. A wait through 12 levels takes 22 ns with ours and 101 ns with `tokio` (R8). |
| floats as text | `{}` | Part 18, section 1, fixes the notation. Rust writes `0.0000001` for `1e-7` (R11). |
| engine for patterns | the crate `regex` | It has no backreferences and no looking ahead or behind. |

**When a form of our own can go.** At each new version of Rust look at: `gen` blocks, raw pointers as receivers of `dyn` methods, a pattern that gives a raw pointer, and an asynchronous `Drop`. A switch needs the same results in the tests and the row of the measurement again.

## 4. What the platform does not give

These differences are not reported by Rust. Each has one owner here and tests of its own.

| Difference | What we do | Owner |
| --- | --- | --- |
| **A reference is a promise** that nothing else reaches the place. A wrong promise is undefined behaviour, also where the program looks right (R2). | References exist only as inputs for one call. The rules G1 to G8 have one owner each. | [part 3](lld/03-loans-and-releases.md#5-rules-for-loans) |
| **A variable ends with its block**, whether or not a raw pointer to it is still used. | A variable stands in a block that contains every use of each loan of it. | `emit/slots/variable` |
| **`Drop` runs again** if a place behind a pointer is assigned after its value was taken. | A place that is empty is filled with `write`, not with `=`. | `emit/operations/transfer` |
| **No address for what is inside of an `Option` or an enum** (R19). | one function of the runtime for `Option`, one generated function for each arm of an enum | `runtime/storage/place`, `emit/types/variant` |
| **`as` from a float to an integer saturates** (R11). | our check stands before it | `emit/values/number` |
| **`+` can end the program** if the profile of the user has overflow checks. | `wrapping_add` and the others | `emit/values/number` |
| **An index is checked with a panic.** | our check gives an error of the language; then an access without a check | `emit/values/place` |
| **An async function holds each input again** at every level (R9). | a large input goes down as an address, because the caller waits | `layout/size` |
| **A future that is dropped runs no finalizer** and gives no error (R7). | a task is closed by resuming it once with a mark | `runtime/async/task` |
| **Raw pointers cannot go to another thread.** | the shared compiler has proved `Sendable`; the value is wrapped at the native call | `emit/adapters/foreign` |

Native code must uphold the contract of its declaration.

## 5. Limits and refusals

A refusal has a code, a reason, a remedy and, where a source caused it, a site. Return the first target refusal, with a related site when useful, and write no output. The shared command owns SET01–03 and FILE01–04. A platform declaration without a Tsonic form retains LINK10 at its use. A missing or contradictory declaration rule keeps EXTERNAL01 or EXTERNAL02. These never become Rust link failures. The command resolves a site to a file, line and column. A version finding belongs to the settings of the package. An internal error is a defect of the compiler and never the answer to a correct program.

| Code | When | Owner |
| --- | --- | --- |
| RUST_LINK | an external operation has no link or two, a crate was not fetched or its signatures cannot be read, a native file does not have the declared function or belongs to a feature that is off, or a type lacks a trait that a parameter of a library needs | `libraries/native`, `selection/links` |
| RUST_EXPORT | the selection has no function or two functions have one name in one module | `selection/exports` |
| RUST_VERSION | a required Rust tool is missing or too old, a declared version is incompatible, a signature format is unknown, the package has another edition than 2024, or `tsonic_runtime` has another version than the command | `command/describe` |
| RUST_ATTRIBUTE | unsupported marker, layout requirement or C boundary | `layout/attributes`, `emit/routine` |
| RUST_INTERNAL | a compiler invariant failed. The API retains the operation site when present. The command stops with an internal failure before writing output. | `selection/diagnostic` |

**Limits of the platform**

| Limit | Behaviour |
| --- | --- |
| crates cannot need each other in a circle | The whole program is one crate, because modules can, and an instance of a function of one package can have a type of another one. Cargo builds it with several processors, one for each part of a module (R16). |
| the native stack ends at some depth | The program ends. Releases do not use it ([part 3](lld/03-loans-and-releases.md#9-deep-structures)), except for the close of a chain of tasks ([part 5](lld/05-tasks-and-threads.md#6-closing)). |
| the future of an async function contains those of the functions that it awaits | A function that contains itself starts a task at the call that closes the circle ([part 5](lld/05-tasks-and-threads.md#3-tasks)). |
| signatures of a crate can be read only with an unstable option (R18) | `RUSTC_BOOTSTRAP=1` for this one reading. A Rust whose format is not known is refused with RUST_VERSION if the program imports a crate. |
| macros have no signature | they are left out of descriptions |

The initial compiler hosts are Linux x64 with glibc and macOS on Apple silicon. Linux ARM64 is next. The prototype measurements cover Linux x64 only. Each host requires its own release checks.

## 6. State

The backend is in development. The shared compiler resolves `Promise<T>` to `Task<T>`. The same Rust representation and closing rules apply.
A [background call](lld/05-tasks-and-threads.md) transfers its task to the thread's loop.
A named task that needs closing must run its finalizers before the future is dropped. Exceeding a uint32 collection count terminates the process as exhausted storage. [Work](../work.md) lists the remaining implementation and verification steps, and [libraries](../libraries.md) the plan for `node:`, `js:`, typed JSON. [Decisions](../decisions.md) records the agreed rules. The [coverage table](coverage.md) maps shared contracts to their owners.

The [worker provider](https://github.com/tsoniclang/node-rust/blob/main/docs/HLD.md#workers)
transfers a port with its unread input, queued writes and attached descriptors.
On macOS it holds the descriptors until the receipt pipe reaches EOF.

## 7. Target access

The compiler owns binding, operation scope, legality, transfer and failure
for unchecked access, declaration attributes, CPU vectors and memory.
The target consumes those decisions. It must retain every unrelated check
and report a capability it cannot express. An optimization hint cannot
change program semantics. The Rust crate reader supplies the identity and
contract of imported attributes. The emitter never executes them during
inspection. Rust syntax embedded in Tsonic and calls of arbitrary macros
remain outside this interface.

The [Rust representations](lld/02-values.md#target-access) depend on the shared rows and library descriptor.
The first corpus run must include all four subjects.

The packages in `libs/{simd,memory,pointers}` own their Rust implementations.
Each declares the target in `tsonic.json` and the crate in `Cargo.toml`.
The crate root is `src/native.rs` in that package.
The backend binds ordinary declarations and conditions. It does not
recognize a package by name or duplicate its checked operations.

### Shared contracts

- [Attributes](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/target-access/27-attributes.md)
  carry typed marker identities and checked arguments. Preserve deprecation
  as a comment when Rust has no matching metadata site. Report unsupported
  alignment or an unavailable C symbol with `RUST_ATTRIBUTE`.
- [Access](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/target-access/28-access.md)
  uses `Bound.check(test)` for each subscript. The shared command supplies
  `--test` through `options.test`. Raw library addresses and unchecked vector ranges have separate conditions.
- [SIMD](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/target-access/29-simd.md)
  and [storage](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/target-access/30-memory.md)
  use native files under the package's ordinary contracts. A `requires`
  rule on a body or interface is enforced by the shared checker at the call.
  The target cannot discard the condition when linking a method.
- The launcher and libraries ship editor declarations generated during
  [packaging](lld/07-command.md#editor-declarations). The shared compiler
  owns resolution, widths, loans and acknowledgement checks.

### Implementation status

Rust supports class alignment up to 2^29 bytes. Structural record aliases
have no independent layout yet. C exports require a unique available symbol
and a synchronous infallible signature of C-compatible scalars. Shared assembly
rejects duplicate exports. Rust reserves `main` and checks C exports against the inspected Rustdoc inputs, including private definitions. The linker checks additional binary objects. The three packages above declare Rust target entries. See [implementation review](../work.md#implementation-review).

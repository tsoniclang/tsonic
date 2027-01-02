# High-level design

[The checked program](../../shared/design/HLD.md#5-core-program) defines program meaning. [The target interface](../../shared/design/hld/writers.md) defines the writer's queries. Parts 1–10 below are local.

## 1. Task

Rust output uses the shared program and selection. Parts 1–10 specify the proposed writer, boundary, build and tests.

Cargo builds the generated Rust modules. The writer uses the types of the published definition, the actuals of each closed call and [verified typed bodies](../../shared/design/hld/bodies.md) directly, including generated code, waiting functions and producers. The proof instructions remain private to shared. No source tree, checker pass or later grant of access is needed.

Rust checks ordinary moves, patterns, references and `Result`. [Part 1](hld/01-output.md#selection-rules) selects ordinary Rust forms. Emit `#![forbid(unsafe_code)]` for safe generated code and runtime roots. A user `unsafe(...)` can authorize only the exact operation in its checked contract. Keep any necessary native instruction in a separately approved boundary as specified in [part 8](hld/08-tests.md#safety-boundary). A foreign binding or platform feature we cannot support gets a diagnostic at its use.

The following native forms keep these checks in the generated crate.

| | Native |
| --- | --- |
| types | `i32`, `f64`, `bool`, `Vec`, `[T; N]`, `&[T]`, `Option`, structs and enums in place |
| memory | values in place; Rust frees what a variable holds at the end of its block; no collector |
| scheduling | eager first poll and pinned futures on a thread-local event loop |
| threads | those of the operating system and of `std`; atomic operations of `std` |
| errors | `Result` |
| calls | functions of Rust with references as inputs |

Use the supplied operations even when Rust would allow an extra bit copy. Native layout and the cost of a Rust destructor confer no rights.

**Native callbacks.** Lend a callback during a call. Transfer an independent owned callback for later use under its checked timing, thread and failure contract. See [values](hld/04-functions.md#6-function-values) and [links](hld/06-libraries.md#7-links-and-calls).

**Build boundary.** The user sets up Cargo and owns Cargo.toml. Tsonic build writes target files, prints the next command and stops. The user invokes Cargo to fetch, compile, run or publish. Tsonic forwards no options. Cargo inspects the manifest and the resolved graph. Rustdoc inspects imported types and reached native declarations.

**Installation.** [Part 7](hld/07-command.md#distribution) describes the shared `tsonic` launcher and the `@tsonic/rust` backend on npm. The launcher runs the native command for `targets: ["rust"]`. Node 26.13.1 on Linux x64 builds the initial compiler. The finished native binary and its output run without Node. npm installs all Tsonic libraries. Cargo builds the output and resolves the Rust runtime and native dependencies. A Tsonic package with native Rust code also supplies a crate referenced by path from the project manifest.

**Version.** Use the project pin Rust 1.98.1 and edition 2024 for acceptance. Keep the edition fixed because temporary scopes can change with editions. Check the actual tool version and signature format when inspection is needed. Generated source uses stable features. Cargo inspection can run dependencies, scripts and macros. The Rust target requires Cargo and rustc for both check and build. Even an empty application reaches the platform library. A failed Cargo invocation is an error.

## 2. From Program to the native program

Call `select(assembly, choices)` once and then borrow the published program. Consume the [common writer outline](../../shared/design/hld/writers.md#common-writer-outline) through [five reads](../../shared/design/hld/bodies.md#2-interface) in every routine. See the [Rust decisions](hld/body-answers.md), [example output](hld/body-readings.md) and [writer design](hld/writer.md).

Native callers use the [selected functions and public types](hld/01-output.md#6-names)
through the library root and its `types` module. The [library reader](hld/06-libraries.md)
reuses cached rustdoc results for unchanged Cargo inputs. Cargo alone resolves
the project and selects the products for native inspection. Both builds of
the command use the same Tsonic code for content identity and archive checks.

    Assembly → shared selection → native bindings and layouts → Rust tree → Cargo

The command, library API and manifest share that single native index.

| Step | Folder | Gives | Part |
| --- | --- | --- | --- |
| native files, spellings and ABI for selected demand | `src/selection` | Rust index | [1](hld/01-output.md) |
| how each type and each loan is represented | `src/layout` | types of Rust | [2](hld/02-values.md), [3](hld/03-loans-and-releases.md) |
| checked machine calls and executor arguments | `src/emit/operations`, `src/layout`, `src/tree`, `src/printer` | typed instructions | [10](hld/10-machine.md) |
| typed constructs to Rust expressions, bindings, statements and one cleanup per scope | `src/emit` | a tree for each module | [3](hld/03-loans-and-releases.md), [4](hld/04-functions.md), [5](hld/05-tasks-and-threads.md) |
| Rust as data | `src/tree` | | [1](hld/01-output.md#4-tree) |
| text | `src/printer` | the text of each module | [1](hld/01-output.md#5-printer) |
| the order of the steps, root file, manifest | `src/project` | the files | [1](hld/01-output.md#9-files-of-a-build) |
| the crate `tsonic_runtime` | `runtime` | | [1](hld/01-output.md#7-runtime) |
| reading crates | `reader` | descriptions and links | [6](hld/06-libraries.md) |
| the command line | `command` | | [7](hld/07-command.md) |

The [signature tree](lld/src), [file plan](hld/files.md) and [native examples](hld/body-readings.md) specify the implementation scope. The [tests](hld/08-tests.md) are part 8. [Part 9](hld/09-kernels.md) covers refusal of GPU execution.

    export function half(a: mut<int32>): int32 {        pub fn half(a: &mut i32) -> i32 {
        a = a / 2;                                           *a = *a / 2;
        return a;                                            return *a;
    }                                                   }

For an unknown divisor use the scalar operations.

Try Rust references first. Use saved projections and native storage guards when Rust cannot track mutually exclusive moves. A reference to a place never requires manufacturing a pointer. A public safe signature must enforce every caller duty.

Emit the supplied control routes, including failed ends. Local labels may share identical work. Part 4 uses `request` for traversal and part 2 uses `prefix` for replacement. Neither reconstructs source expressions.

## 3. Native forms

| Subject | Form | Reason | Part |
| --- | --- | --- | --- |
| instances | one struct per class and one body per verified definition | each closed use supplies its actuals and preserves its effects | [generic definitions](../../shared/design/hld/definitions.md) |
| classes, records, arrays | inline unless the Rust size graph or a stable address needs indirection | Keep ordinary moves visible to rustc. | [2](hld/02-values.md) |
| unions | `enum` | native. Rust stores the tag in unused bits where it can. | [2](hld/02-values.md#4-absence-and-unions) |
| absence | `Option` | native | [2](hld/02-values.md#4-absence-and-unions) |
| observable ends and native obligations | selected actions or equivalent scope ends | Fallible cleanup needs explicit control. | [3](hld/03-loans-and-releases.md#7-releases) |
| automatic storage | Rust destruction | Only for equivalent order, ownership and visibility. | [3](hld/03-loans-and-releases.md#10-what-the-platform-releases-by-itself) |
| the release of a type that can contain itself | a loop with a list of pending work, never nested calls | A chain of any length can be released. Nested `Drop` ends the native stack at 1,000,000 nodes. 20 ns for each node, against 30 ns with `Drop` (R5). | [3](hld/03-loans-and-releases.md#9-deep-structures) |
| calls and local loans | `&T`, `&mut T` or split slices | Ordinary alias and lifetime checks stay with Rust. | [3](hld/03-loans-and-releases.md) |
| an immutable scalar read | the value when identity is immaterial | No storage dependency beyond the read. | [3](hld/03-loans-and-releases.md) |
| stored loans | a tied reference or saved place under its supporting owner | An erased origin cannot become a fabricated Rust lifetime. | [3](hld/03-loans-and-releases.md) |
| errors | `Result<T, Failure>` with the failure in a block | 17 ns when it fails, against 1,728 ns for a panic (R6) | [4](hld/04-functions.md#11-errors) |
| provider panic outside the declared contract | abort guard at crate boundary | A declared failure travels as a value. | [6](hld/06-libraries.md) |
| Task | eager delivery or pinned native future with explicit close | An ordinary Rust future starts lazily and dropping it cannot report a close failure. | [5](hld/05-tasks-and-threads.md) |
| generators | suspended producer requested by a native loop | Own the pending request through delivery or close. | [5](hld/05-tasks-and-threads.md) |
| constants of numbers and texts, also in classes, arrays and unions | `const` and `static` | native | [2](hld/02-values.md#11-constants) |
| constants with lists | `LazyLock` | native | [2](hld/02-values.md#11-constants) |
| interface values | `dyn Trait` | native | [4](hld/04-functions.md#7-interface-values) |
| the runtime | a crate, `tsonic_runtime` | native. The backend ships it in npm. Cargo builds it once and gives one version to the program and to every library. | [1](hld/01-output.md#7-runtime) |

**Forms of our own**

| Own form | Native type not used | Reason |
| --- | --- | --- |
| Failure | bare boxed native error | Preserve the originating site and exact text. The route carries closing separately. |
| Strings | Private backing and offsets | Native String ownership, str reads and extension at an authorized Replace. |
| `Function` | `Box<dyn FnMut>` | A read borrows the handle while access to captures follows their own rights. Rust Drop cannot report an end failure. |
| Recursive owner | inline recursive payload | Box breaks a size cycle. Retain the selected projection with its owner. |
| `lang:storage`, `lang:cell`, `lang:atomic` | layout inferred from library names | Use the closed carrier and exact element from [part 10](hld/10-machine.md). |
| thread loop and tasks | tokio task | Run finalizers and report failure directly to the closer. |

**When a form of our own can go.** At each new version of Rust look at: `gen` blocks, trait methods and asynchronous destruction. A switch needs the same results in the tests and the row of the measurement again.

## 4. What the platform does not give

These differences are not reported by Rust. Each has one owner here and tests of its own.

| Difference | What we do | Owner |
| --- | --- | --- |
| A reference imposes validity and alias requirements for its live interval. | Borrow the approved region for that interval. Use a checked split or narrow access for disjoint projections. | `layout/loan`, `emit/expressions/places` |
| A variable ends with its block. | A variable stands in a block that contains every use of each loan of it. | `emit/routine` |
| Partial assignment depends on prior occupancy. | Use field bindings or an explicit conditional end before installation. | `emit/statements/stores` |
| Payload layout and niches are private to Rust. | Match the actual arm before projection. Never assume a tag offset. | `emit/values/arm` |
| **`as` from a float to an integer saturates** (R11). | our check stands before it | `emit/values/number` |
| Rust build settings can trap on integer overflow. | Use width-specific wrapping instructions and the specified checks for division and shifts. | `emit/values/number` |
| A native subscript can panic. | Preserve Bound and its failure destination. Use safe indexing after the specified check or proof. | `emit/expressions/places` |
| Recursive future size | Pin in place under frame containment, otherwise use a stable handle. | `emit/suspension/resume` |
| Destruction cannot deliver a close error. | Drive the active close route on the pinned state before destruction. | `emit/suspension/close`, `runtime` |
| Source transfer does not imply native Send. | Prove the concrete transfer, including retained loans, or use a native owner on its own thread. | `selection/arguments`, `runtime` |

Native code must uphold the contract of its declaration.

## 5. Limits and refusals

Report the first unavailable use with its reason, remedy and the checked program `site` and `position`.

| Code | When | Owner |
| --- | --- | --- |
| RUST_LINK | unavailable native capability, missing or ambiguous provider, unsupported launch, field, trait, lifetime or failure contract | `reader/native`, `selection/links` |
| RUST_EXPORT | selection issue with its shared reason and position, or incompatible fixed public names | selection/exports |
| RUST_VERSION | a required Rust tool is missing or too old, a declared version is incompatible, a signature format is unknown, the package has another edition than 2024, or `tsonic_runtime` has another version than the command | `command/describe` |
| RUST_ATTRIBUTE | unsupported marker, layout requirement or C boundary | `layout/attributes`, `emit/routine` |
| RUST_INTERNAL | a compiler invariant failed. The API retains the operation site when present. The command stops with an internal failure before writing output. | `selection/diagnostic` |

**Limits of the platform**

| Limit | Behaviour |
| --- | --- |
| crates cannot need each other in a circle | The whole program is one crate, because modules can, and an instance of a function of one package can have a type of another one. Cargo builds it with several processors, one for each part of a module (R16). |
| The native stack is finite. | Recursive aggregate ends use an explicit stack. Nested task close can still consume call stack. |
| A recursive future cannot contain itself inline. | Task and producer handles break that cycle. |
| signatures of a crate can be read only with an unstable option (R18) | `RUSTC_BOOTSTRAP=1` for this one reading. A Rust whose format is not known is refused with RUST_VERSION if the program imports a crate. |
| macro calls | Omit callable macros. Keep described attribute and derive markers. |

The initial compiler hosts are Linux x64 with glibc and macOS on Apple silicon. Linux ARM64 is next. The prototype measurements cover Linux x64 only. Each host requires its own release checks.

## 6. Observable choices

The allowed target differences govern Rust. Round separately, use native power and poll ready work inline. Drain after success or an accepted failure. The first unhandled failure closes all remaining work, including a waiting main.

Close immediately on the owning thread. Use the iterator close error on collision. Capture a foreign message at delivery to program code, under the foreign results. See parts 4–6.

A consuming call transfers the prepared owner once. The worker receives
one such job. A dedicated thread has one join right and detaches on
drop. A pooled job returns a task and resumes on its submitting loop.
See [part 5 §16](hld/05-tasks-and-threads.md#16-consuming-calls-threads-and-pooled-jobs).

## 7. Target access

Use the checked program attributes, contracts and Bound with the writer interface's selected kernel plan. Never run a macro to interpret a row.

The simd, memory and pointers packages provide Tsonic sources and declare targets
in `tsonic.json`. Their closed runtime operations follow [part 6B](hld/06b-runtime-roles.md).
A package with native Rust sources declares a Cargo manifest that selects its crate root.
Shared resolves explicit
source imports. The reader matches the resolved path to its public
module in the Cargo inspection and binds the selected declarations.
A private import used in a signature refers to the selected standard
declaration and grants no public export. See [part 6 §8](hld/06-libraries.md#8-native-files).
Package names confer no special access.

Attribute positions and native marker handling are in [part 2](hld/02-values.md#target-access). The reader binds provider rules in [part 6](hld/06-libraries.md). [Packaging](hld/07-command.md#editor-declarations) supplies editor declarations.

### Native limits

Rust supports class alignment up to 2^29 bytes. Keep structural alias identity for directives even when the layout is shared. C exports require a unique available symbol
and a synchronous infallible signature of C-compatible scalars. Reserve `main` and check C exports against the inspected rustdoc index.

### Fast native Rust forms

The [selection rules](hld/01-output.md#selection-rules) apply in generated code. A native package can also use safe Rust internally behind the declared contract. “Missing” means there is no equivalent selection or operation in ordinary Tsonic. A possible implementation inside a provider does not fill that gap.

| Rust idiom | Access | Example |
|---|---|---|
| Static generic call | Compiler for a closed instance | `sum::<i32>(xs)` with its published supplies |
| Const generic | Compiler for a resolved extent, user in a native binding | `Buffer::<4>` |
| Slice | Compiler for an interval with the matching right | `&mut xs[i..j]` |
| Iterator | Compiler for a traversal with matching exits and ends | `for item in xs.iter()` |
| Exact chunks | Compiler for fixed lane blocks, missing as a general source iterator | `xs.chunks_exact(4)` with the remainder processed separately |
| Copy on write | Missing as a source type | `Cow<'a, str>` |
| Owned fixed slice | Missing as a source type | `xs.into_boxed_slice()` |
| Capacity | `reserve(n)` requests room for n additional elements. | `v.reserve(n)` |
| Atomic ordering | Each order is a closed `MemoryOrder` argument of the instruction. | `count.load(Ordering::Acquire)` |
| Scoped threads | Missing user scope with borrowed workers | `std::thread::scope(work)` |
| Layout | User requests alignment, native provider controls its own ABI | `#[repr(align(16))]` |
| Inline | User requests a hint | `#[inline]` |
| SIMD | User selects packed lanes, compiler uses safe array operations | `[f32; 4]` with fixed lane order |

Apply the [dependency policy](hld/01-output.md#7-runtime) to every shipped graph, including build scripts and linked code. No TLS provider is selected.

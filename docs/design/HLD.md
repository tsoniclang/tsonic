# High-level design

[Part 0](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/program/checked-program.md) defines program meaning. [Part 24](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/24-native-targets.md) defines the writer's queries. Parts 1–9 below are local.

## 1. Task

Rust output uses the shared program and selection. Parts 1–9 specify the proposed writer, boundary, build and tests.

Cargo builds the generated Rust modules. The writer uses closed types, verified bodies and the program interface directly. No source tree, checker pass or later grant of access is needed.

Rust checks ordinary moves, patterns, references and `Result`. [Lowering the checked program](lowering.md) selects ordinary Rust forms. Forbid unsafe code in generated and runtime trees. Only an individually approved native boundary may live outside them. A foreign binding or platform feature we cannot support gets a diagnostic at its use.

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

**Native callbacks.** Lend a callback during a call. Transfer an independent owned callback for later use under its checked timing, thread and failure contract. See [values](lld/04-functions.md#6-function-values) and [links](lld/06-libraries.md#7-links-and-calls).

**Build boundary.** The user sets up Cargo and owns Cargo.toml. Tsonic build writes target files, prints the next command and stops. The user invokes Cargo to fetch, compile, run or publish. Tsonic forwards no options and may invoke platform tools only to inspect imported types.

**Installation.** [Part 7](lld/07-command.md#distribution) describes the shared `tsonic` launcher and the `@tsonic/rust` backend on npm. The launcher runs the native command for `targets: ["rust"]`. Node 26.13.1 on Linux x64 builds the initial compiler. The finished native binary and its output run without Node. npm installs all Tsonic libraries. Cargo builds the output and resolves the Rust runtime and native dependencies. A Tsonic package with native Rust code also supplies a crate referenced by path from the project manifest.

**Version.** Use the project pin Rust 1.98.1 and edition 2024 for acceptance. Keep the edition fixed because temporary scopes can change with editions. Check the actual tool version and signature format when inspection is needed. Generated source uses stable features. Cargo inspection can run dependencies, scripts and macros. A project without native files or Rust imports needs no reader tool.

## 2. From Program to the native program

Select once after publication. Share the borrowed answers across the Rust writer.

Native callers use the [selected functions and public types](lld/01-output.md#6-names)
through the library root and its `types` module. The [library reader](lld/06-libraries.md)
reuses cached rustdoc results for unchanged Cargo inputs.

    Program → shared selection → native bindings and layouts → Rust tree → Cargo

The command, library API and manifest share that single native index.

| Step | Folder | Gives | Part |
| --- | --- | --- | --- |
| native files, spellings and ABI for selected demand | `src/selection` | Rust index | [1](lld/01-output.md) |
| how each type and each loan is represented | `src/layout` | types of Rust | [2](lld/02-values.md), [3](lld/03-loans-and-releases.md) |
| operations to statements, in a form that keeps the rules for loans | `src/emit` | a tree for each module | [3](lld/03-loans-and-releases.md), [4](lld/04-functions.md), [5](lld/05-tasks-and-threads.md) |
| Rust as data | `src/tree` | | [1](lld/01-output.md#4-tree) |
| text | `src/printer` | the text of each module | [1](lld/01-output.md#5-printer) |
| the order of the steps, root file, manifest | `src/project` | the files | [1](lld/01-output.md#9-files-of-a-build) |
| the crate `tsonic_runtime` | `runtime` | | [1](lld/01-output.md#7-runtime) |
| reading crates | `libraries` | descriptions and links | [6](lld/06-libraries.md) |
| the command line | `command` | | [7](lld/07-command.md) |

The [tests](lld/08-tests.md) are part 8. [Part 9](lld/09-kernels.md) covers refusal of GPU execution.

    export function half(a: mut<int32>): int32 {        pub fn half(a: &mut i32) -> i32 {
        a = a / 2;                                           *a = *a / 2;
        return a;                                            return *a;
    }                                                   }

For an unknown divisor use part 0, Scalar operations.

Try Rust references first. Use saved projections and native storage guards when Rust cannot track mutually exclusive moves. A reference to a place never requires manufacturing a pointer. A public safe signature must enforce every caller duty.

Emit the supplied control routes, including failed ends. Local labels may share identical work. Part 4 uses `request` for traversal and part 2 uses `prefix` for replacement. Neither reconstructs source expressions.

## 3. Native forms

| Subject | Form | Reason | Part |
| --- | --- | --- | --- |
| instances | one struct or function for each closed instance | Rust makes one copy for each instance as well | [2](lld/02-values.md#2-the-form-of-each-type) |
| classes, records, arrays | inline unless the Rust size graph or a stable address needs indirection | Keep ordinary moves visible to rustc. | [2](lld/02-values.md) |
| unions | `enum` | native. Rust stores the tag in unused bits where it can. | [2](lld/02-values.md#4-absence-and-unions) |
| absence | `Option` | native | [2](lld/02-values.md#4-absence-and-unions) |
| observable ends and native obligations | selected actions or equivalent scope ends | Fallible cleanup needs explicit control. | [3](lld/03-loans-and-releases.md#7-releases) |
| automatic storage | Rust destruction | Only for equivalent order, ownership and visibility. | [3](lld/03-loans-and-releases.md#10-what-the-platform-releases-by-itself) |
| the release of a type that can contain itself | a loop with a list of pending work, never nested calls | A chain of any length can be released. Nested `Drop` ends the native stack at 1,000,000 nodes. 20 ns for each node, against 30 ns with `Drop` (R5). | [3](lld/03-loans-and-releases.md#9-deep-structures) |
| calls and local loans | `&T`, `&mut T` or split slices | Ordinary alias and lifetime checks stay with Rust. | [3](lld/03-loans-and-releases.md) |
| an immutable scalar read | the value when identity is immaterial | No storage dependency beyond the read. | [3](lld/03-loans-and-releases.md) |
| stored loans | a tied reference or saved place under its supporting owner | An erased origin cannot become a fabricated Rust lifetime. | [3](lld/03-loans-and-releases.md) |
| errors | `Result<T, Failure>` with the failure in a block | 17 ns when it fails, against 1,728 ns for a panic (R6) | [4](lld/04-functions.md#11-errors) |
| provider panic outside the declared contract | abort guard at crate boundary | A declared failure travels as a value. | [6](lld/06-libraries.md) |
| Task | pinned native future, eager wrapper and explicit close | An ordinary Rust future starts lazily and dropping it cannot report a close failure. | [5](lld/05-tasks-and-threads.md) |
| generators | suspended producer requested by a native loop | Own the pending request through delivery or close. | [5](lld/05-tasks-and-threads.md) |
| constants of numbers and texts, also in classes, arrays and unions | `const` and `static` | native | [2](lld/02-values.md#11-constants) |
| constants with lists | `LazyLock` | native | [2](lld/02-values.md#11-constants) |
| interface values | `dyn Trait` | native | [4](lld/04-functions.md#7-interface-values) |
| the runtime | a crate, `tsonic_runtime` | native. The backend ships it in npm. Cargo builds it once and gives one version to the program and to every library. | [1](lld/01-output.md#7-runtime) |

**Forms of our own**

| Own form | Native type not used | Reason |
| --- | --- | --- |
| Failure | bare boxed native error | Preserve the originating site and exact text. The route carries closing separately. |
| Text | String alone | Borrowed or owned UTF-8, with shared storage only for retained data. Extend at an authorized Replace. |
| `Function` | `Box<dyn FnMut>` | A read borrows the handle while access to captures follows their own rights. Rust Drop cannot report an end failure. |
| Block | inline recursive payload | Box breaks a size cycle. Retain the selected projection with its owner. |
| Map, Set | HashMap alone | Advance needs stable insertion order across holes. |
| Shared, Weak | Rc, Arc | Use std owners by shared crossing and an explicit consuming end. The last strong end can fail. |
| `Mutex` | `std::sync::Mutex` | A second lock by its owner is an error of the language. The lock inside is that of `std` (R15). |
| thread loop and tasks | tokio task | Run finalizers and report failure directly to the closer. |
| engine for patterns | the crate `regex` | It has no backreferences and no looking ahead or behind. |

**When a form of our own can go.** At each new version of Rust look at: `gen` blocks, trait methods and asynchronous destruction. A switch needs the same results in the tests and the row of the measurement again.

## 4. What the platform does not give

These differences are not reported by Rust. Each has one owner here and tests of its own.

| Difference | What we do | Owner |
| --- | --- | --- |
| A reference imposes validity and alias requirements for its live interval. | Borrow the approved region for that interval. Use a checked split or narrow access for disjoint projections. | `layout/loan`, `emit/values/place` |
| A variable ends with its block. | A variable stands in a block that contains every use of each loan of it. | `emit/routine` |
| Partial assignment depends on prior occupancy. | Use field bindings or an explicit conditional end before installation. | `emit/operations/transfer` |
| Payload layout and niches are private to Rust. | Match the actual arm before projection. Never assume a tag offset. | `emit/values/arm` |
| **`as` from a float to an integer saturates** (R11). | our check stands before it | `emit/values/number` |
| Native integer overflow depends on Rust build flags. | Implement each arithmetic policy independently of those flags. | `emit/values/number` |
| A native subscript can panic. | Preserve Bound and its failure destination. Use safe indexing after the specified check or proof. | `emit/values/place` |
| Recursive future size | Pin in place under frame containment, otherwise use a stable handle. | `emit/control/suspend` |
| Destruction cannot deliver a close error. | Drive the active close route on the pinned state before destruction. | `emit/control/suspend`, `runtime` |
| Source transfer does not imply native Send. | Prove the concrete transfer, including retained loans, or use a native owner on its own thread. | `selection/arguments`, `runtime` |

Native code must uphold the contract of its declaration.

## 5. Limits and refusals

Report the first unavailable use with its reason, remedy and part 0 `site` and `position`.

| Code | When | Owner |
| --- | --- | --- |
| RUST_LINK | unavailable native capability, missing or ambiguous provider, unsupported launch, field, trait, lifetime or failure contract | `libraries/native`, `selection/links` |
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

Part 0, Where targets may differ, governs Rust. Round separately, use native power and poll ready work inline. Drain after success or an accepted failure. The first unhandled failure closes all remaining work, including a waiting main.

Close immediately on the owning thread. Use the iterator close error on collision. Capture a foreign message at delivery to program code, under part 0, Foreign results. See parts 4–6.

A consuming call transfers the prepared owner once. The worker receives
one such job. A dedicated thread has one join right and detaches on
drop. A pooled job returns a task and resumes on its submitting loop.
See [part 5 §16](lld/05-tasks-and-threads.md#16-consuming-calls-threads-and-pooled-jobs).

## 7. Target access

Use part 0 attributes, contracts and Bound with part 24's selected kernel plan. Never run a macro to interpret a row.

The packages in `libs/{simd,memory,pointers}` own their Rust implementations.
Each declares the target in `tsonic.json` and the crate in `Cargo.toml`.
The Cargo manifest selects the crate root. Shared resolves explicit
source imports. The reader matches the resolved path to its public
module in the Cargo inspection and binds the selected declarations.
A private import used in a signature refers to the selected standard
declaration and grants no public export. See [part 6 §8](lld/06-libraries.md#8-native-files).
Package names confer no special access.

Attribute positions and native marker handling are in [part 2](lld/02-values.md#target-access). The reader binds provider rules in [part 6](lld/06-libraries.md). [Packaging](lld/07-command.md#editor-declarations) supplies editor declarations.

### Native limits

Rust supports class alignment up to 2^29 bytes. Keep structural alias identity for directives even when the layout is shared. C exports require a unique available symbol
and a synchronous infallible signature of C-compatible scalars. Reserve `main` and check C exports against the inspected rustdoc index.

### Fast native Rust forms

The [selection rules](lowering.md#selection-rules) apply in generated code. A native package can also use safe Rust internally behind the declared contract. “Missing” means there is no equivalent selection or operation in ordinary Tsonic. A possible implementation inside a provider does not fill that gap.

| Rust idiom | Access | Example |
|---|---|---|
| Static generic call | Compiler for a closed instance | `sum::<i32>(xs)` or its specialized body |
| Const generic | Compiler for a resolved extent, user in a native binding | `Buffer::<4>` |
| Slice | Compiler for an interval with the matching right | `&mut xs[i..j]` |
| Iterator | Compiler for a traversal with matching exits and ends | `for item in xs.iter()` |
| Exact chunks | Compiler for fixed lane blocks, missing as a general source iterator | `xs.chunks_exact(4)` with the remainder processed separately |
| Entry | Compiler for a single granted lookup and update, missing as a general user-held entry | `counts.entry(k).or_insert(0)` |
| Copy on write | Missing as a source type | `Cow<'a, str>` |
| Owned fixed slice | Missing as a source type | `xs.into_boxed_slice()` |
| Capacity | User requests total room by reserve, compiler can allocate that room at construction when the request can move | `Vec::with_capacity(n)` |
| Unordered table | Compiler only with an order exclusion, missing as an explicit source choice | `HashMap::new()` |
| Atomic ordering | Compiler uses the required order, missing user choice of weaker orders | `count.load(Ordering::SeqCst)` |
| Scoped threads | Missing user scope with borrowed workers | `std::thread::scope(work)` |
| Layout | User requests alignment, native provider controls its own ABI | `#[repr(align(16))]` |
| Inline | User requests a hint | `#[inline]` |
| SIMD | User selects packed lanes, compiler uses safe array operations | `[f32; 4]` with fixed lane order |

Apply the [dependency policy](lld/01-output.md#7-runtime) to every shipped graph, including build scripts and linked code. No TLS provider is selected.

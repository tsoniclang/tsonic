# High-level design

## 1. Task

The backend turns a checked `Program` of the shared compiler into modules of Mojo, which `mojo build` makes into a native program. `Program` is closed: no open type, no choice of an overload, no decision about ownership is left. The backend decides how a value is represented in Mojo and how each operation is written. It never decides whether a program is right, when something is released, or whether something is copied, moved or lent.

The shared compiler evaluates static arguments and fixed extents, including calculations that depend on generic arguments. The target sees closed values. This includes the constants of each class application used in fields and method signatures. It never evaluates a size expression or fits its integer type.

**Native first.** Values, memory, tasks, threads, errors and calls use the native facilities of the target. Where the specification leaves a result open, programs cannot rely on another target's answer. The separate packages `globals-mojo` and `node-mojo` implement `js:` and `node:`. They share names, purposes and rounding rules across targets. Numeric parsing, limits and arithmetic can differ as [part 16 of the specification](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/16-our-libraries.md#2-node-and-js) describes. They do not change operators or text interpolation. Section 3 explains each departure from a native form.

**Second condition: the tools of the platform build.** It is that of the [specification](https://github.com/tsoniclang/tsonic/blob/main/spec/current/HLD.md#second-condition-the-tools-of-the-platform-build). For this backend the tools are `mojo` and pixi.

For Mojo, native first means:

| | Native |
| --- | --- |
| types | `Int32`, `String`, `List`, `Array`, `Span`, `Optional`, structs in place |
| memory | values in place; Mojo frees a value after its last use; no collector |
| scheduling | a task that can go on goes on at once; the loop waits for external events and lets the owner interrupt a descriptor wait on close |
| threads | those of the operating system and of Mojo's library; atomic operations of Mojo |
| errors | `raises` with a typed error |
| calls | functions of Mojo with their conventions for reading, changing and owning |

**Native callbacks.** The native package declares a trait for the signature it uses. Only the argument at a native call is wrapped in a struct with that trait. The function representation and release plan are independent of native use. Mojo checks the calls and the moves. [Part 4](lld/04-functions.md#6-function-values) defines the methods and [part 6](lld/06-libraries.md#8-native-files) defines the link.

**Build host.** Node 26.13.1 on Linux x64 or macOS on Apple silicon builds the initial compiler. The [source checkouts](../../README.md#requirements) supply the shared compiler, the JavaScript target and the Node library. The finished native command runs without Node.

**Version.** Mojo 1.3.0. It is pinned, and a newer version replaces it after all tests have passed with it. There is one version at a time and no code for older ones. Only names that the manual or the documentation of the library describes are used. The backend uses documented methods such as `__init__` and avoids private intrinsics such as `__mlir_op`.

The language is described in the [specification](https://github.com/tsoniclang/tsonic/blob/main/spec/current/README.md) of the shared compiler. "Part 14 of the specification" is its low-level design with this number, and "part 4" alone is a part of this design. Ids such as P9 are rows of the [measurements](measurements.md).

## 2. From Program to the native program

The Mojo backend borrows [rows and layouts](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/00-core-and-program.md#7-program)
from `Program`. A [`Kind`](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/01-source-to-signatures.md#6-types)
identifies a position in the shared type vocabulary. Use its queries for
numeric domains and library families.

The [manifest](lld/07-command.md#5-manifest) maps a selected export to
its defining Mojo function. Public types use declaration names, exported
aliases and [shared structural codes](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/24-native-targets.md#15-public-type-names).

    Program -> exports and reach -> links -> layout -> names -> emit -> tree -> printer -> modules of Mojo -> mojo build -> program

| Step | Folder | Gives | Part |
| --- | --- | --- | --- |
| what is emitted, into which file, under which name, with which link | `src/selection` | links, modules, names | [1](lld/01-output.md) |
| how each type and each loan is represented | `src/layout` | types of Mojo | [2](lld/02-values.md), [3](lld/03-loans-and-releases.md) |
| operations to statements, in a form that keeps the rules for loans | `src/emit` | a tree for each module | [3](lld/03-loans-and-releases.md), [4](lld/04-functions.md), [5](lld/05-tasks-and-threads.md) |
| Mojo as data | `src/tree` | | [1](lld/01-output.md#4-tree) |
| text | `src/printer` | the text of each module | [1](lld/01-output.md#5-printer) |
| the order of the steps, start file, manifest | `src/project` | the files | [1](lld/01-output.md#9-files-of-a-build) |
| runtime package copied into every output | `src/runtime` | | [1](lld/01-output.md#7-runtime) |
| reading Mojo packages | `libraries` | descriptions and links | [6](lld/06-libraries.md) |
| the command line | `command` | | [7](lld/07-command.md) |

The [tests](lld/08-tests.md) are part 8.

    export function half(a: mut<int32>): int32 {        def half(mut a: Int32) -> Int32:
        a = a / 2;                                           a = quotient(a, 2)
        return a;                                            return a
    }

`/` needs no check for zero here, because `Program` says that it cannot fail. `quotient` is a function of the runtime, because `//` of Mojo rounds down.

**Two compilers check the ownership.** The shared compiler proves the plan of releases. For a type with a planned release and no destructor Mojo checks the printed plan again: a forgotten release, a double release and a use after a move are errors of `mojo build` (P1). It cannot do so for an owner in a `Space` or a `Keep`, which Mojo does not follow, nor for an owner whose destructor is right and only has to run at the moment of the plan. There the facts of the shared compiler and the tests of the order of releases are the proof. Loans are different: with a wildcard origin Mojo does not check whether a loan outlives its source. The shared compiler has proved it. No pass checks it again: each rule that keeps the output to the proof has one owner in the code, listed in [part 3](lld/03-loans-and-releases.md#5-rules-for-loans).

**Size of cleanup code.** Each exit runs its releases in the order of the checked plan. Within a run each step appears once. The emitter keeps the last failure in a local variable. Nesting the rest of a run in a Mojo `finally` would duplicate it for success and failure at each level. The cost per exit must grow at most linearly with the number of owners.

**The same structure as the other targets.** The emitter groups operations, values, slots, releases, control, frame state and adapters by their owners. The native definitions of types and frames have their own folder. The reference for the folders and their names is [tsonic-js](https://github.com/tsoniclang/tsonic-js/tree/main/docs/design). Imports in `src` go to the same folder or an earlier one in the order `tree`, `runtime`, `printer`, `layout`, `selection`, `emit`, `project`. Execution starts with the selected entries and their reach. Mojo resolves links before layout because a native call may need the loop. Layout uses that fact to decide which callers also need it. Names follow layout. [Part 6, section 11](lld/06-libraries.md#11-functions-of-the-interface) gives the calls of the package.

When a file changes its owner, one representative operation is followed through all targets, for example a write that replaces a resource: its release list comes from the checked operation, layout says how the resource is stored, emit orders release and store, the printer only prints.

## 3. Native forms

Use the native operation when it preserves the language result, source failure, ownership and cost. Keep any unchecked access at the individual operation. Name the invariant that makes it valid there. An external pointer does not extend the lifetime of its owner.

| Subject | Form | Reason | Part |
| --- | --- | --- | --- |
| instances | one struct or function for each closed instance | Mojo makes one copy for each instance as well (P12) | [2](lld/02-values.md#2-the-form-of-each-type) |
| classes, records, arrays, unions, function and interface values | in place. A value can refer to a separate block, for example a recursive arm, an owned interface object or an escaping environment. | the same as by hand | [2](lld/02-values.md) |
| releases that a program can see | a struct with `not Deinitable` and the printed plan of `Program` | Mojo releases after the last use and not at the end of the scope, which would be too early (P1) | [3](lld/03-loans-and-releases.md#7-releases) |
| all other values | released by Mojo | nobody can see when | [3](lld/03-loans-and-releases.md#7-releases) |
| the release of a type that can contain itself | a loop with a list of pending work, never nested calls | The work list avoids growing the native stack with the depth of the tree. P19 measures the cost per node and compares the order and last error. | [3](lld/03-loans-and-releases.md#9-deep-structures) |
| an input lent by address | `x: T`, `ref` for a fixed address, or `mut x: T` | native | [3](lld/03-loans-and-releases.md#3-which-form-a-loan-gets) |
| a loan for reading of a number or truth value | the value | nobody can change the place meanwhile, and a number has no address that a program can see | [3](lld/03-loans-and-releases.md#3-which-form-a-loan-gets) |
| a loan for reading of a function or an interface value | a dispatch number and an object pointer, plus a count for a view | A class can be lent as an interface where no interface value is stored (P26). | [4](lld/04-functions.md#7-interface-values) |
| a loan for reading of a union | the value for scalar arms, otherwise an optional or tagged loan of the selected arm | A loan of `A` becomes one of `A \| B` without a copy, so the object keeps its address (P26). | [3](lld/03-loans-and-releases.md#4-loans-that-can-be-missing) |
| a loan by address in a variable, a field, a capture, a result | a `Pointer` with a wildcard origin, one for reading and one for change | exact origins refuse programs that are proved, such as `swap(row[i], row[j])`. The machine code is the same (P8). | [3](lld/03-loans-and-releases.md#2-the-forms-of-a-loan) |
| one value type together with `null` | `Optional` | native | [2](lld/02-values.md#4-absence-and-unions) |
| errors | `raises Failure` | a typed error of Mojo | [4](lld/04-functions.md#11-errors) |
| `await` of a task that has ended | the body goes on at once | native, and faster than a queue (P17) | [5](lld/05-tasks-and-threads.md#4-await) |
| frames | in a block of their own from the first step to the end | a frame that never moves keeps the pointers into it. One block for each call that can wait | [5](lld/05-tasks-and-threads.md#2-the-frame) |
| constants made of numbers, and patterns | `comptime` values in static memory | native | [2](lld/02-values.md#11-constants) |
| constants with texts or lists | made once, kept by the loop of the thread | Mojo puts only values without a pointer into static memory (P28) | [2](lld/02-values.md#11-constants) |
| the runtime | source that is copied | a compiled package works only with one version of Mojo | [1](lld/01-output.md#7-runtime) |

**Forms of our own**

| Own form | Native type not used | Reason |
| --- | --- | --- |
| `Failure` | `Error` | It keeps the source location that an uncaught error must print. P10 compares the cost of raising both types. |
| floats as text | `String(x)` | Part 18 of the specification, section 1, fixes the notation. Mojo writes `1e-07` and `100.0` (P4). |
| `trim`, `upper`, `lower` | the methods of `String` | Part 18 of the specification, section 1: Unicode 17.0 and White_Space. Mojo gives `ασ` for `ΑΣ` and leaves U+00A0 (P4). |
| division, conversion of floats, `%` of floats | `//`, `Int32(x)`, `%` | VALUES.md fixes them. Mojo rounds down and gives arbitrary numbers for NaN (P4). |
| `OrderedMap` | `Dict` | Part 18, section 3: gaps are closed. |
| unions with a tag | `Variant`, `union` | `Variant` has no test for several arms, and its tag changes when a union gets wider. An arm that cannot be copied cannot be moved out of a `union` (P9), whose layout Mojo calls unstable. |
| `Box` | `OwnedPointer` | `Optional` of it takes 16 bytes and not 8 (P9) |
| `Shared`, `Weak` | `ArcPointer` | It cannot release a value whose release can fail. It always counts atomically (P10). |
| function and interface values | closures and traits of Mojo | A closure has a type of its own, so two cannot be stored in one field. A trait has no value that hides its type. |
| tasks, sequences, the loop | coroutines of Mojo | A task must release its inputs even if nobody awaits it. Mojo 1.3.0 offers no such close for an unawaited coroutine and fails to compile some nested awaits (P34). The loop of each thread owns delivery. |
| engine for patterns | none exists | Part 19 of the specification fixes what matches. The library of Mojo has no engine. |

### When to use Mojo's native async

At every Mojo upgrade rerun the [nested await and unawaited release probes](measurements.md) (P34). Switch when async is stable, a nested chain in a loop compiles at both `-O0` and `-O3`, and dropping a suspended task is memory safe and releases its owners. Diagnose a known incompatible use or document differences in cleanup order or timing. Measure and report the cost. Speed alone warrants postponing the switch only when an ordinary await becomes several times slower. Until then use one frame representation. No cache or alternate path for the first step.

The affected code is `selection/frames`, `emit/types/{activation,frames,sequence}`, `emit/control/{suspend,resume,finalizer}`, `emit/slots/{field,home,point}`, `emit/frame`, `project/start` and `runtime/async`. The shared compiler gives suspension points, live places, background transfers and call identities. It has no Mojo frame layout.

A stand-alone call returning an owned task transfers it to the thread. On normal entry completion the loop runs for its background tasks. Ending an ordinary owner still closes its task immediately. The tests of immediate close live here. Every shared test has one outcome for all targets.

## 4. What the platform does not give

A wildcard origin is allowed only where the shared compiler, the emitter and the runtime together establish the property that Mojo stops checking. [Part 3, section 5](lld/03-loans-and-releases.md#5-rules-for-loans) names the check and test for each property. A missing guarantee blocks a release. Native code must uphold the contract of its declaration.

These differences are not reported by Mojo. Each has one owner here and tests of its own.

| Difference | What we do | Owner |
| --- | --- | --- |
| **Operands are read late.** In `a + bump(a)` the variable `a` is read after the call (P3). | An operand is written at its use only if `lateNesting` says that nothing changes it before. Otherwise it gets a name first. | `emit/frame/source`, `emit/slots/plan`, `emit/frame/frame` |
| **Mojo can round a product and a sum together** (P5). | Use native arithmetic as [VALUES.md](https://github.com/tsoniclang/tsonic/blob/main/spec/current/VALUES.md) allows. Keep operand order, IEEE special values and exact conversions. | `emit/values/number` |
| **Memory can be freed while a loan is alive**, if its origin is untracked (P2). | Use a wildcard for the loan. This keeps an automatic value live within its scope. The shared compiler checks that the loan cannot escape. | `layout/loan` |
| **Loans with a wildcard are not checked**: neither overlap nor a move of the owner (P18). | the rules G1 to G7, each with one owner | [part 3](lld/03-loans-and-releases.md#5-rules-for-loans) |
| **Small types are passed by value**, also where a pointer to the input is returned (P18). | A loan of a number is its value, and one of a union is a value too. An input that must preserve its address uses `ref`. | `layout/loan`, `emit/types/typing` |
| **`store` of an `Atomic` asks for access for change**, which the language does not (P29). | one function of the runtime, only for `Atomic` and `Mutex` | `runtime/storage/place` |
| **A Mojo closure can outlive a loan captured through a wildcard** (P25). | Pass a wrapper with the declared access. Its trait defines invocation and release. | `emit/adapters/foreign`, `emit/types/dispatch` |
| **Division rounds down**, `%` follows it, and a float that does not fit gives an arbitrary integer (P4). | functions in the runtime, checks in place | `emit/values/number` |
| **Checks of containers go away** with the option `ASSERT=none` of the user (P20). | the checks of the language are our own | `emit/operations/list`, `emit/operations/map` |
| **Two search paths may provide the same package.** Mojo takes the first (P16). | Resolve each module once in the application's Pixi environment. | `command/describe`, `libraries/find` |
| **There are no variables outside of functions.** | the loop is a hidden input, and constants are `comptime` or kept by the loop | `emit/operations/call`, `emit/values/constant` |

## 5. Limits and refusals

A refusal has a code, a message and, where a source caused it, a site. The command resolves a site to a file, line and column. A version finding belongs to the settings of the package. An internal error is a defect of the compiler and never the answer to a correct program.

| Code | When | Owner |
| --- | --- | --- |
| MOJO_LINK | A reached link is absent or duplicated, a native declaration or callback does not match, or a required trait is absent. | `command/links`, `libraries/native`, `selection/links`, `selection/arguments` |
| MOJO_ATTRIBUTE | A requested attribute has no Mojo implementation, no distinct layout, insufficient alignment or an incompatible C entry. Deprecation remains information even where Mojo has no decorator. | `selection/attributes` |
| MOJO_EXPORT | An application selects another entry, or a library selection is empty, invalid or repeats a name in one module. | `command/target`, `selection/exports` |
| MOJO_VERSION | the installed Mojo is not the pinned one, or there is none | `command/describe` |

**Limits of the platform**

| Limit | Behaviour |
| --- | --- |
| no `goto` and no labels | a body that waits goes back to its place by skipping ([part 5](lld/05-tasks-and-threads.md#2-the-frame)), and a jump over several loops sets a truth value that is tested behind each loop between ([part 4](lld/04-functions.md#8-control-flow)) |
| a field cannot have a wildcard origin | a struct with loans has a parameter for each access ([part 3](lld/03-loans-and-releases.md#2-the-forms-of-a-loan)) |
| expressions can be nested 1000 deep | name a part before the next step would exceed depth 100 |
| the native stack ends at some depth | Stack exhaustion ends the program. P14 measures one recursive function and gives no general depth guarantee. Releases do not recurse ([part 3](lld/03-loans-and-releases.md#9-deep-structures)), except for the close of a chain of tasks ([part 5](lld/05-tasks-and-threads.md#6-closing)). |
| asynchronous functions of Mojo cannot be called | they are left out of descriptions, and native code uses `Pending` |
| a library function does not say whether it is safe | the program acknowledges the call, except for written rules and our list ([part 6](lld/06-libraries.md#6-facts)) |
| four shared libraries of Mojo are needed to run a program | they come with the package `mojo` |

The packaged commands support Linux x64 with glibc 2.38 or later and macOS on Apple silicon. The Mojo runtime uses system calls available on macOS 11.0. Node 26.13.1 for the launcher and bootstrap requires macOS 13.5. Mojo selects the native loop and lock at compile time. Check both systems on each release.

## 6. State

The backend targets the [shared specification](https://github.com/tsoniclang/tsonic/tree/main/spec/current). The shared cases and the two generations of each compiler must be verified at the revisions of the current build. [Work](../work.md) gives the checks. The [node:](https://github.com/tsoniclang/node-mojo) and [js:](https://github.com/tsoniclang/globals-mojo) libraries each describe their own coverage.

## 7. Target access

The shared compiler binds [attributes](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/target-access/27-attributes.md)
and checks [conditions](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/14-descriptions.md#4-facts) on bodies and interface methods.
For each [subscript](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/target-access/28-access.md) use `Bound.check(test)`.
`--test` applies to all modules. It restores checks for acknowledged subscripts and proves no bound.
The packages own [CPU vectors](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/target-access/29-simd.md)
and [storage and pointers](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/target-access/30-memory.md).

Mojo selects a native attribute or reports `MOJO_ATTRIBUTE` for an unsupported request.
The [storage and release plan](lld/03-loans-and-releases.md) accounts for owners moved or replaced
on jumps past loops. A [close](lld/05-tasks-and-threads.md) skips handlers on the way to a finalizer.
CPU vectors and addresses use the installed native libraries. [Device execution](lld/09-kernels.md)
requires a compatible Linux host. The Mac runtime uses kqueue and supports CPU code only.

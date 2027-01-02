# High-level design

[The checked program](../../shared/design/HLD.md#5-core-program) defines meaning. [The target interface](../../shared/design/hld/writers.md) supplies the selected facts. The [writer LLD](hld/writer.md) gives the declaration tree, native decisions and size estimates.

## 1. Task

The backend takes the original mutable `Assembly` for selection and turns its selected `Program` into modules of Mojo, which `mojo build` makes into a native program. `Program` is closed: no open type, no choice of an overload, no decision about ownership is left. The backend decides how a value is represented in Mojo and how each operation is written. It never decides whether a program is right, when an owner ends, or whether something is copied, moved or lent.

The shared compiler evaluates static arguments and fixed extents, including calculations that depend on generic arguments. Each use supplies its closed values. The written definition retains their open terms and approved native forms. This includes the constants of each class application used in fields and method signatures. It never evaluates a size expression or fits its integer type.

Read the selected Program through both shared parts. Build settings and native bindings cannot change a checked answer. Respect the allowed target differences. Locate unsupported uses. Missing required answers are compiler defects.

Mojo and Pixi build the emitted modules. The native libraries `globals-native` and `node-native` supply the contracts selected for `js:` and `node:`. A provider's own formatting conventions cannot set language results.

| | Native |
| --- | --- |
| types | `Int32`, `String`, `List`, `Array`, `Span`, `Optional`, structs in place |
| memory | values in place; Mojo frees a value after its last use; no collector |
| scheduling | eager task entry, inline completed awaits, queued wakeups and immediate close on the owning thread |
| threads | [Bounded inputs](hld/05-tasks-and-threads.md#14-bounded-library-calls) transfer one job. The supplied package controls worker creation. A fresh job never inherits the parent executor. |
| errors | `raises` with a typed error |
| calls | functions of Mojo with their conventions for reading, changing and owning |

**Native callbacks.** The native package declares a trait for the signature it uses. Only the argument at a native call is wrapped in a struct with that trait. For incoming functions and interfaces use the selected outside dispatch case. Mojo checks calls and moves. [Part 4](hld/04-functions.md#6-function-values) defines the methods and [part 6](hld/06-libraries.md#8-native-files) defines the link.

**Build host.** Node 26.13.1 on Linux x64 or macOS on Apple silicon builds the initial compiler. The [source checkout](../README.md#build-and-test) supplies the shared compiler, the JavaScript target and the Node library. The finished native command runs without Node.

**Version.** Mojo 1.3.0. It is pinned, and a newer version replaces it after all tests have passed with it. There is one version at a time and no code for older ones. Only names that the manual or the documentation of the library describes are used. The backend uses documented methods such as `__init__` and avoids private intrinsics such as `__mlir_op`.

Unqualified part numbers refer to this target. P numbers refer to the recorded [measurements](measurements.md).

## 2. From Program to the native program

Read one closed selection. A call has the selected ordinary target or one [machine instruction](hld/10-machine.md). Only selected executor demand adds an executor loan. The [output plan](hld/01-output.md#3-what-is-read-from-program) and [manifest](hld/07-command.md#5-manifest) use the same identities.

For each published function or arrow in its domain, read the [verified body](../../shared/design/hld/bodies.md#2-interface). Choose a home for each entry of `SelectedBody.bindings` with `binding`, request `cleanup(retained)` once and visit the root statement and its named children once. Only `statement` and `expression` provide executable forms. The [Mojo choices](hld/body-answers.md) and [native examples](hld/body-readings.md) apply to ordinary, generated, device and suspended code.

For `for (const x of xs) use(x)` read Traversal.protocol, request, deliver and close. Select a native loop only for equivalent behavior. For `s=s+part()` observe s at Use.observe and honor Use.save before the call. Use the selected access for each operand. Read the replacement entry at Store.replace and install exactly once on the specified paths.

    Program + Selection → native bindings and layout → storage and names
            → Mojo tree → modules → mojo build

| Step | Folder | Gives | Part |
| --- | --- | --- | --- |
| binding a selection to native files, links and names | `src/selection` | module and symbol map | [1](hld/01-output.md) |
| how each type and each loan is represented | `src/layout` | types of Mojo | [2](hld/02-values.md), [3](hld/03-loans-and-releases.md) |
| closed statements, expressions and scoped cleanup to native syntax | `src/emit` | a tree for each module | [3](hld/03-loans-and-releases.md), [4](hld/04-functions.md), [5](hld/05-tasks-and-threads.md) |
| Mojo as data | `src/tree` | | [1](hld/01-output.md#4-tree) |
| text | `src/printer` | the text of each module | [1](hld/01-output.md#5-printer) |
| module assembly, start file and manifest | `src/project` | the files | [1](hld/01-output.md#9-files-of-a-build) |
| runtime package copied into every output | `src/runtime` | | [1](hld/01-output.md#7-runtime) |
| reading Mojo packages | `reader` | descriptions and links | [6](hld/06-libraries.md) |
| the command line | `command` | | [7](hld/07-command.md) |

The [tests](hld/08-tests.md) are part 8.

    export function half(a: mut<int32>): int32 {        def half(mut a: Int32) -> Int32:
        a = a / 2;                                           a = quotient(a, 2)
        return a;                                            return a
    }

`/` needs no check for zero here, because `Program` says that it cannot fail. `quotient` is a function of the runtime, because `//` of Mojo rounds down.

**Consumption.** Shared supplies transfers, obligations, destinations and order of ends. Mojo checks typed moves. Preserve every observable end by emitting the last use at its action. In `let w=x.weak(); return w.upgrade()!==null` evaluate the ordinary upgrade before ending x.

Use native variables for whole values. [Conditional storage](hld/03-loans-and-releases.md#7-releases) represents holes, dependent loans and joins that require an explicit state.

Use the projected answer at each departure. Retain owners and evaluated coordinates across suspension. A library class has ordinary fields, methods and cleanup. Its spelling grants no representation or effect.

**Size of cleanup code.** Preserve the checked order and the last failure. Keep a fixed run or independent conditional ends linear in the number of owners per exit. Share repeated suffixes of the action graph. A partial object can also need tests of acquisition order. Use native joins for shared Guarded and Action tails. Keep each emitted field end once per distinct behavior. Measure comparisons separately from the code for ends. Never expand a graph into paths or nest its tail inside a Mojo `finally`.

**Responsibility.** Bindings resolve native symbols. Layout chooses physical forms. Emission consumes selected children, events and cleanup entries. The printer spells the resulting tree. Dependencies within `src` point within a folder or back through `tree`, `runtime`, `printer`, `layout`, `selection`, `emit`, `project` in that order.

The table lists direct imports between source folders. The entry module in `src` exposes selection and project output. The build supplies `platform/format`. Access to that module grants no access to the entry module. The host replacements and native reader remain independent.

| Folder | May use |
| --- | --- |
| host | |
| reader | |
| src/tree | |
| src/runtime | |
| src/printer | src/tree |
| src/layout | src/runtime, src/tree |
| src/selection | src/layout, src/runtime |
| src/emit | src/layout, src/runtime, src/selection, src/tree |
| src/project | src/emit, src/layout, src/printer, src/runtime, src/selection, src/tree |
| src | src/project, src/selection |
| command | reader, src, src/project, src/selection |

Trace every change of owner through all writers. For `x = fresh()` shared decides whether the old x exists, the old end and installation even if that end fails. Mojo chooses a temporary and the store instruction. The printer cannot insert a second store.

## 3. Native forms

[Coverage](coverage.md) links each native choice to its owner. Preserve the checked observations with ordinary Mojo forms. Use the selected traversal, operand and cleanup answers in [the writer contract](../../shared/design/hld/bodies.md).

| Subject | Form | Reason | Part |
| --- | --- | --- | --- |
| instances | one struct per class and one body per verified definition | each closed use supplies its actuals and preserves its effects | [generic definitions](../../shared/design/hld/definitions.md) |
| classes, records, arrays, unions, function and interface values | in place. A value can refer to a separate block, for example a recursive arm, an owned interface object or an escaping environment. | the same as by hand | [2](hld/02-values.md) |
| observable or manually stored owners | explicit last use at the checked action, with `not Deinitable` where appropriate | prevents an early end or a hidden second end | [3](hld/03-loans-and-releases.md#7-releases) |
| ordinary, unobserved storage | automatic destruction after the final native use | there is no specified observation of the instant and no remaining dependent address | [3](hld/03-loans-and-releases.md#7-releases) |
| the release of a type that can contain itself | a loop with a list of pending work, never nested calls | The work list avoids growing the native stack with the depth of the tree. P19 measures the cost per node and compares the order and last error. | [3](hld/03-loans-and-releases.md#9-deep-structures) |
| an input lent by address | `x: T`, `ref` for a fixed address, or `mut x: T` | native | [3](hld/03-loans-and-releases.md#3-which-form-a-loan-gets) |
| a loan for reading of a number or truth value | value for an unchanged read with neither address nor escape, otherwise an origin-constrained loan | identity, further loans, capture and return can require the original backing | [3](hld/03-loans-and-releases.md#3-which-form-a-loan-gets) |
| a loan for reading of a function or an interface value | typed receiver or selected typed environment | the chosen implementation must see the actual owner | [4](hld/04-functions.md) |
| a loan for reading of a union | the value for stable scalar arms with neither address nor escape, otherwise an optional or tagged loan of the selected arm | A loan of `A` becomes one of `A \| B` without a copy, so the object keeps its address (P26). | [3](hld/03-loans-and-releases.md#4-loans-that-can-be-missing) |
| a stored loan | checked origin or saved projection | preserve the supporting owner, access and interval | [3](hld/03-loans-and-releases.md) |
| one value type together with `null` | `Optional` | native | [2](hld/02-values.md#4-absence-and-unions) |
| errors | `raises Failure` | a typed error of Mojo | [4](hld/04-functions.md#11-errors) |
| `await` of a task that has ended | the body goes on at once | native, and faster than a queue (P17) | [5](hld/05-tasks-and-threads.md#4-await) |
| frames | Fixed caller storage with containment, independent block otherwise | stable addresses through close | [5](hld/05-tasks-and-threads.md#2-the-frame) |
| constants made of numbers | `comptime` values in static memory | native | [2](hld/02-values.md#11-constants) |
| constants with texts or lists | typed constant storage with its declared lifetime | Mojo puts only values without a pointer into static memory (P28) | [2](hld/02-values.md#11-constants) |
| the runtime | source that is copied | a compiled package works only with one version of Mojo | [1](hld/01-output.md#7-runtime) |

**Forms of our own**

| Own form | Native type not used | Reason |
| --- | --- | --- |
| `Failure` | `Error` | It preserves message and source location through cleanup. P10 compares the cost of raising both types. |
| numeric text | `String(x)` | Use shared Results through the digit routines of part 2 §7 (P4). |
| division, conversion and remainder | unchecked native operators | P4 differs from the scalar operations. |
| move-only or borrowed union | untyped storage | Fields retain ownership and origins through each projection. |
| recursive storage | inline payload | Break infinite layout with typed indirection. |
| function and interface values | closures and traits of Mojo | A closure has a type of its own, so two cannot be stored in one field. A trait has no value that hides its type. |
| tasks and sequences | native coroutines | A frame preserves close even without a first request. Use the selected driver for delivery. |

### When to use Mojo's native async

Use one frame implementation today. For `await f()` record the point and the request before giving up control. On close, drive the checked close path to completion and report its last failure. A platform coroutine is a simpler replacement only if it also preserves eager start, no first generator step before demand, every delivery, reentry, early close before a first request, release order and close failure. Test the [nested and unawaited probes](measurements.md) (P34) on each toolchain change at `-O0` and `-O3`. Compare latency, allocation and code size. Change the implementation as a whole only after equivalence and cost review.

The affected code is `selection/frames`, `emit/types/{activation,frames,sequence}`, `emit/suspension/{resume,close}`, `emit/statements/{statement,exits}`, `emit/frame/{bindings,events,frame}`, `project/start` and `runtime/async`. The shared compiler gives suspension points, live places, background transfers and call identities. It has no Mojo frame layout.

For `send()` in Background register the handle. For `const t=send()` follow the end of `t`. Include work from handler ends in shutdown.

## 4. What the platform does not give

A native boundary must uphold its declaration. [Part 8A](hld/08a-dependencies.md) limits and inventories unchecked operations.

These differences are not reported by Mojo. Each has one owner here and tests of its own.

| Difference | What we do | Owner |
| --- | --- | --- |
| A late read in `a + bump(a)` can see the new a (P3). | Name the prepared value at its observation. | `emit/expressions/places` |
| A product and a sum may fuse (P5). | Permit native default fusion and platform floating power under the allowed target differences. Disable reassociation. | `emit/values/number` |
| A move can invalidate a projected address. | Retain the support and the complete saved position across suspension. | [3](hld/03-loans-and-releases.md) |
| **Small types are passed by value**, also where a pointer to the input is returned (P18). | Require `ref` for fixed backing even for a number or scalar union. Use a value only when an unchanged read needs neither address nor escape. | `layout/loan`, `emit/types/typing` |
| Atomic change through a read receiver requires interior storage (P29). | Preserve alignment and exclude plain accesses to a published Word. | [10](hld/10-machine.md) |
| **A Mojo closure can outlive a loan captured through a wildcard** (P25). | Pass a wrapper with the declared access. Its trait defines invocation and release. | `emit/adapters/foreign`, `emit/types/dispatch` |
| **Division rounds down**, `%` follows it, and a float that does not fit gives an arbitrary integer (P4). | functions in the runtime, checks in place | `emit/values/number` |
| **Checks of containers go away** with the option `ASSERT=none` of the user (P20). | the checks of the language are our own | `emit/operations/list` |
| **Two search paths may provide the same package.** Mojo takes the first (P16). | Resolve each module once in the application's Pixi environment. | `command/describe`, `reader/find` |
| Mojo has no variables at module scope. | Use typed constant accessors and the selected caller executor only where demanded. | `emit/values/constant`, `layout/layout` |

## 5. Limits and refusals

A refusal has a code, a message and, where a source caused it, a site. The command resolves a site to a file, line and column. A version finding belongs to the settings of the package. An internal error is a defect of the compiler and never the answer to a correct program.

| Code | When | Owner |
| --- | --- | --- |
| MOJO_LINK | A reached link is absent or duplicated, a native declaration or callback does not match, or a required trait is absent. | `command/links`, `reader/native`, `selection/links`, `selection/arguments` |
| MOJO_ATTRIBUTE | A requested attribute has no Mojo implementation, no distinct layout, insufficient alignment or an incompatible C entry. Deprecation remains information even where Mojo has no decorator. | `selection/attributes` |
| `MOJO_EXPORT` | Shared `SelectionIssue` at the request or an incompatible native export. | command/target, selection/exports |
| MOJO_DEPENDENCY | A reached package needs a missing or incompatible native dependency. Report it at the package settings. | `command/describe`, part 6 |
| MOJO_VERSION | the installed Mojo is not the pinned one, or there is none | `command/describe` |

**Limits of the platform**

| Limit | Behaviour |
| --- | --- |
| no `goto` and no labels | a body that waits goes back to its place by skipping ([part 5](hld/05-tasks-and-threads.md#2-the-frame)), and a jump over several loops sets a truth value that is tested behind each loop between ([part 4](hld/04-functions.md#8-control-flow)) |
| a field cannot have a wildcard origin | a struct with loans has a parameter for each access ([part 3](hld/03-loans-and-releases.md#2-the-forms-of-a-loan)) |
| expressions can be nested 1000 deep | name a part before the next step would exceed depth 100 |
| finite native stack | ordinary user recursion is still bounded by the native stack. Use iterative traversal for deep [data](hld/03-loans-and-releases.md#9-deep-structures) and [parked request chains](hld/05-tasks-and-threads.md#6-closing) |
| native async lacks a verified disposal contract for this ABI | a native provider returns `Pending`. Do not describe an arbitrary native coroutine as a Tsonic task |
| a library function does not say whether it is safe | the program acknowledges the call, except for written rules and our list ([part 6](hld/06-libraries.md#6-facts)) |
| four shared libraries of Mojo are needed to run a program | they come with the package `mojo` |

The packaged commands support Linux x64 with glibc 2.38 or later and macOS on Apple silicon. The Mojo runtime uses system calls available on macOS 11.0. Node 26.13.1 for the launcher and bootstrap requires macOS 13.5. Check both systems on each release.

## 6. State

Use [coverage](coverage.md) for responsibilities. Native validation belongs to the corresponding program, package and target checks.

## 7. Target access

Enter synchronous main or the selected launch wrapper once. The package owns scheduling and shutdown. The writer retains eager entry, inline completed awaits, revocation, typed transfer and immediate close on the owning thread. A failed close supersedes an escaping error. See [part 5](hld/05-tasks-and-threads.md).

Use [part 1](hld/01-output.md) for sites. Locate link failures at first selected use and public field mismatches at the declaration. Preserve module and UTF-16 position. [Device execution](hld/09-kernels.md) requires a compatible Linux host. Mac supports CPU code only.

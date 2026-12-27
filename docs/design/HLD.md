# High-level design

[Shared part 0](https://github.com/tsoniclang/tsonic/blob/checked-program/spec/current/lld/00-core-and-program.md) defines meaning. [Shared part 24](https://github.com/tsoniclang/tsonic/blob/checked-program/spec/current/lld/24-native-targets.md) supplies target queries.

## 1. Task

The backend turns a checked `Program` of the shared compiler into modules of Mojo, which `mojo build` makes into a native program. `Program` is closed: no open type, no choice of an overload, no decision about ownership is left. The backend decides how a value is represented in Mojo and how each operation is written. It never decides whether a program is right, when an owner ends, or whether something is copied, moved or lent.

The shared compiler evaluates static arguments and fixed extents, including calculations that depend on generic arguments. The target sees closed values. This includes the constants of each class application used in fields and method signatures. It never evaluates a size expression or fits its integer type.

Read the selected Program through both shared parts. Build settings and native bindings cannot change a checked answer. Respect shared part 0, Where targets may differ. Locate unsupported uses. Missing required answers are compiler defects.

Mojo and Pixi build the emitted modules. The native libraries `globals-mojo` and `node-mojo` supply the contracts selected for `js:` and `node:`. A provider's own formatting conventions cannot set language results.

| | Native |
| --- | --- |
| types | `Int32`, `String`, `List`, `Array`, `Span`, `Optional`, structs in place |
| memory | values in place; Mojo frees a value after its last use; no collector |
| scheduling | eager task entry, inline completed awaits, queued wakeups and immediate close on the owning thread |
| threads | those of the operating system and of Mojo's library; atomic operations of Mojo |
| errors | `raises` with a typed error |
| calls | functions of Mojo with their conventions for reading, changing and owning |

**Native callbacks.** The native package declares a trait for the signature it uses. Only the argument at a native call is wrapped in a struct with that trait. For incoming functions and interfaces use the selected outside dispatch case. Mojo checks calls and moves. [Part 4](lld/04-functions.md#6-function-values) defines the methods and [part 6](lld/06-libraries.md#8-native-files) defines the link.

**Build host.** Node 26.13.1 on Linux x64 or macOS on Apple silicon builds the initial compiler. The [source checkouts](https://github.com/tsoniclang/tsonic-mojo/blob/f91e8c3756b46a9af58c46ecdcc1ee8b7260f6f2/README.md#requirements) supply the shared compiler, the JavaScript target and the Node library. The finished native command runs without Node.

**Version.** Mojo 1.3.0. It is pinned, and a newer version replaces it after all tests have passed with it. There is one version at a time and no code for older ones. Only names that the manual or the documentation of the library describes are used. The backend uses documented methods such as `__init__` and avoids private intrinsics such as `__mlir_op`.

Unqualified part numbers refer to this target. P numbers refer to the recorded [measurements](https://github.com/tsoniclang/tsonic-mojo/blob/f91e8c3756b46a9af58c46ecdcc1ee8b7260f6f2/docs/design/measurements.md).

## 2. From Program to the native program

Read shared rows through the selection. A call refers to a particular instance, slot, value, external or built-in. A native signature can add an event loop or a storage parameter. It cannot change access or dispatch. [Output §3](lld/01-output.md#3-what-is-read-from-program) maps each input to its native reader. The [manifest](lld/07-command.md#5-manifest) records generated names.

For `for (const x of xs) use(x)` take the Advance from `request(loop)` and emit the corresponding native while. For `s=s+part()` take the prefix links at Write. Use `canGive` at Replace or ordinary Copy and Join. See [part 4 §9](lld/04-functions.md#9-loops-over-values) and [part 2 §7](lld/02-values.md#7-text-and-positions).

    Program + Selection → native bindings and layout → storage and names
            → Mojo tree → modules → mojo build

| Step | Folder | Gives | Part |
| --- | --- | --- | --- |
| binding a selection to native files, links and names | `src/selection` | module and symbol map | [1](lld/01-output.md) |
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

**Who proves consumption.** Shared proves access, transfers, obligations, destinations and the order of ends. Mojo checks ordinary typed moves. It cannot prove our timing or see inside raw storage. Preserve a visible end by generating a last use at that action. For `const w=x.weak(); return w.upgrade()!==null` compute `var ok=upgradeweak(w)` before `endvalue(x^)`. A destructor after making w would change the answer.

Start with ordinary variables. Use [manual storage](lld/03-loans-and-releases.md#7-releases) for holes, invisible dependencies and control joins Mojo cannot track. A cell holds bytes. The prescribed action controls the end.

Use ordered accesses and the projected answer for each departure. Keep the two supplied guards for independent moves. Store pending transfers and supporting addresses across waits. No second flow analysis.

**Size of cleanup code.** Preserve the checked order and the last failure. Keep a fixed run or independent conditional ends linear in the number of owners per exit. Share repeated suffixes of the action graph. A partial object can also need tests of acquisition order. Use native joins for shared Select tails. Keep each emitted field end once per distinct behavior. Measure comparisons separately from the code for ends. Never expand a graph into paths or nest its tail inside a Mojo `finally`.

**Responsibility.** Bindings resolve native symbols. Layout chooses physical forms. Emission consumes blocks and routes. The printer spells the resulting tree. Dependencies within `src` point within a folder or back through `tree`, `runtime`, `printer`, `layout`, `selection`, `emit`, `project` in that order.

Trace every change of owner through all writers. For `x = fresh()` shared decides whether the old x exists, the old end and installation even if that end fails. Mojo chooses a temporary and the store instruction. The printer cannot insert a second store.

## 3. Native forms

Use the native operation when it preserves the checked observations. For iteration read [Advance](lld/04-functions.md#9-loops-over-values) directly. For growing assignments read [prefix(write)](lld/02-values.md#6-lists-and-slices). A loan stays tied to its backing even when a native pointer hides it.

| Subject | Form | Reason | Part |
| --- | --- | --- | --- |
| instances | one struct or function for each closed instance | Mojo makes one copy for each instance as well (P12) | [2](lld/02-values.md#2-the-form-of-each-type) |
| classes, records, arrays, unions, function and interface values | in place. A value can refer to a separate block, for example a recursive arm, an owned interface object or an escaping environment. | the same as by hand | [2](lld/02-values.md) |
| observable or manually stored owners | explicit last use at the checked action, with `not Deinitable` where appropriate | prevents an early end or a hidden second end | [3](lld/03-loans-and-releases.md#7-releases) |
| ordinary, unobserved storage | automatic destruction after the final native use | there is no specified observation of the instant and no remaining dependent address | [3](lld/03-loans-and-releases.md#7-releases) |
| the release of a type that can contain itself | a loop with a list of pending work, never nested calls | The work list avoids growing the native stack with the depth of the tree. P19 measures the cost per node and compares the order and last error. | [3](lld/03-loans-and-releases.md#9-deep-structures) |
| an input lent by address | `x: T`, `ref` for a fixed address, or `mut x: T` | native | [3](lld/03-loans-and-releases.md#3-which-form-a-loan-gets) |
| a loan for reading of a number or truth value | the value | nobody can change the place meanwhile, and a number has no address that a program can see | [3](lld/03-loans-and-releases.md#3-which-form-a-loan-gets) |
| a loan for reading of a function or an interface value | a dispatch number and an object pointer, plus a count for a view | A class can be lent as an interface where no interface value is stored (P26). | [4](lld/04-functions.md#7-interface-values) |
| a loan for reading of a union | the value for scalar arms, otherwise an optional or tagged loan of the selected arm | A loan of `A` becomes one of `A \| B` without a copy, so the object keeps its address (P26). | [3](lld/03-loans-and-releases.md#4-loans-that-can-be-missing) |
| a loan by address in a variable, a field, a capture, a result | a `Pointer` with a wildcard origin, one for reading and one for change | exact origins refuse programs that are proved, such as `swap(row[i], row[j])`. The machine code is the same (P8). | [3](lld/03-loans-and-releases.md#2-the-forms-of-a-loan) |
| one value type together with `null` | `Optional` | native | [2](lld/02-values.md#4-absence-and-unions) |
| errors | `raises Failure` | a typed error of Mojo | [4](lld/04-functions.md#11-errors) |
| `await` of a task that has ended | the body goes on at once | native, and faster than a queue (P17) | [5](lld/05-tasks-and-threads.md#4-await) |
| frames | Fixed caller storage with containment, independent block otherwise | stable addresses through close | [5](lld/05-tasks-and-threads.md#2-the-frame) |
| constants made of numbers, and patterns | `comptime` values in static memory | native | [2](lld/02-values.md#11-constants) |
| constants with texts or lists | made once, kept by the loop of the thread | Mojo puts only values without a pointer into static memory (P28) | [2](lld/02-values.md#11-constants) |
| the runtime | source that is copied | a compiled package works only with one version of Mojo | [1](lld/01-output.md#7-runtime) |

**Forms of our own**

| Own form | Native type not used | Reason |
| --- | --- | --- |
| `Failure` | `Error` | It preserves message and source location through cleanup. P10 compares the cost of raising both types. |
| numeric text | `String(x)` | Use shared Results through the digit routines of part 2 §7 (P4). |
| trim and case mapping | native methods | P4 differs from shared part 0, Language faults. |
| division, conversion and remainder | unchecked native operators | P4 differs from shared part 0, Scalar operations. |
| `OrderedMap` | `Dict` | Keep the insertion cursor and both projections valid through finalizers. |
| unions with a tag | `Variant`, `union` | `Variant` has no test for several arms, and its tag changes when a union gets wider. An arm that cannot be copied cannot be moved out of a `union` (P9), whose layout Mojo calls unstable. |
| `Box` | `OwnedPointer` | `Optional` of it takes 16 bytes and not 8 (P9) |
| `Shared`, `Weak` | `ArcPointer` | A fallible final end must keep the block alive until all duties have run. |
| function and interface values | closures and traits of Mojo | A closure has a type of its own, so two cannot be stored in one field. A trait has no value that hides its type. |
| tasks, sequences, the loop | coroutines of Mojo | A task must release its inputs even if nobody awaits it. Mojo 1.3.0 offers no such close for an unawaited coroutine and fails to compile some nested awaits (P34). The loop of each thread owns delivery. |
| pattern engine | none in the native library | Use the common reader and the matcher of part 4 §13 for shared part 0, Language faults. |

### When to use Mojo's native async

Use one frame implementation today. For `await f()` record the point and the request before giving up control. On close, drive the checked close path to completion and report its last failure. A platform coroutine is a simpler replacement only if it also preserves eager start, no first generator step before demand, every delivery, reentry, early close before a first request, release order and close failure. Test the [nested and unawaited probes](https://github.com/tsoniclang/tsonic-mojo/blob/f91e8c3756b46a9af58c46ecdcc1ee8b7260f6f2/docs/design/measurements.md) (P34) on each toolchain change at `-O0` and `-O3`. Compare latency, allocation and code size. Change the implementation as a whole only after equivalence and cost review.

The affected code is `selection/frames`, `emit/types/{activation,frames,sequence}`, `emit/control/{suspend,resume,finalizer}`, `emit/slots/{field,home,point}`, `emit/frame`, `project/start` and `runtime/async`. The shared compiler gives suspension points, live places, background transfers and call identities. It has no Mojo frame layout.

For `send()` in Background register the handle. For `const t=send()` follow the end of `t`. Include work from handler ends in shutdown.

## 4. What the platform does not give

A wildcard origin is allowed only where the shared compiler, the emitter and the runtime together establish the property that Mojo stops checking. [Part 3, section 5](lld/03-loans-and-releases.md#5-rules-for-loans) names the check and test for each property. A missing guarantee blocks a release. Native code must uphold the contract of its declaration.

These differences are not reported by Mojo. Each has one owner here and tests of its own.

| Difference | What we do | Owner |
| --- | --- | --- |
| A late read in `a + bump(a)` can see the new a (P3). | Name the prepared value at its operation. | `emit/frame/source` |
| A product and a sum may fuse (P5). | Permit native default fusion and platform floating power under shared part 0, Where targets may differ. Disable reassociation. | `emit/values/number` |
| **An untracked origin keeps no backing alive** (P2). | Use a typed origin where possible. Bound wildcard use by G1–G7. Keep each required backing alive through the last supported use, including after waits. | `layout/loan` and `emit/slots/home` |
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
| `MOJO_EXPORT` | Shared `SelectionIssue` at the request or an incompatible native export. | command/target, selection/exports |
| MOJO_DEPENDENCY | A reached package needs a missing or incompatible native dependency. Report it at the package settings. | `command/describe`, part 6 |
| MOJO_VERSION | the installed Mojo is not the pinned one, or there is none | `command/describe` |

**Limits of the platform**

| Limit | Behaviour |
| --- | --- |
| no `goto` and no labels | a body that waits goes back to its place by skipping ([part 5](lld/05-tasks-and-threads.md#2-the-frame)), and a jump over several loops sets a truth value that is tested behind each loop between ([part 4](lld/04-functions.md#8-control-flow)) |
| a field cannot have a wildcard origin | a struct with loans has a parameter for each access ([part 3](lld/03-loans-and-releases.md#2-the-forms-of-a-loan)) |
| expressions can be nested 1000 deep | name a part before the next step would exceed depth 100 |
| finite native stack | ordinary user recursion is still bounded by the native stack. Use iterative traversal for deep [data](lld/03-loans-and-releases.md#9-deep-structures) and [parked request chains](lld/05-tasks-and-threads.md#6-closing) |
| native async lacks a verified disposal contract for this ABI | a native provider returns `Pending`. Do not describe an arbitrary native coroutine as a Tsonic task |
| a library function does not say whether it is safe | the program acknowledges the call, except for written rules and our list ([part 6](lld/06-libraries.md#6-facts)) |
| four shared libraries of Mojo are needed to run a program | they come with the package `mojo` |

The packaged commands support Linux x64 with glibc 2.38 or later and macOS on Apple silicon. The Mojo runtime uses system calls available on macOS 11.0. Node 26.13.1 for the launcher and bootstrap requires macOS 13.5. Mojo selects the native loop and lock at compile time. Check both systems on each release.

## 6. State

Native validation remains due. Provider coverage belongs to [node:](https://github.com/tsoniclang/node-mojo) and [js:](https://github.com/tsoniclang/globals-mojo).

## 7. Target access

Mojo chooses same-thread eager entry, inline completion for an already answered task and queued wakes otherwise. It runs main and drains background work until the first unaccepted failure. Then it closes a waiting main and all remaining tasks. It closes tasks and producers immediately on the owning thread. A failed iterator close supersedes the escaping body error. Use [part 5](lld/05-tasks-and-threads.md) for races and shutdown. Foreign errors enter as scalar text with their original message. Typed task and callable values retain their identities.

Use [part 1](lld/01-output.md) for sites. Locate link failures at first selected use and public field mismatches at the declaration. Preserve module and UTF-16 position. [Device execution](lld/09-kernels.md) requires a compatible Linux host. Mac supports CPU code only.

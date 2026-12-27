# High-level design

## 1. Task

The backend turns a checked `Program` of the shared compiler into modules of JavaScript, which Node loads as they are. `Program` is closed: no open type, no choice of an overload, no decision about ownership is left. The backend decides how a value is represented in JavaScript and how each operation is written. It never decides whether a program is right, when something is released, or whether something is copied, moved or lent.

The shared compiler evaluates static arguments and fixed extents, including calculations that depend on generic arguments. The target sees closed values. This includes the constants of each class application used in fields and method signatures. It never evaluates a size expression or fits its integer type.

**First condition: native first.** The backend uses the types, the memory, the scheduling, the threads, the errors and the calls of the platform. Nothing stands above native correctness and performance. It does not imitate another target. Where the platforms differ and the specification does not fix the result, the result of this platform is right, and a program must not rely on it. A form of our own exists only where the platform cannot give what the specification fixes, or for a technical reason that section 3 names.

Use a native form where it exists. Diagnose a known incompatible use during selection. Describe differences that depend on runtime information. Never add a second protocol solely to imitate another platform. Number operations use native results within the declared widths. The compatibility libraries share rounding decisions only.

For JavaScript this means:

| | Native |
| --- | --- |
| types | number, bigint, text, object literals, arrays, `Uint8Array`, `Map`, `Set`, `RegExp` |
| memory | objects of the engine; the garbage collector frees them |
| scheduling | the event loop; the outcome of a task arrives in a microtask, as after an `await` of JavaScript |
| threads | workers, `SharedArrayBuffer` and `Atomics` |
| errors | `throw` with an `Error` |
| calls | functions; an object is passed by reference |

**Second condition: the tools of the platform build.** The backend writes JavaScript: ordinary ES modules with standard source maps. The tools of JavaScript bundle and publish those modules. The [reader](lld/06-libraries.md) reads installed package types for direct imports. A native wrapper can expose operations whose types have no Tsonic form. The compiler makes no promise about a specific package or what it does when loaded or called.

**Libraries.** `node:` and `js:` name compatibility libraries with a provider for each target. They are separate from the language and compiler. On JavaScript the providers are `@tsonic/node-js` and `@tsonic/globals-js`. For example, `node:fs` names our library and `fs` names the module of Node ([part 6](lld/06-libraries.md#2-finding)).

**Installation.** The [command](lld/07-command.md) emits modules on Linux x64 and macOS on Apple silicon.
The launcher selects the native compiler. The host running the modules needs Node, independently of the compiler.

**Version.** Node 26 is supported from 26.13.1. Each later LTS line, starting with Node 28, is added after it passes the tests. The package declares the minimum `>=26.13.1` in `engines.node`. A supported runtime must have Unicode 17.0 for text and patterns.

The language is described in the [specification](https://github.com/tsoniclang/tsonic/blob/main/spec/current/README.md) of the shared compiler. "Part 14 of the specification" is its low-level design with this number, and "part 4" alone is a part of this design. The shared compiler is also called the frontend, in the names of files and in some sentences. Ids such as J9 are rows of the [measurements](measurements.md).

## 2. From Program to the native program

The JavaScript backend borrows [rows and layouts](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/00-core-and-program.md#7-program)
from `Program`. A [`Kind`](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/01-source-to-signatures.md#6-types)
identifies a position in the shared type vocabulary. Use its queries for
numeric domains and library families.

The [ES module exports](lld/01-output.md#6-names) keep the names selected
by each library root. A JavaScript caller uses those functions and the
passing conventions in the manifest. [TypeScript declarations](lld/01-output.md#typescript-callers-of-a-library)
describe the same calls without adding wrappers.

    Program -> exports and reach -> layout -> links and entry checks -> emit -> tree -> printer -> modules of JavaScript -> Node

| Step | Folder | Gives | Part |
| --- | --- | --- | --- |
| how each type and each loan is represented | `src/layout` | forms of JavaScript | [2](lld/02-values.md), [3](lld/03-loans-and-releases.md) |
| what is emitted, into which file, under which name, with which link | `src/selection` | links, modules, names | [1](lld/01-output.md#8-selection) |
| operations to statements | `src/emit` | a tree for each module | [3](lld/03-loans-and-releases.md), [4](lld/04-functions.md), [5](lld/05-tasks-and-threads.md) |
| JavaScript as data | `src/tree` | | [1](lld/01-output.md#4-tree) |
| text | `src/printer` | the text of each module | [1](lld/01-output.md#5-printer) |
| the order of the steps, start file, manifest | `src/project` | the files | [1](lld/01-output.md#9-files-of-a-build) |
| modules that a program gets if it uses them | `src/runtime` | | [1](lld/01-output.md#7-runtime) |
| reading npm packages | `libraries` | descriptions and links | [6](lld/06-libraries.md) |
| the command line | `command` | | [7](lld/07-command.md) |

The [tests](lld/08-tests.md) are part 8, and the [source maps](lld/09-source-maps.md) part 9.

    export function half(a: mut<int32>): int32 {        function half(a, a_key) {
        a = a / 2;                                           const $1 = a[a_key];
        return a;                                            a[a_key] = $1 / 2 | 0;
    }                                                        return a[a_key];
                                                         }

`/` needs no check for zero here, because `Program` says that it cannot fail. JavaScript has no reference to a number, so a loan for change of one is a base and a key.

**One compiler checks the ownership.** JavaScript knows no owner, so nothing checks the plan of releases or a loan again. The tests compare the output with interpreters of the language ([part 3](lld/03-loans-and-releases.md#11-tests)).

**The same structure as the other targets.** This backend is the reference for folder names and the [order of imports](lld/01-output.md#2-imports). The [module map](lld/01-output.md#modules) gives the responsibilities and public boundaries within each layer. Each test belongs to the subject it checks. The order in which `project` runs the steps follows their inputs. Selection starts with the exports and their reach. JavaScript computes layout before linking functions because their conversions depend on the forms of types.

## 3. Native forms

| Subject | Form | Reason | Part |
| --- | --- | --- | --- |
| instances | one function for each closed instance | the engine sees one kind of value in each function | [4](lld/04-functions.md#3-instances) |
| classes and records | an object literal with all fields in one order | one shape for all objects of a type | [2](lld/02-values.md#3-classes-and-records) |
| integers up to 32 bits, floats | number | native; `int64` and `uint64` are bigint, because a number cannot hold them | [2](lld/02-values.md#2-the-form-of-each-type) |
| absence | `null` | native; `undefined` marks empty storage | [2](lld/02-values.md#4-absence-and-unions) |
| fixed arrays and lists | an ordinary array; `Uint8Array` for bytes | small typed arrays take many times as long to make (J1) | [2](lld/02-values.md#5-fixed-arrays) |
| releases that a program can see | the plan of `Program`, with `finally` where an error can pass | the engine has no release at a fixed point | [3](lld/03-loans-and-releases.md#7-releases) |
| all other values | freed by the garbage collector | nobody can see when | [3](lld/03-loans-and-releases.md#10-what-the-platform-releases-by-itself) |
| a loan | the value or the object itself; a base and a key only if the place itself gets another value | objects are passed by reference already | [3](lld/03-loans-and-releases.md#2-the-forms-of-a-loan) |
| tasks | `async`, `await`, `Promise` | Node schedules continuations and reports background rejections | [5](lld/05-tasks-and-threads.md) |
| async sequences | `async function*`, `for await` | native iteration, including its closing order | [5](lld/05-tasks-and-threads.md#8-async-sequences) |
| function values | arrows | native | [4](lld/04-functions.md#6-function-values) |
| tests of the language | written in place, only the failure is a call | faster than a helper function (J10) | [4](lld/04-functions.md#11-errors) |
| patterns | `RegExp` | native; its text is checked by the rules of the language before | [4](lld/04-functions.md#13-regular-expressions) |
| the runtime | source files that are copied | they can be read, and only those that are used are there | [1](lld/01-output.md#7-runtime) |

**Forms of our own**

| Own form | Native type not used | Reason |
| --- | --- | --- |
| a list of `uint8` as `{ data, count }` | `Uint8Array` | a typed array cannot grow |
| a slice as `{ data, start, count }` | `subarray`, `slice` | an ordinary array has no view of a part |
| an entry of a map as `{ key, value }` | the value in the `Map` | a loan of the value for change needs a place (J8) |
| an interface value as an object with a table | the object itself | an object literal has no methods, and two classes can have one form. A constructor gives the engine a class to recognise (J9). |
| a union with a tag, where members look the same | the bare value | `typeof` cannot tell `int32` from `float64` |
| `compareText` | `<` on texts | The specification orders by characters, JavaScript by units of UTF-16. |
| `Position` as `{ text, at }` | a number | a position of another text has to fail |
| `Shared`, `Weak` with a count | references of the engine | the release of the last owner has to run at once |

## 4. What the platform does not give

| Difference | What we do | Owner |
| --- | --- | --- |
| **No integers of a fixed width.** `a + b` of two `int32` can leave the range. | the wrapping of the type, or a test if the operation can fail | `emit/values/number` |
| **No reference to a variable.** | a variable whose place is lent for a new value is an array with one element | `layout/loans/addresses`, `emit/frame/storage` |
| **An error while closing a synchronous generator passes the surrounding handlers.** | mark only affected synchronous yields and handlers | `emit/control/closing` |
| **Threads share only bytes.** | a `Mutex` that can come to another thread is in shared memory if its value has a fixed size. Any other one is an ordinary object that cannot be posted. | `layout/counts`, `layout/model/memory`, `emit/adapters/memory` |
| **A text can contain half of a surrogate pair.** | it is refused where it comes in | `runtime/library` |
| **The letters depend on the version of Node.** | emit the native case methods and require Unicode 17.0 in the platform tests | `emit/values/text`, `test/runtime/text/letters.test.mjs` |
| **`import()` calls a function with the name `then`.** | an export with this name is refused | `selection/exports` |
| **A `RegExp` keeps a place inside.** | it is set before each search | `runtime/pattern` |
| **The native stack ends.** The specification promises that a chain of values of any length is released. | the release of a type that can own another value of its type is a loop with a list of pending work | `emit/releases/unwind`, `runtime/release` |
| **An error names places of the output.** | each module has a source map, and the start file switches them on | `printer/mapping`, `project/start` |

## 5. Limits and refusals

[Part 5](lld/05-tasks-and-threads.md#6-closing) specifies JS_ASYNC01 for an ordinary release of an unconsumed task, JS_ASYNC02 for a value that promise resolution would assimilate, and JS_ASYNC03 for an unstarted async generator with input cleanup. Selection reads the common ownership facts. A background transfer is explicit in core.

What the backend cannot translate ends with a code, a message and the place in the source. An internal error is a defect of the compiler and never the answer to a correct program.

| Code | When | Owner |
| --- | --- | --- |
| JS_EXPORT | invalid selection, name conflict, reserved `then` or ambiguous union at the boundary | `selection/exports`, `selection/entries` |
| JS_PROVIDER | a function without a body has no link, two links, or one that does not fit; its library has changed; a native file does not export it; a class of the category `owner` would hold a value with a release, or is `Copyable` | `selection/library`, `selection/owners`, `command/links` |
| JS_ASYNC01, JS_ASYNC02, JS_ASYNC03 | a task, a value or an async sequence that native promises and async generators cannot carry | `selection/async` |
| JS_LIMIT | something is nested too deep | `emit/control/depth`, `emit/frame/link`, `emit/values/constant` |
| JS_INTERNAL | a mistake in this repository. The message has the function or the constant that was written, and the type if it was a function for a type. | `emit/module` |

The messages are in [part 1](lld/01-output.md#8-selection). `emit` handles every operation, and the compiler checks that no case is missing. Every `Call` in a program has a closed target. A call through an interface that no class has gets the name `member_N` in the table, and it never runs because no value of the interface can exist.

**What is nested too deep**

Three limits are reported as `JS_LIMIT`, with a place in the source. Nothing of the module is printed then.

| Message | Case | Measured |
| --- | --- | --- |
| Statements are nested too deep | more than 384 blocks of core inside each other. The body of a closure is inside the block that builds it. | in `emit/control/depth`, before the function is written, because `emit/body` and the printer both recurse over blocks. It goes over the operations with a list, so the depth does not matter there. The place is the operation that contains the first block that is too deep. |
| Types are nested too deep | more than 256 functions for types that call each other | in `emit/frame/link`. A function that a body asks for has the depth 1, and one that another type function asks for first has one more than that. A type that was asked for before keeps its depth, so a recursive type is not affected. The place is the function whose body asked first. |
| Constant is nested too deep | more than 256 values with parts inside each other in one constant | in `emit/values/constant` while it is built. The place is the function or the constant that uses it. |

The parser accepts 128 levels, but a chain of `else if` is one block deeper for each test, and a constant that the compiler evaluated can have any depth. A test writes and runs functions with the largest depth. Closures need the most stack: 512 of them inside each other took about 70 % of the default stack of Node (J12), so the limit is lower.

An expression has no limit, because a part of it gets a name.

**Limits of the platform**

| Limit | Behaviour |
| --- | --- |
| the native stack ends at some depth | a `RangeError` of JavaScript, for calls, for the copy of a long chain, and for nested synchronous generator closes. The specification leaves both to the platform. A release does not depend on the stack ([part 3](lld/03-loans-and-releases.md#9-deep-structures)). |
| a number cannot hold every `int64` | bigint, which is slower |
| a library does not say whether it keeps or changes a list | lists and bytes are copied in both directions ([part 6](lld/06-libraries.md#5-forms)) |

## 6. State

The other parts describe the finished backend. This table says what exists. `test/cases/cases.test.mjs` runs every shared case that has calls, and allows no refusal except those of exports.

| Part of the specification | Built | Not built |
| --- | --- | --- |
| numbers, truth values ([VALUES](https://github.com/tsoniclang/tsonic/blob/main/spec/current/VALUES.md)) | all operations with their checks | |
| functions, classes, ownership, unions, generics ([2](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/02-functions.md), [3](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/03-ownership.md), [4](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/04-unions.md), [5](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/05-generics.md)) | everything | |
| closures, constants, errors ([6](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/06-closures.md), [7](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/07-evaluation.md), [8](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/08-failure.md)) | everything | |
| tasks, threads ([9](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/09-concurrency.md)) | everything | |
| sequences, async sequences, `Unknown` ([15](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/15-iteration-and-async.md)) | everything | |
| modules, targets, libraries ([13](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/13-modules.md), [16](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/16-our-libraries.md)) | everything | |
| descriptions ([14](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/14-descriptions.md)) | the reader for npm packages, native files | a class with type parameters that the caller chooses, plain data with parts that are not copied, and the other forms that [part 6](lld/06-libraries.md#the-limits-of-the-reader) names. They are left out with the reason. What section 11 of the specification lists for other targets is not needed here. |
| arrays, lists, slices, text, maps ([17](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/17-arrays.md), [18](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/18-text-and-maps.md)) | everything | |
| patterns, records, destructuring ([19](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/19-regular-expressions.md), [20](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/20-records-and-patterns.md)) | everything | |
| command ([21](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/21-command.md)) | everything | |
| `ast`, `code` ([22](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/22-ast.md), [23](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/23-code.md)) | everything. Nothing of `ast` reaches a backend. | |

`export *`, the spread of a record and a loop that waits need nothing here, because the core has only operations that are there already. What is left to do is on the page [work](../work.md).

## 7. Target access

The shared compiler binds [attributes](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/target-access/27-attributes.md)
and checks [conditions](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/14-descriptions.md#4-facts) on bodies and interface methods.
For each [subscript](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/target-access/28-access.md) use `Bound.check(test)`.
`--test` applies to all modules. It restores checks for acknowledged subscripts and proves no bound.
The packages own [CPU vectors](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/target-access/29-simd.md)
and [storage and pointers](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/target-access/30-memory.md).

JavaScript preserves source evaluation order when it writes [record keys in layout order](lld/02-values.md).
The [loop emitter](lld/04-functions.md) can walk a whole borrowed list directly when the checked traversal
has the required private slots. Neither choice changes which reads or effects occur.
Use `JS_ATTR` for a marker that JavaScript cannot represent. Node provides no native vector operations
for this API. Its typed arrays support portable vector code but a plain loop is faster.
The target has no raw addresses. JavaScript checks kernels and its host provider reports no GPU devices. Mojo can execute kernels on supported Linux hardware. C# and Rust reject GPU imports.

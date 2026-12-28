# High-level design

## 1. Task

[Part 0](../../../tsonic/spec/current/lld/program/checked-program.md) (P0) defines meaning. [Part 24](../../../tsonic/spec/current/lld/24-native-targets.md) (P24) defines what this target may ask. The writer takes their immutable rows and selection to ES modules for Node. Missing required answers are internal errors.

**Native forms.** Use the platform directly where it implements the checked behavior. Otherwise state which observable difference needs the extra code. For wrapping `n+1` on int32, `(n+1)|0` restores the width. For a flat text result used immediately, `a+b` needs no helper. Diagnose a missing native capability at the operation that needs it.

The following facilities provide those forms.

| | Native |
| --- | --- |
| types | number, bigint, text, object literals, arrays, `Uint8Array`, `Map`, `Set`, `RegExp` |
| memory | objects of the engine; the garbage collector frees them |
| scheduling | the event loop; the outcome of a task arrives in a microtask, as after an `await` of JavaScript |
| threads | Node workers, `SharedArrayBuffer` and `Atomics`. Dedicated start, join and pooled jobs require an unavailable runtime provider. |
| errors | `throw` with an `Error` |
| calls | functions; an object is passed by reference |

**Output.** Write ES modules with standard source maps. Node runs them directly. Standard JS tools can bundle them. Source and generated files remain separate. The [reader](lld/06-libraries.md) reads installed package types for direct imports. A native wrapper can expose operations whose types have no Tsonic form. The compiler makes no promise about a specific package or what it does when loaded or called.

**Libraries.** `node:` and `js:` name compatibility libraries with a provider for each target. They are separate from the language and compiler. On JavaScript the providers are `@tsonic/node-js` and `@tsonic/globals-js`. For example, `node:fs` names our library and `fs` names the module of Node ([part 6](lld/06-libraries.md#2-finding)).

**Installation.** The [command](lld/07-command.md) emits modules on Linux x64 and macOS on Apple silicon.
The launcher selects the native compiler. The host running the modules needs Node, independently of the compiler.

**Version.** Node 26 is supported from 26.13.1. Each later LTS line, starting with Node 28, is added after it passes the tests. The package declares the minimum `>=26.13.1` in `engines.node`. A supported runtime must have Unicode 17.0 for text and patterns.

Unqualified part numbers are local. J refers to [measurements](https://github.com/tsoniclang/tsonic-js/blob/515e95c57f460c190062237d6a630383fcd73876/docs/design/measurements.md).

## 2. From Program to the native program

Read P24 selection and P0 body rows. Scope local ids to their body.
Choose a native form from the closed type, access and operation. Walk
reached rows with their checked starts. A release can be the only user
of a binding. Keep its origin even if several instances share a span.

The [ES module exports](lld/01-output.md#6-names) keep the names selected
by each library root. A JavaScript caller uses those functions and the
passing conventions in the manifest. [TypeScript declarations](lld/01-output.md#typescript-callers-of-a-library)
describe the same calls without adding wrappers.

    Program + choices → selection → JS layout and bindings → tree → text and maps

| Step | Folder | Gives | Part |
| --- | --- | --- | --- |
| how each type and each loan is represented | `src/layout` | forms of JavaScript | [2](lld/02-values.md), [3](lld/03-loans-and-releases.md) |
| native names, files, links and boundary checks for the selected rows | `src/selection` | ES bindings | [1](lld/01-output.md#8-selection) |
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

**Control.** Keep structured JS. Native `finally` can carry `return x`. Hold a result explicitly if losing it needs code. Keep the checked destination even if every intervening release is free. [Part 3](lld/03-loans-and-releases.md) maps actions to visible work.

**Iteration.** [Part 4](lld/04-functions.md#9-loops-over-values) switches on `request(loop)`. Write a native element, entry, scalar or producer loop. An ordinary loop stays ordinary. No scan for cursor patterns. Use native suspension subject to [part 5](lld/05-tasks-and-threads.md).

**Growth.** [Part 2](lld/02-values.md) uses engine strings and ordinary list storage. At `Replace` with `canGive`, concatenate natively or grow unique storage. Otherwise emit ordinary copying and construction.

**Structure.** The [module map](lld/01-output.md#modules) fixes public boundaries and the [order of imports](lld/01-output.md#2-imports). Layout precedes binding validation because conversions use layout. The printer sees JavaScript and source marks only. Each test belongs to the subject it checks.

## 3. Native forms

| Subject | Form | Reason | Part |
| --- | --- | --- | --- |
| instances | one function or method for each closed instance | each function has one closed signature | [4](lld/04-functions.md#3-instances) |
| classes and records | [private classes](lowering.md#1-private-classes) or plain data with fixed field order | one shape for all objects of a type | [2](lld/02-values.md#3-classes-and-records) |
| integers up to 32 bits, floats | number | native; `int64` and `uint64` are bigint, because a number cannot hold them | [2](lld/02-values.md#2-the-form-of-each-type) |
| absence | `null` | native; `undefined` marks empty storage | [2](lld/02-values.md#4-absence-and-unions) |
| fixed arrays and lists | fixed bytes and float16 use typed arrays, byte lists use the form below, others use arrays | J1 and rounding at store | [2](lld/02-values.md#5-fixed-arrays) |
| releases that a program can see | the plan of `Program`, with `finally` where an error can pass | the engine has no release at a fixed point | [3](lld/03-loans-and-releases.md#7-releases) |
| all other values | freed by the garbage collector | nobody can see when | [3](lld/03-loans-and-releases.md#10-what-the-platform-releases-by-itself) |
| a loan | direct read value or stable base and key | a change needs an address even across a call | [3](lld/03-loans-and-releases.md#2-the-forms-of-a-loan) |
| tasks | `async`, `await`, `Promise` | Node schedules continuations and observers consume late outcomes | [5](lld/05-tasks-and-threads.md) |
| async sequences | `async function*`, guarded inputs only for `Start.closed` work | native request queue | [5](lld/05-tasks-and-threads.md) |
| function values | arrows | native | [4](lld/04-functions.md#6-function-values) |
| tests of the language | written in place, only the failure is a call | one local branch on the ordinary path (J10) | [4](lld/04-functions.md#11-errors) |
| patterns | `RegExp` | native; its text is checked by the rules of the language before | [4](lld/04-functions.md#13-regular-expressions) |
| the runtime | source files that are copied | they can be read, and only those that are used are there | [1](lld/01-output.md#7-runtime) |

**Forms of our own**

| Own form | Native type not used | Reason |
| --- | --- | --- |
| a flat list of `uint8` as `{ data, count }` | `Uint8Array` | a typed array cannot grow |
| a slice as `{ data, start, count }` | `subarray`, `slice` | an ordinary array has no view of a part |
| an entry of a map as `{ key, value }` | the value in the `Map` | a loan of the value for change needs a place (J8) |
| an [incompatible delivery](lowering.md#4-interface-delivery) as an object with a table | the object itself | an object literal has no methods, and two classes can have one form. A constructor gives the engine a class to recognise (J9). |
| a union with a tag, where members look the same | the bare value | `typeof` cannot tell `int32` from `float64` |
| `compareText` | `<` on texts | The specification orders by characters, JavaScript by units of UTF-16. |
| `Position` as `{ text, at }` | a number | a position of another text has to fail |
| `Shared`, `Weak` with a count | references of the engine | the release of the last owner has to run at once |

## 4. What the platform does not give

| Difference | What we do | Owner |
| --- | --- | --- |
| **No integers of a fixed width.** `a + b` of two `int32` can leave the range. | emit the chosen arithmetic policy and its checks | `emit/values/number` |
| **No reference to a variable.** | a variable whose place is lent for a new value is an array with one element | `layout/loans/addresses`, `emit/frame/storage` |
| **An error thrown by a finalizer during generator return could enter a surrounding JS catch.** | pass a propagating close error through native catches according to its selected transfer | `emit/releases/routes` |
| **Threads share only bytes.** | use shared storage when its layout supports transfer. Refuse a required crossing that would duplicate the lock. | `layout/counts`, `layout/model/memory`, `emit/adapters/memory` |
| Foreign errors may have lone surrogates. | capture at P0 delivery, including rejecting await | runtime/library |
| **The letters depend on the version of Node.** | emit the native case methods and require Unicode 17.0 in the platform tests | `emit/values/text`, `test/runtime/text/letters.test.mjs` |
| **`import()` calls a function with the name `then`.** | an export with this name is refused | `selection/exports` |
| **A `RegExp` keeps a place inside.** | it is set before each search | `runtime/text/pattern.mjs` |
| **The native stack ends.** The specification promises that a chain of values of any length is released. | the release of a type that can own another value of its type is a loop with a list of pending work | `emit/releases/unwind`, `runtime/release.mjs` |
| **An error names places of the output.** | each module has a source map, and the start file switches them on | `printer/mapping`, `project/start` |

## 5. Limits and refusals

Follow P0 “Where targets may differ”. Use separate arithmetic and native power (part 4), Node scheduling and native iterator queues (part 5). Before first request, execute `Start.closed` even on exceptional loss. Guard only producers with observable input ends.

What the backend cannot translate ends with a code, a message and the place in the source. An internal error is a defect of the compiler and never the answer to a correct program.

| Code | When | Owner |
| --- | --- | --- |
| JS_EXPORT | unsafe dynamic import, hidden tag or no public result end | selection/exports, selection/entries |
| JS_PROVIDER | missing, duplicate or incompatible binding, public field mismatch, unsupported owner copy or end | `selection/library`, `selection/owners`, `command/links` |
| JS_ASYNC01, JS_ASYNC02 | unsupported task handling or promise assimilation | selection/async |
| JS_ATTR | unsupported marker at its use | `selection` |
| JS_LIMIT | more than 384 nested body blocks including closures (successive alternatives share one level), or 256 nested aggregate or filled constants | `emit/control/depth`, `emit/values/constant` |
| JS_INTERNAL | a mistake in this repository. The message has the function or the constant that was written, and the type if it was a function for a type. | `emit/module` |

Use P24 `siteOf` for the refusal and optional related site. Locate missing capabilities at use, attributes at markers and public conflicts at exports. Part 1 covers provider errors. Ignore valid unused rows.

Queue helper requests without a depth limit. Bind long expressions in steps in evaluation order with their marks. Follow a chain of alternatives iteratively, including the cases of one flat switch. Keep recursive writing of nested blocks, closures and constants within the stated bounds. Refuse deeper input at its source position with JS_LIMIT. Generate iterative release for recursive values. Resource exhaustion belongs to P0 assumptions. Guard count growth before changing storage. On overflow terminate the current execution without throwing through JavaScript handlers or running cleanup. In a worker this ends the worker. The parent that started it owns the host process.

## 6. Scope

Parts 1–5 implement the vocabulary of P0 and P24. Part 6 covers the separate provider reader and adapters. Part 7 packages the command. Parts 8 and 9 cover tests and source attribution. The two writing limits in section 5 apply to the JavaScript target. They do not restrict the length of a chain of types or values.

## 7. Target access

Use attributes by subject and position (part 1). Use the given access tests (part 4). Keep source evaluation order when laying out records. Emit the host program and omit device code (shared part 25). Device discovery returns null or an empty list. Report a required raw address at the provider use (part 6).

The shared frontend checks authored native declarations and reader facts.
The JavaScript target links the selected external operation by checked id.
The [command](lld/07-command.md#88-native-declarations-in-source) packages
the source with its attributes and verifies that same source on installation.

The JavaScript runtime executes scoped bodies synchronously and accepts
condition notifications. A reached scoped launch or synchronous condition
wait requires a provider and gives `JS_PROVIDER` on this target. See
[part 5](lld/05-tasks-and-threads.md#scoped-bodies-and-condition-notifications).

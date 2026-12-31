# High-level design

[The module contracts](hld/01-output.md#1-directory-structure) describe responsibilities and permitted dependencies. The [low-level design](lld/) records TypeScript signatures under the same paths as `src` and `command`. Check both folders as one component so that relative imports between them keep their meaning.

## 1. Task

[The checked program](../../shared/design/HLD.md#5-core-program) (P0) defines meaning. [The target interface](../../shared/design/hld/writers.md) (P24) defines what this target may ask. The writer takes their immutable rows and selection to ES modules for Node. Missing required answers are internal errors.

**Native forms.** Use the platform directly where it implements the checked behavior. Otherwise state which observable difference needs the extra code. For wrapping `n+1` on int32, `(n+1)|0` restores the width. For a flat text result used immediately, `a+b` needs no helper. Diagnose a missing native capability at the operation that needs it.

The following facilities provide those forms.

| | Native |
| --- | --- |
| types | number, bigint, text, object literals, arrays, typed arrays and cells |
| memory | objects of the engine; the garbage collector frees them |
| scheduling | the event loop; the outcome of a task arrives in a microtask, as after an `await` of JavaScript |
| threads | Node workers, `SharedArrayBuffer` and `Atomics`. Link reached jobs through their ordinary external contracts. |
| errors | `throw` with an `Error` |
| calls | functions; an object is passed by reference |

**Output.** Write ES modules with standard source maps. Node runs them directly. Standard JS tools can bundle them. Source and generated files remain separate. The [reader](hld/06-libraries.md) reads installed package types for direct imports. A native wrapper can expose operations whose types have no Tsonic form. The compiler makes no promise about a specific package or what it does when loaded or called.

**Libraries.** `node:` and `js:` name compatibility libraries with a provider for each target. They are separate from the language and compiler. On JavaScript the providers are `@tsonic/node-js` and `@tsonic/globals-js`. For example, `node:fs` names our library and `fs` names the module of Node ([part 6](hld/06-libraries.md#2-finding)).

**Installation.** The [command](hld/07-command.md) emits modules on Linux x64 and macOS on Apple silicon.
The launcher selects the native compiler. The host running the modules needs Node, independently of the compiler.

**Version.** Node 26 is supported from 26.13.1. Each later LTS line, starting with Node 28, is added after it passes the tests. The package declares the minimum `>=26.13.1` in `engines.node`.

Unqualified part numbers are local. J refers to [measurements](measurements.md).

## 2. From Program to the native program

Pass `mut<Assembly>` and the requested choices to shared selection once. Read the checked Program and `selection.facts` for global decisions. For each definition obtain `selection.body(number, domain)`. Use its signature and bindings, project cleanup once and write the root in source order. The five reads are binding, statement, expression, event and cleanup. Keep ids local to the stamped body. Preserve an end's origin even when it is the only use of a binding.

The [writer design](hld/LLD.md), [answer table](hld/answers.md), [file inventory](hld/inventory.md) and [worked output](hld/readings.md) describe that same path.

The [ES module exports](hld/01-output.md#6-names) keep the names selected
by each library root. A JavaScript caller uses those functions and the
passing conventions in the manifest. [TypeScript declarations](hld/01-output.md#typescript-callers-of-a-library)
describe the same calls without adding wrappers.

    Assembly + choices → selection → JS layout and bindings → tree → text and maps

| Step | Folder | Gives | Part |
| --- | --- | --- | --- |
| how each type and each loan is represented | `src/layout` | forms of JavaScript | [2](hld/02-values.md), [3](hld/03-loans-and-releases.md) |
| native names, files, links and boundary checks for the selected rows | `src/selection` | ES bindings | [1](hld/01-output.md#8-selection) |
| typed bodies to native routines | `src/emit` | a tree for each module | [3](hld/03-loans-and-releases.md), [4](hld/04-functions.md), [5](hld/05-tasks-and-threads.md) |
| JavaScript as data | `src/tree` | | [1](hld/01-output.md#4-tree) |
| text | `src/printer` | the text of each module | [1](hld/01-output.md#5-printer) |
| the order of the steps, start file, manifest | `src/project` | the files | [1](hld/01-output.md#9-files-of-a-build) |
| modules that a program gets if it uses them | `src/runtime` | | [1](hld/01-output.md#7-runtime) |
| reading npm packages | `reader` | descriptions and links | [6](hld/06-libraries.md) |
| the command line | `command` | | [7](hld/07-command.md) |

The [tests](hld/08-tests.md) are part 8, and the [source maps](hld/09-source-maps.md) part 9.

    export function half(a: mut<int32>): int32 {        function half(a, a_key) {
        a = a / 2;                                           const $1 = a[a_key];
        return a;                                            a[a_key] = $1 / 2 | 0;
    }                                                        return a[a_key];
                                                         }

`/` needs no check for zero here, because the selected divisor check is proved. JavaScript has no reference to a number, so a loan for change of one is a base and a key.

**Control.** Keep structured JS. A native `finally` preserves a pending return, break or continue from the protected body. A return, break or continue cannot leave a finalizer, even in unreachable code. An error or throwing call in the finalizer replaces the pending transfer and releases a displaced owner. An await in a finalizer keeps its ordinary suspension under CLOSE01. A yield in a finalizer is refused by FINALLY02 unless it belongs to another function, including in an async sequence and on an unreachable path. Yields in protected bodies and handlers keep their ordinary suspension. Hold a result explicitly if losing it needs code. Keep the checked destination even if every intervening release is free. [Part 3](hld/03-loans-and-releases.md) maps actions to visible work.

**Iteration.** [Part 4](hld/04-functions.md#9-loops-over-values) reads `Traversal.protocol`. Use a native element, scalar or producer loop when its delivery, failure and close agree. A user cursor advances by the supplied call.

**Growth.** [Part 2](hld/02-values.md) uses native strings and lists. Only an `Event.giveTo` naming the enclosing store allows growth of private list storage there. Otherwise copy.

**Structure.** The [module map](hld/01-output.md#modules) fixes public boundaries and the [order of imports](hld/01-output.md#2-imports). Layout precedes binding validation because conversions use layout. The printer sees JavaScript and source marks only. Each test belongs to the subject it checks.

## 3. Native forms

| Subject | Form | Reason | Part |
| --- | --- | --- | --- |
| instances | one function or method for each closed instance | each function has one closed signature | [4](hld/04-functions.md#3-instances) |
| classes and records | [private classes](hld/02-values.md#private-classes) or plain data with fixed field order | one shape for all objects of a type | [2](hld/02-values.md#3-classes-and-records) |
| integers up to 32 bits, floats | number | native; 64-bit and 128-bit integers use bigint to preserve every bit | [2](hld/02-values.md#2-the-form-of-each-type) |
| absence | `null` | native; `undefined` marks empty storage | [2](hld/02-values.md#4-absence-and-unions) |
| fixed arrays and lists | fixed bytes and float16 use typed arrays, byte lists use the form below, others use arrays | J1 and rounding at store | [2](hld/02-values.md#5-fixed-arrays) |
| releases that a program can see | the plan of `Program`, with `finally` where an error can pass | the engine has no release at a fixed point | [3](hld/03-loans-and-releases.md#7-releases) |
| all other values | freed by the garbage collector | nobody can see when | [3](hld/03-loans-and-releases.md#10-what-the-platform-releases-by-itself) |
| a loan | direct read value or stable base and key | a change needs an address even across a call | [3](hld/03-loans-and-releases.md#2-the-forms-of-a-loan) |
| tasks | `async`, `await`, `Promise` | Node schedules continuations and observers consume late outcomes | [5](hld/05-tasks-and-threads.md) |
| async sequences | `async function*`, guarded inputs only for the closed path of `SelectedBody.initial` work | native request queue | [5](hld/05-tasks-and-threads.md) |
| function values | arrows | native | [4](hld/04-functions.md#6-function-values) |
| tests of the language | written in place, only the failure is a call | one local branch on the ordinary path (J10) | [4](hld/04-functions.md#11-errors) |
| the runtime | source files that are copied | they can be read, and only those that are used are there | [1](hld/01-output.md#7-runtime) |

**Forms of our own**

| Own form | Native type not used | Reason |
| --- | --- | --- |
| a flat list of `uint8` as `{ data, count }` | `Uint8Array` | a typed array cannot grow |
| a slice as `{ data, start, count }` | `subarray`, `slice` | an ordinary array has no view of a part |
| an [incompatible delivery](hld/04-functions.md#interface-delivery) as an object with a table | the object itself | an object literal has no methods, and two classes can have one form. A constructor gives the engine a class to recognise (J9). |
| a union with a tag, where members look the same | the bare value | `typeof` cannot tell `int32` from `float64` |

## 4. What the platform does not give

| Difference | What we do | Owner |
| --- | --- | --- |
| **No integers of a fixed width.** `a + b` of two `int32` can leave the range. | restore integer width and check the divisor and shift count where required | `emit/values/number` |
| **No reference to a variable.** | a variable whose place is lent for a new value is an array with one element | `layout/loans/forms`, `emit/frame/bindings` |
| **An error thrown by a finalizer during generator return could enter a surrounding JS catch.** | pass a propagating close error through native catches according to its selected transfer | `emit/statements/exits` |
| **Threads share only bytes.** | Keep Word identity in shared typed storage. Refuse an unsupported payload at the reached crossing. | `emit/values/word`, `selection/native` |
| Foreign errors may have lone surrogates. | capture at P0 delivery, including rejecting await | runtime/library |
| **`import()` calls a function with the name `then`.** | an export with this name is refused | `selection/exports` |
| **The native stack ends.** The specification promises that a chain of values of any length is released. | the release of a type that can own another value of its type is a loop with a list of pending work | `emit/cleanup/unwind`, `runtime/release.mjs` |
| **An error names places of the output.** | each module has a source map, and the start file switches them on | `printer/mapping`, `project/start` |

## 5. Limits and refusals

Follow the permitted target differences. Use separate arithmetic and native power (part 4), Node scheduling and native iterator queues (part 5). Before first request, execute the closed path of `SelectedBody.initial` even on exceptional loss. Guard only producers with observable input ends.

What the backend cannot translate ends with a code, a message and the place in the source. An internal error is a defect of the compiler and never the answer to a correct program.

| Code | When | Owner |
| --- | --- | --- |
| JS_EXPORT | unsafe dynamic import, hidden tag or no public result end | selection/exports, selection/entries |
| JS_PROVIDER | missing, duplicate or incompatible binding, public field mismatch, unsupported owner copy or end, required device code or raw address | `selection/library`, `selection/owners`, `selection/failure`, `command/links` |
| JS_ASYNC01, JS_ASYNC02 | unsupported task handling or promise assimilation | selection/async |
| JS_ATTR | unsupported marker at its use | `selection` |
| JS_LIMIT | more than 384 nested body blocks including closures (successive alternatives share one level), or 256 nested aggregate or filled constants | `emit/statements/statement`, `emit/values/constant` |
| JS_INTERNAL | a mistake in this repository. The message has the function or the constant that was written, and the type if it was a function for a type. | `emit/module` |

Use the supplied `SourceSite` and optional related site. For a program origin outside a body use `siteOf`. Locate missing capabilities at use, attributes at markers and public conflicts at exports. Part 1 covers provider errors. Ignore valid unused rows.

Queue helper requests without a depth limit. Bind long expressions in steps in evaluation order with their marks. Follow a chain of alternatives iteratively, including the cases of one flat switch. Keep recursive writing of nested blocks, closures and constants within the stated bounds. Refuse deeper input at its source position with JS_LIMIT. Generate iterative release for recursive fields, lists, unions, interfaces and captures. Hooks such as those of Rc, Arc and Map release their contents through ordinary nested calls. Resource exhaustion belongs to P0 assumptions. Guard count growth before changing storage. On overflow terminate the current execution without throwing through JavaScript handlers or running cleanup. In a worker this ends the worker. The parent that started it owns the host process.

## 6. Scope

Parts 1–5 implement the vocabulary of P0 and P24. Part 6 covers the separate provider reader and adapters. Part 7 packages the command. Parts 8 and 9 cover tests and source attribution. The two writing limits in section 5 apply to the JavaScript target. They do not restrict the length of a chain of types or values.

## 7. Target access

Use attributes by subject and position (part 1). Use the given access tests (part 4). Keep source evaluation order when laying out records. Emit the host program and omit device code (the device contract). Device discovery returns null or an empty list. Report a required raw address at the provider use (part 6).

The shared frontend checks authored native declarations and reader facts.
The JavaScript target links the selected external operation by checked id.
The [command](hld/07-command.md#88-native-declarations-in-source) packages
the source with its attributes and verifies that same source on installation.

## 8. Writer boundary

Follow [the writer interface](../../shared/design/hld/writers.md).
[Part 10](hld/10-machine.md) owns the JavaScript instructions for `MachineTarget`.
Only a project with a `launch` input admits a private driver module. Use the
selected start or call a synchronous main directly. A package supplies ordinary data, methods, callbacks and cleanup. A declared name
never changes the representation or chooses a helper. A declaration file supplies
types only. When an authored native declaration binds a JavaScript export, the declaration owns its types and effects. The reader checks the JavaScript export, its members and arities. A direct JavaScript import needs a TypeScript declaration. The command must resolve an executable binding for each reached
external before writing output.

# 1. Output

How the output is described as data, printed, named and put into files. The parts [2](02-values.md) to [5](05-tasks-and-threads.md) say what each form of the language becomes.

    Program + choices → selection → JS layout and bindings → tree → text and maps
    project runs these steps and gives the files and the manifest

Imports of a public file of the compiler use its path below `src`, prefixed with `@` and without the extension. The module map below fixes the JS boundaries. The build keeps the order of compiler roots when their paths change.

Another backend repeats the folders. It has its own tree and printer, because those describe its target language.

## 1. Directory structure

### Modules

A path identifies one module and the files directly in its folder. A layer is the first folder under `src`, or the first folder of a companion tool. The import column lists only modules in the same layer. Section 2 gives the order between layers. A cross-module import, including a type import or re-export, uses one of the other module's public files. Public names in this table are relative to their module. No file or module imports in a cycle.

| Module folder | Owns | May import within layer | Public files | Part | Tests |
| --- | --- | --- | --- | --- | --- |
| `src/tree` | JavaScript data, names, marks and precedence | — | `binding.ts`, `block.ts`, `expression.ts`, `intrinsic.ts`, `literal.ts`, `mark.ts`, `module.ts`, `operator.ts`, `precedence.ts`, `routine.ts`, `rows.ts`, `run.ts`, `statement.ts`, `tree.ts` | 1 | `test/output/printer` |
| `src/runtime/collections` | storage and element access in collections | `src/runtime` | `array.mjs`, `bytes.mjs`, `map.mjs`, `slice.mjs` | 2 | `test/runtime/collections` |
| `src/runtime/text` | text operations, positions and matching against a parsed pattern | `src/runtime`, `src/runtime/numbers` | `pattern-text.mjs`, `pattern.mjs`, `position.mjs`, `text.mjs` | 2 | `test/runtime/text` |
| `src/runtime/sharing` | synchronization and atomic owner counts across threads | `src/runtime` | `atomic.mjs`, `mutex-worker.mjs`, `mutex.mjs`, `shared-worker.mjs`, `shared.mjs` | 5 | `test/runtime/sharing` |
| `src/runtime/numbers` | target rounding, exponentiation and 128-bit storage | — | `power.mjs`, `round.mjs`, `wide.mjs` | 2 | `test/runtime/numbers`, `test/runtime/wide.test.mjs` |
| `src/runtime/async` | library conversions, iteration and promise observation | `src/runtime` | `iterable.mjs`, `library.mjs` | 5 | `test/runtime/async` |
| `src/runtime` | the runtime dependency closure and the common release and fault protocol | — | `catalog.ts`, `fault.mjs`, `files.ts`, `release.mjs` | 1 | `test/runtime` |
| `src/printer` | rendering JavaScript and recording source positions | — | `module.ts`, `words.ts`, `writer.ts` | 1, 9 | `test/output/printer` |
| `src/layout/model` | shapes, places and memory offsets of values | — | `input.ts`, `memory.ts`, `place.ts`, `shape.ts`, `union.ts`, `view.ts` | 2 | `test/output/layout/model` |
| `src/layout/loans` | JavaScript addresses and keys for loans of the checked program | `src/layout/model` | `addresses.ts`, `forms.ts`, `place.ts` | 3 | `test/output/layout/loans` |
| `src/layout` | closed storage, sharing of unchanged objects, shared owner counts and the combined layout | `src/layout/loans`, `src/layout/model` | `counts.ts`, `fixed.ts`, `layout.ts` | 2, 3 | `test/output/layout` |
| `src/selection` | native entry checks, published roots, module names and native links | — | `async.ts`, `conversion.ts`, `diagnostic.ts`, `entries.ts`, `exports.ts`, `library.ts`, `links.ts`, `modules.ts`, `native.ts`, `options.ts`, `owners.ts`, `request.ts` | 1 | `test/selection` |
| `src/emit/frame` | tree construction state and bindings of referenced modules | — | `closed.ts`, `expression.ts`, `frame.ts`, `link.ts`, `next.ts`, `source.ts` | 4 | `test/output/emit/frame` |
| `src/emit/values` | the expression for each concrete operand and access to its representation | `src/emit/frame` | `array.ts`, `constant.ts`, `lock.ts`, `number.ts`, `pattern.ts`, `place.ts`, `shared.ts`, `slice.ts`, `text.ts`, `union.ts`, `unknown.ts`, `view.ts` | 2 | `test/output/emit/values` |
| `src/emit/releases` | checked actions, flags, handlers and recursive unwinding | `src/emit/frame`, `src/emit/values` | `flags.ts`, `handler.ts`, `release.ts`, `routes.ts`, `tails.ts`, `unwind.ts` | 3 | `test/output/emit/releases` |
| `src/emit/adapters` | generation of reusable functions for the boundary of a type | `src/emit/frame`, `src/emit/releases`, `src/emit/values` | `helper.ts` | 2, 4 | `test/output/emit/adapters` |
| `src/emit/slots` | slot storage, declaration blocks and assignment destinations | `src/emit/adapters`, `src/emit/frame`, `src/emit/values` | `homes.ts`, `plan.ts`, `result.ts`, `variable.ts` | 3, 4 | `test/output/emit/slots` |
| `src/emit/operations` | the statement sequence implementing a checked operation on values | `src/emit/adapters`, `src/emit/frame`, `src/emit/releases`, `src/emit/slots`, `src/emit/values` | `build.ts`, `call.ts`, `closure.ts`, `compute.ts`, `growth.ts`, `parts.ts`, `transfer.ts` | 2, 4 | `test/output/emit/operations` |
| `src/emit/control` | branching, completion and suspension of scopes | `src/emit/frame`, `src/emit/releases`, `src/emit/slots`, `src/emit/values` | `closing.ts`, `control.ts`, `depth.ts`, `part.ts`, `scope.ts`, `step.ts`, `suspend.ts` | 4, 5 | `test/output/emit/control` |
| `src/emit` | ordering operations within a body and assembling one output module | `src/emit/adapters`, `src/emit/control`, `src/emit/frame`, `src/emit/operations`, `src/emit/slots`, `src/emit/values` | `module.ts` | 4 | `test/output/emit` |
| `src/project` | execution order, files, manifest and startup | — | `emission.ts`, `manifest.ts` | 1 | `test/selection` |
| `src` | entry points available to a caller of the backend | — | `index.ts` | 1 | `test/selection` |
| `libraries` | discovery and descriptions of installed libraries | — | `describe.mjs`, `find.mjs`, `homes.mjs`, `package.mjs` | 6 | `test/libraries` |
| `command` | target options, command execution and package reader bindings | — | `main.ts`, `reader.mjs`, `steps.mjs`, `support.mjs` | 7 | `test/command` |
| `compiler` | JavaScript caller declarations for the compiler package | — | `target.d.ts` | 1 | `test/selection` |
| `runtime` | approved platform file identities for the self build | — | `node.json` | 1 | `test/architecture` |
| `scripts/platform` | source discovery and checks on native platform inputs | — | `files.mjs`, `inputs.mjs`, `verify.mjs` | 1 | `test/architecture` |
| `scripts` | bootstrap, compiler loading, command, reader and project writing | `scripts/platform` | `build.mjs`, `check-dist.mjs`, `load-compiler.mjs`, `project.mjs` | 1 | `test/architecture` |
| `scripts/compiler` | self compilation and independent reproduction | `scripts`, `scripts/platform` | `build-frontend.mjs`, `check-frontend.mjs`, `generate.mjs` | 1 | `test/architecture` |
| `examples/audio` | audio operations and re-exported entry points | — | `audio.ts`, `levels.ts`, `mix.ts`, `ramp.ts`, `selector.ts` | 8 | `test/programs/examples` |
| `examples/geometry` | geometric values and transformations | — | `geometry.ts`, `points.ts`, `transform.ts` | 8 | `test/programs/examples` |
| `examples/resources` | retained state, guards and ownership in application code | — | `account.ts`, `meter.ts`, `readings.ts`, `reservation.ts`, `session.ts` | 8 | `test/programs/examples` |
| `examples/application` | executable entry and update of a pixel | — | `main.ts`, `tick.ts` | 8 | `test/programs/examples` |
| `examples/measurements` | reading and transforming a series of measured values | — | `column.ts`, `measurement.ts`, `reader.ts`, `series.ts` | 8 | `test/programs/examples` |

The build installs runtime files under their unique basename in one `runtime/` beside emitted code. The same lookup supplies self-builds and applications. A runtime JavaScript file imports by installed name, so runtime tests load the assembled files. A duplicate basename is an error. The pattern reader is generated at build time. Example projects retain their local module names when the tests supply their inputs.

Each file has at most 600 lines, preferably 500. Each folder has at most 20 directly contained units, preferably 15. Companions such as `x.ts`, `x.mjs` and `x.out` count once. Subfolders do not count. Divide by subject. Three or more names starting with one word take that word as a folder and drop it from the names. A folder for a single file needs a package or import name that requires it. Normally there are at most four levels below `src` or `test`. The names `internal`, `misc`, `common` and `helpers` do not specify a subject. Only test tools may use `support`.

### Files by module

This is the complete inventory of source, command, build and example files, including private ones. [Part 8](08-tests.md#1-files) lists the tests. The compiler supplies `src/platform/format.ts` in memory through `@tsonic/host/build`.

| Module folder | Files in this folder |
| --- | --- |
| `command` | `command/describe.ts`, `command/links.ts`, `command/main.ts`, `command/manifest.ts`, `command/maps.ts`, `command/reader-process.mjs`, `command/reader.mjs`, `command/reader.mojo`, `command/reader.mojo.ts`, `command/reader.ts`, `command/settings.ts`, `command/steps.mjs`, `command/support.mjs`, `command/target.ts` |
| `compiler` | `compiler/target.d.ts` |
| `examples/application` | `examples/application/main.ts`, `examples/application/tick.ts` |
| `examples/audio` | `examples/audio/audio.ts`, `examples/audio/levels.ts`, `examples/audio/mix.ts`, `examples/audio/ramp.ts`, `examples/audio/selector.ts` |
| `examples/geometry` | `examples/geometry/geometry.ts`, `examples/geometry/points.ts`, `examples/geometry/transform.ts` |
| `examples/measurements` | `examples/measurements/column.ts`, `examples/measurements/measurement.ts`, `examples/measurements/reader.ts`, `examples/measurements/series.ts` |
| `examples/resources` | `examples/resources/account.ts`, `examples/resources/meter.ts`, `examples/resources/readings.ts`, `examples/resources/reservation.ts`, `examples/resources/session.ts` |
| `libraries` | `libraries/choices.mjs`, `libraries/describe.mjs`, `libraries/find.mjs`, `libraries/forms.mjs`, `libraries/generics.mjs`, `libraries/homes.mjs`, `libraries/inputs.mjs`, `libraries/origins.mjs`, `libraries/package.mjs`, `libraries/program.mjs`, `libraries/signatures.mjs`, `libraries/types.mjs` |
| `runtime` | `runtime/node.json` |
| `scripts` | `scripts/build.mjs`, `scripts/check-dist.mjs`, `scripts/command-package.mjs`, `scripts/first-command.mjs`, `scripts/join.mjs`, `scripts/load-compiler.mjs`, `scripts/pattern-reader.mjs`, `scripts/project.mjs`, `scripts/target.mjs` |
| `scripts/compiler` | `scripts/compiler/build-frontend.mjs`, `scripts/compiler/check-frontend.mjs`, `scripts/compiler/compiler-project.mjs`, `scripts/compiler/generate.mjs` |
| `scripts/platform` | `scripts/platform/files.mjs`, `scripts/platform/inputs.mjs`, `scripts/platform/verify.mjs` |
| `src` | `src/index.ts` |
| `src/emit` | `src/emit/attributes.ts`, `src/emit/body.ts`, `src/emit/module.ts` |
| `src/emit/adapters` | `src/emit/adapters/convert.ts`, `src/emit/adapters/helper.ts`, `src/emit/adapters/library.ts`, `src/emit/adapters/memory.ts`, `src/emit/adapters/table.ts` |
| `src/emit/control` | `src/emit/control/closing.ts`, `src/emit/control/control.ts`, `src/emit/control/depth.ts`, `src/emit/control/part.ts`, `src/emit/control/scope.ts`, `src/emit/control/step.ts`, `src/emit/control/suspend.ts` |
| `src/emit/frame` | `src/emit/frame/closed.ts`, `src/emit/frame/expression.ts`, `src/emit/frame/frame.ts`, `src/emit/frame/link.ts`, `src/emit/frame/next.ts`, `src/emit/frame/source.ts`, `src/emit/frame/storage.ts` |
| `src/emit/operations` | `src/emit/operations/build.ts`, `src/emit/operations/call.ts`, `src/emit/operations/closure.ts`, `src/emit/operations/compute.ts`, `src/emit/operations/growth.ts`, `src/emit/operations/list.ts`, `src/emit/operations/map.ts`, `src/emit/operations/parts.ts`, `src/emit/operations/transfer.ts` |
| `src/emit/releases` | `src/emit/releases/chain.ts`, `src/emit/releases/flags.ts`, `src/emit/releases/handler.ts`, `src/emit/releases/release.ts`, `src/emit/releases/routes.ts`, `src/emit/releases/tails.ts`, `src/emit/releases/unwind.ts` |
| `src/emit/slots` | `src/emit/slots/actions.ts`, `src/emit/slots/arrays.ts`, `src/emit/slots/homes.ts`, `src/emit/slots/levels.ts`, `src/emit/slots/literal.ts`, `src/emit/slots/plan.ts`, `src/emit/slots/result.ts`, `src/emit/slots/variable.ts` |
| `src/emit/values` | `src/emit/values/array.ts`, `src/emit/values/constant.ts`, `src/emit/values/lock.ts`, `src/emit/values/number.ts`, `src/emit/values/pattern.ts`, `src/emit/values/place.ts`, `src/emit/values/shared.ts`, `src/emit/values/slice.ts`, `src/emit/values/text.ts`, `src/emit/values/union.ts`, `src/emit/values/unknown.ts`, `src/emit/values/view.ts` |
| `src/layout` | `src/layout/classes.ts`, `src/layout/counts.ts`, `src/layout/fixed.ts`, `src/layout/layout.ts`, `src/layout/maps.ts` |
| `src/layout/loans` | `src/layout/loans/addresses.ts`, `src/layout/loans/forms.ts`, `src/layout/loans/place.ts` |
| `src/layout/model` | `src/layout/model/input.ts`, `src/layout/model/memory.ts`, `src/layout/model/place.ts`, `src/layout/model/shape.ts`, `src/layout/model/union.ts`, `src/layout/model/view.ts` |
| `src/printer` | `src/printer/code.ts`, `src/printer/mapping.ts`, `src/printer/module.ts`, `src/printer/names.ts`, `src/printer/numbers.ts`, `src/printer/repeats.ts`, `src/printer/strength.ts`, `src/printer/words.ts`, `src/printer/writer.ts` |
| `src/project` | `src/project/declarations.ts`, `src/project/emission.ts`, `src/project/files.ts`, `src/project/manifest.ts`, `src/project/start.ts`, `src/project/types.ts` |
| `src/runtime` | `src/runtime/catalog.ts`, `src/runtime/fault.mjs`, `src/runtime/files.ts`, `src/runtime/release.mjs` |
| `src/runtime/async` | `src/runtime/async/iterable.mjs`, `src/runtime/async/library.mjs` |
| `src/runtime/collections` | `src/runtime/collections/array.mjs`, `src/runtime/collections/bytes.mjs`, `src/runtime/collections/map.mjs`, `src/runtime/collections/slice.mjs` |
| `src/runtime/numbers` | `src/runtime/numbers/power.mjs`, `src/runtime/numbers/round.mjs`, `src/runtime/numbers/wide.mjs` |
| `src/runtime/sharing` | `src/runtime/sharing/atomic.mjs`, `src/runtime/sharing/mutex-worker.mjs`, `src/runtime/sharing/mutex.mjs`, `src/runtime/sharing/shared-worker.mjs`, `src/runtime/sharing/shared.mjs` |
| `src/runtime/text` | `src/runtime/text/pattern-text.mjs`, `src/runtime/text/pattern.mjs`, `src/runtime/text/position.mjs`, `src/runtime/text/text.mjs` |
| `src/selection` | `src/selection/async.ts`, `src/selection/conversion.ts`, `src/selection/diagnostic.ts`, `src/selection/entries.ts`, `src/selection/exports.ts`, `src/selection/library.ts`, `src/selection/links.ts`, `src/selection/modules.ts`, `src/selection/native.ts`, `src/selection/options.ts`, `src/selection/request.ts`, `src/selection/owners.ts` |
| `src/tree` | `src/tree/binding.ts`, `src/tree/block.ts`, `src/tree/expression.ts`, `src/tree/intrinsic.ts`, `src/tree/literal.ts`, `src/tree/mark.ts`, `src/tree/module.ts`, `src/tree/operator.ts`, `src/tree/precedence.ts`, `src/tree/routine.ts`, `src/tree/rows.ts`, `src/tree/run.ts`, `src/tree/statement.ts`, `src/tree/tree.ts` |

## 2. Imports

The folders have one order, and a folder imports only from earlier ones. No file imports in a circle.

| Folder | Reads of the frontend |
| --- | --- |
| tree | `base` and `platform` |
| runtime | `base` and type-only imports of `ImplicitlyCopyable`, `mut` and `uint32` from `@platform/core` for `catalog.ts` and `files.ts`. The `.mjs` files have no compiler imports. |
| printer | `base` and `platform`. Identifier spelling uses the shared Unicode character data exposed for text output. No syntax or checking dependency. |
| layout | `Program` |
| selection | `Program` |
| emit | `Program` |
| project | `Program` |

`Program` denotes P0 read through P24 “Files”. Enforce its closed list down to members and construction. Only selection readers supply checked answers. Part 8 rejects replacement proofs and routes.

`tree` and `printer` do not know the language Tsonic. They could print any JavaScript that the tree can express.

`layout` imports `Program` and nothing from `emit`. In `emit`, `body` knows the other files, and they know `frame`, `place` and `link`.

`libraries` imports nothing from `src`, and `src` nothing from it. `command` is the only folder that knows both.

## 3. What is read from Program

Scope body ids locally. Keep original slot and operation ids across omission. Iterate reached blocks in P24 read order. A source offset cannot identify a row.

| JS work | Input | Owner |
| --- | --- | --- |
| ES roots and public signatures | `Selection.entries`, `names`, selected aliases, modules and closed forms | project |
| storage and calls | `contents`, state, `inside`, crossings, access and support | layout |
| used bindings | ordered `demand` by reason and home, `Supply` | selection |
| expressions and loops | operations, placement, ordered uses, conversion, request and prefix | emit |
| release and suspension | starts, arrival, `project`, replacement, frame and action uses | emit |
| diagnostics and maps | origins, name, site and position | selection and emit |

Use P0 evidence at its stated strength. P24 `startsTask` and `uses(constants, externals)` answer call dependencies. JS passes no loop object or constants parameter. It needs no propagation of its own. A reached nonreturning call still runs.

Use P24 selected source identities and checked attributes before erasure.
Function, Class and Record use the subject. Method, Field and Constructor keep the member. Parameter also keeps the original input position. Keep those keys apart from layout offsets. `inline` is a hint to the engine. `align` needs no instruction for managed values. For a required external alignment check the provider layout or refuse there. `deprecated` is rendered below.
Refuse `cname` and markers of other targets at the request, naming the marker.
A deprecation is JSDoc. Put it above the corresponding function, method
or constructor and just before the name of a deprecated parameter. Use
its original input number, even if an earlier loan has a second argument.
For a class, record or field with no separate JavaScript declaration use
a named JSDoc item in the output module. Keep the original qualified name
so that equal layouts can have different messages. The printer protects
the end of a comment and all line separators. Comments create no bindings,
statements or calls.

## 4. Tree

One `Tree` per output module. It owns all rows of that module and is dropped after printing. Rows refer to each other by `Id`. All rows are implicitly copyable: lists of children are stored in a pool and a row holds a `Run`.

    class Run<Row> { first: uint32; count: uint32; }

| File | Types |
| --- | --- |
| run.ts, rows.ts | `Run`, and `Rows<Row>`: all rows of one type with the pool for lists of them |
| block.ts | `Block`: the statements of a block. A function body belongs to an expression, so a block does not name the type of its statements; otherwise the files would import each other. |
| binding.ts | `Binding { wanted: string \| null }`, `Label` |
| operator.ts | `UnaryOperator`, `BinaryOperator`: named constants with text and strength |
| precedence.ts | the binding strength of every kind of expression |
| intrinsic.ts | `Intrinsic`: the closed list of JavaScript globals that generated code uses, such as `Math.imul`, `Atomics.load`, `BigUint64Array` |
| literal.ts | `TextLiteral`, `PatternLiteral { text, flags }`, `TruthLiteral`, `IntegerLiteral { negative, magnitude }`, `WideLiteral { high, low, signed }`, `FloatLiteral { high, low, single }`, `Keyword` with the constants for `null`, `void 0` and `this` |
| expression.ts | the union `Expression` |
| statement.ts | the union `Statement` |
| routine.ts | `Routine { parameters, body }`, `RoutineForm { star, waits }` with the constants plain, generator, async and async generator |
| module.ts | `ModuleItem`: `Import`, `Export`, `Reexport`, `FunctionItem { binding, form, routine }`, `ClassItem` with class binding, fields, constructor and named methods ([lowering §§1–2](../lowering.md#1-private-classes)), `ConstantItem`, `NamedDeprecation { name, message }` for an erased declaration, `StartItem { value }` for what runs when the module is loaded: the prototype of a constructor |
| mark.ts | `Mark { source, line, column }`, the place in the source of a statement or an expression, and `RowMarks`, the marks of all rows of a table ([part 9](09-source-maps.md#2-marks)) |
| tree.ts | `Tree`: the rows of every type |

**Expressions**

| Class | Fields |
| --- | --- |
| `Reference` | binding |
| `Intrinsic` | - |
| literals | see above |
| `Member` | object, name |
| `Element` | object, index |
| `Invoke` | callee, inputs |
| `Create` | an intrinsic, a binding or a member of one, inputs |
| `Unary` | operator, operand |
| `Binary` | operator, left, right. `&&`, `\|\|` and `??` are operators. |
| `Choice` | test, yes, no |
| `Assign` | target, value |
| `Sequence` | items |
| `ArrayBuild` | items |
| `ObjectBuild` | fields as a run of `FieldValue { name, value }` |
| `Arrow` | Routine, optional native rest parameter and async bit. A generated JS adapter may take `(...xs)=>f(xs)`. A Tsonic arrow with a rest input is SYN03. An arrow cannot be a generator. |
| `Anonymous` | form, routine: a function expression, used to start a generator in place |
| `YieldValue` | value or null |
| `Spread` | value: its elements as inputs of a call |

**Statements**

| Class | Fields |
| --- | --- |
| `Evaluate` | value |
| `Constant` | binding, value |
| `Variable` | binding, value or null |
| `Return` | value or null |
| `Raise` | value |
| `If` | test, yes, no or null |
| `ForOf` | label or null, item, sequence, body, whether to await |
| `Repeat` | label or null, test or null, step or null, body. The index can be declared in the header. |
| `Switch` | ordered strict cases and blocks, with an optional default ([lowering §7](../lowering.md#7-choices)) |
| `DoWhile` | label or null, body, test |
| `Break`, `Continue` | label or null |
| `Protect` | body, exit: `Caught { binding or null, handler, finalizer or null }` or `Finalized { finalizer }` |
| `Group` | label or null, body |
| `Tail` | statement, rest: a statement and the one after it, which can be a `Tail` again. The ends of several blocks can be the same row. Neither of them declares a binding. |

The exits of `Protect` are types of their own, so an empty one cannot be expressed.

**Bindings, not names.** `emit` creates a binding with the name that the programmer wrote, or `null` for a temporary. It refers to the binding by its id. It never builds a name, checks for a conflict or looks for a free prefix.

## 5. Printer

The only code that produces JavaScript text.

    export function printModule(tree: Tree): PrintedModule        // the text and its mappings

| File | Owns |
| --- | --- |
| writer.ts | the growing text, line breaks and indentation. Text is appended once; no string is built and then indented again. |
| names.ts | the final name of each binding |
| words.ts | reserved words, valid identifiers, quoting |
| repeats.ts | for each unmarked `Tail` the depth at which it was printed last, and a text for it and some statements after it if it was printed twice at this depth |
| numbers.ts | text of numeric literals |
| strength.ts | where parentheses are needed |
| code.ts | expressions, statements and functions. They contain each other, so they are one class; everything that does not recurse is in the files above. |
| mapping.ts | the mappings of a module, from the marks of the tree ([part 9](09-source-maps.md)) |
| module.ts | imports, items, exports |

**Shared statements.** Share a `Tail` only as permitted by [part 3](03-loans-and-releases.md#7-releases). Reuse printed bytes only for an unmarked run with the same bindings and indentation. A tail declares nothing. On its second use at the same depth keep its text and up to 63 following eligible statements. On a hit, end any mapped range before appending that text. Print marked rows normally at every occurrence. This avoids a second mapping replay algorithm. The emitted text itself can still grow quadratically when many exits each do many ends.

**Parentheses.** Printed only where they are needed. Special cases of the JavaScript grammar: a statement that begins with `{` or `function`, an arrow body that begins with `{`, `??` beside `&&` or `||`, a negative left operand of `**`, a number before a dot, `yield` and assignment as operands.

**Members.** `object.name` if the name is a valid identifier name, otherwise `object["name"]`. In an object literal the field `__proto__` is written `["__proto__"]`, because the plain form sets the prototype.

**Depth.** Keep recursive printing within the block and constant bounds of parts 4 and 2. Bind long expressions in order with their marks. Include a closure's body height when deciding where to bind an intermediate result. Print a chain of left operands iteratively. Follow successive alternatives in a loop, including the false arm of a conditional expression. Write `else if` when the next test stands alone. Keep statements needed to prepare that test inside its `else` block. Open such blocks in order and close them in reverse order, with their names and marks.

Requests for a helper enter the module's queue once, with the origin of the requesting work for an internal error. Register the binding before the request. Taking another request does not deepen the writer's stack or consume a depth budget.

## 6. Names

**Names.** The wanted name is kept if it is a valid identifier, is not the root of an intrinsic and is not used by another binding that is visible at that point. If it is only taken, a number is added: `value_1`. If it is not a valid identifier, the binding gets a generated name like a temporary: `$1`, `$2`.

All names of a scope are given when the scope is entered: first the module, then the parameters of a function, then every block with all its declarations. An arrow can refer to a binding that is declared later in an enclosing block, so that binding has its name before the arrow is printed and no inner binding can take it. When a block ends, its names are free again, so two loops one after the other can both use `i`. The result depends only on the tree.

**Output modules and link names**

The [library manifest](07-command.md#5-manifest) records the public
names and passing conventions. For library declarations see [TypeScript callers](#typescript-callers-of-a-library).

**Output modules.** A module becomes a file if a selected export belongs to it or if it defines a function or a module constant that is needed. The files are `module0.mjs`, `module1.mjs` and so on in the order of the program.

**Link names.** The name that a module exports is data of the tree (`Export { binding, name }`), and importers use the same text. The name inside the module can differ. So modules can be printed in any order.

Reserve P24 public names first. Keep the first exported spelling for internal imports from the defining module. Assign private cross-module names to functions then constants in program order. Qualify a class constant as `Math_PI`. For a private conflict or `then` add a suffix such as `size_1`.

`site`, the constant with package and path for faults, exists if the module contains a check.

## 7. Runtime

Real `.mjs` files with their own tests, copied into the output if they are used. A runtime file knows no Tsonic type.

| File | Functions | Needs |
| --- | --- | --- |
| fault.mjs | `Failure` holds the captured message. [Part 4](04-functions.md#11-errors) maps each failure to P0 language faults. Keep the originating operation and span separate from the message. Internal errors stay outside the language. | |
| round.mjs | `round32(value)` takes an exact `bigint` to `float32`. `roundBFloat(value)` takes an exact `bigint` or a number to `bfloat16`. `packBFloat(value)` and `expandBFloat(word)` move a `bfloat16` between a number and its two bytes. | |
| power.mjs | `power` and `exactPower` take a base and exponent through 32 bits. `powerWide` and `exactPowerWide` also take the integer width, 64 or 128. | |
| wide.mjs | `require128(value, signed)` checks a bigint at entry. `load128(view, offset, signed)` and `store128(view, offset, signed, value)` transfer sixteen bytes little endian. | |
| array.mjs | `change(array, positions, values)`: puts the values into the array and returns it, for a constant array that is mostly zero. `cutList(list, count, release)`: releases the elements from `count` on, the last one first, also after an error. `appendAll(list, data, start, count, copy)`: puts `count` elements of `data`, from `start` on, behind the last one. `resizeList(list, count, value, copy, release)`. `gaps(list, positions)`: a new array with the elements at these positions, as far as the list has them. `leaveOut(list, positions)`: closes the gaps of these elements in the list itself, in one pass, and returns it. | |
| atomic.mjs | createAtomic with the selected native width and sign | |
| mutex.mjs | `createMutex(value)`, `lock(mutex, operation, site, start, end)`, `unlock(guard)`: a mutex that stays in one thread | fault |
| mutex-worker.mjs | `createMutexAcross(size, store, value)`, `lockAcross(mutex, load, operation, site, start, end)`, `unlockAcross(guard, store)`: a mutex in shared memory | fault |
| shared.mjs | `share(value)`, `retain(handle)`, `upgrade(handle)`, `leave(handle)`: owners on one thread, counted by a number | |
| shared-worker.mjs | `shareAcross`, `retainAcross`, `upgradeAcross`, `leaveAcross`: owners in several threads, counted by a `bigint` in shared memory. `keepLocal(handle)` marks a handle that cannot be posted. | |
| release.mjs | `unwind(step, value)`: releases a value whose parts can own values of its type; `unwindClosure()`: the function `release` of a closure of such a type ([part 3](03-loans-and-releases.md#9-deep-structures)) | |
| bytes.mjs | a list of `uint8` as `{ data, count }`: `makeBytes(data)`, `addByte`, `popByte`, `removeByte`, `insertByte`, `appendBytes`, `clearBytes`, `dropBytes(list, count)` for the first bytes, `reserveBytes`, `resizeBytes`, and for a library `copyPart(data, start, end)` and `bytesFrom(data)`, and `copyNumbers(data, start, end)` and `bytesOfNumbers(list)` where it has a list of a type parameter. For a native file `plainBytes(data)`, `takeBytes(data)` and `viewOf(data, start, end)`, which copy nothing. | |
| slice.mjs | `checkPart(count, from, to, …)`, `exchange(data, start, count, first, second, …)`: two elements of a part change places, `elementsOf(part)`: an array with them, which is the array itself if the part has all of them, `joinPart(part, separator)`, `partOf(data)`: the part with all elements | fault |
| map.mjs | `entry`, `get`, `put`, `replace`, `take`, `include`, `clearMap`, `spreadMap`. Native iteration needs no cursor. | fault |
| pattern.mjs | `test(pattern, text)`, `search(pattern, text, from)`, `matches(pattern, text)`, `swap`, `swapAll`, `rewrite`, `rewriteAll` `(text, pattern, by)`, `divide(text, pattern)`, `matchStart(match)`, `matchEnd(match)`, `groupText`, `groupStart`, `groupEnd` `(match, number, …)`, `namedText`, `namedStart`, `namedEnd` `(match, name, …)` | position |
| pattern-text.mjs | `createPattern(text, flags)` | reader, fault |
| reader.mjs | `readPattern(text)`, `readMistake(flags)`: the reader of the frontend. Each gives a mistake or null. It is made when this repository is built ([part 4](04-functions.md#13-regular-expressions)). | |
| text.mjs | `compareText`, `countCharacters`, `countBytes`, `trimText`, `splitText`, `replaceText`, `encodeText`, `decodeText`, `textOfCode`, `showDouble`, `showSingle`, `showHalf`, `showBFloat`, `readInteger`, `readWide`, `readDouble`, `readSingle`, `readHalf`, `readBFloat` | fault, round |
| position.mjs | `startOf`, `endOf`, `placeIn`, `placeAt`, `byteOffset`, `placeAtByte`, `findText`, `findLast`, `afterText`, `codeAt`, `nextPlace`, `previousPlace`, `sliceText` | fault |
| library.mjs | `textFrom`, `errorFrom`, `foundUnknown`, `readText`, `readTruth`, `readWhole`, `readWideWhole`, `readFloat`, `keepRelease`, `observed`, `abandon`, `returnIterator` and `background` per [part 5](05-tasks-and-threads.md) | fault |
| iterable.mjs | `asyncItems` and `itemsOf` convert changed items. `guardInputs` carries the generated unopened end or provider return and the first transfer. | library |


`…` stands for `operation, site, start, end`. `emit/values/unknown` uses the readers for [Unknown](06-libraries.md#10-unknown).

`leave` answers whether this was the last owner. The caller then takes the value out of the handle and releases it, because only generated code knows how.

`catalog.ts` lists each binding used by the emitter as a `RuntimeFunction { file, name }` and each file's dependencies. No unused binding stays in the catalog. Check the catalog against emitter imports and runtime exports. Account separately for exports used only between runtime files, including the `closeInputs` symbol.

**Code that depends on a type** is not runtime. Copying, releasing and storing a type in shared memory are functions that `layout` describes and `emit` builds as trees, once per type and module. `mutex-worker.mjs` gets the load and store functions of the type as inputs. Each is called as `load(view, offset)` and `store(view, offset, value)`.

**The caller copies the runtime.** `JavaScriptProject.runtime` lists the file names. The command copies them from `dist/runtime` into `runtime/` of the output. A caller of the API does the same.

## 8. Selection

Use the part 24 selection directly. Borrow its LoanFlow and resolve
slot numbers through that flow. For each Owned demand of an interface
delivery, require the table if the concrete value needs release.
Keep that decision separate from the presence of borrowed deliveries.
Construct Providers in the function that registers failure adapters and
operations. Hand the completed request to selection. Project either
selection error into the JavaScript interface's reason and optional
choice position. A provider cycle has no choice position.

For a programmatic reader pass the ordered name and facts rows for the
exact module bytes. Only the reader tests prepare those rows. The command
and pattern reader take the inline declarations from the shared build.


`selection` answers everything that `emit` has to know about other modules. `project` runs the steps and collects the files.

| File | Owns | Excludes |
| --- | --- | --- |
| selection/request.ts | collect choices and index the shared demand by JavaScript binding | selecting entries and following dependencies |
| selection/options.ts | JS binding descriptors, profile and test setting | meaning of the program |
| selection/diagnostic.ts | codes, refusal with `siteOf(program, origin)`, internal errors | program validity |
| selection/exports.ts | native export names for published entries | overload resolution |
| selection/entries.ts | whether the types of an exported function can be used from outside; code JS_EXPORT | which functions are exported |
| selection/conversion.ts | the conversions, their ends, the type each part consumes and the matching union part | what they do in the output |
| selection/native.ts | the conversions of a native file, from the types of the program ([part 6](06-libraries.md#values-of-a-native-file)) | what a conversion does |
| selection/async.ts | what native promises and async generators cannot do, with the codes JS_ASYNC01 and JS_ASYNC02 ([part 5](05-tasks-and-threads.md#6-closing)) | ownership: the frontend |
| selection/library.ts | a function without a body and the export that implements it, with the form of the call; the fields of plain data; code JS_PROVIDER | loading or running it, and which state the library has |
| selection/modules.ts | ES file numbers and paths by module id | language reach |
| selection/owners.ts | whether JavaScript can do what a class of the category `owner` asks for ([part 6](06-libraries.md#8-native-files)); code JS_PROVIDER | whether the class is stated correctly: the frontend |
| selection/links.ts | the names under which modules export to each other and to the caller | names inside a module, which the printer chooses |

**Entries.** Use `Selection.entries` in order. Keep each root’s ES spelling, including `export { f as g }`. Check only JS boundary constraints. Record actual exports in the manifest.

| Code | Message | Case |
| --- | --- | --- |
| JS_ASYNC01, JS_ASYNC02 | the texts are in [part 5](05-tasks-and-threads.md#6-closing) | what native promises and async generators cannot do |
| JS_ATTR | JavaScript does not support attribute M | a C symbol or a described marker |
| JS_EXPORT | No selected export takes back an owned N | owned outward result with a visible end the caller cannot reach |
| JS_EXPORT | Export then under a different name for safe dynamic import | the result of `import()` is a module object, and a promise calls its `then` |
| JS_LIMIT | Statements are nested too deep | the operation opening a block beyond level 384 |
| JS_LIMIT | Constant is nested too deep | the constant or function requesting a value beyond 256 nested aggregates or filled arrays |
| JS_EXPORT | Code outside cannot tell the members of T apart | an input or the result has a union whose members look the same, such as `int32 \| float64` or two record types |

Report a public JS conflict at `Entry.origin`, the name of the exported declaration or its exported spelling at a re-export. Use `siteOf` at a failed use. Locate disposal at the originating departure or named owner, falling back to the containing declaration at an empty boundary. Give the marker site for a rejected attribute.

**Entries.** Reject an exposed hidden tag with `JS_EXPORT` at the export. Check transparent fields, elements, keys, values, tasks, sequences and callable signatures. `Shared` and `Mutex` are opaque. A class whose fields would expose a tag becomes opaque in every public declaration, including nested uses. Keep internal field checks. For `Box.x: int32 | float64`, declare a branded Box without x.

For each owned result ask P24 `Selection.hasDuty(type)`. This covers visible ends, required Finish, and hidden payloads of unknown outside origin. Do not inspect captures or implementations to decide again. A loan carries no public end. Outside code cannot call a lowered class method, including a drop or finish hook.

An entry selected with an owned parameter of that exact closed type can take the value back. List every match in selection order, then parameter order, and stop at this path. Otherwise descend through the paths in section 9, in P24 contents order. A task runs to delivery. A sequence has iterator return. Check the delivered values and items. A record permits taking back the owned fields separately. A class with a duty needs a receiver for the class, even when fields are readable. A callable or interface with a duty also needs a receiver for the whole value. For `Ticket[]`, take back the list or each Ticket.

Refuse the first uncovered duty with `JS_EXPORT` at `Entry.origin`, including a re-export. Give the uncovered type. List the receivers in the result's manifest row. Keep `End` links at each exporting home.

**Output.** Assign files in module order from P24 `demand`. Keep each subject, reason, home and first origin. Serve every use, including hook-only dependencies from failures. Keep host and device demand distinct under `kernels`. Bind private JS helpers only where emitted.

Keep the owning instance or closure with every operation. Locate its origin with `site` and `position`. For a generic body, include `textOfInstance` in a refusal. More than one application can have the same span. Take the instance from the checked body or its closure owner. Retain the first demanding body with each provider use, and the requesting instance with each helper. Do not search by source offset.

Use the supplied cross-module links for calls, constants and ends. Choose ES import names locally. Each module uses its own layout helpers.

**External bindings.** Pass `Supply(program, used, links)` one position per closed application in first host provider-use order after P24 domain selection. Check `at` for null and `repeated` at each position. Validate every application, including owner, receiver and overload. Share only final emitted bindings. Device-only has and fail need checked descriptors only. A static call has no receiver. A constructor returns the instance.

| Form of a link | Call | Conversions |
| --- | --- | --- |
| `native` | a function of a native file, `f(a, b)`. Pass a change location as base and key. A provider that only writes slice contents can receive the selected view. | none from the caller: `selection/native` makes them from the types ([part 6](06-libraries.md#values-of-a-native-file)) |
| `function` | `f(a, b)` | one for each input, one for the result |
| `native new` | `new C(a, b)` for a class of a native file | none |
| `new` | `new C(a, b)` | one for each input, one for the result |
| `read` | `f`, a value that is read at each call | one for the result |
| `write` | `m.f = a` | one for the input, one for the result, which is nothing |
| `base` | none: the result is the object itself | one for the result |
| `make` | none: the output makes the object of a class of plain data | none |

| Access | Import | Reference |
| --- | --- | --- |
| `named` | `import { f } from "m"`, also with `default` for `f` | `f` |
| `member` | `import m from "m"` | `m.f` |
| `object` | none | `a.f`, where `a` is the first input. It has no conversion, and the inputs behind it are those of the call. |

Group compatible requests in first-load order under [§30](../lowering.md#30-imports).

A static function has a second name behind the access: the class is reached as above, and the function is a member of it.

| Conversion | Parts | Meaning ([part 6](06-libraries.md#7-links-and-calls)) |
| --- | ---: | --- |
| `same` | 0 | the value, also one whose type is a type parameter of the function |
| `text` | 0 | a text |
| `null`, `undefined` | 1 | absence, and what the library gets for it |
| `error` | 0 | an error |
| `bytes` | 0 | a list of `uint8`, or a slice of one |
| `data` | 0 | plain data. The class is the one of the type, and its fields have rows of their own. |
| `list` | 1 | a list or a slice, and the conversion of an element |
| `task` | 1 | a promise of the library, and the conversion of its result |
| `promise` | 1 | a task for the library, and the conversion of its result |
| `function` | inputs + 1 | one conversion for each input and one for the result |
| `rest` | inputs + 1 | callback with a last list input for remaining arguments and a result |
| `spread` | 1 | last list input expanded into separate native arguments with the element conversion |
| `unknown` | 0 | native payload at the boundary, tagged Unknown internally |
| `union` | any | one of several. The type of the program says which part belongs to which of its types, so two parts of one kind are only possible if they are `same`. |

Read conversion rows in prefix order. Check each used descriptor against its closed signature before emission. In `selection/conversion`, follow each input and result with its own subtree. Use one lookup for union arms and nullable payloads in both checking and writing. Skip the object receiver. Only the last input may spread. In `selection/library`, pair the fields of each reached plain class with their conversions by name. Check a recursive class once per closed type. A function conversion needs exactly one child per input then one result. For rest the final input must also be a list. Check receiver and result key conventions separately from source arity. A unary callback with only a result is invalid. Reject missing, extra, invalid or wrongly nested parts, a duplicate class id, and a field with no complete conversion or a conversion on a fixed value. For structurally invalid API input, including a conversion with no preceding owner, throw a caller error. For a well-formed descriptor that cannot implement the selected application report JS_PROVIDER at its first use.

Report the first bad application at its use. For missing native files or exports use the declaration (part 6).

| Message of JS_PROVIDER | Case |
| --- | --- |
| N has no link | none with its id |
| N has two links | more than one |
| N has a link that does not fit its inputs | another number of conversions, or a loan for change in a form other than `native` |
| N gets a task that it does not own | an input of a native file that lends a task |
| N cannot provide the required field, copy or cleanup | native declaration or field ([part 6](06-libraries.md#8-native-files)) |

A module that uses such a function imports it itself. The module that declares it is not involved.

**For `emit`.** `project/emission` calls `emitModule` of `emit/module` for each output module. It returns the tree of the module or a diagnostic, and adds the runtime files that the module uses to `RuntimeFiles`.

| Query of `Links` | Answer |
| --- | --- |
| `modules.at(file)` | `OutputModule { module, path, functions, constants }`: what to define, in the order of the program |
| `instance(from, id)`, `constant(from, id)` | `ImportLink { specifier, name }`, or null if it is in the module `from` |
| `functions.at(application)` | validated FunctionLink at that application’s `Supply` position |
| `exports(file)` | rows `ExportLink { target, name }`. A target in the module becomes an `Export`. A function of another module becomes a `Reexport` of its `ImportLink`. |

## 9. Files of a build

| File | Owns | Excludes |
| --- | --- | --- |
| runtime/files.ts | `RuntimeFiles`: the runtime files that the output uses and everything those need | copying them |
| project/files.ts | `JavaScriptFile` with path, text, source paths and mappings | map JSON in command/maps |
| project/start.ts | `startModule` writes `start.mjs`. The opening `#!/usr/bin/env node` identifies the interpreter when npm installs the file as a package command. It switches the source maps on, loads the module with `main` and calls it ([part 9](09-source-maps.md#4-who-switches-them-on)). If the signature of `main` says `Task<void>`, the module writes `await main();`, so its end and its error are those of the program. If nothing can end the wait, Node ends the program with code 13. | |
| project/declarations.ts | public signatures, aliases and declaration files | selecting entries |
| project/types.ts | caller types from closed layouts and passing modes | changing a layout |
| project/manifest.ts | the data of `manifest.json` | writing it |
| project/emission.ts | the order of the steps, and the result: a project or one diagnostic | bodies, which `emit` translates |
| emit/frame/link | the binding for an instance, a constant, a runtime function, an external function or a helper in the current module, with the imports this needs, and which helpers still have to be added, which bindings are never assigned again, and the first limit that is exceeded | names, which the printer chooses; how a helper is written |
| emit/adapters/helper | functions for one type: copy and release. It also writes everything that `link` was asked for: these functions, those of `memory` and `library`, tables and shared constants. | |
| emit/attributes | messages for selected deprecations on functions, parameters and declarations | escaping a comment |
| emit/module | tree of one output module and the runtime files it uses | marker validation, file names and link names |

    Program -> JS layout -> bindings and boundaries -> modules and links -> tree -> printer -> files and manifest

Every step before `emit` is finished for the whole program first. If one of them finds an error, nothing is emitted.

**Result.** `JavaScriptEmission { project, diagnostic, internal }` gives `JavaScriptProject { declarations, files, runtime, profile, launcher, exports, bindings }` on success. Return the first P24 `Refusal { code, message, site, related }` with no files on refusal. Use `siteOf` for source sites, null for options. Keep one optional related site in the same source. Reserve `internal { diagnostic, cause }` for compiler errors.

The manifest is `{ target, program, profile, start, exports, bindings }`. Use `js`, command version and name, profile and launcher path or null. Each export gives `module`, `types`, `name`, `parameters`, `result` and `takeBack`. Applications omit null `types` on disk. Use `Location` for every Change and `Direct` for Read and Own ([part 3](03-loans-and-releases.md#a-caller-outside-of-the-program)). JS creates no native type definitions. The `types` path leads to TS declarations. List each loaded binding `{ id, name, specifier }` once in first-use order. Object accesses or synthesized values that load nothing have no row.

Each `takeBack` row identifies `{ entry, parameter, path }`. Use zero-based export and parameter positions. Start at the result with an empty path. Append `delivery` for a task, `item` for a sequence, `element` for a list or array, `field:name` for a record field, `value` for a map value and the member type name for a union arm. A matching whole input covers its parts. Use selected order within a path. Use an empty list for no duty.

**One output module**

A module of the program becomes one output module if it exports a selected function or contains an instance or a constant that is used. `emit/frame/link` returns a binding for whatever a body refers to. If it is in another module, it adds an import once. The name under which it is exported comes from `selection/links`. A function of a native file is imported from there. For a function of a library the binding is the function that `emit/adapters/library` writes ([part 6](06-libraries.md#7-links-and-calls)). A `Link` is made for one file of `Links`: `new Link(program, links, file)`. Everything that it gives a binding is never assigned again, so a reference to it needs no other name. The frames of a function and of the closures inside it share this knowledge, because a closure uses the bindings of the function.

For each type function, table and shared constant it returns a binding at the first request and remembers that it has to be written. `emit/adapters/helper` writes them after the bodies, until nothing is left.

`emitModule` in `emit/module` writes one output module. `project/emission` calls it for each file, and tests call it directly.

1. Allocate bindings for the module. Queue type helpers. Write nested bodies and constants within the HLD depth limits.
2. The functions in the order of the program, then the constants.
3. The exports in the order of `Links`. A function of another module is exported again without an import.
4. What `link` was asked for.
5. The runtime files that the module imports are added to `RuntimeFiles`.

The type functions of `emit/adapters/helper` are not exported. Each module has its own, only for the types it needs.

### TypeScript callers of a library

For each root with selected entries, `project/declarations` writes one `moduleN.d.ts` beside
`moduleN.mjs`. Use the same publication rows and passing modes as the manifest, including
renames and re-exports. Each library export in the manifest names its `types` file.
A package author points the corresponding `exports` condition `types` there before
`import`. The build leaves the author's package file alone. A sibling `.d.mts` forwards
direct imports of the `.mjs` to the same declarations. Keep these files in `project.declarations` with no source maps. Only executable
modules go in `project.files`. Applications have an empty declaration list.

Use [part 2](02-values.md) layouts and P24 `names` for selected roots, aliases and stable identities.
Use `selected(root)` and `alias(type)`. Emit companion aliases in source order. Use `code(type)` including shared collision extensions for branded identities. Discovery numbers stay private.
When a public word cannot bind a type or changes how TypeScript reads a type reference,
declare a fresh local type and export it under the public word. References use that local.
A function and type with the same public spelling share a binding and one export clause.
Write other types structurally. Do not copy source comments. A thrown failure adds no return arm.

| Value | Declaration |
| --- | --- |
| Integer through 32 bits, index, float / 64-bit or 128-bit integer | `number` / `bigint` |
| Text, truth, absence, optional, untagged choice | `string`, `boolean`, `null`, union with `null`, union |
| Record, transparent class | Public fields. Omit lowered free functions. |
| List, fixed array | `Array` with literal length for fixed storage. Byte lists have data and count. Fixed uint8 and float16 use `Uint8Array` and `Float16Array`. |
| Map, set | `Map<K, { key: K, value: V }>`, `Set<K>` |
| Function, task, sequence, async sequence | Call signature, `Promise<T>`, generator, async iterable |
| Location | Base and key for input, trailing key array and returned base for result, as in [part 3](03-loans-and-releases.md) |
| Opaque class, interface | Brand in `handles.d.ts` per closed type across roots. Expose no fields. Dispatch stays private. |
| A deliberately opaque JS payload, such as the receiver held inside an interface | `unknown` only for that payload. Preserve the public handle and its brand. |

Describe the selected shapes once per declaration file. Reuse existing aliases. At a repeated structural object or a recursive edge, bind a fresh private name and print references. Bind it before printing its children. Use an interface for a recursive record where a bare alias would refer to itself. Walk with an explicit work list. Each selected shape and outgoing field contributes at most once per distinct passing form. Shared subtrees cannot cause exponential expansion.

For `class Folder { children: Folder[]; }` in a public result with ordinary fields, an unnamed shape can use `interface $Folder { children: $Folder[] }`. No additional JS export. No depth cutoff to unknown. This does not legalize a transparent recursive source alias. An invalid exposure follows section 8. A required layout missing from Program stops generation.

### The interface of the package

`src/index.ts` exposes ordered choices and opaque published ids. Preserve the program of each id. P24 validates choices. Reject malformed JS arguments at the API boundary. For a non-uint32 position, `invalidRange` supplies a `RangeError`. Apply [part 4 §11](04-functions.md#11-errors) at delivery. Check the captured `Invalid position` message and the original `RangeError` in `cause`. A static member needs a preceding function link. A field needs a preceding class.

| Function | Does |
| --- | --- |
| `createOptions(worker)` | native bindings and worker profile. Test mode retains checks for acknowledged accesses. |
| `createChoices()`, `selectEntry(choices, entry)`, `selectName(choices, root, name)` | collect the caller’s ordered choices |
| `prepareJavaScript(program, choices)` | call P24 `select(program, choices)` once. JavaScriptPreparation contains the request or the first issue with position and reason. The other field is null. The internal union tag stays private. |
| `externals(request)` | ordered application positions including repeated rules ids, origin and native arity |
| `linkFunction(options, id, form, specifier, access, name)` | adds a link |
| `linkStatic(options, name)` | the function of the last link is a static one with this name, and the link names its class |
| `linkValue(options, kind, parts)` | adds the next conversion of the last link or of the last field |
| `linkObject(options, id)` | adds a class of plain data, by the id of its type |
| `linkField(options, name, optional)` | adds a field to the last class. Its conversion follows. An optional one is passed only if it is not `null`. |
| `linkText`, `linkNumber`, `linkTruth` `(options, name, value)`, `linkNothing(options, name)` | adds a field that the program does not see and that always has this value, or `null` |
| `emitJavaScript(request, options)` | `JavaScriptEmission` for that program and these JS bindings |

Use empty choices for an application. For a library pass `ById` or `ByName(root, name)` in request order. Only the command supplies all published entries when the filter is absent. Reuse the selection for discovery and emission. In `compiler/target.d.ts`, `LinkForm`, `LinkAccess` and `LinkConversion` admit exactly the external rows of section 8. A default export uses named access with the name `default`. Exclude internal native adapters. `TargetCode` lists exactly the public diagnostics including `JS_INTERNAL`. Check these sets as well as the function signatures.

The compiler itself as a project is in [part 7](07-command.md#6-how-the-command-is-built).

## 10. Tests

The tests of the output keep the observations that require JavaScript here. [Part 8](08-tests.md#3-shared-cases) defines how the same emitter, files and task receiver serve the cases, generated sets and applications of the shared compiler. A library uses the published entries of its roots. Runtime files come from the build of this target. A fixture that needs a pending task has its own link. No test changes the runtime to influence scheduling.

1. **Printer, by structure.** Printed text is parsed by an independent parser and compared with the tree. The trees are generated, with every expression in every operand position.
2. **Printer, by value.** Generated arithmetic is evaluated by Node and by the test.
3. **Names.** Reserved words, invalid identifiers, roots of intrinsics, two blocks in a row, nested blocks, wanted names that look like generated ones or temporaries, an arrow that refers to a later binding of an enclosing block.
   **Shared statements.** Blocks at several depths that end with random `Tail` rows, compared with the same blocks with copies of the statements.
4. **Runtime.** Each file directly in Node, including two threads for `mutex` and `shared-worker`.
5. **Catalog.** Equal to the exports of the files. The texts and names of the failures are equal to those of the frontend.
6. **Project.** Checked examples for each message, unused imports, hook-only dependencies and ordering of roots.
7. **Modules.** Accept 256 nested constants and require JS_LIMIT with the source position at 257. Check the deepest source blocks and closures accepted by shared. Test at least 1,000 flat cases with a default, both early and late results, and a setup or effect that only a reached case may run. Check successful copy and end through at least 300 nested types. Check the result and call count for long expressions around closures. Exercise exports, imports and runtime dependencies. A genuine provider refusal still returns no files.

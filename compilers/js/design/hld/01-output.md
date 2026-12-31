# 1. Output

How the output is described as data, printed, named and put into files. The parts [2](02-values.md) to [5](05-tasks-and-threads.md) say what each form of the language becomes.

    Assembly + choices → selection → JS layout and bindings → tree → text and maps
    project runs these steps and gives the files and the manifest

Imports of a public file of the compiler use its path below `src`, prefixed with `@` and without the extension. The module map below fixes the JS boundaries. The build keeps the order of compiler roots when their paths change.

Another backend repeats the folders. It has its own tree and printer, because those describe its target language.

## Source forms in JavaScript

Follow these rows throughout selection, layout, emission and printing. The [low-level rules](LLD.md#source-forms) identify the decisions and the evidence needed for each exception. Preserve evaluation order, results, ownership, speed, identity, failure and lifetime.

| Row | Source | JavaScript |
|---|---|---|
| 1 | directory | directory |
| 2 | file | module |
| 3 | library package | its package name |
| 4 | class | class |
| 5 | free function | function |
| 6 | method | method, `this.x` |
| 7 | constructor | constructor |
| 8 | constant of a file | const |
| 9 | interface bound | erased |
| 10 | type alias | erased |
| 11 | union A \| B | value if cases are distinguishable, else named case with payload |
| 12 | T \| null | T or null |
| 13 | test, then use | direct test |
| 14 | short circuit, conditional, ?? | native lazy operators |
| 15 | for, while, do, break, continue | native loops |
| 16 | local variable | only those of the author |
| 17 | argument of a call | stands in the call |
| 18 | list element | checked access |
| 19 | throw, catch | throw, catch |
| 20 | ordinary end of an owner | try/finally per extent |
| 21 | generic function or class | one body |
| 22 | read without transfer | direct |
| 23 | last owned use selected for transfer | direct |
| 24 | text with parts | template or + in one expression |
| 25 | async function and await | async function, await |
| 26 | import | one declaration per module |
| 27 | name of the author | unchanged, with the fixed spelling table for forbidden words |
| 28 | name we must invent | a noun for what it holds, then a number only if no word works |
| 29 | number | authored literal when exact |
| 30 | source place of an error | none by default |
| 31 | comments and blank lines between members | keep |
| 32 | suppressed warning | none |
| 33 | interface value | direct call or selected dispatch |
| 34 | switch, is, has, patterns | switch or tests |
| 35 | text and number cases | switch on the value |
| 36 | mutable place, escaping loan, reborrow | direct location or owner and key |
| 37 | owned input, move, explicit copy | hand over or copy by value semantics |
| 38 | function value, arrow, captures | function or closure |
| 39 | native call and conversion | bound import |
| 40 | generator, yield, delegation, iteration | generator and for-of |
| 41 | async iteration, cancellation, close | async iterator and explicit close where needed |
| 42 | finally, failing or awaited end | explicit try/finally |
| 43 | scoped threads, locks, atomics | selected provider where supported |
| 44 | where, conditional type, type function, quotation, comptime | evaluate at compile time |
| 45 | record, fixed array, list, slice | object, array or typed storage, view |
| 46 | destructuring, spread, rest | native pattern or ordered selections |
| 47 | named scalars, arithmetic, conversion, operators | exact Number or BigInt operation |
| 48 | assignment, compound update, increment | assignment or native update |
| 49 | reference identity and shared ownership | shared object |
| 50 | overloads, static requirements, operator methods | selected function or method |
| 51 | character, text, slash literal | scalar, string, selected regex provider |
| 52 | entry, export, re-export, type-only import | named exports, erase type-only edge |
| 53 | kernel | selected provider where supported |

### Names and ordinary expressions

Rows N1, N2 and N7–N12 use directory and file words to distinguish actual conflicts. Library exports follow the package and file layout. Retain legal paths and replace a forbidden character with an underscore where an identifier is required. Preserve authored type names in generated identifiers, the local import spelling, constants and case names. For example a source import of size as measure calls measure. Test the case of ObjectValue by name.

Rows F1–F9 use the receiver at a call and avoid a second local name or a second check for a proven fact. Preserve boolean and lazy conditions. Build a record in one expression where order permits it. Use null and direct reads unless an address is required. Retain source parameter types in declarations. Avoid redundant parentheses, suffixes and conversions. Omit fault locations by default.

### Permitted departures

- **1–6, 26–28, 50, 52**. Keep package instances distinct. An import cannot run a source initializer. Use the fixed spelling table for an illegal name. Only a real ambiguity, shadowing, foreign receiver or change of selection justifies qualification. Choose the shortest distinguishing component of the source path. Wrap long import groups.
- **4, 6–8, 36, 45, 49**. Preserve a single stable owner for identity, escaping views and replacing receivers. Defer an observable constant initializer. Initialize fields directly in source order and retain partial owners until transfer. A failed acquisition ends only the initialized fields.
- **9–13, 33–35**. Erase aliases and constraints without adding a runtime identity. Keep distinct modules. Test the subject once. Use a named discriminator when representations overlap, including numbers, erased type arguments and indistinguishable records. Use a distinct option only if null cannot encode absence. Match source text literally. Reuse a stable borrowed view only until invalidation.
- **14–18, 22–24, 36–38, 46, 48**. Keep each evaluated operand in order, once, and keep lazy work inside the selected arm. Check the destination before the right side. Add the narrowest binding needed for repeated evaluation, observable order, failure, an address, lifetime, join, suspension or cleanup. Respect accepted unchecked accesses.
- **15, 34, 40**. Preserve each loop's start, live bound, test, step and overflow behavior. Run the step exactly once on continue. Use labels for authored destinations, outer transfers, breaks crossing a switch and a step requiring statements.
- **19–20, 37, 40–42**. Propagate directly only across equivalent cleanup. End owners in reverse binding order, temporaries in reverse acquisition order and fields in their specified reverse order. Preserve partial moves, explicit finish, the handler, pending transfer and last escaping failure, including release of an abandoned result.
- **21, 44**. Share one definition only with equivalent representation, passing, dispatch, failure and cleanup and no speed loss. Incompatible instances need separate definitions. Keep only the selected constant or residual operation.
- **22–23, 36–38**. A last read alone grants no move. Follow the selected transfer. Copy for value semantics, including owned delivery from a borrow, or if a loan cannot be proved. Preserve capture rights, escape, single use and backing for returned loans.
- **24–25, 40–43**. Use native formatting only with equivalent conversions, effects and text. Use a frame if native behavior changes eager start, first advance, cancellation, suspension, delivery or close. Retain unstarted owners. Close the child before outer cleanup. Respect wait restrictions, capabilities, join, guards and memory order.
- **29–30, 39, 47, 51, 53**. Preserve exact precision, wrapping, bits, overload and encoding. Honor the selected ABI, rights and error conversion once. Preserve existing provider details on rethrow and add no source location by default. Refuse unsupported providers.
- **31–32**. Preserve comments and member spacing on surviving constructs. Do not turn comments into directives or change return syntax. Do not suppress generated defects.

Record each measured departure here with the row, count, reason and generation. Counts of candidates include necessary operations and do not establish that each use is justified.

## 1. Directory structure

### Modules

A path identifies one module and the files directly in its folder. A layer is the first folder under `src`, or the first folder of a companion tool. The import column lists only modules in the same layer. Section 2 gives the order between layers. A cross-module import, including a type import or re-export, uses one of the other module's public files. Public names in this table are relative to their module. No file or module imports in a cycle.

| Module folder | Owns | May import within layer | Public files | Part | Tests |
| --- | --- | --- | --- | --- | --- |
| `src/tree` | JavaScript data, names, marks and precedence | — | `binding.ts`, `block.ts`, `expression.ts`, `intrinsic.ts`, `literal.ts`, `mark.ts`, `module.ts`, `operator.ts`, `precedence.ts`, `routine.ts`, `rows.ts`, `run.ts`, `statement.ts`, `tree.ts` | 1 | `test/output/printer` |
| `runtime/collections` | list, slice and block storage | `runtime` | `array.mjs`, `block.mjs`, `bytes.mjs`, `slice.mjs` | 2 | `test/runtime/collections` |
| `runtime/text` | floating spelling for Join | `runtime`, `runtime/numbers` | `text.mjs` | 2 | `test/runtime/text` |
| `runtime/sharing` | width-specific operations on local and shared Word storage | `runtime` | `atomic.mjs`, `place.mjs` | 5 | `test/runtime/sharing` |
| `runtime/numbers` | target rounding, exponentiation and 128-bit storage | — | `power.mjs`, `round.mjs`, `wide.mjs` | 2 | `test/runtime/numbers`, `test/runtime/wide.test.mjs` |
| `runtime/async` | library conversions, iteration and promise observation | `runtime` | `entry.mjs`, `iterable.mjs`, `library.mjs`, `suspension.mjs` | 5 | `test/runtime/async` |
| `src/runtime` | the runtime dependency closure | — | `catalog.ts`, `files.ts` | 1 | `test/runtime` |
| `src/printer` | rendering JavaScript and recording source positions | — | `module.ts`, `words.ts`, `writer.ts` | 1, 9 | `test/output/printer` |
| `src/layout/model` | shapes and places of closed values | — | `place.ts`, `shape.ts`, `union.ts`, `view.ts` | 2 | `test/output/layout/model` |
| `src/layout/loans` | JavaScript addresses and keys for loans of the checked program | `src/layout/model` | `forms.ts`, `place.ts` | 3 | `test/output/layout/loans` |
| `src/layout` | closed storage, sharing of unchanged objects and the combined layout | `src/layout/loans`, `src/layout/model` | `fixed.ts`, `layout.ts` | 2, 3 | `test/output/layout` |
| `src/selection` | native entry checks, published roots, module names and native links | — | `async.ts`, `conversion.ts`, `diagnostic.ts`, `entries.ts`, `exports.ts`, `failure.ts`, `library.ts`, `links.ts`, `modules.ts`, `native.ts`, `options.ts`, `owners.ts`, `request.ts` | 1 | `test/selection` |
| `src/emit/frame` | bindings, source marks, events, native state and links | — | `address.ts`, `bindings.ts`, `closed.ts`, `declarations.ts`, `events.ts`, `expression.ts`, `frame.ts`, `link.ts`, `source.ts` | 4 | `test/output/emit/frame` |
| `src/emit/values` | the expression for each concrete operand and access to its representation | `src/emit/frame` | `array.ts`, `constant.ts`, `copy.ts`, `number.ts`, `place.ts`, `slice.ts`, `text.ts`, `union.ts`, `view.ts`, `word.ts` | 2 | `test/output/emit/values` |
| `src/emit/cleanup` | projected entries, actions and deep release | `src/emit/frame`, `src/emit/values` | `entries.ts`, `ends.ts`, `groups.ts`, `ordered.ts`, `release.ts`, `unwind.ts` | 3 | `test/output/emit/releases` |
| `src/emit/adapters` | reusable native type boundaries | `src/emit/frame`, `src/emit/cleanup`, `src/emit/values` | `helper.ts` | 2, 4 | `test/output/emit/adapters` |
| `src/emit/suspension` | pause, delivery, closing | `src/emit/frame`, `src/emit/cleanup` | `resume.ts`, `close.ts` | 5 | `test/output/emit/control` |
| `src/emit/expressions` | typed expression and use, native calls and storage | `src/emit/frame`, `src/emit/values`, `src/emit/cleanup`, `src/emit/suspension` | `expression.ts`, `places.ts`, `result.ts` | 2, 4 | `test/output/emit/operations` |
| `src/emit/statements` | statements, loops, installation and exits | `src/emit/frame`, `src/emit/values`, `src/emit/expressions`, `src/emit/cleanup`, `src/emit/suspension` | `statement.ts` | 3, 4, 5 | `test/output/emit/control`, `test/output/emit/slots` |
| `src/emit` | one traversal per selected body and assembly of each module | `src/emit/frame`, `src/emit/values`, `src/emit/adapters`, `src/emit/statements`, `src/emit/cleanup`, `src/emit/suspension` | `module.ts` | 4 | `test/output/emit` |
| `src/project` | execution order, files, manifest and startup | — | `emission.ts`, `manifest.ts` | 1 | `test/selection` |
| `src` | entry points available to a caller of the backend | — | `index.ts` | 1 | `test/selection` |
| `reader` | discovery and descriptions of installed libraries | — | `describe.mjs`, `find.mjs`, `homes.mjs`, `package.mjs` | 6 | `test/reader` |
| `command` | target options, command execution and package reader bindings | — | `main.ts`, `reader.mjs`, `steps.mjs`, `support.mjs` | 7 | `test/command` |
| `runtime` | release and fault protocol and approved platform file identities for the self build | — | `node.json`, `fault.mjs`, `release.mjs` | 1 | `test/architecture` |
| `build/platform` | source discovery and checks on native platform inputs | — | `files.mjs`, `inputs.mjs`, `verify.mjs` | 1 | `test/architecture` |
| `build` | JavaScript caller declarations, bootstrap, compiler loading, command, reader and project writing | `build/platform` | `build.mjs`, `check-dist.mjs`, `load-compiler.mjs`, `project.mjs`, `target.d.ts` | 1 | `test/architecture` |
| `build/compiler` | self compilation and independent reproduction | `build`, `build/platform` | `build-frontend.mjs`, `check-frontend.mjs`, `generate.mjs` | 1 | `test/architecture` |
| `examples/audio` | audio operations and re-exported entry points | — | `audio.ts`, `levels.ts`, `mix.ts`, `ramp.ts`, `selector.ts` | 8 | `test/programs/examples` |
| `examples/geometry` | geometric values and transformations | — | `geometry.ts`, `points.ts`, `transform.ts` | 8 | `test/programs/examples` |
| `examples/resources` | retained state, guards and ownership in application code | — | `account.ts`, `meter.ts`, `readings.ts`, `reservation.ts`, `session.ts` | 8 | `test/programs/examples` |
| `examples/application` | executable entry and update of a pixel | — | `main.ts`, `tick.ts` | 8 | `test/programs/examples` |
| `examples/measurements` | reading and transforming a series of measured values | — | `column.ts`, `measurement.ts`, `reader.ts`, `series.ts` | 8 | `test/programs/examples` |

The build installs runtime files under their unique basename in one `runtime/` beside emitted code. The same lookup supplies self-builds and applications. A runtime JavaScript file imports by installed name, so runtime tests load the assembled files. A duplicate basename is an error. Example projects retain their local module names when the tests supply their inputs.

Each file has at most 1,050 lines, preferably 500. Each folder has at most 20 directly contained units, preferably 15. Companions such as `x.ts`, `x.mjs` and `x.out` count once. Subfolders do not count. Divide by subject. Three or more names starting with one word take that word as a folder and drop it from the names. A folder for a single file needs a package or import name that requires it. Normally there are at most four levels below `src` or `test`. The names `internal`, `misc`, `common` and `helpers` do not specify a subject. Only test tools may use `support`.

### Files by module

[The low-level design](../lld/) lists the TypeScript files and their signatures under `src` and `command`, including private declarations. Compare them with `tools/design` as one component. This table lists the remaining files, including every reader input. A TypeScript file added to `reader` requires including that folder in the comparison. Check dependencies and public files against the entire tree. [Part 8](08-tests.md#1-files) lists tests.

| Module folder | Files in this folder |
| --- | --- |
| `command` | `command/reader-process.mjs`, `command/reader.mjs`, `command/reader.mojo`, `command/steps.mjs`, `command/support.mjs` |
| `examples/application` | `examples/application/main.ts`, `examples/application/tick.ts` |
| `examples/audio` | `examples/audio/audio.ts`, `examples/audio/levels.ts`, `examples/audio/mix.ts`, `examples/audio/ramp.ts`, `examples/audio/selector.ts` |
| `examples/geometry` | `examples/geometry/geometry.ts`, `examples/geometry/points.ts`, `examples/geometry/transform.ts` |
| `examples/measurements` | `examples/measurements/column.ts`, `examples/measurements/measurement.ts`, `examples/measurements/reader.ts`, `examples/measurements/series.ts` |
| `examples/resources` | `examples/resources/account.ts`, `examples/resources/meter.ts`, `examples/resources/readings.ts`, `examples/resources/reservation.ts`, `examples/resources/session.ts` |
| `reader` | `reader/describe.mjs`, `reader/find.mjs`, `reader/forms.mjs`, `reader/homes.mjs`, `reader/inputs.mjs`, `reader/origins.mjs`, `reader/package.mjs`, `reader/program.mjs` |
| `runtime` | `runtime/fault.mjs`, `runtime/node.json`, `runtime/release.mjs` |
| `build` | `build/build.mjs`, `build/check-dist.mjs`, `build/command-package.mjs`, `build/first-command.mjs`, `build/load-compiler.mjs`, `build/project.mjs`, `build/target.mjs`, `build/target.d.ts` |
| `build/compiler` | `build/compiler/build-frontend.mjs`, `build/compiler/check-frontend.mjs`, `build/compiler/compiler-project.mjs`, `build/compiler/generate.mjs` |
| `build/platform` | `build/platform/files.mjs`, `build/platform/inputs.mjs`, `build/platform/verify.mjs` |
| `runtime/async` | `runtime/async/entry.mjs`, `runtime/async/iterable.mjs`, `runtime/async/library.mjs`, `runtime/async/suspension.mjs` |
| `runtime/collections` | `runtime/collections/array.mjs`, `runtime/collections/block.mjs`, `runtime/collections/bytes.mjs`, `runtime/collections/slice.mjs` |
| `runtime/numbers` | `runtime/numbers/power.mjs`, `runtime/numbers/round.mjs`, `runtime/numbers/wide.mjs` |
| `runtime/sharing` | `runtime/sharing/atomic.mjs`, `runtime/sharing/place.mjs` |
| `runtime/text` | `runtime/text/text.mjs` |

## 2. Imports

The folders have one order, and a folder imports only from earlier ones. No file imports in a circle.

| Folder | May use |
| --- | --- |
| src/tree | |
| src/runtime | |
| src/printer | src/tree |
| src/layout | |
| src/selection | src/layout, src/runtime, src/tree |
| src/emit | src/layout, src/runtime, src/selection, src/tree |
| src/project | src/emit, src/layout, src/printer, src/runtime, src/selection |
| src | src/layout, src/project, src/selection, src/tree |
| command | src, src/project, src/selection |

These are direct imports within the target. The shared platform supplies the formatting functions used by printer, layout, selection, emission and project. The frontend boundary applies separately.

| Folder | Reads of the frontend |
| --- | --- |
| tree | `base` and `platform` |
| runtime | `base` and type-only imports of `Copy`, `mut` and `uint32` from `@platform/core` for `catalog.ts` and `files.ts`. The `.mjs` files have no compiler imports. |
| printer | `base` and `platform`. Identifier spelling uses the shared Unicode character data exposed for text output. No syntax or checking dependency. |
| layout | Program, selection facts, closed signatures and storage |
| selection | Program, choices, selected facts and sites |
| emit | Program, selection facts and typed bodies |
| project | Assembly, Program, selection, published identities and driver |

Use the closed [shared import boundary](../../../shared/design/hld/writers.md) down to members and construction. Part 8 rejects replacement proofs and routes.

`tree` and `printer` do not know the language Tsonic. They could print any JavaScript that the tree can express.

`layout` has no dependency on `emit`. Follow the [emission order](LLD.md#module-boundaries). Test directory names in the table locate coverage independently of the source module names.

`libraries` imports nothing from `src`, and `src` nothing from it. `command` is the only folder that knows both.

### Grouping imports

Group named imports with the same module request and attributes at their first occurrence. The current link emits named requests with no attributes. Preserve the order of first requests and the order of names within each request. Keep all distinct local bindings, aliases and live imports, including a named default. Leave reexports and incompatible requests separate. For example two requests for `a` and `b as c` from m give `import { a, b as c } from "m"`. Assign names in module scope as before. The printer can join adjacent equal requests. It must never reorder them.

## 3. What is read from Program

Read [the selected answers](answers.md) at the strength supplied. A representation must cover every producer and consumer of its type and preserve calls, native boundaries, order, address identity and fault sites. Keep each id with its family and stamped body. A source offset cannot identify a row.

| JS work | Input | Owner |
| --- | --- | --- |
| ES roots and public signatures | Facts.entries, names, aliases, modules and closed forms | project |
| storage and calls | contents, loans, storage, crossings, access and support | layout and frame |
| used bindings | ordered demand by reason and home, Supply | selection |
| expressions and loops | Use, Expression, Loop, Traversal and their events | emit |
| release and suspension | Cleanup, Outcomes, initial and Resumption | emit |
| diagnostics and maps | sites, name, first demand and related origin | selection and emit |

Pass the executor only on selected edges in [part 5](05-tasks-and-threads.md#10-threads). Keep an independent task root where Invocation.retainsTask requires it.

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
| run.ts, rows.ts | `Run` and `Rows<Row>` hold one row type and runs of it. Reserve and complete a lexical function expression once at its creation mark |
| block.ts | `Block`: the statements of a block. A function body belongs to an expression, so a block does not name the type of its statements; otherwise the files would import each other. |
| binding.ts | `Binding { wanted: string \| null }`, `Label` |
| operator.ts | `UnaryOperator`, `BinaryOperator`: named constants with text and strength |
| precedence.ts | the binding strength of every kind of expression |
| intrinsic.ts | `Intrinsic`: the closed list of JavaScript globals that generated code uses, such as `Math.imul`, `Atomics.load`, `BigUint64Array` |
| literal.ts | `TextLiteral`, `PatternLiteral { text, flags }`, `TruthLiteral`, `IntegerLiteral { negative, magnitude }`, `WideLiteral { high, low, signed }`, `FloatLiteral { high, low, single }`, `Keyword` with the constants for `null`, `void 0` and `this` |
| expression.ts | the union `Expression` |
| statement.ts | the union `Statement` |
| routine.ts | `Routine { parameters, body }`, `RoutineForm { star, waits }` with the constants plain, generator, async and async generator |
| module.ts | `ModuleItem`: `Import`, `Export`, `Reexport`, `FunctionItem { binding, form, routine }`, `ClassItem` with class binding, fields, constructor and named methods ([private classes](02-values.md#private-classes)), `ConstantItem`, `NamedDeprecation { name, message }` for an erased declaration |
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
| `ArrayPattern` | bindings, rest, value |
| `Variable` | binding, value or null |
| `Return` | value or null |
| `Raise` | value |
| `If` | test, yes, no or null |
| `ForOf` | label or null, item, sequence, body, whether to await |
| `Repeat` | label or null, test or null, step or null, body. The index can be declared in the header. |
| `Switch` | ordered strict cases and blocks, with an optional default ([choices](04-functions.md#choices)) |
| `DoWhile` | label or null, body, test |
| `Break`, `Continue` | label or null |
| `Protect` | body, exit: `Caught { binding or null, handler, finalizer or null }` or `Finalized { finalizer }` |
| `Group` | label or null, body |

The exits of `Protect` are types of their own, so an empty one cannot be expressed.

**Binding identity.** `emit` attaches the authored spelling or an ordered set of names from the shared value origin to each binding. All uses refer to that binding by id. The printer resolves lexical collisions. Loop labels use their own active nesting scope. A labelled loop keeps its source label even if no jump refers to it. The printer reserves legal authored labels, including `eval` and `arguments`. Each active label receives its spelling once at entry. Prefix forbidden words, use `loop` for a generated label, and avoid reserved and active labels. Each jump uses the spelling of its target by identity.

## 5. Printer

The only code that produces JavaScript text.

    export function printModule(tree: Tree): PrintedModule        // the text and its mappings

| File | Owns |
| --- | --- |
| writer.ts | the growing text, line breaks and indentation. Text is appended once; no string is built and then indented again. |
| names.ts | the final name of each binding |
| words.ts | reserved words, valid identifiers, quoting |
| numbers.ts | text of numeric literals |
| strength.ts | where parentheses are needed |
| code.ts | expressions, statements and functions. They contain each other, so they are one class; everything that does not recurse is in the files above. |
| mapping.ts | the mappings of a module, from the marks of the tree ([part 9](09-source-maps.md)) |
| module.ts | imports, items, exports |

**Statement order.** Emit a common cleanup continuation at its selected join. Print the statements of each block in order at their actual depth. Start or end the mapped range for each occurrence at its generated position.

**Updates and exits.** A direct arithmetic, bitwise or shift assignment that reads the same lexical binding first uses its compound operator. Keep every conversion around a result and every separate read needed before an effect. A property or index can involve an observable lookup. Only omit a bare return at the end of the outer routine body. Every nested exit still transfers control, including through cleanup.

**Loop counters.** Use the implicit native increment only for shared's proven CountedLoop with unit step, an emitted header variable, a simple comparison and a single step expression. The initializer and comparison keep their original evaluation and source marks. A null proof uses the ordinary loop, including wrapping.

**Element selection.** Consume a single-use selector directly when its bounds event is quiet and the target emits no check. Respect the shared proof and test policy. Evaluate a checked selector once before the check and reuse that value for the access.

**Interpolation.** A character conversion or floating formatter produces text. Start concatenation with its result just as for a string. Force conversion with an empty string only when the initial addition would otherwise be numeric or a single non-string must become text.

**Numeric expressions.** Widening an integer to BigInt needs no reduction when the destination contains the entire source range. Use the opposite strict equality operator to negate an equality test. Preserve relational tests with NaN and the sign of zero wherever observable.

**Parentheses.** Printed only where they are needed. Special cases of the JavaScript grammar: a statement that begins with `{` or `function`, an arrow body that begins with `{`, `??` beside `&&` or `||`, a negative left operand of `**`, a number before a dot, `yield` and assignment as operands.

**Source comments.** Shared selects comments by source site, including whether they follow a statement. Attach them to the native declaration, field or parameter that survives selection. For one statement lowered to several, put leading comments before the first and trailing comments after the last. Keep documented class and constructor sites separate. If the constructor becomes a free function, print the class documentation before the constructor documentation on that function. An implicit receiver has the site of its class and carries none of that documentation. Omit comments of absent items. Print each line through the writer so indentation and map positions agree. Use JSDoc for documentation, safe block comments in parameter lists and line comments on ordinary statements. A comment never changes control flow or introduces a directive.

**Class methods.** Resolve method names on their own prototype before checking interface delivery. Reserve fields and all unique authored method names first. Only competing closed methods need shared instance names. The definition, calls, cleanup and dispatch use that one choice.

**Members.** `object.name` if the name is a valid identifier name, otherwise `object["name"]`. In an object literal the field `__proto__` is written `["__proto__"]`, because the plain form sets the prototype.

**Depth.** Keep recursive printing within the block and constant bounds of parts 4 and 2. Bind long expressions in order with their marks. Include a closure's body height when deciding where to bind an intermediate result. Print a chain of left operands iteratively. Follow successive alternatives in a loop, including the false arm of a conditional expression. Write `else if` when the next test stands alone. Keep statements needed to prepare that test inside its `else` block. Open such blocks in order and close them in reverse order, with their names and marks.

Requests for a helper enter the module's queue once, with the origin of the requesting work for an internal error. Register the binding before the request. Taking another request does not deepen the writer's stack or consume a depth budget.

## 6. Names

**Bindings.** Keep the authored name of each declaration, parameter, field and local.
Use the selected name of a closed function or class in its defining module. A single
application keeps its name. Applications that need distinguishing use the shared type
arguments. A method has its own class scope. A public alias remains a separate export.

Name each copy, release or recursive step helper by its operation and the selected type it acts on. For each required save try shared candidates in order. Keep a supplied authored
spelling unchanged. Join generated words in lower camel case for functions and
values and upper camel case for types. If two generated values both need the
same name, try later choices before numbering the first choice. For storage introduced
only by JavaScript use its role, such as `key`, `result` or `error`. Before printing
a scope, collect its declarations, including later declarations captured by a closure.
The emitter records which module bindings each source routine references. A routine includes its nested closures. An authored local may shadow a module binding unused by that routine. When the routine uses both, give a generated import an alias before renaming the local. Prefer the author’s local import spelling, then prefix the selected name with the file stem or nearest distinguishing directory. A native guard and its imported operation keep distinct bindings, for example rowAt and platformRowAt. Wrap an import group after 120 columns by putting one name on each indented line. Distinct local bindings within one routine still obey the open lexical scopes, including forward captures.
The emitter stores native spellings in the tree. The printer has no dependency
on the program. Reserve legal authored names first, then distinct first choices.
On conflict, try each later spelling before numbering. Recheck first choices
after alternatives are allocated. A unique generated name stays plain. Two generated
counters in one scope become `counter_1` and `counter_2`. A save of an authored
`count` beside it becomes `count_2`. Use one fixed strict-module spelling table in the printer, from [ECMAScript identifiers](https://tc39.es/ecma262/multipage/ecmascript-language-lexical-grammar.html#sec-names-and-keywords) and [identifier early errors](https://tc39.es/ecma262/multipage/ecmascript-language-expressions.html#sec-identifiers-static-semantics-early-errors). Bind a forbidden word with an underscore prefix, for example `_await`. Use the same prefix for a global referenced by generated code in that scope. Reserve legal authored names before these alternatives. Retain legal labels, fields, paths and public export aliases. For a TypeScript type alias also apply the fixed type-position exclusions. No target compiler is consulted while generating names. Resolve ties in declaration order. Release reservations on scope
exit, including the suffix counters, so independent functions and loops reuse names.

**Output modules and link names**

The [library manifest](07-command.md#5-manifest) records the public
names and passing conventions. For library declarations see [TypeScript callers](#typescript-callers-of-a-library).

**Output modules.** A module becomes a file if a selected export belongs to it or if it defines a function or a module constant that is needed. Use the shared package and logical source path with the JavaScript extension.
For example, `shop/orders/lines.ts` produces `shop/orders/lines.mjs`. Keep classes
and their methods with the defining source. Erased types add no runtime declarations.
Keep `start.mjs` and `runtime/` at the output root. Reserve these and the manifest and
handle names before assigning package directories. If a package collides, rename
its first component consistently for all its files. Form relative module URLs from
the importing directory, including re-exports and links to runtime and native files.
Leave bare package names and absolute URLs unchanged. The manifest records paths
relative to the output root. Neither physical source paths nor module numbers name files.

**Link names.** The name that a module exports is data of the tree (`Export { binding, name }`), and importers use the same text. The name inside the module can differ. So modules can be printed in any order.

Reserve P24 public names first. Keep the first exported spelling for internal imports from the defining module. Assign private cross-module names to functions then constants in program order. Qualify a class constant as `Math_PI`. For a private conflict or `then` add a suffix such as `size_2`.

Keep event sites in the compiler for diagnostics and source mapping. Fault arguments in generated JavaScript contain just the operation name. Omit all compiler-added source locations and placeholders. A provider’s own failure details remain its data.

## 7. Runtime

Real `.mjs` files with their own tests, copied into the output if they are used. A runtime file knows no Tsonic type.

| File | Functions | Needs |
| --- | --- | --- |
| fault.mjs | `Failure` holds the captured message. [Part 4](04-functions.md#11-errors) maps each failure to P0 language faults. Keep the originating operation and span separate from the message. Internal errors stay outside the language. | |
| round.mjs | `round32(value)` takes an exact `bigint` to `float32`. `roundBFloat(value)` takes an exact `bigint` or a number to `bfloat16`. `packBFloat(value)` and `expandBFloat(word)` move a `bfloat16` between a number and its two bytes. | |
| power.mjs | `power` and `powerWide` use multiplication modulo the selected width and a uint32 exponent. | |
| wide.mjs | `require128` checks a bigint against the declared signed or unsigned host domain. | |
| array.mjs | `change(array, positions, values)`: puts the values into the array and returns it, for a constant array that is mostly zero. `cutList(list, count, release)`: releases the elements from `count` on, the last one first, also after an error. `appendAll(list, data, start, count, copy)`: puts `count` elements of `data`, from `start` on, behind the last one. `resizeList(list, count, value, copy, release)`. `gaps(list, positions)`: a new array with the elements at these positions, as far as the list has them. `leaveOut(list, positions)`: closes the gaps of these elements in the list itself, in one pass, and returns it. | |
| block.mjs | `allocate`, `capacity`, `put`, `project`, `take`, `end`, `transfer`, `slide` and `free` keep live slots and transfer their contents as in [part 10](10-machine.md). | |
| atomic.mjs | Shared typed arrays and atomic instructions returning the old value on updates. | |
| place.mjs | Local word addresses, projections, load, store, compare, exchange and width-specific addition. | |
| release.mjs | `unwind(step, value, executor)`: releases a value whose parts can own values of its type; `unwindClosure(executor)`: the function `release` of a closure of such a type ([part 3](03-loans-and-releases.md#9-deep-structures)) | |
| bytes.mjs | a list of `uint8` as `{ data, count }`: `makeBytes(data)`, `addByte`, `popByte`, `removeByte`, `insertByte`, `appendBytes`, `clearBytes`, `dropBytes(list, count)` for the first bytes, `reserveBytes`, `resizeBytes`, and for a library `copyPart(data, start, end)` and `bytesFrom(data)`, and `copyNumbers(data, start, end)` and `bytesOfNumbers(list)` where it has a list of a type parameter. For a native file `plainBytes(data)`, `takeBytes(data)` and `viewOf(data, start, end)`, which copy nothing. | |
| slice.mjs | `checkPart(count, from, to, …)`, `exchange(data, start, count, first, second, …)`: two elements of a part change places, `elementsOf(part)`: an array with them, which is the array itself if the part has all of them, `joinPart(part, separator)`, `partOf(data)`: the part with all elements | fault |
| text.mjs | `showDouble`, `showSingle`, `showHalf` and `showBFloat` spell floating values for Join. | round |
| entry.mjs | Supply the caller executor for a loaded library through the platform Executor. | — |
| library.mjs | Capture malformed host text, preserve thrown values, attach release work and adapt native promises and iterators. | fault |
| suspension.mjs | Bridge one registration to the selected executor and make its stop function available to close. | library |
| iterable.mjs | `asyncItems` and `itemsOf` convert changed items. `openItems` and `openAsyncItems` open an iterable of a library for the explicit request loop. `guardInputs` carries the generated unopened end or provider return and the first transfer. | library |

`…` stands for `operation, site, start, end`.

`catalog.ts` lists each binding used by the emitter as a `RuntimeFunction { file, name }` and each file's dependencies. No unused binding stays in the catalog. Check the catalog against emitter imports and runtime exports. Account separately for exports used only between runtime files, including the `closeInputs` symbol.

Build layout-specific representation copies and release helpers as trees once per closed type and module. Emit a selected clone as an ordinary instance.

**The caller copies the runtime.** `JavaScriptProject.runtime` lists the file names. The command copies them from `dist/runtime` into `runtime/` of the output. A caller of the API does the same.

## 8. Selection

Use the writer interface selection directly. Borrow its LoanFlow and resolve
slot numbers through that flow. For each Owned demand of an interface
delivery, require the table if the concrete value needs release.
Keep that decision separate from the presence of borrowed deliveries.
Call `select(assembly, choices)` once. Use `Invocation.target` for the selected callee and the supplied job and supplier identities for wrappers. Read `Facts.driver` as in [part 10](10-machine.md#application-entry). Project the first issue with its optional choice position and source site. Resolve only reached dependencies.

A made copy has an ordinary instance id. Use `made()` before requesting any declaration. Name a made function from its closed owner. Keep the supplied module, first request origin and signature. Do not expose the function through a guessed export.

`selection` answers everything that `emit` has to know about other modules. `project` runs the steps and collects the files.

| File | Owns | Excludes |
| --- | --- | --- |
| selection/failure.ts | validate the selected driver identities, emitted exports and required device capabilities before emission | finding service demand or registering roots |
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

**Entries.** Use `Facts.entries` in order. Keep each root’s ES spelling, including `export { f as g }`. Check only JS boundary constraints. Record actual exports in the manifest.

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

**Entries.** Reject an exposed hidden tag with `JS_EXPORT` at the export. Check transparent fields, elements, tasks, sequences and callable signatures. Use the declared visibility of an ordinary class. A class whose fields would expose a tag becomes opaque in every public declaration, including nested uses. Keep internal field checks. For `Box.x: int32 | float64`, declare a branded Box without x.

For each owned result ask P24 `Facts.hasDuty(type)`. This covers visible ends, required Finish, and hidden payloads of unknown outside origin. Do not inspect captures or implementations to decide again. A loan carries no public end. Outside code cannot call a lowered class method, including a drop or finish hook.

An entry selected with an owned parameter of that exact closed type can take the value back. List every match in selection order, then parameter order, and stop at this path. Otherwise descend through the paths in section 9, in P24 contents order. A task runs to delivery. A sequence has iterator return. Check the delivered values and items. A record permits taking back the owned fields separately. A class with a duty needs a receiver for the class, even when fields are readable. A callable or interface with a duty also needs a receiver for the whole value. For `Ticket[]`, take back the list or each Ticket.

Refuse the first uncovered duty with `JS_EXPORT` at `Entry.origin`, including a re-export. Give the uncovered type. List the receivers in the result's manifest row. Keep `End` links at each exporting home.

**Output.** Assign files in module order from P24 `demand`. Keep each subject, reason, home and first origin. Serve every use, including hook-only dependencies from failures. Keep host and device demand distinct under `kernels`. Bind private JS helpers only where emitted.

Keep the definition or closure with each selected site. Retain its source identity, start and end. Include the originating closed instance in a generic refusal. Keep the first demanding body with each provider use and the requesting instance with each helper. Never search by source offset.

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

Group compatible requests in first-load order under [grouping imports](#grouping-imports).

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
| `modules.at(file)` | `OutputModule { module, path, functions, constants }`: selected host numbers and constants to define, in program order with bound variants distinct |
| `host(from, number)`, `constant(from, id)` | `ImportLink { specifier, name }`, or null if it is in the module `from` |
| `functions.at(application)` | validated FunctionLink at that application’s `Supply` position |
| `exports(file)` | rows `ExportLink { target, name }`. A target in the module becomes an `Export`. A function of another module becomes a `Reexport` of its `ImportLink`. |

## 9. Files of a build

| File | Owns | Excludes |
| --- | --- | --- |
| runtime/files.ts | `RuntimeFiles`: the runtime files that the output uses and everything those need | copying them |
| project/files.ts | `JavaScriptFile` with path, text, source paths and mappings | map JSON in command/maps |
| project/start.ts | `startModule` writes the Node executable `start.mjs`. Enable source maps before importing and calling the synchronous entry selected in [part 10](10-machine.md#application-entry). | service discovery and waiting |
| project/declarations.ts | public signatures, aliases and declaration files | selecting entries |
| project/types.ts | caller types from closed layouts and passing modes | changing a layout |
| project/manifest.ts | the data of `manifest.json` | writing it |
| project/emission.ts | the order of the steps, and the result: a project or one diagnostic | bodies, which `emit` translates |
| emit/frame/link | the binding for an instance, a constant, a runtime function, an external function or a helper in the current module, with the imports this needs, and which helpers still have to be added, which bindings are never assigned again, and the first limit that is exceeded | names, which the printer chooses; how a helper is written |
| emit/adapters/helper | drain requested representation, conversion, release and dispatch helpers | selecting bodies |
| emit/attributes | messages for selected deprecations on functions, parameters and declarations | escaping a comment |
| emit/module | tree of one output module and the runtime files it uses | marker validation, file names and link names |

    Program -> JS layout -> bindings and boundaries -> modules and links -> tree -> printer -> files and manifest

Every step before `emit` is finished for the whole program first. If one of them finds an error, nothing is emitted.

**Result.** `JavaScriptEmission { project, diagnostic, internal }` gives `JavaScriptProject { declarations, files, runtime, profile, launcher, exports, bindings }` on success. Return the first P24 `Refusal { code, message, site, related }` with no files on refusal. Use `siteOf` for source sites, null for options. Keep one optional related site in the same source. Reserve `internal { diagnostic, cause }` for compiler errors.

The manifest is `{ target, program, profile, start, exports, bindings }`. Use `js`, command version and name, profile and launcher path or null. Each export gives `module`, `types`, `name`, `parameters`, `result` and `takeBack`. Applications omit null `types` on disk. Use `Location` for every Change and `Direct` for Read and Own ([part 3](03-loans-and-releases.md#a-caller-outside-of-the-program)). JS creates no native type definitions. The `types` path leads to TS declarations. List each loaded binding `{ id, name, specifier }` once in first-use order. Object accesses or synthesized values that load nothing have no row. Look up a selected link by external identity. A runtime operation occupies no link position. Applications of one declaration share its binding id and the first one supplies its manifest row.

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

For each root with selected entries, `project/declarations` writes one `.d.ts` beside
the matching `.mjs`. Use the same publication rows and passing modes as the manifest, including
renames and re-exports. Each library export in the manifest names its `types` file.
A package author points the corresponding `exports` condition `types` there before
`import`. The build leaves the author's package file alone. A sibling `.d.mts` forwards
direct imports of the `.mjs` to the same declarations. Keep these files in `project.declarations` with no source maps. Only executable
modules go in `project.files`. Applications have an empty declaration list.

Use [part 2](02-values.md) layouts and P24 `names` for selected roots, aliases and stable identities.
Use `selected(root)` and `alias(type)`. Emit companion aliases in source order. Use `code(type)` only as the quoted identity of a brand. Name the handle from the selected type.
Keep the identity independent of its local spelling. Form declaration references from the
directory of their own file, including references to the shared handles file. Use authored
parameter names when available and protect them from generated keys. Discovery numbers stay private.
When a public word cannot bind a type or changes how TypeScript reads a type reference,
declare a fresh local type and export it under the public word. References use that local.
A function and type with the same public spelling share a binding and one export clause.
Write other types structurally. Do not copy source comments. A thrown failure adds no return arm.

| Value | Declaration |
| --- | --- |
| Integer through 32 bits, float / 64-bit or 128-bit integer | `number` / `bigint` |
| Text, truth, absence, optional, untagged choice | `string`, `boolean`, `null`, union with `null`, union |
| Record, transparent class | Public fields. Omit lowered free functions. |
| List, fixed array | `Array` with literal length for fixed storage. Byte lists have data and count. Fixed uint8 and float16 use `Uint8Array` and `Float16Array`. |
| Function, task, sequence, async sequence | Call signature, `Promise<T>`, generator, async iterable |
| Location | Base and key for input, trailing key array and returned base for result, as in [part 3](03-loans-and-releases.md) |
| Opaque class, interface | Brand in `handles.d.ts` per closed type across roots. Expose no fields. Dispatch stays private. |
| A deliberately opaque JS payload, such as the receiver held inside an interface | `unknown` only for that payload. Preserve the public handle and its brand. |

Describe the selected shapes once per declaration file. Reuse existing aliases. At a repeated structural object or a recursive edge, bind a fresh private name and print references. Bind it before printing its children. Use an interface for a recursive record where a bare alias would refer to itself. Walk with an explicit work list. Each selected shape and outgoing field contributes at most once per distinct passing form. Shared subtrees cannot cause exponential expansion.

For `class Folder { children: Folder[]; }` in a public result with ordinary fields, an unnamed shape can use `interface Folder { children: Folder[] }`. No additional JS export. No depth cutoff to unknown. This does not legalize a transparent recursive source alias. An invalid exposure follows section 8. A required layout missing from Program stops generation.

### The interface of the package

`src/index.ts` exposes ordered choices and opaque published ids. Preserve the program of each id. P24 validates choices. Reject malformed JS arguments at the API boundary. For a non-uint32 position, `invalidRange` supplies a `RangeError`. Apply [part 4 §11](04-functions.md#11-errors) at delivery. Check the captured `Invalid position` message and the original `RangeError` in `cause`. A static member needs a preceding function link. A field needs a preceding class.

| Function | Does |
| --- | --- |
| `createOptions(worker)` | native bindings and worker profile. Test mode retains checks for acknowledged accesses. |
| `createChoices()`, `selectEntry(choices, entry)`, `selectName(choices, root, name)` | collect the caller’s ordered choices |
| `prepareJavaScript(assembly, choices)` | call P24 `select(assembly, choices)` once. JavaScriptPreparation contains the request or the first issue with position and reason. The other field is null. The internal union tag stays private. |
| `externals(request)` | ordered application positions including repeated declarations with distinct closed applications, origin and native arity |
| `libraryExport(specifier, access, name)`, `linkFunction(options, id, form, binding)` | validate the access and add a link with that LibraryExport |
| `linkStatic(options, name)` | the function of the last link is a static one with this name, and the link names its class |
| `linkValue(options, kind, parts)` | adds the next conversion of the last link or of the last field |
| `linkObject(options, id)` | adds a class of plain data, by the id of its type |
| `linkField(options, name, optional)` | adds a field to the last class. Its conversion follows. An optional one is passed only if it is not `null`. |
| `linkText`, `linkNumber`, `linkTruth` `(options, name, value)`, `linkNothing(options, name)` | adds a field that the program does not see and that always has this value, or `null` |
| `emitJavaScript(request, options)` | `JavaScriptEmission` for that program and these JS bindings |

Use empty choices for an application. For a library pass `ById` or `ByName(root, name)` in request order. Only the command supplies all published entries when the filter is absent. Reuse the selection for discovery and emission. In `build/target.d.ts`, `LinkForm`, `LinkAccess` and `LinkConversion` admit exactly the external rows of section 8. A default export uses named access with the name `default`. Exclude internal native adapters. `TargetCode` lists exactly the public diagnostics including `JS_INTERNAL`. Check these sets as well as the function signatures.

The compiler itself as a project is in [part 7](07-command.md#6-how-the-command-is-built).

## 10. Tests

The tests of the output keep the observations that require JavaScript here. [Part 8](08-tests.md#3-shared-cases) defines how the same emitter, files and task receiver serve the cases, generated sets and applications of the shared compiler. A library uses the published entries of its roots. Runtime files come from the build of this target. A fixture that needs a pending task has its own link. No test changes the runtime to influence scheduling.

1. **Printer, by structure.** Printed text is parsed by an independent parser and compared with the tree. The trees are generated, with every expression in every operand position.
2. **Printer, by value.** Generated arithmetic is evaluated by Node and by the test.
3. **Names.** Reserved words, invalid identifiers, roots of intrinsics, two blocks in a row, nested blocks, wanted names that look like generated ones or temporaries, an arrow that refers to a later binding of an enclosing block.
   **Statement order.** Check the order and indentation of assignments and guards in randomly nested blocks, including repeated runs at several depths. Check the boundary from a marked call to unmapped text at every occurrence.
4. **Runtime.** Exercise each selected module in Node. Test local words and two workers acting on the same typed storage.
5. **Catalog.** Equal to the exports of the files. The texts and names of the failures are equal to those of the frontend.
6. **Project.** Checked examples for each message, unused imports, hook-only dependencies and ordering of roots.
7. **Modules.** Accept 256 nested constants and require JS_LIMIT with the source position at 257. Check the deepest source blocks and closures accepted by shared. Test at least 1,000 flat cases with a default, both early and late results, and a setup or effect that only a reached case may run. Check successful copy and end through at least 300 nested types. Check the result and call count for long expressions around closures. Exercise exports, imports and runtime dependencies. A genuine provider refusal still returns no files.

# 8. Tests

Check parts 1–7 and 9 against P0 and P24. Whole programs exercise the current JavaScript command and its clients.

[Handbook examples](../../../../tests/TESTING.md#handbook-examples) describes the check of the handbook. JavaScript also
compares the printed diagnostics of the pages.

Check the executable module of a built project for source comments on declarations
and on both edges of a statement. Run the result and check its value, including
comments with a block terminator and a return with a trailing comment.

## 1. Files

Keep tests under their subject. Group generated code under `output/` and complete clients under `programs/`. Builders belong in `support/`. Test selected roots under `selection/` and installation under `command/`. The inventory includes command inputs, client files, fixtures and whole programs. Project names omit `.json` under `test/programs/corpus`. Check every example recursively. Resolve imports in generated cases and workers relative to their temporary project. Test imports use this tree.

Single-source tests write native facts on the declarations before checking.
Use the shared executor and frame fixtures for emitted library roots.
Call two distinct loaded libraries, including concurrent calls and native
reentry. Check the same slot across idle time, late end of an owner, a
returned callable, an iterator and a rejected completion. Exercise
reference counts, mutex guards and atomics with the installed common library.
Check observable cleanup order, including the last failure on each path.
Use a failing division when a path must fail at a machine operation.
For each integer width check the selected arithmetic policy against exact integer
results reduced to that width. Exercise division by zero and invalid shift counts
at the operation. A proof that the operation cannot fail removes only its failure
check. Conversion from a float truncates before the destination range check.

For generated integer expressions compare with an independent interpreter
that wraps each arithmetic result to its width and stops at a zero divisor.
Checked arithmetic, reference counts and map storage belong to common.
Exercise those through their published interfaces. Assert the JavaScript
representation only for operations the compiler owns.

Test a native binding with an explicit import of a JavaScript file.
Distinguish an absent binding, an absent export and an incompatible
signature. Test unsupported TypeScript declarations through declared package
exports as well as direct JavaScript references. A valid native shape alone
does not authorize a call in Tsonic source. For private wrapper imports
test resolution through the wrapper's own direct dependencies (command 21 §6).
Use platform-backed locks and fences. An unbound thread launch must
fail at the first reached provider use, including a use in common.
For authored bindings import an explicit JavaScript provider and attach
`binds` to the declared subject. Exercise an unbound declaration separately.
Use the common collections for map and set iteration, including removal
and reinsertion across a cleanup. The compiler emits their ordinary
iteration methods. Check both null and undefined on entry and the selected spelling on exit.
Use an opaque handle for direct link tests and
`common:interop` for the public Unknown class.

| File | Owns | Excludes |
| --- | --- | --- |
| test/architecture/structure.test.mjs | folders, imports, sizes, and the files of the designs | |
| test/architecture/dependencies.test.mjs | direct and indirect dependency inventory and enforcement from [dependencies and library calls](06-libraries.md#dependencies-and-library-calls) | user package choices |
| test/architecture/native.test.mjs | approved files and shrinking list of unapproved native files, including tests | generated output outside the repository |
| test/output/emit/lowering.test.mjs | signed lowering forms, checks, native calls and private representations | |
| test/output/printer/output.test.mjs, with `output/` | the printer: generated trees, names including names of typed arrays the emitter never uses, parentheses, numbers, texts | |
| test/runtime/runtime.test.mjs | exact error texts of the language fault rules and immutable delivery | |
| test/selection/project.test.mjs, with `support/build.mjs` | published entries, links, manifest and messages | |
| test/output/emit/body.test.mjs, test/runtime/numbers/number.test.mjs, test/output/layout/layout.test.mjs, test/output/emit/operations/callee.test.mjs, with `support/` | verified test bodies covering statements, numbers, places of loans, calls | |
| test/output/emit/control/scope.test.mjs, test/output/emit/releases/release.test.mjs, test/output/emit/releases/order.test.mjs | random bodies: what each way out releases, and in which order | |
| test/output/emit/slots/update.test.mjs, test/output/layout/loans/keys.test.mjs, test/output/layout/copies.test.mjs, test/output/emit/frame/inputs.test.mjs, test/output/emit/values/constants.test.mjs, test/output/emit/slots/objects.test.mjs | assignment in place, keys of addresses including the one slot that a native function receives for its result key, copies, also those that an input gets, constants, literals of objects | |
| test/programs/applications/departures.test.mjs, test/programs/applications/operations.test.mjs with test/programs/applications/operations.ts, test/programs/applications/reading.test.mjs, test/programs/applications/ticket.test.mjs | Check exits, operations, ordered uses and direct successors. In the arithmetic client the definition of `run` is its direct export. Use that name’s site for `Entry.origin`. Run Ticket through the selected entry and native providers with normal delivery, failed check and failed delivery. For the failing end use the checked HeldTicket around one external ticket. Test generator return separately. | |
| test/programs/applications/console.test.mjs | supply the printing operation, build with the installed command and return the two streams and exit to the common program runner | |
| test/programs/applications/entry.test.mjs, test/runtime/numbers/numeric.test.mjs, test/runtime/faults.test.mjs, test/output/layout/loans/places.test.mjs, test/output/emit/slots/replace.test.mjs, test/output/layout/loans/borrows.test.mjs, test/runtime/sharing/sharing.test.mjs, with `programs/applications/` | whole programs: expressions, numbers, failures, places, `exchange` and `replace`, loans | |
| test/output/emit/releases/chains.test.mjs | releases of long chains, and of random values whose types can own each other | |
| test/output/emit/values/construction.test.mjs | constructors, conversion of a record with a loan-holding class, unreachable operands and ignored sequence values | |
| test/output/emit/values/constants.test.mjs | all shared choices of constants and their results after a call or a wait | |
| test/output/printer/source-maps.test.mjs | the mappings, and the lines in the stack of an error | |
| test/output/emit/control/advance.test.mjs | loop requests, changed exit destination, finally reading an entry and a grouped switch with normal and returning arms | |
| test/output/emit/control/cleanup.test.mjs, test/output/emit/operations/closure.test.mjs, test/output/emit/operations/closure-release.test.mjs, test/output/layout/loans/loans.test.mjs | releases on every way out, closures and what they own, random functions on loans | |
| test/output/layout/model/views.test.mjs, test/selection/selection.test.mjs, test/output/layout/model/unions.test.mjs, test/output/emit/values/parts.test.mjs, test/output/layout/model/records.test.mjs, test/output/emit/values/records-in-programs.test.mjs | tests and tags of unions, fields that several members have, records | |
| test/runtime/collections/elements.test.mjs, test/runtime/text/values.test.mjs, test/runtime/collections/slices.test.mjs | arrays, lists, text and slices | |
| test/output/emit/adapters/dispatch.test.mjs, test/output/emit/operations/specialization.test.mjs | interface values, one body for each closed type | |
| test/output/emit/control/suspension.test.mjs, test/runtime/async/waiting.test.mjs, test/runtime/async/async.test.mjs, test/programs/start.test.mjs | tasks and sequences, and the start of a program | |
| test/runtime/async/executor.test.mjs, test/runtime/async/frame.test.mjs, test/runtime/async/retained.test.mjs, test/runtime/async/subscription.test.mjs | selected caller in calls, converted callbacks and cleanup, registration, completion and retirement, retained promise identity and stop ownership | |
| test/runtime/machine.test.mjs, test/runtime/sharing/sharing.test.mjs | block ownership, order arguments, both signs at all word widths, boolean representation, alignment and shared identity | |
| test/output/emit/module.test.mjs, test/selection/exports.test.mjs, test/selection/loading.test.mjs | the modules of the output, what they export, loading them | |
| test/programs/cases/async.test.mjs | tasks and async sequences as native promises and generators: what is refused, what is observed, and the order of releases | |
| test/programs/cases/static.test.mjs | sizes and static arguments arrive as numbers, without a call at run time | |
| test/programs/cases/wrapping.test.mjs | modular operations keep the width and the sign of their type | |
| test/programs/cases/cases.test.mjs, test/programs/cases/written.test.mjs, test/output/evaluate/evaluate.test.mjs, with `output/evaluate/` | the cases of the frontend, generic functions against written types, the interpreter against the output | |
| test/output/emit/control/combinations.test.mjs | the complete product of holders and control paths of the shared test plan. A worker receives paths and inputs, loads the emitted synchronous entries of the thread column, and returns the calls in order | rules of ownership and calculation of the expected traces |
| test/output/emit/control/pairs.test.mjs | programs of the frontend in which a failed release, or the error of a type parameter, leads to a handler or a finalizer, and bodies with several results that nobody gets: each gives what the model of the language in the frontend gives, and the same as its twin | |
| test/output/emit/releases/given-away.test.mjs | programs of the frontend in which a value is given away and its place filled again: each object is released exactly once | |
| test/output/emit/frame/bodies.test.mjs | random bodies of the frontend with values that have to be finished: each one that is accepted gives what the judge of the frontend says, for every input. COUNT and SEED choose others | |
| test/output/emit/control/conditions.test.mjs | programs of the frontend that rely on a condition with several parts: with each member of the union, everything that is made ends once. STEP=1 takes all conditions with up to three tests. The same for a write behind a condition, with a change in between | |
| test/output/emit/releases/known-arms.test.mjs | programs of the frontend with a union that has an arm that has to be finished: each object ends exactly once, for every answer of the conditions | |
| test/output/emit/values/number-bounds.test.mjs | functions with a bound such as `int32 \| float64`: every operation with every pair of numeric types, and generated bodies, against the same body with the type written into it. EVERY=1 takes all pairs, COUNT and FROM choose the generated bodies | |
| test/programs/examples/examples.test.mjs, test/programs/examples/recorder.test.mjs, with `test/support/recorder.mjs` reading `test/programs/examples/recorder/` | the programs of `examples`, and one larger program | |
| test/cost/pairs.test.mjs | compare the five shared cost groups and the JavaScript async depths with handwritten implementations | section 6 |
| test/cost/cost.test.mjs, with `cost/` | results and output checks for local and worker programs | |
| test/architecture/declarations.test.mjs, test/architecture/dist.test.mjs | package declarations in `build/target.d.ts`, the initial and writable `test` flag, and whether `dist` matches the sources | |
| test/command/exports.test.mjs | static resolution of defining bindings, stars, cycles and class methods | |
| test/command/modules.test.mjs | ordinary source imports, installation identity, diagnostics and emitted calls | |
| test/command/command.test.mjs | the cases in `command/contract` of `tsonic`, failures while writing, builds at the same time, limits of settings | |
| test/command/declarations.test.mjs | library declarations, emitted calls and strict TypeScript clients through package and direct imports | |
| test/command/command-js.test.mjs, with `command/` | the actual command, JSDoc on functions, parameters, fields and erased types, comment escaping, marker refusals, adjacent acknowledged and ordinary bounds checks with and without `--test`, and the JavaScript cases in `test/command/js`. The shared fault injector belongs to part 21 of the frontend. | |
| test/self/self.test.mjs | The compiler builds its own command. Two further generations reproduce the same output. | ordinary command cases |
| test/command/install.test.mjs | checkout packages from `npm pack`, installed without network outside of the repository, and started there | |
| test/reader/describe.test.mjs | the steps for an answer and for the links, with a stand-in for the command | |
| test/reader/native-bindings.test.mjs | formal slots, member form, inheritance, alias identity, stale implementations and non-callable exports without declarations | |
| test/reader/node-types.test.mjs | every Node declaration of the provider, including members, through the reader and frontend | test/reader/node-types/ contains the extra declarations used only in reader fixtures |
| test/reader/npm.test.mjs | programs that use functions of Node and of packages, compiled and run | |
| test/reader/shapes.test.mjs | the ways in which packages write their exports, each one called by a program | |
| test/reader/basics.test.mjs | basic declarations and unsupported forms at imports | |
| test/reader/typings.test.mjs | ways to write a type that well-known packages use, each one called by a program | |
| test/reader/callbacks.test.mjs | the same for functions that a package gets and gives | |
| test/reader/foreign.test.mjs, test/output/emit/adapters/native-values.test.mjs | native files and their rules, and the form of each value there, including nested arrays | |
| test/reader/libraries.test.mjs | the forms, single signatures, the names, Node's modules and the packages in `reader/packages` | |
| test/reader/library-rest.test.mjs | programs that call functions with any number of values: single ones, none, a list and a part of one | |
| test/output/emit/adapters/library-links.test.mjs | the links of the packages and of Node's modules, carried out on Node | |
| test/programs/programs.test.mjs, with `programs/` | the command and its clients against [whole programs](#8-whole-programs) | portable language cases |

### Test inventory

| Module folder | Files in this folder |
| --- | --- |
| `test/architecture` | `test/architecture/declarations.test.mjs`, `test/architecture/dependencies.test.mjs`, `test/architecture/dist.test.mjs`, `test/architecture/native.test.mjs`, `test/architecture/structure.test.mjs` |
| `test/programs/cases` | `test/programs/cases/async.test.mjs`, `test/programs/cases/cases.test.mjs`, `test/programs/cases/generic-forms.test.mjs`, `test/programs/cases/self-host.test.mjs`, `test/programs/cases/static.test.mjs`, `test/programs/cases/wrapping.test.mjs`, `test/programs/cases/written.test.mjs` |
| `test/command` | `test/command/command-js.test.mjs`, `test/command/compiler-entry.test.mjs`, `test/command/command.test.mjs`, `test/command/declarations.test.mjs`, `test/command/exports.test.mjs`, `test/command/install.test.mjs`, `test/command/language-inputs.test.mjs`, `test/command/main.ts`, `test/command/modules.test.mjs`, `test/command/native-slots.test.mjs`, `test/command/runtime-provider.test.mjs` |
| `test/command/js` | `test/command/js/new.txt`, `test/command/js/output.txt`, `test/command/js/packages.txt` |
| `test/cost` | `test/cost/README.md`, `test/cost/cases.mjs`, `test/cost/compiler.mjs`, `test/cost/control.mjs`, `test/cost/cost.test.mjs`, `test/cost/loops.ts`, `test/cost/maps.ts`, `test/cost/pairs.mjs`, `test/cost/pairs.test.mjs`, `test/cost/shared.ts`, `test/cost/worker.ts` |
| `test/cost/basics` | `test/cost/basics/hand.js` |
| `test/cost/construction` | `test/cost/construction/hand.js`, `test/cost/construction/input.ts` |
| `test/cost/depth` | `test/cost/depth/hand.js`, `test/cost/depth/input.ts` |
| `test/cost/growth` | `test/cost/growth/hand.js` |
| `test/cost/lists` | `test/cost/lists/hand.js` |
| `test/cost/operations` | `test/cost/operations/hand.js` |
| `test/cost/waits` | `test/cost/waits/clock.mjs`, `test/cost/waits/hand.js` |
| `test/output/evaluate` | `test/output/evaluate/bodies.mjs`, `test/output/evaluate/evaluate.test.mjs`, `test/output/evaluate/evaluation.mjs`, `test/output/evaluate/session.ts` |
| `test/reader` | `test/reader/basics.test.mjs`, `test/reader/callbacks.test.mjs`, `test/reader/carry.mjs`, `test/reader/describe.test.mjs`, `test/reader/foreign.test.mjs`, `test/reader/libraries.test.mjs`, `test/reader/library-rest.test.mjs`, `test/reader/native-bindings.test.mjs`, `test/reader/node-types.test.mjs`, `test/reader/npm.test.mjs`, `test/reader/projects.mjs`, `test/reader/shapes.test.mjs`, `test/reader/typings.test.mjs` |
| `test/reader/node-types` | `test/reader/node-types/child_process.d.ts`, `test/reader/node-types/crypto.d.ts`, `test/reader/node-types/fs.d.ts`, `test/reader/node-types/os.d.ts`, `test/reader/node-types/path.d.ts`, `test/reader/node-types/process.d.ts` |
| `test/reader/node-types/fs` | `test/reader/node-types/fs/promises.d.ts` |
| `test/reader/node-types/path` | `test/reader/node-types/path/posix.d.ts`, `test/reader/node-types/path/win32.d.ts` |
| `test/reader/node-types/timers` | `test/reader/node-types/timers/promises.d.ts` |
| `test/reader/packages/page` | `test/reader/packages/page/package.json` |
| `test/reader/packages/page/lib` | `test/reader/packages/page/lib/index.d.ts`, `test/reader/packages/page/lib/index.js` |
| `test/reader/packages/texts` | `test/reader/packages/texts/index.d.ts`, `test/reader/packages/texts/index.js`, `test/reader/packages/texts/package.json` |
| `test/reader/packages/tree` | `test/reader/packages/tree/package.json` |
| `test/reader/packages/tree/made` | `test/reader/packages/tree/made/index.d.ts`, `test/reader/packages/tree/made/index.js`, `test/reader/packages/tree/made/types.d.ts` |
| `test/output` | `test/output/client.ts`, `test/output/generate.mjs`, `test/output/lower.mjs`, `test/output/shape.mjs`, `test/output/validate.mjs` |
| `test/output/emit` | `test/output/emit/body.test.mjs`, `test/output/emit/lowering.test.mjs`, `test/output/emit/module.test.mjs` |
| `test/output/emit/adapters` | `test/output/emit/adapters/dispatch.test.mjs`, `test/output/emit/adapters/library-links.test.mjs`, `test/output/emit/adapters/native-values.test.mjs` |
| `test/output/emit/control` | `test/output/emit/control/advance.test.mjs`, `test/output/emit/control/cleanup.test.mjs`, `test/output/emit/control/combinations.test.mjs`, `test/output/emit/control/conditions.test.mjs`, `test/output/emit/control/pairs.test.mjs`, `test/output/emit/control/scope.test.mjs`, `test/output/emit/control/suspension.test.mjs` |
| `test/output/emit/frame` | `test/output/emit/frame/bodies.test.mjs`, `test/output/emit/frame/inputs.test.mjs` |
| `test/output/emit/operations` | `test/output/emit/operations/callee.test.mjs`, `test/output/emit/operations/closure-release.test.mjs`, `test/output/emit/operations/closure.test.mjs`, `test/output/emit/operations/specialization.test.mjs` |
| `test/output/emit/releases` | `test/output/emit/releases/chains.test.mjs`, `test/output/emit/releases/given-away.test.mjs`, `test/output/emit/releases/known-arms.test.mjs`, `test/output/emit/releases/nested-releases.test.mjs`, `test/output/emit/releases/order.test.mjs`, `test/output/emit/releases/release.test.mjs` |
| `test/output/emit/slots` | `test/output/emit/slots/objects.test.mjs`, `test/output/emit/slots/replace.test.mjs`, `test/output/emit/slots/update.test.mjs` |
| `test/output/emit/values` | `test/output/emit/values/constants.test.mjs`, `test/output/emit/values/construction.test.mjs`, `test/output/emit/values/number-bounds.test.mjs`, `test/output/emit/values/parts.test.mjs`, `test/output/emit/values/records-in-programs.test.mjs` |
| `test/output/layout` | `test/output/layout/copies.test.mjs`, `test/output/layout/copies.ts`, `test/output/layout/inspect.ts`, `test/output/layout/layout.test.mjs` |
| `test/output/layout/loans` | `test/output/layout/loans/borrows.test.mjs`, `test/output/layout/loans/keys.test.mjs`, `test/output/layout/loans/loans.test.mjs`, `test/output/layout/loans/places.test.mjs` |
| `test/output/layout/model` | `test/output/layout/model/records.test.mjs`, `test/output/layout/model/unions.test.mjs`, `test/output/layout/model/views.test.mjs` |
| `test/output/printer` | `test/output/printer/output.test.mjs`, `test/output/printer/source-maps.test.mjs` |
| `test/programs` | `test/programs/README.md`, `test/programs/cases.mjs`, `test/programs/command.mjs`, `test/programs/difference.mjs`, `test/programs/outcome.mjs`, `test/programs/programs.test.mjs`, `test/programs/run.mjs`, `test/programs/start.test.mjs` |
| `test/programs/readings` | `test/programs/readings/broker.mjs`, `test/programs/readings/check.mjs`, `test/programs/readings/emit.mjs`, `test/programs/readings/installed.mjs`, `test/programs/readings/readings.test.mjs`, `test/programs/readings/sizes.mjs`, `test/programs/readings/sources.mjs` |
| `test/programs/applications` | `test/programs/applications/console.test.mjs`, `test/programs/applications/departures.test.mjs`, `test/programs/applications/entry.test.mjs`, `test/programs/applications/operations.test.mjs`, `test/programs/applications/operations.ts`, `test/programs/applications/reading.test.mjs`, `test/programs/applications/reading.ts`, `test/programs/applications/source.ts`, `test/programs/applications/sources.mjs`, `test/programs/applications/ticket.test.mjs` |
| `test/programs/corpus/borrows` | `test/programs/corpus/borrows/effectful-callback-selection-precedes-arguments.json`, `test/programs/corpus/borrows/example-selector-writes-through-a-callable.json`, `test/programs/corpus/borrows/handler-sees-the-written-payload-before-the.json`, `test/programs/corpus/borrows/mutable-result-selects-actual-caller-storage.json`, `test/programs/corpus/borrows/receiver-and-array-payloads-retain-the-update.json`, `test/programs/corpus/borrows/replacement-through-a-returned-location-is.json`, `test/programs/corpus/borrows/short-circuit-coalescing-and-assignment-execute.json`, `test/programs/corpus/borrows/two-distant-constant-indices-are-separate.json` |
| `test/programs/corpus/cleanup` | `test/programs/corpus/cleanup/a-drop-hook-can-update-its-own-field-and.json`, `test/programs/corpus/cleanup/a-partially-moved-field-can-be-restored-without.json`, `test/programs/corpus/cleanup/construction-tracks-installation-order-until.json`, `test/programs/corpus/cleanup/fallthrough-return-and-loop-exits-each-release.json`, `test/programs/corpus/cleanup/finally-can-replace-a-pending-owned-return-or.json`, `test/programs/corpus/cleanup/generic-forwarding-preserves-a-mandatory.json`, `test/programs/corpus/cleanup/operand-failure-before-handoff-and-callee.json`, `test/programs/corpus/cleanup/receiver-ownership-crosses-the-same-boundary-as.json`, `test/programs/corpus/cleanup/unwind-retains-the-original-numeric-fault.json` |
| `test/programs/corpus/closing` | `test/programs/corpus/closing/a-finalizer-of-a-sequence-fails-inside-a-handler.json`, `test/programs/corpus/closing/a-finalizer-of-a-task-fails-inside-a-handler.json` |
| `test/programs/corpus/cost` | `test/programs/corpus/cost/literal-names-stay-ordinary-data-including-a.json`, `test/programs/corpus/cost/private-constants-stay-inside-field-comparisons.json` |
| `test/programs/corpus/cost/controls` | `test/programs/corpus/cost/controls/ordinary-and-guarded.json`, `test/programs/corpus/cost/controls/retain-and-weak-upgrade-2.json`, `test/programs/corpus/cost/controls/retain-and-weak-upgrade.json`, `test/programs/corpus/cost/controls/use-real-atomic-storage-and-the.json` |
| `test/programs/corpus/dispatch` | `test/programs/corpus/dispatch/an-owned-interface-value-invokes-the-actual.json` |
| `test/programs/corpus/examples` | `test/programs/corpus/examples/application-launches-from-its-own.json`, `test/programs/corpus/examples/audio.json`, `test/programs/corpus/examples/column.json`, `test/programs/corpus/examples/geometry.json`, `test/programs/corpus/examples/levels.json`, `test/programs/corpus/examples/measurement.json`, `test/programs/corpus/examples/meter.json`, `test/programs/corpus/examples/mix.json`, `test/programs/corpus/examples/points.json`, `test/programs/corpus/examples/ramp.json`, `test/programs/corpus/examples/reader.json`, `test/programs/corpus/examples/reservation.json`, `test/programs/corpus/examples/series.json`, `test/programs/corpus/examples/session.json`, `test/programs/corpus/examples/transform.json` |
| `test/programs/corpus/examples/driver` | `test/programs/corpus/examples/driver/explains-primary-and-related-source-2.json`, `test/programs/corpus/examples/driver/explains-primary-and-related-source.json`, `test/programs/corpus/examples/driver/points-to-unknown-escapes-and-the-first-2.json`, `test/programs/corpus/examples/driver/points-to-unknown-escapes-and-the-first.json` |
| `test/programs/corpus/exports/aliases` | `test/programs/corpus/exports/aliases/exported-name-selects-one-function-2.json`, `test/programs/corpus/exports/aliases/exported-name-selects-one-function.json`, `test/programs/corpus/exports/aliases/function-can-have-several-exported-names.json` |
| `test/programs/corpus/exports/roots` | `test/programs/corpus/exports/roots/absent.json`, `test/programs/corpus/exports/roots/application.json`, `test/programs/corpus/exports/roots/generic.json`, `test/programs/corpus/exports/roots/local.json`, `test/programs/corpus/exports/roots/method.json`, `test/programs/corpus/exports/roots/other-module.json` |
| `test/programs/corpus/foreign` | `test/programs/corpus/foreign/a-provider-receives-the-actual-location-retains.json`, `test/programs/corpus/foreign/native-bindings.json`, `test/programs/corpus/foreign/only-explicit-initialization-causes-work.json`, `test/programs/corpus/foreign/signed-minimum-is-guarded-before-c-abs-and-the.json` |
| `test/programs/corpus/foreign/refusals` | `test/programs/corpus/foreign/refusals/unavailable.json` |
| `test/programs/corpus/integration` | `test/programs/corpus/integration/b08-c03-checks-operator-dimensions-in-unused-2.json`, `test/programs/corpus/integration/b08-c03-checks-operator-dimensions-in-unused.json`, `test/programs/corpus/integration/c03-executes-the-operator-through-the-two.json`, `test/programs/corpus/integration/conflicting-generic-actuals-fail-before-emission.json`, `test/programs/corpus/integration/local-conversion-shadows-the-intrinsic.json`, `test/programs/corpus/integration/main-library-stays-inert-and-only-loads-its.json`, `test/programs/corpus/integration/reached-provider-effects-cannot-be-evaluated-or-2.json`, `test/programs/corpus/integration/reached-provider-effects-cannot-be-evaluated-or.json`, `test/programs/corpus/integration/removing-drop-removes-exactly-the-close-event.json`, `test/programs/corpus/integration/worker-library-stays-inert-and-only-loads-its.json` |
| `test/programs/corpus/integration/source` | `test/programs/corpus/integration/source/declared.json`, `test/programs/corpus/integration/source/missing-provider.json`, `test/programs/corpus/integration/source/native.json`, `test/programs/corpus/integration/source/worker.json` |
| `test/programs/corpus/integration/start` | `test/programs/corpus/integration/start/main-cleans-up-before-propagating-the.json`, `test/programs/corpus/integration/start/main-loads-silently-and-runs-once.json`, `test/programs/corpus/integration/start/worker-cleans-up-before-propagating-the.json`, `test/programs/corpus/integration/start/worker-loads-silently-and-runs-once.json` |
| `test/programs/corpus/language` | `test/programs/corpus/language/generic-requirement-that-becomes-nullable.json`, `test/programs/corpus/language/releasable-arm-moved-out-of-a-union.json`, `test/programs/corpus/language/runtime-fault-categories.json`, `test/programs/corpus/language/type-error-together-with-an-ownership-error.json` |
| `test/programs/corpus/limits` | `test/programs/corpus/limits/depth.json`, `test/programs/corpus/limits/diagnostics.json`, `test/programs/corpus/limits/evaluation-bytes.json`, `test/programs/corpus/limits/evaluation-frames.json` |
| `test/programs/corpus/loading/main` | `test/programs/corpus/loading/main/accepts-a-local-then-a-method-then-and-an.json`, `test/programs/corpus/loading/main/alias.json`, `test/programs/corpus/loading/main/can-rename-then-or-link-it-privately.json`, `test/programs/corpus/loading/main/declared.json`, `test/programs/corpus/loading/main/reexported.json` |
| `test/programs/corpus/loading/worker` | `test/programs/corpus/loading/worker/accepts-a-local-then-a-method-then-and.json`, `test/programs/corpus/loading/worker/alias.json`, `test/programs/corpus/loading/worker/can-rename-then-or-link-it-privately.json`, `test/programs/corpus/loading/worker/declared.json`, `test/programs/corpus/loading/worker/reexported.json` |
| `test/programs/corpus/numeric` | `test/programs/corpus/numeric/binary32-rounds-once-per-operation-including.json`, `test/programs/corpus/numeric/checked-narrowing-and-float-conversion-use-the.json`, `test/programs/corpus/numeric/int16-constants-and-live-operations-agree-with.json`, `test/programs/corpus/numeric/int32-constants-and-live-operations-agree-with.json`, `test/programs/corpus/numeric/int64-constants-and-live-operations-agree-with.json`, `test/programs/corpus/numeric/int8-constants-and-live-operations-agree-with.json`, `test/programs/corpus/numeric/uint16-constants-and-live-operations-agree-with.json`, `test/programs/corpus/numeric/uint32-constants-and-live-operations-agree-with.json`, `test/programs/corpus/numeric/uint64-constants-and-live-operations-agree-with.json`, `test/programs/corpus/numeric/uint8-constants-and-live-operations-agree-with.json`, `test/programs/corpus/numeric/wide-integer-domains.json` |
| `test/programs/corpus/places` | `test/programs/corpus/places/a-write-survives-a-later-fault-with-its-sibling.json`, `test/programs/corpus/places/evaluate-a-returned-receiver-once-and-arguments.json`, `test/programs/corpus/places/f02-passes-the-caller-s-field-location-to.json` |
| `test/programs/corpus/selection` | `test/programs/corpus/selection/absence-is-one-arm-distinct-from-zero-false-and.json`, `test/programs/corpus/selection/copyable-fields-are-independent-while-transfer.json` |
| `test/programs/corpus/selection/specificity` | `test/programs/corpus/selection/specificity/ambiguous-narrow.json`, `test/programs/corpus/selection/specificity/ambiguous-wide.json` |
| `test/programs/corpus/shared` | `test/programs/corpus/shared/generic-construction-copy-upgrade-and-drop.json`, `test/programs/corpus/shared/ending-nested-handles-releases-the-record-once.json`, `test/programs/corpus/shared/strong-copies-transfer-live-upgrade-and-final.json` |
| `test/programs/corpus/specialization` | `test/programs/corpus/specialization/c01-nested-constructors-and-a-unary-alias.json`, `test/programs/corpus/specialization/c05-each-sample-demand-shares-code-by-width-and.json`, `test/programs/corpus/specialization/ordinary-calls-and-user-operators-only-fault.json` |
| `test/programs/corpus/suspension` | `test/programs/corpus/suspension/closed-guard-can-precede-a-yield-and-the-next.json`, `test/programs/corpus/suspension/generator-consumes-its-input-before-entry-and.json`, `test/programs/corpus/suspension/moved-closure-carries-transferable-state-in-a.json`, `test/programs/corpus/suspension/suspended-parent-closes-the-child-before-its.json`, `test/programs/corpus/suspension/synchronous-borrowed-prefix-movable-state-and.json` |
| `test/programs/corpus/worker-locks` | `test/programs/corpus/worker-locks/nonworker-locking-and-unsupported-worker-2.json`, `test/programs/corpus/worker-locks/nonworker-locking-and-unsupported-worker.json`, `test/programs/corpus/worker-locks/packed-wide-class.json`, `test/programs/corpus/worker-locks/the-worker-path-packs-records-and-every-active-2.json`, `test/programs/corpus/worker-locks/the-worker-path-packs-records-and-every-active.json` |
| `test/programs/examples` | `test/programs/examples/examples.test.mjs`, `test/programs/examples/recorder.test.mjs` |
| `test/programs/examples/recorder` | `test/programs/examples/recorder/record.js`, `test/programs/examples/recorder/events.ts`, `test/programs/examples/recorder/fixtures.ts`, `test/programs/examples/recorder/main.ts`, `test/programs/examples/recorder/matrix.ts`, `test/programs/examples/recorder/product.ts`, `test/programs/examples/recorder/samples.ts` |
| `test/runtime` | `test/runtime/faults.test.mjs`, `test/runtime/machine.test.mjs`, `test/runtime/runtime.test.mjs`, `test/runtime/wide.test.mjs` |
| `test/runtime/async` | `test/runtime/async/async.test.mjs`, `test/runtime/async/executor.test.mjs`, `test/runtime/async/frame.test.mjs`, `test/runtime/async/retained.test.mjs`, `test/runtime/async/subscription.test.mjs`, `test/runtime/async/waiting.test.mjs` |
| `test/runtime/collections` | `test/runtime/collections/elements.test.mjs`, `test/runtime/collections/slices.test.mjs` |
| `test/runtime/numbers` | `test/runtime/numbers/number.test.mjs`, `test/runtime/numbers/numeric.test.mjs` |
| `test/runtime/sharing` | `test/runtime/sharing/sharing.test.mjs` |
| `test/runtime/text` | `test/runtime/text/values.test.mjs` |
| `test/selection` | `test/selection/exports.test.mjs`, `test/selection/loading.test.mjs`, `test/selection/project.test.mjs`, `test/selection/selection.test.mjs` |
| `test/self` | `test/self/self.test.mjs` |
| `test/support` | `test/support/adapter.mjs`, `test/support/boundary.mjs`, `test/support/build.mjs`, `test/support/calls.mjs`, `test/support/failure-texts.mjs`, `test/support/foreign.mjs`, `test/support/generated.mjs`, `test/support/machine.ts`, `test/support/magnitude.c`, `test/support/mappings.mjs`, `test/support/numbers.ts`, `test/support/packages.mjs`, `test/support/project.mjs`, `test/support/recorder.mjs`, `test/support/run-text.mjs`, `test/support/source.mjs`, `test/support/standin.mjs`, `test/support/trace.mjs`, `test/support/uses.mjs`, `test/support/writer.mjs` |

## 2. Groups

| Group | Proves | How |
| --- | --- | --- |
| self | `npm run test:self` after the build, only in the complete run | Use `TSONIC_SELF=1`. Compare all three generated trees, including maps, byte for byte. Report file, byte and link counts. Compare the installed modules separately and check the native command when supplied. |
| structure | section 5 | reads files |
| printer | [part 1, section 10](01-output.md#10-tests) | printed text is parsed and evaluated |
| runtime | each file of the runtime at its limits, the catalog, the texts of the failures | directly in Node, with two threads where a file needs them |
| bodies | typed statement and expression emission, order, releases and loans | small and random programs as data, compared with interpreters ([part 4](04-functions.md#14-tests), [part 3](03-loans-and-releases.md#11-tests)) |
| whole programs | results, errors, order of releases, messages | the command, and its output in Node |
| models | programs of the shared compiler whose releases a model of the language predicts | below |
| cases | the results of the shared cases | section 3 |
| waiting | task completion and late failure, synchronous sequences closed at each yield | [part 5](05-tasks-and-threads.md#12-tests) |
| libraries | descriptions, links, native files | [part 6](06-libraries.md#12-tests) |
| command | what the command writes and says, packages from npm | [part 7](07-command.md#7-tests) |
| programs | the JavaScript command and clients | [section 8](#8-whole-programs) |
| cost | size and speed against functions written by hand | section 6 |

**What each kind of proof shows.** A test shows that a form works. That the design holds, and that a rule is checked in the right place, is shown by reading the source.

### Observations

Use Tsonic source for the generated controls, owners and mixed values of part 4 section 14. For the interpreter comparison, use the shared evaluator on the accepted entry and its module constants. Read events from the returned record in evaluation memory and compare each numeric value and escaped fault with Node. Compile the test client once. For each seed compare all entries of the same accepted program with the exports of its emitted module in Node. Keep all seeds and compare each guarded call with its unguarded twin. The test client does not construct bodies, exits or evidence. The scope tests independently predict events from the live owners of each entered block.

Shared refuses a copy of a type that has no copy. Test the internal guards in `test/output/layout/copies.ts` by requesting a copy helper directly for a type in an accepted program. Keep the requesting function, source position, type and cause on failure. Run the union helper on both a mutable copyable arm and an uncopyable arm. Require an independent value in the first case and an internal error in the second. Construct no program facts.

The tests of whole programs use the same sources for observations of the emitted project and of the language wherever both matter. Check the JavaScript error category and operation for all failing numeric inputs, in addition to the error message that every target checks.

| Test | What it checks |
| --- | --- |
| `test/runtime/numbers/numeric.test.mjs` | Each ordered pair of signed bytes and each pair of unsigned bytes goes through five live operations. Exact integers give the result or the expected fault. |
| `test/runtime/sharing/sharing.test.mjs` | A module constant crossing a method call obeys the same sharing rules as a direct return. |
| `test/selection/exports.test.mjs` | Changing the order of two dependencies with the same local names preserves the selected exports and their values. |
| `test/output/emit/control/suspension.test.mjs` | At every yield and awaited failure in a bounded loop the trace records only entered scopes, with each finalizer and release in order. |

The application tests call `tests/programs/applications/run.mjs` of the frontend. The files in `test/programs/applications/` keep the client for checking the emitted project and the launcher. Its other programs are in the corpus, under `functions/control/program-exits`, `arrays/paths-in-programs`, `constants/requests/program-initializers` and `generics/instances/program-bodies`.

The corpus and generated tests of [the generated cases](../../../shared/test/cases/generated) own the programs, the inputs and the expected results. Run the sets for bodies, conditions, values given away, known arms, pairs, numeric bounds and unions through the same adapter as the corpus. The files in the target select the sample and report counts. In a program with a native boundary, `record` appends to a list private to the emitted module. Both `drain` and `notes` leave a fresh empty list, returning the sum or the previous list. A check of the JavaScript shape, the task or sequence protocol, use of a worker or the emitted source can share a program with a language test.

### Random programs

- Generate nested source and expected operation traces for `test/output/emit/body.test.mjs` and `test/output/emit/control/scope.test.mjs`. Cover numeric domains, loan modes and slots. Check the lifetime of a shared word while a worker still uses it in `test/runtime/machine.test.mjs`.
- In `test/output`, `generate.mjs` builds the input with `generate`.
  In `lower.mjs`, `printed` lowers routines, blocks, statements and
  expressions. In `shape.mjs`, compare `expected` from the original
  input with `parsed` from the printed JavaScript.
- Use source fixtures for results, passing modes, numeric conversions, module constants and closures in `test/support` and `test/selection/project.test.mjs`. Publish through shared. In `test/output/layout/inspect.ts` read the layout of a checked source. Name observed types with an unselected signature so the query itself cannot expose those types to an outside caller. Only the independent JS printer tests construct a target tree directly.

Compare every typed form and built-in for identity, order and absence. Use the evaluator within the checked execution rules. Include signed zero, parse whitespace, both half formats, literal `$&` and splitting with captures.

`test/output/emit/releases/nested-releases.test.mjs` takes the first 80 seeds of the [shared release comparisons](../../../shared/test/cases/generated). `test/output/emit/releases/chains.test.mjs` runs all 18 long chains in both success and failure and the first 24 seeds of the trees. The boundary operation `started` reads one item and returns the same iterator. Its `return()` runs the failing finalizer when the owner releases it. The output tree tests use the same sequence of random choices as the shared release trees.

`test/programs/cases/generic-forms.test.mjs` runs seeds 1 through 37 of the [four forms](../../../shared/test/cases/generated/forms). Each accepted form runs in its own emitted module. This includes 144 calls, with four additional programs checked for the expected refusal.

## 3. Shared cases

Apply the [package gates](../../../shared/design/hld/packages.md#moving-an-operation-to-a-library)
to the distributed packages, renamed packages and an independent package
with the same compiler and writer. Exercise all fifteen compare-exchange
pairs from [atomic order pairs](../../../../docs/language/LANGUAGE.md#atomic-access).
Combine operations with failure, suspension and cleanup. Check each success
and its adjacent refusal or failure. Change each recorded observation in
turn and require the comparison to detect the change.

Separate failures of argument two and the callee. Check a single end in the owner. Compare early generator return and exhaustion. For `if(c) break; else continue;` change only the emitted destination with equal empty work. The independent trace must fail.

Allow only the permitted target differences. Test separate rounding, power, Node lifetime, disposal, iterator collisions and refusal sites. Mutate a native rejection before delivering await and require the later message. Check `Background` rejection and result-end failure after main, with and without a listener.

Check `JS_ATTR` at an aliased marker. Request g twice across choice forms and require `Repeated` at 1. Check two applications sharing one link. Reject a missing star re-export before output. Verify live Node member replacement.

Test JS_ASYNC01 and JS_ASYNC02 with reached and dead sites. Include overwritten, stored, unknown and lost tasks, clean close, throw, jump out of close, callable then and opaque results. Check `IfReady`, first outstanding end, `FailedEnd` and a late end. For `id(rows(open()))` test ordinary and exceptional loss, unread return on normal and exceptional paths, last failing end, repeat and queued return after first next. With no retained input ends, require byte-identical output before and after introducing the guard. Require no added helper import or request.

Keep one failing and one successful control for every transfer. Compare the ordered trace of creation, handoff, end, pending result, displacement, handler, callback and actual destination. Cover replacement with a failed old end, complete draining after several failures, an empty finalizer beside one with a last operation, coincident empty break and continue, and a failed close crossing a local catch. Test a class whose end changes an observable counter and a plain value with no explicit end. Check the absence of unnecessary end code and state in both small outputs.

Require byte-identical output for the same selected cases and options. Compare predictions with observations. For `before(); const x=open(); risky()` failure of open owes no x. Failure of risky owes x. Cover an empty region with a boundary exit. Test `await both(fails(),waits())` from JS and Tsonic, unread converted byte iterables and both waiting loop failure orders. No second close or new wait in cleanup.

Compile strict clients against recursive fields and shared subtrees over 128 levels. Check leaf types and size by distinct shapes. Recompile the unchanged client after an earlier export and assert stable public names. Check hidden Box tags, selected take-back entries or refusal, and slots named value, release, step and then.

Try both field arrival orders, replacement and refill in a constructor. Fail before and after the last field, while handling locally and in a finalizer. Check whole hook, surviving result and last error. For simultaneous change arguments check distinct backing and saved indices after a wait. Track JS size with increasing nesting.

Test all Traversal protocols empty, early and exhausted, including slices, supplementary scalar, nullable item, failed next, finally reading a retained item and ordinary Loop controls. Count copied bytes, elements and owner ends in text and list growth. Fail before and after Replace. Assert the old then the installed value and exact ends on each path. Cover waits, aliases and both arms. Require linear work only with `canGive`. Check ordinary copies otherwise.

The [shared adapter contract](../../../shared/test/cases/runner.mjs) applies to all four forms. `test/support/adapter.mjs` owns the following operations.

- Select the named entries of a checked library in its root module. Write the actual JavaScript output and its runtime. Use the shared call runner for modules that Node loads. Await the native promise once, including a failed outcome. The same operation serves generated bodies and source tests.
- Link the declaration `later` of the fixture to a queued completion. It cannot finish in the call. There is no test of the order of two independent completions. An application runs in a fresh Node process with the given arguments. The runner gets the exit code and both streams.
- Link the used operations of the shared boundary module as native functions, overloads, a constructor and an instance method. Each output has its own module state. Use the ordinary location convention for a mutable receiver. A borrowed callback stays with its owner. Take the retained callback out of the module before calling it, and release it in `finally`.
- The same operation ids also work in a case with its own library description. Resolve the symbol from the id after `boundary#`. A constructor uses its class, a method uses the receiver, and all other operations use named exports. The two `abs` overloads keep their separate links. The `first` operation returns its first input and leaves the borrowed second input untouched. Mutable inputs arrive as locations. Native code keeps no state across outputs. Use the real host representations of slices, callbacks, owners and opaque values from [part 6](06-libraries.md).
- Give the shared sets their ordinary sizes and fixed seeds. Retain the complete byte domains, every required release trace and the choices of `SEED`, `COUNT`, `FROM`, `STEP` and `EVERY` used by the sets. A last bit fixed only by JavaScript stays in this repository. The same applies to observations of emitted text, coverage, mappings, workers, native representations, npm and performance.
- Compile the shared two-arrows case. Both host launches receive null in place of the device function. Check the host path with no device.
- The command tests supply the invocations of the invented and actual targets to the [shared steps](../../../../cli/command/design/21-command.md#10-tests). They own the launcher, files of the platform, controls of Node, installation and execution of the result. The steps own comparisons of folders, findings and recovery.

**Reference libraries.** `collectUses(root, clients, ...dependencies)` in `test/support/uses.mjs` takes an absolute library root and the texts of its clients and any additional library roots staged by the runner. Include these dependencies during resolution and report uses only for the library under test. It runs the shared [reader of declarations](../../../shared/test/cases/uses.tsonic.ts) with the compiler of the adjacent frontend checkout (`TSONIC_ROOT` can name another). One process builds the reader together with the JavaScript target. Every application uses the native parameter slots of that target, just as it does in the command. For each client it checks an application using `collect` and `accepted` of `build/project.mjs` with the library’s own sources and rules. Any failure stops the comparison. The result is the set of uses. The reference library owns the inventory, its expected gaps and the comparison.
Allow 1,200 s for the full collection, which took 499.8 s under load for 300 complete `node:` client programs.

**Cases of the language.** `test/programs/cases/cases.test.mjs` runs the cases with calls of `test/cases` in the frontend ([design](../../../shared/test/cases)). It reads the files beside the installed `@tsonic/host`. Another test runs the calls once more [with a text of `code` added](../../../shared/test/cases/added.mjs) to each project: every ninth case, and all with `STEP=1`. A third test tries exporting functions of accepted inline sources, including those without calls. It emits what the frontend still accepts and parses the result. An empty list has nothing to emit. If overloads share an export name, it retries each entry separately by id. After `JS_EXPORT` it also tries the entries separately and skips the ones that cannot be called from outside. For a private body that exposes the loss of a pending task when opened, a separate test checks `JS_ASYNC01`, the exact site and any related site both alone and with the other entries. It emits and parses every other entry separately. Any unexpected diagnostic fails the test.

`test/programs/cases/written.test.mjs` runs each generic function of the cases with chosen types, and the same function with these types written into its body. Both have to give the same result or the same error. The types are `int32`, the numeric types of a bound that has some, the shapes that the body asks about, a union with each of them, and a type whose release throws, which the template cannot know: `Task<void>`, or an ordinary cloneable class with a failing release if the bound asks for `Clone`. The shared module `test/programs/cases/generated/written.mjs` makes the two programs and the inputs. For a bound with fields it takes records with these fields, also with one more and with one whose release throws, for `Indexed` a list, and for an interface each class of the source that names it. A function is left out if its bound depends on another type parameter or names an interface that no class of the source has, or if no simple value exists for an input, and a choice if the frontend refuses the written body, for example because the answer of a test is known there.

### Evidence for the backend

Run every shared rule and the common check of the forms reached from calls in [the evidence check](../../../shared/test/cases/evidence/check.mjs). After the actual answers agree, give the shared check the names of all cases run as written. The check derives its own set of required forms and follows only the entries in those calls. The adapter does not sample the corpus. The exact pending list must be empty before release.

## 4. Native runs

Node runs the text of the output as it is, so there is one way to build a program and one to run it. A whole program is written by the command of `dist` and started in a process of its own. The [high-level design](../HLD.md) names the supported Node line. The [release trial](../../../../cli/command/design/21-command.md#release-archives) checks the native packages in clean projects.

## 5. Structure

Read the emitted source against each representation in parts 1–5 and 10. Pair every eligible case with one that must keep the general form. Check dependency decisions against [part 6](06-libraries.md#dependencies-and-library-calls).

Enforce the [module map and limits](01-output.md#modules) both ways. Check subject names, repeated first words, test locations, cycles, 1,050 lines per file and 20 units per folder. Put each test in its subject folder.

The shared architecture check covers every target source tree, the CLI and the public exports of shared. Reject OperationId, SlotId, BlockId, verified bodies, step readers and program/reads including indirect re-exports. Exercise [every body entry](LLD.md#every-executable-definition), including a hook-only dependency, generated copy, nested closure, two host variants of one helper and a device-only definition that must have no JS body.

Keep the test locations in section 1 while transferring assertions to the new module owners. A historical directory name cannot authorize a second backend. Exercise every statement and expression kind through shared selection. Reject reads of verification instructions, restoration of control from ids, an extra body visit, local loan propagation, and generation that depends on a missing answer. Enforce 120 lines and five inputs per function. Include direct dispatch and incompatible deliveries without prototype mutation. Check the five reads, an empty storage retention set, one cleanup projection, every supported signal and a handler reachable solely by a failed end.
- The list of [part 1](01-output.md#1-directory-structure) and the disk agree in both directions, except in the folders that the list leaves open.
- The other files of the tests are named in section 1, and no page names a test that is gone.
- Enforce each module’s public imports and the shared import boundary through aliases, relative, type-only and literal dynamic imports, re-exports, generated files and transitive dependencies. Check members, constructors and unused declarations. Accept a reader per group. Reject the checker hidden by a re-export, unlisted public or private symbols, private construction, invented proofs or rows, mutation, raw tables, new ownership, reach or loop searches, missing answers defaulted to false and any second route choice including matching work lists.
- No written file has more than 1,050 lines, also in `test`.
- Resolve test imports too. `formats()` gives the platform module. Installed tests use built files. Chain tests read entry numbers from the manifest.

### Native files

C is forbidden. Handwritten C#, Mojo and Rust need the explicit approval of Jeswin, Claude and Ada for every file and new function, including tests. List approved files and existing unapproved files separately. The second list may only shrink. Use the shared host checkNativeFiles with a literal path, line count and SHA-256 for each file. Reject unlisted files and changed contents. The approved list also names the decision. Exclude generated output outside the repository. Do not ship a package containing an unapproved file.

## 6. Cost

Apply [the shared size rule](../../../shared/design/hld/body-examples.md#4-size-tests) to each reached instance independently. Charge private helpers and closures to their owner. Record physical and nonblank lines and LF UTF-8 bytes. The greater of physical lines and bytes divided by 100 rounded up must be at most four times the physical source lines including the declaration. Reconcile all emitted text. Missing attribution, a missing fixture or a changed denominator without review fails. Check the [worked readings](readings.md) for native shape, evaluation, end order, fault sites and size. Vary call counts with fixed owners and require a constant number of end sites. Keep all existing time, trace and capability requirements.
Use the same runner for the 37 shared comparisons, a JavaScript constructor and two recursive async calls.
In `test/cost/construction` build a four-field class in a loop and read all fields. Compare with handwritten `new C(a, b, c, d)` under the ordinary 1.10 limit. Check the same allocation count in the emitted function, key order and partial release on failure in the object tests.
The recursive calls use `test/cost/depth/input.ts` and `test/cost/depth/hand.js`, with 60,000 calls at depth 2
and 12,000 calls at depth 12. The controls check that the output uses native async functions.

Compare Tsumo and the self build with the previous build under the same conditions. Neither may regress. Verify self-built output byte for byte.

`test/cost/cost.test.mjs` checks the outputs and results of 18 loops against `control.mjs`, including
ordinary and worker versions of retaining and upgrading a shared reference. It does no timing.
The shared release tests exercise long chains in both field orders through
`test/output/emit/releases/chains.test.mjs`.

`test/cost/compiler.mjs` measures two builds that accept the current compiler project. Read the same `compilers/backend` input for both through the shared catalog. Use one adapter and the same publication function. Alternate the first build each round in fresh processes. Report the median and range of check time, emission time, whole process time through writing and peak memory. For an even sample count average the two middle values before rounding. Check even and odd counts in `test/cost/pairs.test.mjs`. A refusal or failed process fails the measurement.

### Time against JavaScript written by hand

Apply the [shared cost limits](../../../shared/design/hld/verification.md#cost-on-each-target).
Check the results of `@tsonic/simd` on JavaScript without a time limit.
Node has no native vector instructions for this API.

`test/cost/pairs.mjs` builds the five [shared cost inputs](../../../../tests/cost)
as libraries with the installed JavaScript command. For each group the file `hand.js` implements the same
algorithms in JavaScript. The basic operations include 64-bit chains, the list group includes heapsort and
matrix multiplication, and the growth group appends text to a local or a field. The other operations include
map removal, a caught exception and shared references. The waits group takes its sources and clock declaration from the shared test plan. Keep the generator and five nested calls.
Compare immediate and periodic async sequences, a synchronous sequence with a waiting body, delegation, recursive traversal, consumption through a parameter and a field, and a break followed by a fresh sequence.
Use native `function*`, `async function*`, `yield*` and the corresponding JS loops. Bind `tick` to one `setImmediate` turn on both sides. In addition to the sums, check 0, 98 and 65 turns at 100,000 inputs for `asyncReady`, `asyncWaiting` and `bodyWaiting`. Use the ordinary limit except for `tree` below.
Use the same integer widths, checked failures, UTF-8 byte counts and inputs on both sides.

`test/cost/pairs.test.mjs` compares results on small inputs. Run `node test/cost/pairs.mjs` for timing, with
an optional group name to restrict the run. Do not time compilation, module loading, input construction or
checking the answer. Use a fresh Node process for each version of each function. This keeps the optimizing
compiler's feedback for one implementation separate from the others. Request garbage collection before each
of fifteen samples and check every result against the other implementations. Record every sample and use
the smallest time on each side. This reduces the effect of collection, page allocation and recompilation
during a run. Print both ratios and the limit for every pair before failing the run if any ratio exceeds its limit.

Where ordinary JavaScript omits a check or an ownership count, measure a second handwritten function without it.
Report both times and both ratios. Only the handwritten function with the same checks sets the limit.
For lists check each indexed access and exchange. For text, carry the source with a found position and check
the source and order before slicing. For shared values, count the copy that the reader owns and release
it on return. Compare every answer, including the one from the version without checks.

Use a limit of 1.1 times the checked implementation except for these measured operations.
The observations below are the ratios of the smallest of 15 samples on Linux x64 with Node 26.13.1.

| Function | Observed | Limit | Work in the generated program |
| --- | ---: | ---: | --- |
| `cuts` | 1.25 | 1.5 | For both positions, check the source and pass the error site and bounds to the slice operation before counting UTF-8 bytes. |
| `largeCut` | 1.28 | 1.5 | The same position and order checks carry the source range of a possible error, even for a short result in a large string. |
| `countedWords` | 1.17 | 1.5 | The map keeps a stable entry with its key and value. The handwritten map stores the count directly. |
| `removals` | 1.14 | 1.5 | Insertion checks for an existing entry before replacing its value, so a loan keeps its place and an old value can be released. Removal takes the value out of that entry. |
| `tree` | 1.147 | 1.25 | Each level forwards each item through a separate request and yield to preserve the checked loan ends and close paths. |
| `depth12` | 1.26 | 1.5 | Both functions use `a`, `b` and `n` after `await`. Generated code preserves `int32` arithmetic for the recursive arguments and the result. The handwritten code uses ordinary JavaScript numbers. |

### Compiler baseline for 0.3.0

Linux x64, Node 26.13.1. Each pair uses the same combined compiler sources, tsonic `ae56dc4bb` and tsonic-js `f6e3375`. Each time is the median in milliseconds. Peak is the high-water resident set of the process through emission in MiB. The load on this machine changed between series. Compare times within each pair of rows.

| Series | Compiler | Check | Emit | Process | Peak |
| --- | --- | ---: | ---: | ---: | ---: |
| 5 pairs | 0.2.0 | 7,852 | 5,948 | 14,865 | 644 |
| | Initial 0.3.0 | 23,377 | 7,083 | 32,311 | 1,861 |
| 3 pairs | Initial 0.3.0 | 15,704 | 5,435 | 22,725 | 1,796 |
| | Shared facts and one traversal of fills | 14,564 | 4,416 | 20,188 | 1,602 |
| 3 pairs | 0.2.0 | 5,199 | 3,459 | 9,390 | 638 |
| | Shared runs and a slot for the returned key | 12,277 | 3,455 | 16,898 | 1,686 |

The initial compiler was built from the input revisions. The first change used tsonic `f832e573c` and the same backend. The second used tsonic `345bd7674` and tsonic-js `e5994e1`. Each compiler rebuilt itself twice with identical output between generations. For the unchanged input the first change preserved all bytes. The second changed only 97 initializers for returned keys, from `[]` to `[null]`.

The last pair gives 2.36 times the checking time and 2.64 times the peak of 0.2.0. The release accepts these ratios. In separate allocation profiles the three stages of 0.3.0 allocated about 9,156, 9,267 and 7,994 MiB during checking. The live JavaScript heap after collection was 547, 498 and 499 MiB respectively, against 263 MiB for 0.2.0. Verification still accounts for 4,137 MiB of allocation, including 2,124 for checking loans. It also checks ownership and determines releases on each exit. The rest is spread over other stages. The targets need the lowered bodies, types and published facts. Any further change to their structure needs to preserve the complete answers, including the order of evaluation, failures and releases.

### Two user programs

Five alternating pairs in fresh processes on the same machine, with the resulting compiler at tsonic `c1e9007fd` and tsonic-js `e5994e1`. Each cell gives the median time in ms and the process peak so far in MiB. The command includes startup and writing the files. The handbook uses the same two-line `main` from `start/install.md`. Tsumo exports the same four functions in both versions and grew from 520,314 bytes of source at `539407d` to 685,466 at `6a96645`.

| Program | 0.2.0 check | 0.2.0 command | 0.3.0 check | 0.3.0 command |
| --- | ---: | ---: | ---: | ---: |
| Handbook | 15.2 / 73.8 | 159.5 / 74.4 | 18.6 / 101.5 | 364.9 / 102.5 |
| Tsumo | 1,247.8 / 282.0 | 1,957.1 / 293.3 | 3,009.7 / 557.6 | 5,517.1 / 621.1 |

In separate CPU profiles of 0.3.0, loading the 702 compiler modules in Node took about 300 ms of the small build. For Tsumo about 0.4 s went to loading, 1.2 s to writing the output and 1 s to reading the types of installed JavaScript libraries, for which 0.2.0 had contracts prepared in advance.

### Questions for the next measurement

**Lists in the compiler.** Three platform functions accounted for about 2.48 seconds in a sampled check of 12.99 seconds. In the two repositories at tsonic `c1e9007fd` and tsonic-js `e5994e1`, the `src` and `command` folders contain 2,172 calls in the source, 725 of `rowAt`, 687 of `appendRow` and 760 of `rowCount`. Measure whether the compiler can use the lists of the language there. The target already writes indexing and `push` for such lists. A move must keep checked indices, growth limits, ownership and the bootstrap working. The profile includes the operations themselves, so the full time of the three functions is no estimate of the saving.

**Loading the command.** Would publishing the compiler as one file instead of 702 reduce the cost of a small build, most of which goes to loading those files?

## 7. Limits of a run

- `npm test` runs two test files at a time.
- A program that a test starts has a limit of time: 15 seconds for a whole program, 60 for one command, 120 for `npm`. A program that is stopped by it has failed.
- The whole-program runner runs up to four cases at the same time.
- The tests need no network.

Apply the same limits to the whole-program runner and the ordinary runner. A 16-second command is within the command limit. Report a timeout as a failed run.

Exercise the strict module words together in generated JavaScript under Node. Check exported type and function aliases, fields and file names in command output with TypeScript clients. Source spellings rejected by the language itself enter through the tree driver.

Coverage checks count calls in modules under the project directory. Use the URL of that directory with a trailing slash. Exclude runtime and dependency functions even when they share the tested spelling.

## 8. Whole programs

Use the checked input and result slots of a native declaration in
`test/command/native-slots.test.mjs`. Check both missing and excess location keys
before selection, including on a binding the program never calls.

Use explicit native bindings for whole programs. The same source as in
`examples/` supplies each example case. Use the common library for shared
ownership, atomic values and locks. Observe published operations and their
effects, without relying on the private storage of the library. In a worker,
create and use the library objects in that worker. Neither a lock nor a
reference count in the JavaScript platform promises structured cloning or
a shared memory address. Test reentry and release in the owning agent.
Give the JavaScript client a consuming export for each owned result,
including a weak handle.

Use a distinct relative .js source for a native implementation. Declarations
with a binds clause need the exported JavaScript value, even without a .d.ts
file. Ordinary direct imports of declared values need the adjacent .d.ts.
Compare native links by their declared module, export and binding identity,
including the platform operations used by the selected library bodies.

Install the command package once above the replay projects so they can
resolve its runtime through the same lookup as a checkout build. Read
the entry module from the manifest. A selected dependency may occupy the
first module. Match the indexed scalar loop at its header and check its
source position. In the consuming-input test, capture the whole owner so
its end distinguishes a call from an ordinary end of the enclosing scope.

Keep a project here only when it checks the JavaScript command, its clients or a JS representation. The common cases own portable questions. Give each project one current rule and one expected outcome. Check the rule against the design before changing an expectation. Never record an answer from the compiler under test.

Each JSON file under `test/programs/corpus` contains these fields.

| Field | Meaning |
| --- | --- |
| `rule` | the owning part and subject or operation |
| `arguments` | current command arguments after the driver |
| `files` | project-relative names and current source, settings, native files and clients. Use text or `{base64}` for bytes. |
| `runs` | ordered client arguments and environment after a successful build |
| `expected` | accepted with manifest and runs, refused with ordered diagnostics, or limited with its dimension |

The ordinary test run must check every project with the built command through `test/programs/programs.test.mjs`. Use the same runner in `node test/programs/run.mjs compare dist/start.mjs` with optional case or group names. Write each project to its own fresh directory with an ES module package. Use `out` for output. A client may use `./out/@entry` for the module of the first export. Load only after a successful command.

Compare the complete manifest including public names, convention of every parameter and result, links and declarations. Number modules by first appearance in exports, carrying the matching declaration along. Check the compiler name and version against the installed package. Check each run's exit status, exact standard output and first named error. A missing file, abnormal termination, timeout or internal error is never a permitted result. Check the code and primary place of every diagnostic in order. Compare a limit by dimension only after matching the entire shared diagnostic, including its optional trail and source excerpts. Unexpected lines or mixed diagnostics fail. Require empty standard error on a successful build. Before normalizing names or running clients, check every named launcher, module, declaration and relative native file, even without clients. Exercise a budget followed by an internal error or warning and each missing file separately.

Print each difference with case and path, then the totals. Fail on any difference or unknown case. Never accept an absent field as null or a different address convention as equivalent. Keep no translation, alternate expectation or recording mode.

Test the reader with synthetic commands, a missing manifest, an internal error, a signal, warnings mixed with findings, a changed result or position, an unknown name and clients of renamed modules. Check every corpus file, every client's existence and the presence of every example source.

### Tests of whole programs

Some of the older tests looked for the text of helper functions. This lists the rule behind each, and how it is tested now.

| Test | Looked for | Rule | Now |
| --- | --- | --- | --- |
| cost, all controls | no `Proxy`, `Reflect`, `checkSource`, `TypeRef`, `originParameter` | generated code does not look at types while it runs | the same, in every file of the output |
| cost, loops | bound, shift and divisor sites | time the checked paths | exercise valid and failing inputs |
| cost, words | shared typed array and width-specific Atomics | check the actual memory operation | compare shared and proven local storage |
| cost, literal names | `"code": 42`, and not `["code"]:` | a computed name in an object literal is slow, so only `__proto__` has one | no `["code"]`, and one `["__proto__"]` at least |
| cost, private constants | one `$constant1 = ` | a comparison with a constant does not build the object again | the object is written once in the module, and `compare` calls no copy function |
| copies | one function per closed made body | reuse the selected instance | check release of a failed prefix |
| foreign, signed minimum | no arrow and no function expression in the module | `unsafe` costs nothing while the program runs | the same |
| f03, two calls | one entry for both calls of `readSamples` | one function for equal type arguments | one function `readSamples`, called twice (the runs of F03 count this) |
| specialization, C05 | the entries of the checked program | one function for each width, and none for a value that is only an argument | the functions named `readSamples` and `ordinary`, and how often each was called |
| borrows, readers | one entry `run`, called through its input | a function type as input makes no copy of the function for each closure | one function `run` that all closures reach |
| numeric | the constants of the checked program | an operation has the same result in a constant of a module as in a call | the library returns the constants, and the script compares them with the expected bits |
| f03, provider | the program is accepted by the frontend | a missing provider is an error of the emission, not of the source | the code JS_PROVIDER, which only the emission reports |

Use the manifest to find the emitted entry, then read its statements and required runtime imports.


### Output of the shared cases

Parse each selected module, including printed classes, switch clauses, spreads and postfix operations. Preserve lexical scopes in the comparison. Supply the identity provider for the nonretaining forward control. Report the case name for a failed emission and check each successful call against the shared trace. For list growth, exercise successful and failed clones and compare the installed prefix and the order of ends.

## Installed broker in the reading suite

Use the installed common package for reading 4 as well as the executable small case. Collect its unchanged executor/broker.ts with the command's installed resolver and its actual collections, mutex, driver and task sources. Select the exported shutdown entry to reach the private retire. Only the test supplies the four platform imports unavailable to a JS application (io, clock, descriptor and worker_threads/native). Provide them as ordinary source modules with the required contracts, confined to the fixture. Resolve every other dependency normally.

Require one top-level retirement function with the three parameters broker, error and ending. Match a numbered native name as well as the unsuffixed name. Exclude the shorter methods of the broker and the posts queue. Charge the entire original printer span by the shared reading rule. Examine both collection ends and their failure routes. Load the same output into Node and call the installed shutdown export with the four test services. The small case separately exercises the reduced environment. An ambiguous span, unsupported dependency, rejected selection or failed execution fails the gate.

### Installed JavaScript library clients

Stage the selected compiler package and platform beside the client dependencies.
Build with the selected command. Resolve runtime files through that same installed
package, including when the client is outside the workspace package tree.
Compare the exact diagnostics of refused clients. Exercise both the independent
client and the provider's shared cases with the same public surface.

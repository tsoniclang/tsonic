# 8. Tests

Check parts 1–7 and 9 against P0 and P24. Replay records the baseline.

The shared `scripts/handbook.mjs` uses `--target=js` by default. It
checks printed diagnostics as well as codes on this target.

## 1. Files

Keep tests under their subject. The inventory includes command inputs, client files, fixtures and replay records. Replay names omit `.json` under `test/replay/corpus`. Check every example recursively. Resolve imports in generated cases and workers relative to their temporary project. Test imports use this tree.

| File | Owns | Excludes |
| --- | --- | --- |
| test/architecture/structure.test.mjs | folders, imports, sizes, and the files of the designs | |
| test/printer/output.test.mjs, with `output/` | the printer: generated trees, names including names of typed arrays the emitter never uses, parentheses, numbers, texts | |
| test/runtime/runtime.test.mjs, with `runtime/thread.mjs` | exact error texts of P0 “Language faults” and immutable delivery | |
| test/project/project.test.mjs, with `project/` | published entries, links, manifest and messages | |
| test/emit/body.test.mjs, test/runtime/numbers/number.test.mjs, test/layout/layout.test.mjs, test/emit/operations/callee.test.mjs, with `program/` | verified test bodies covering statements, numbers, places of loans, calls | |
| test/emit/control/scope.test.mjs, test/emit/releases/release.test.mjs, test/emit/releases/order.test.mjs | random bodies: what each way out releases, and in which order | |
| test/emit/slots/update.test.mjs, test/layout/loans/keys.test.mjs, test/layout/copies.test.mjs, test/emit/frame/inputs.test.mjs, test/emit/values/constants.test.mjs, test/emit/slots/objects.test.mjs | assignment in place, keys of addresses including the one slot that a native function receives for its result key, copies, also those that an input gets, constants, literals of objects | |
| test/applications/departures.test.mjs, test/applications/operations.test.mjs with test/applications/operations.ts, test/applications/reading.test.mjs, test/applications/ticket.test.mjs | Check exits, operations, ordered uses and direct successors. Run Ticket through the selected entry and native providers with normal delivery, failed check, failed delivery and a failing end. Test generator return separately. | |
| test/applications/console.test.mjs | supply the printing operation, build with the installed command and return the two streams and exit to the common program runner | |
| test/applications/entry.test.mjs, test/runtime/numbers/numeric.test.mjs, test/runtime/faults.test.mjs, test/layout/loans/places.test.mjs, test/emit/slots/replace.test.mjs, test/layout/loans/borrows.test.mjs, test/runtime/sharing/sharing.test.mjs, with `applications/` | whole programs: expressions, numbers, failures, places, `exchange` and `replace`, loans | |
| test/emit/releases/chains.test.mjs | releases of long chains, and of random values whose types can own each other | |
| test/emit/values/construction.test.mjs | constructors, conversion of a record with a loan-holding class, unreachable operands and ignored sequence values | |
| test/emit/values/constants.test.mjs | all shared choices of constants and their results after a call or a wait | |
| test/printer/source-maps.test.mjs | the mappings, and the lines in the stack of an error | |
| test/emit/control/advance.test.mjs | loop requests, changed exit destination and finally reading an entry | |
| test/emit/control/cleanup.test.mjs, test/emit/operations/closure.test.mjs, test/emit/operations/closure-release.test.mjs, test/layout/loans/loans.test.mjs | releases on every way out, closures and what they own, random functions on loans | |
| test/layout/model/views.test.mjs, test/selection/selection.test.mjs, test/layout/model/unions.test.mjs, test/emit/values/parts.test.mjs, test/layout/model/records.test.mjs, test/emit/values/records-in-programs.test.mjs | tests and tags of unions, fields that several members have, records | |
| test/runtime/collections/elements.test.mjs, test/runtime/text/values.test.mjs, test/runtime/collections/slices.test.mjs, test/runtime/text/letters.test.mjs | arrays, lists, maps, texts, slices, upper and lower case | |
| test/emit/adapters/dispatch.test.mjs, test/emit/operations/specialization.test.mjs | interface values, one body for each closed type | |
| test/emit/control/suspension.test.mjs, test/runtime/async/waiting.test.mjs, test/runtime/async/async.test.mjs, test/project/start.test.mjs | tasks and sequences, and the start of a program | |
| test/runtime/sharing/shared.test.mjs, test/runtime/sharing/thread.test.mjs, test/runtime/sharing/mutex.test.mjs, test/runtime/sharing/worker-locks.test.mjs | `Shared`, threads, both signs at each of the four integer widths and the boolean representation of a shared `Atomic`, `Mutex` in one thread and in several, the bytes between locks for empty and nonempty fixed arrays and a four-byte `Index` | |
| test/emit/module.test.mjs, test/selection/exports.test.mjs, test/selection/loading.test.mjs | the modules of the output, what they export, loading them | |
| test/cases/async.test.mjs | tasks and async sequences as native promises and generators: what is refused, what is observed, and the order of releases | |
| test/cases/static.test.mjs | sizes and static arguments arrive as numbers, without a call at run time | |
| test/cases/cases.test.mjs, test/cases/written.test.mjs, test/evaluate/evaluate.test.mjs, with `evaluate/` | the cases of the frontend, generic functions against written types, the interpreter against the output | |
| test/emit/control/combinations.test.mjs | the complete product of holders and control paths of part 12. A worker receives paths and inputs, loads the emitted synchronous entries of the thread column, and returns the calls in order | rules of ownership and calculation of the expected traces |
| test/emit/control/pairs.test.mjs | programs of the frontend in which a failed release, or the error of a type parameter, leads to a handler or a finalizer, and bodies with several results that nobody gets: each gives what the model of the language in the frontend gives, and the same as its twin | |
| test/emit/releases/given-away.test.mjs | programs of the frontend in which a value is given away and its place filled again: each object is released exactly once | |
| test/emit/frame/bodies.test.mjs | random bodies of the frontend with values that have to be finished: each one that is accepted gives what the judge of the frontend says, for every input. COUNT and SEED choose others | |
| test/emit/control/conditions.test.mjs | programs of the frontend that rely on a condition with several parts: with each member of the union, everything that is made ends once. STEP=1 takes all conditions with up to three tests. The same for a write behind a condition, with a change in between | |
| test/emit/releases/known-arms.test.mjs | programs of the frontend with a union that has an arm that has to be finished: each object ends exactly once, for every answer of the conditions | |
| test/emit/values/number-bounds.test.mjs | functions with a bound such as `int32 \| float64`: every operation with every pair of numeric types, and generated bodies, against the same body with the type written into it. EVERY=1 takes all pairs, COUNT and FROM choose the generated bodies | |
| test/examples/examples.test.mjs, test/examples/recorder.test.mjs, with `examples/recorder/` | the programs of `examples`, and one larger program | |
| test/cost/pairs.test.mjs | compare the five shared cost groups and the JavaScript async depths with handwritten implementations | section 6 |
| test/cost/cost.test.mjs, with `cost/` | results and output checks for local and worker programs | |
| test/architecture/declarations.test.mjs, test/architecture/dist.test.mjs | package declarations in `compiler/target.d.ts`, the initial and writable `test` flag, and whether `dist` matches the sources | |
| test/command/exports.test.mjs | static resolution of defining bindings, stars, cycles and class methods | |
| test/command/command.test.mjs | the cases in `command/contract` of `tsonic`, failures while writing, builds at the same time, limits of settings | |
| test/command/declarations.test.mjs | library declarations, emitted calls and strict TypeScript clients through package and direct imports | |
| test/command/command-js.test.mjs, with `command/` | the actual command, JSDoc on functions, parameters, fields and erased types, comment escaping, marker refusals, adjacent acknowledged and ordinary bounds checks with and without `--test`, the JavaScript cases in `test/command/js` and the command that builds itself. The shared fault injector belongs to part 21 of the frontend. | |
| test/architecture/install.test.mjs | checkout packages from `npm pack`, installed without network outside of the repository, and started there | |
| test/libraries/describe.test.mjs | the steps for an answer and for the links, with a stand-in for the command | |
| test/libraries/node-types.test.mjs | the description of every export and member of Node at once, checked by the frontend | |
| test/libraries/npm.test.mjs | programs that use functions of Node and of packages, compiled and run | |
| test/libraries/shapes.test.mjs | the ways in which packages write their exports, each one called by a program | |
| test/libraries/choices.test.mjs | classes with type parameters, described for the types that a package names | |
| test/libraries/typings.test.mjs | ways to write a type that well-known packages use, each one called by a program | |
| test/libraries/callbacks.test.mjs | the same for functions that a package gets and gives | |
| test/libraries/foreign.test.mjs, test/emit/adapters/native-values.test.mjs | native files and their rules, and the form of each value there, including nested arrays | |
| test/libraries/libraries.test.mjs | the forms, the choice of signatures, the names, Node's modules and the packages in `libraries/packages` | |
| test/libraries/library-rest.test.mjs | programs that call functions with any number of values: single ones, none, a list and a part of one | |
| test/emit/adapters/library-links.test.mjs | the links of the packages and of Node's modules, carried out on Node | |
| test/replay/replay.test.mjs, with `replay/` | the comparison with 0.2.0 ([appendix](#appendix-comparison-with-020)) | what the new compiler does |

### Test inventory

| Module folder | Files in this folder |
| --- | --- |
| `test/architecture` | `test/architecture/declarations.test.mjs`, `test/architecture/dist.test.mjs`, `test/architecture/install.test.mjs`, `test/architecture/structure.test.mjs` |
| `test/cases` | `test/cases/async.test.mjs`, `test/cases/cases.test.mjs`, `test/cases/generic-forms.test.mjs`, `test/cases/static.test.mjs`, `test/cases/written.test.mjs` |
| `test/command` | `test/command/command-js.test.mjs`, `test/command/command.test.mjs`, `test/command/declarations.test.mjs`, `test/command/exports.test.mjs`, `test/command/main.ts` |
| `test/command/js` | `test/command/js/new.txt`, `test/command/js/output.txt`, `test/command/js/packages.txt` |
| `test/cost` | `test/cost/README.md`, `test/cost/cases.mjs`, `test/cost/compiler.mjs`, `test/cost/control.mjs`, `test/cost/cost.test.mjs`, `test/cost/loops.ts`, `test/cost/maps.ts`, `test/cost/pairs.mjs`, `test/cost/pairs.test.mjs`, `test/cost/shared.ts`, `test/cost/worker.ts` |
| `test/cost/basics` | `test/cost/basics/hand.js` |
| `test/cost/construction` | `test/cost/construction/hand.js`, `test/cost/construction/input.ts` |
| `test/cost/depth` | `test/cost/depth/hand.js`, `test/cost/depth/input.ts` |
| `test/cost/growth` | `test/cost/growth/hand.js` |
| `test/cost/lists` | `test/cost/lists/hand.js` |
| `test/cost/operations` | `test/cost/operations/hand.js` |
| `test/cost/waits` | `test/cost/waits/hand.js` |
| `test/emit` | `test/emit/body.test.mjs`, `test/emit/module.test.mjs` |
| `test/emit/adapters` | `test/emit/adapters/dispatch.test.mjs`, `test/emit/adapters/library-links.test.mjs`, `test/emit/adapters/native-values.test.mjs` |
| `test/emit/control` | `test/emit/control/advance.test.mjs`, `test/emit/control/cleanup.test.mjs`, `test/emit/control/combinations.test.mjs`, `test/emit/control/conditions.test.mjs`, `test/emit/control/pairs.test.mjs`, `test/emit/control/scope.test.mjs`, `test/emit/control/suspension.test.mjs` |
| `test/emit/frame` | `test/emit/frame/bodies.test.mjs`, `test/emit/frame/inputs.test.mjs` |
| `test/emit/operations` | `test/emit/operations/callee.test.mjs`, `test/emit/operations/closure-release.test.mjs`, `test/emit/operations/closure.test.mjs`, `test/emit/operations/specialization.test.mjs` |
| `test/emit/releases` | `test/emit/releases/chains.test.mjs`, `test/emit/releases/given-away.test.mjs`, `test/emit/releases/known-arms.test.mjs`, `test/emit/releases/nested-releases.test.mjs`, `test/emit/releases/order.test.mjs`, `test/emit/releases/release.test.mjs` |
| `test/emit/slots` | `test/emit/slots/objects.test.mjs`, `test/emit/slots/replace.test.mjs`, `test/emit/slots/update.test.mjs` |
| `test/emit/values` | `test/emit/values/constants.test.mjs`, `test/emit/values/construction.test.mjs`, `test/emit/values/number-bounds.test.mjs`, `test/emit/values/parts.test.mjs`, `test/emit/values/records-in-programs.test.mjs` |
| `test/evaluate` | `test/evaluate/bodies.mjs`, `test/evaluate/evaluate.test.mjs`, `test/evaluate/evaluation.mjs`, `test/evaluate/session.ts` |
| `test/examples` | `test/examples/examples.test.mjs`, `test/examples/recorder.test.mjs` |
| `test/examples/recorder` | `test/examples/recorder/events.mjs`, `test/examples/recorder/events.ts`, `test/examples/recorder/fixtures.ts`, `test/examples/recorder/main.ts`, `test/examples/recorder/matrix.ts`, `test/examples/recorder/product.ts`, `test/examples/recorder/samples.ts` |
| `test/layout` | `test/layout/copies.test.mjs`, `test/layout/inspect.ts`, `test/layout/layout.test.mjs` |
| `test/layout/loans` | `test/layout/loans/borrows.test.mjs`, `test/layout/loans/keys.test.mjs`, `test/layout/loans/loans.test.mjs`, `test/layout/loans/places.test.mjs` |
| `test/layout/model` | `test/layout/model/records.test.mjs`, `test/layout/model/unions.test.mjs`, `test/layout/model/views.test.mjs` |
| `test/libraries` | `test/libraries/callbacks.test.mjs`, `test/libraries/carry.mjs`, `test/libraries/choices.test.mjs`, `test/libraries/describe.test.mjs`, `test/libraries/foreign.test.mjs`, `test/libraries/libraries.test.mjs`, `test/libraries/library-rest.test.mjs`, `test/libraries/node-types.test.mjs`, `test/libraries/npm.test.mjs`, `test/libraries/projects.mjs`, `test/libraries/shapes.test.mjs`, `test/libraries/typings.test.mjs` |
| `test/libraries/packages/page` | `test/libraries/packages/page/package.json` |
| `test/libraries/packages/page/lib` | `test/libraries/packages/page/lib/index.d.ts`, `test/libraries/packages/page/lib/index.js` |
| `test/libraries/packages/texts` | `test/libraries/packages/texts/index.d.ts`, `test/libraries/packages/texts/index.js`, `test/libraries/packages/texts/package.json` |
| `test/libraries/packages/tree` | `test/libraries/packages/tree/package.json` |
| `test/libraries/packages/tree/made` | `test/libraries/packages/tree/made/index.d.ts`, `test/libraries/packages/tree/made/index.js`, `test/libraries/packages/tree/made/types.d.ts` |
| `test/output` | `test/output/client.ts`, `test/output/generate.mjs`, `test/output/lower.mjs`, `test/output/shape.mjs`, `test/output/validate.mjs` |
| `test/printer` | `test/printer/output.test.mjs`, `test/printer/source-maps.test.mjs` |
| `test/program` | `test/program/body.ts`, `test/program/build.mjs`, `test/program/build.ts`, `test/program/client.ts`, `test/program/links.ts`, `test/program/modules.mjs`, `test/program/numbers.ts`, `test/program/output.ts`, `test/program/run.mjs`, `test/program/source.mjs`, `test/program/writer.mjs` |
| `test/applications` | `test/applications/departures.test.mjs`, `test/applications/operations.test.mjs`, `test/applications/operations.ts`, `test/applications/console.test.mjs`, `test/applications/entry.test.mjs`, `test/applications/reading.test.mjs`, `test/applications/reading.ts`, `test/applications/source.ts`, `test/applications/ticket.test.mjs`, `test/applications/sources.mjs` |
| `test/project` | `test/project/build.mjs`, `test/project/project.test.mjs`, `test/project/start.test.mjs` |
| `test/replay` | `test/replay/README.md`, `test/replay/cases.mjs`, `test/replay/command.mjs`, `test/replay/difference.mjs`, `test/replay/intended.mjs`, `test/replay/outcome.mjs`, `test/replay/replay.test.mjs`, `test/replay/run.mjs`, `test/replay/spelling.mjs`, `test/replay/translate.mjs` |
| `test/replay/corpus/borrows` | `test/replay/corpus/borrows/effectful-callback-selection-precedes-arguments.json`, `test/replay/corpus/borrows/example-selector-writes-through-a-callable.json`, `test/replay/corpus/borrows/handler-sees-the-written-payload-before-the.json`, `test/replay/corpus/borrows/mutable-result-selects-actual-caller-storage.json`, `test/replay/corpus/borrows/named-callback-and-a-contextual-arrow-forward.json`, `test/replay/corpus/borrows/readers-borrow-caller-storage-and-moved.json`, `test/replay/corpus/borrows/receiver-and-array-payloads-retain-the-update.json`, `test/replay/corpus/borrows/replacement-through-a-returned-location-is.json`, `test/replay/corpus/borrows/short-circuit-coalescing-and-assignment-execute.json`, `test/replay/corpus/borrows/two-distant-constant-indices-are-separate.json` |
| `test/replay/corpus/cleanup` | `test/replay/corpus/cleanup/a-drop-hook-can-update-its-own-field-and.json`, `test/replay/corpus/cleanup/a-partially-moved-field-can-be-restored-without.json`, `test/replay/corpus/cleanup/construction-tracks-installation-order-until.json`, `test/replay/corpus/cleanup/fallthrough-return-and-loop-exits-each-release.json`, `test/replay/corpus/cleanup/finally-can-replace-a-pending-owned-return-or.json`, `test/replay/corpus/cleanup/generic-forwarding-preserves-a-mandatory.json`, `test/replay/corpus/cleanup/operand-failure-before-handoff-and-callee.json`, `test/replay/corpus/cleanup/receiver-ownership-crosses-the-same-boundary-as.json`, `test/replay/corpus/cleanup/unwind-retains-the-original-numeric-fault.json` |
| `test/replay/corpus/closing` | `test/replay/corpus/closing/a-finalizer-of-a-sequence-fails-inside-a-handler.json`, `test/replay/corpus/closing/a-finalizer-of-a-task-fails-inside-a-handler.json` |
| `test/replay/corpus/cost` | `test/replay/corpus/cost/literal-names-stay-ordinary-data-including-a.json`, `test/replay/corpus/cost/private-constants-stay-inside-field-comparisons.json` |
| `test/replay/corpus/cost/controls` | `test/replay/corpus/cost/controls/ordinary-and-guarded.json`, `test/replay/corpus/cost/controls/retain-and-weak-upgrade-2.json`, `test/replay/corpus/cost/controls/retain-and-weak-upgrade.json`, `test/replay/corpus/cost/controls/use-real-atomic-storage-and-the.json` |
| `test/replay/corpus/dispatch` | `test/replay/corpus/dispatch/a-mutable-interface-slot-retains-a-write-made.json`, `test/replay/corpus/dispatch/an-owned-interface-value-invokes-the-actual.json`, `test/replay/corpus/dispatch/one-interface-call-site-accepts-two-verified.json`, `test/replay/corpus/dispatch/two-bounds-select-both-methods-on-the-concrete.json` |
| `test/replay/corpus/examples` | `test/replay/corpus/examples/application-launches-from-its-own.json`, `test/replay/corpus/examples/audio.json`, `test/replay/corpus/examples/column.json`, `test/replay/corpus/examples/geometry.json`, `test/replay/corpus/examples/levels.json`, `test/replay/corpus/examples/measurement.json`, `test/replay/corpus/examples/meter.json`, `test/replay/corpus/examples/mix.json`, `test/replay/corpus/examples/points.json`, `test/replay/corpus/examples/ramp.json`, `test/replay/corpus/examples/reader.json`, `test/replay/corpus/examples/reservation.json`, `test/replay/corpus/examples/series.json`, `test/replay/corpus/examples/session.json`, `test/replay/corpus/examples/the-drop-diagnostic-also-explains-failure.json`, `test/replay/corpus/examples/transform.json` |
| `test/replay/corpus/examples/driver` | `test/replay/corpus/examples/driver/explains-primary-and-related-source-2.json`, `test/replay/corpus/examples/driver/explains-primary-and-related-source.json`, `test/replay/corpus/examples/driver/points-to-unknown-escapes-and-the-first-2.json`, `test/replay/corpus/examples/driver/points-to-unknown-escapes-and-the-first.json` |
| `test/replay/corpus/exports/aliases` | `test/replay/corpus/exports/aliases/exported-name-selects-one-function-2.json`, `test/replay/corpus/exports/aliases/exported-name-selects-one-function.json`, `test/replay/corpus/exports/aliases/function-can-have-several-exported-names.json` |
| `test/replay/corpus/exports/roots` | `test/replay/corpus/exports/roots/application.json`, `test/replay/corpus/exports/roots/local.json`, `test/replay/corpus/exports/roots/method.json`, `test/replay/corpus/exports/roots/generic.json`, `test/replay/corpus/exports/roots/other-module.json`, `test/replay/corpus/exports/roots/absent.json` |
| `test/replay/corpus/foreign` | `test/replay/corpus/foreign/a-provider-receives-the-actual-location-retains.json`, `test/replay/corpus/foreign/only-explicit-initialization-causes-work.json`, `test/replay/corpus/foreign/signed-minimum-is-guarded-before-c-abs-and-the.json` |
| `test/replay/corpus/foreign/refusals` | `test/replay/corpus/foreign/refusals/abi.json`, `test/replay/corpus/foreign/refusals/artifact.json`, `test/replay/corpus/foreign/refusals/dependency.json`, `test/replay/corpus/foreign/refusals/import.json`, `test/replay/corpus/foreign/refusals/inert.json`, `test/replay/corpus/foreign/refusals/profile.json`, `test/replay/corpus/foreign/refusals/revision.json`, `test/replay/corpus/foreign/refusals/unavailable.json` |
| `test/replay/corpus/integration` | `test/replay/corpus/integration/b08-c03-checks-operator-dimensions-in-unused-2.json`, `test/replay/corpus/integration/b08-c03-checks-operator-dimensions-in-unused.json`, `test/replay/corpus/integration/c03-executes-the-operator-through-the-two.json`, `test/replay/corpus/integration/conflicting-generic-actuals-fail-before-emission.json`, `test/replay/corpus/integration/local-conversion-shadows-the-intrinsic.json`, `test/replay/corpus/integration/main-library-stays-inert-and-only-loads-its.json`, `test/replay/corpus/integration/reached-provider-effects-cannot-be-evaluated-or-2.json`, `test/replay/corpus/integration/reached-provider-effects-cannot-be-evaluated-or.json`, `test/replay/corpus/integration/removing-drop-removes-exactly-the-close-event.json`, `test/replay/corpus/integration/worker-library-stays-inert-and-only-loads-its.json` |
| `test/replay/corpus/integration/source` | `test/replay/corpus/integration/source/worker.json`, `test/replay/corpus/integration/source/native.json`, `test/replay/corpus/integration/source/declared.json`, `test/replay/corpus/integration/source/missing-provider.json` |
| `test/replay/corpus/integration/start` | `test/replay/corpus/integration/start/main-cleans-up-before-propagating-the.json`, `test/replay/corpus/integration/start/main-loads-silently-and-runs-once.json`, `test/replay/corpus/integration/start/worker-cleans-up-before-propagating-the.json`, `test/replay/corpus/integration/start/worker-loads-silently-and-runs-once.json` |
| `test/replay/corpus/language` | `test/replay/corpus/language/generic-requirement-that-becomes-nullable.json`, `test/replay/corpus/language/releasable-arm-moved-out-of-a-union.json`, `test/replay/corpus/language/runtime-fault-categories.json`, `test/replay/corpus/language/type-error-together-with-an-ownership-error.json` |
| `test/replay/corpus/limits` | `test/replay/corpus/limits/depth.json`, `test/replay/corpus/limits/diagnostics.json`, `test/replay/corpus/limits/evaluation-bytes.json`, `test/replay/corpus/limits/evaluation-frames.json`, `test/replay/corpus/limits/instances.json` |
| `test/replay/corpus/loading/main` | `test/replay/corpus/loading/main/accepts-a-local-then-a-method-then-and-an.json`, `test/replay/corpus/loading/main/can-rename-then-or-link-it-privately.json`, `test/replay/corpus/loading/main/reexported.json`, `test/replay/corpus/loading/main/alias.json`, `test/replay/corpus/loading/main/declared.json` |
| `test/replay/corpus/loading/worker` | `test/replay/corpus/loading/worker/accepts-a-local-then-a-method-then-and.json`, `test/replay/corpus/loading/worker/can-rename-then-or-link-it-privately.json`, `test/replay/corpus/loading/worker/reexported.json`, `test/replay/corpus/loading/worker/alias.json`, `test/replay/corpus/loading/worker/declared.json` |
| `test/replay/corpus/numeric` | `test/replay/corpus/numeric/binary32-rounds-once-per-operation-including.json`, `test/replay/corpus/numeric/checked-narrowing-and-float-conversion-use-the.json`, `test/replay/corpus/numeric/int16-constants-and-live-operations-agree-with.json`, `test/replay/corpus/numeric/int32-constants-and-live-operations-agree-with.json`, `test/replay/corpus/numeric/int64-constants-and-live-operations-agree-with.json`, `test/replay/corpus/numeric/int8-constants-and-live-operations-agree-with.json`, `test/replay/corpus/numeric/uint16-constants-and-live-operations-agree-with.json`, `test/replay/corpus/numeric/uint32-constants-and-live-operations-agree-with.json`, `test/replay/corpus/numeric/uint64-constants-and-live-operations-agree-with.json`, `test/replay/corpus/numeric/uint8-constants-and-live-operations-agree-with.json` |
| `test/replay/corpus/places` | `test/replay/corpus/places/a-write-survives-a-later-fault-with-its-sibling.json`, `test/replay/corpus/places/evaluate-a-returned-receiver-once-and-arguments.json`, `test/replay/corpus/places/f02-passes-the-caller-s-field-location-to.json` |
| `test/replay/corpus/selection` | `test/replay/corpus/selection/a-right-owned-product-evaluates-the-original.json`, `test/replay/corpus/selection/absence-is-one-arm-distinct-from-zero-false-and.json`, `test/replay/corpus/selection/copyable-fields-are-independent-while-transfer.json`, `test/replay/corpus/selection/runtime-union-tags-preserve-equal-js-numbers.json` |
| `test/replay/corpus/selection/specificity` | `test/replay/corpus/selection/specificity/ambiguous-narrow.json`, `test/replay/corpus/selection/specificity/wide-first.json`, `test/replay/corpus/selection/specificity/ambiguous-wide.json`, `test/replay/corpus/selection/specificity/narrow-first.json` |
| `test/replay/corpus/shared` | `test/replay/corpus/shared/generic-construction-copy-upgrade-and-drop.json`, `test/replay/corpus/shared/posting-nested-handles-moves-the-record-once.json`, `test/replay/corpus/shared/shared-count-serializes-final-release-and.json`, `test/replay/corpus/shared/strong-copies-transfer-live-upgrade-and-final.json` |
| `test/replay/corpus/specialization` | `test/replay/corpus/specialization/c01-nested-constructors-and-a-unary-alias.json`, `test/replay/corpus/specialization/c04-empty-storage-bounded-indices-and-checked-2.json`, `test/replay/corpus/specialization/c04-empty-storage-bounded-indices-and-checked.json`, `test/replay/corpus/specialization/c05-each-sample-demand-shares-code-by-width-and.json`, `test/replay/corpus/specialization/c06-08-required-loops-and-recursion-agree-with-2.json`, `test/replay/corpus/specialization/c06-08-required-loops-and-recursion-agree-with.json`, `test/replay/corpus/specialization/downstream-specializations-evaluate-a-static.json`, `test/replay/corpus/specialization/ordinary-calls-and-user-operators-only-fault.json` |
| `test/replay/corpus/suspension` | `test/replay/corpus/suspension/closed-guard-can-precede-a-yield-and-the-next.json`, `test/replay/corpus/suspension/generator-consumes-its-input-before-entry-and.json`, `test/replay/corpus/suspension/moved-closure-carries-transferable-state-in-a.json`, `test/replay/corpus/suspension/suspended-parent-closes-the-child-before-its.json`, `test/replay/corpus/suspension/synchronous-borrowed-prefix-movable-state-and.json` |
| `test/replay/corpus/worker-locks` | `test/replay/corpus/worker-locks/a-contending-worker-reaches-the-wait-wakes.json`, `test/replay/corpus/worker-locks/nonworker-locking-and-unsupported-worker-2.json`, `test/replay/corpus/worker-locks/nonworker-locking-and-unsupported-worker.json`, `test/replay/corpus/worker-locks/the-worker-path-packs-records-and-every-active-2.json`, `test/replay/corpus/worker-locks/the-worker-path-packs-records-and-every-active.json` |
| `test/runtime` | `test/runtime/faults.test.mjs`, `test/runtime/runtime.test.mjs`, `test/runtime/thread.mjs` |
| `test/runtime/async` | `test/runtime/async/async.test.mjs`, `test/runtime/async/waiting.test.mjs` |
| `test/runtime/collections` | `test/runtime/collections/elements.test.mjs`, `test/runtime/collections/slices.test.mjs` |
| `test/runtime/numbers` | `test/runtime/numbers/number.test.mjs`, `test/runtime/numbers/numeric.test.mjs` |
| `test/runtime/sharing` | `test/runtime/sharing/mutex.test.mjs`, `test/runtime/sharing/shared.test.mjs`, `test/runtime/sharing/sharing.test.mjs`, `test/runtime/sharing/thread.test.mjs`, `test/runtime/sharing/worker-locks.test.mjs` |
| `test/runtime/text` | `test/runtime/text/letters.test.mjs`, `test/runtime/text/values.test.mjs` |
| `test/selection` | `test/selection/exports.test.mjs`, `test/selection/loading.test.mjs`, `test/selection/selection.test.mjs` |
| `test/support` | `test/support/adapter.mjs`, `test/support/boundary.mjs`, `test/support/calls.mjs`, `test/support/failure-texts.mjs`, `test/support/foreign.mjs`, `test/support/generated.mjs`, `test/support/magnitude.c`, `test/support/mappings.mjs`, `test/support/packages.mjs`, `test/support/project.mjs`, `test/support/recorder.mjs`, `test/support/run-text.mjs`, `test/support/standin.mjs`, `test/support/trace.mjs`, `test/support/uses.mjs` |

## 2. Groups

| Group | Proves | How |
| --- | --- | --- |
| structure | section 5 | reads files |
| printer | [part 1, section 10](01-output.md#10-tests) | printed text is parsed and evaluated |
| runtime | each file of the runtime at its limits, the catalog, the texts of the failures | directly in Node, with two threads where a file needs them |
| bodies | what `layout` and `emit` make of single operations; order, releases and loans | small and random programs as data, compared with interpreters ([part 4](04-functions.md#14-tests), [part 3](03-loans-and-releases.md#11-tests)) |
| whole programs | results, errors, order of releases, messages | the command, and its output in Node |
| models | programs of the shared compiler whose releases a model of the language predicts | below |
| cases | the results of the shared cases | section 3 |
| waiting | task completion and late failure, synchronous sequences closed at each yield | [part 5](05-tasks-and-threads.md#12-tests) |
| libraries | descriptions, links, native files | [part 6](06-libraries.md#12-tests) |
| command | what the command writes and says, packages from npm | [part 7](07-command.md#7-tests) |
| replay | the behaviour of 0.2.0, except for the intended differences | [appendix](#appendix-comparison-with-020) |
| cost | size and speed against functions written by hand | section 6 |

**What each kind of proof shows.** A test shows that a form works. That the design holds, and that a rule is checked in the right place, is shown by reading the source.

### Observations

The tests of whole programs use the same sources for observations of the emitted project and of the language wherever both matter. Check the JavaScript error category and operation for all failing numeric inputs, in addition to the error message that every target checks.

| Test | What it checks |
| --- | --- |
| `test/runtime/numbers/numeric.test.mjs` | Each ordered pair of signed bytes and each pair of unsigned bytes goes through five live operations. Exact integers give the result or the expected fault. |
| `test/runtime/sharing/sharing.test.mjs` | A module constant crossing a method call obeys the same sharing rules as a direct return. |
| `test/selection/exports.test.mjs` | Changing the order of two dependencies with the same local names preserves the selected exports and their values. |
| `test/emit/control/suspension.test.mjs` | At every yield and awaited failure in a bounded loop the trace records only entered scopes, with each finalizer and release in order. |

The application tests call `test/applications/run.mjs` of the frontend. The files in `test/applications/` keep the client for checking the emitted project and the launcher. Its other programs are in the corpus, under `functions/control/program-exits`, `arrays/paths-in-programs`, `constants/requests/program-initializers` and `generics/instances/program-bodies`.

The corpus and generated tests of [part 12](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/12-cases.md#programs-generated-sets-and-commands) own the programs, the inputs and the expected results. Run the sets for bodies, conditions, values given away, known arms, pairs, numeric bounds and unions through the same adapter as the corpus. The files in the target select the sample and report counts. In a program with a native boundary, `record` appends to a list private to the emitted module. Both `drain` and `notes` leave a fresh empty list, returning the sum or the previous list. A check of the JavaScript shape, the task or sequence protocol, use of a worker or the emitted source can share a program with a language test.

### Random programs

- Generate nested source and expected operation traces for `test/emit/body.test.mjs` and `test/emit/control/scope.test.mjs`. Cover numeric mode, loan modes and slots. Compare final release and upgrade in worker races in `test/runtime/sharing/shared.test.mjs`.
- In `test/output`, `generate.mjs` builds the input with `generate`.
  In `lower.mjs`, `printed` lowers routines, blocks, statements and
  expressions. In `shape.mjs`, compare `expected` from the original
  input with `parsed` from the printed JavaScript.
- Use source fixtures for results, passing modes, numeric conversions, module constants and closures in `test/program` and `test/project/project.test.mjs`. Publish through shared. In `test/layout/inspect.ts` read the layout of a checked source. Name observed types with an unselected signature so the query itself cannot expose those types to an outside caller. Only the independent JS printer tests construct a target tree directly.

Compare every P0 operation and built-in for identity, order and absence. Use the evaluator within P0 “Execution”. Include signed zero, parse whitespace, both half formats, literal `$&` and splitting with captures.

`test/emit/releases/nested-releases.test.mjs` takes the first 80 seeds of the [shared release comparisons](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/12-cases.md#programs-generated-sets-and-commands). `test/emit/releases/chains.test.mjs` runs all 18 long chains in both success and failure and the first 24 seeds of the trees. The boundary operation `started` reads one item and returns the same iterator. Its `return()` runs the failing finalizer when the owner releases it. The output tree tests use the same sequence of random choices as the shared release trees.


`test/cases/generic-forms.test.mjs` runs seeds 1 through 37 of the [four forms](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/12-cases.md#programs-generated-sets-and-commands). Each accepted form runs in its own emitted module. This includes 144 calls, with four additional programs checked for the expected refusal.

## 3. Shared cases

Separate failures of argument two and the callee. Check a single end in the owner. Compare early generator return and exhaustion. For `if(c) break; else continue;` change only the emitted destination with equal empty work. The independent trace must fail.

Allow only P0 “Where targets may differ”. Test separate rounding, power, Node lifetime, disposal, iterator collisions and refusal sites. Mutate a native rejection before delivering await and require the later message. Check `Background` rejection and result-end failure after main, with and without a listener.

Check `JS_ATTR` at an aliased marker. Request g twice across choice forms and require `Repeated` at 1. Check two applications sharing one link. Reject a missing star re-export before output. Verify live Node member replacement.

Test JS_ASYNC01 and JS_ASYNC02 with reached and dead sites. Include overwritten, stored, unknown and lost tasks, clean close, throw, jump out of close, callable then and opaque results. Check `IfReady`, first outstanding end, `FailedEnd` and a late end. For `id(rows(open()))` test ordinary and exceptional loss, unread return on normal and exceptional paths, last failing end, repeat and queued return after first next. With no retained input ends, require byte-identical output before and after introducing the guard. Require no added helper import or request.

Keep one failing and one successful control for every transfer. Compare the ordered trace of creation, handoff, end, pending result, displacement, handler, callback and actual destination. Cover replacement with a failed old end, complete draining after several failures, an empty finalizer beside one with a last operation, coincident empty break and continue, and a failed close crossing a local catch. Test a Weak observation and a plain value with no explicit end. Check the absence of unnecessary end code and state in both small outputs.

Require byte-identical output for the same selected cases and options. Compare predictions with observations. For `before(); const x=open(); risky()` failure of open owes no x. Failure of risky owes x. Cover an empty region with a boundary exit. Test `await both(fails(),waits())` from JS and Tsonic, unread converted byte iterables and both waiting loop failure orders. No second close or new wait in cleanup.


Compile strict clients against recursive fields and shared subtrees over 128 levels. Check leaf types and size by distinct shapes. Recompile the unchanged client after an earlier export and assert stable public names. Check hidden Box tags, selected take-back entries or refusal, and slots named value, release, step and then.

Try both field arrival orders, replacement and refill in a constructor. Fail before and after the last field, while handling locally and in a finalizer. Check whole hook, surviving result and last error. For simultaneous change arguments check distinct backing and saved indices after a wait. Track JS size with increasing nesting.

Test all Advance forms empty, early and exhausted, including slices, map reinsertion, set, supplementary scalar, nullable item, failed next, finally reading an entry and ordinary Indexed controls. Count copied bytes, elements and owner ends in text and list growth. Fail before and after Replace. Assert the old then the installed value and exact ends on each path. Cover waits, aliases and both arms. Require linear work only with `canGive`. Check ordinary copies otherwise.

For `m.set(k,v)` test replacement, deletion and reinsertion order. Profile sustained insertions, deletions and lookups at increasing live counts and a fixed live set with many removed keys. Track growth after warmup. Require stable average work and reclamation of gaps on every supported Node line. Do not infer these from the ECMAScript API.
The [shared adapter contract](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/12-cases.md#the-adapter-of-a-target) applies to all four forms. `test/support/adapter.mjs` owns the following operations.

- Select the named entries of a checked library in its root module. Write the actual JavaScript output and its runtime. Use the shared call runner for modules that Node loads. Await the native promise once, including a failed outcome. The same operation serves generated bodies and source tests.
- Link the declaration `later` of the fixture to a queued completion. It cannot finish in the call. There is no test of the order of two independent completions. An application runs in a fresh Node process with the given arguments. The runner gets the exit code and both streams.
- Link the used operations of the shared boundary module as native functions, overloads, a constructor and an instance method. Each output has its own module state. Use the ordinary location convention for a mutable receiver. A borrowed callback stays with its owner. Take the retained callback out of the module before calling it, and release it in `finally`.
- The same operation ids also work in a case with its own library description. Resolve the symbol from the id after `boundary#`. A constructor uses its class, a method uses the receiver, and all other operations use named exports. The two `abs` overloads keep their separate links. The `first` operation returns its first input and leaves the borrowed second input untouched. Mutable inputs arrive as locations. Native code keeps no state across outputs. Use the real host representations of slices, callbacks, owners and unknown values from [part 6](06-libraries.md).
- Give the shared sets their ordinary sizes and fixed seeds. Retain the complete byte domains, every required release trace and the choices of `SEED`, `COUNT`, `FROM`, `STEP` and `EVERY` used by the sets. A last bit fixed only by JavaScript stays in this repository. The same applies to observations of emitted text, coverage, mappings, workers, native representations, npm and performance.
- Compile the shared two-arrows case. Both host launches receive null in place of the device function. Check the host path with no device.
- The command tests supply the invocations of the invented and actual targets to the [shared steps](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/21-command.md#10-tests). They own the launcher, files of the platform, controls of Node, installation and execution of the result. The steps own comparisons of folders, findings and recovery.

**Reference libraries.** `collectUses(root, clients)` in `test/support/uses.mjs` takes an absolute library root and the texts of its clients. It runs the shared [reader of declarations](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/12-cases.md#declarations-used-by-a-library-client) with the compiler of the adjacent frontend checkout (`TSONIC_ROOT` can name another). One process builds the reader once. For each client it checks an application using `collect` and `accepted` of `scripts/project.mjs` with the library’s own sources and rules. Any failure stops the comparison. The result is the set of uses. The reference library owns the inventory, its expected gaps and the comparison.

**Cases of the language.** `test/cases/cases.test.mjs` runs the cases with calls of `test/cases` in the frontend ([design](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/12-cases.md)). It reads the files beside the installed `@tsonic/host`. Another test runs the calls once more [with a text of `code` added](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/details/12-case-format.md#a-case-with-a-text-added) to each project: every ninth case, and all with `STEP=1`. A third test tries exporting functions of accepted inline sources, including those without calls. It emits what the frontend still accepts and parses the result. An empty list has nothing to emit. If overloads share an export name, it retries each entry separately by id. After `JS_EXPORT` it also tries the entries separately and skips the ones that cannot be called from outside. For a private body that exposes the loss of a pending task when opened, a separate test checks `JS_ASYNC01`, the exact site and any related site both alone and with the other entries. It emits and parses every other entry separately. Any unexpected diagnostic fails the test.

`test/cases/written.test.mjs` runs each generic function of the cases with chosen types, and the same function with these types written into its body. Both have to give the same result or the same error. The types are `int32`, the numeric types of a bound that has some, the shapes that the body asks about, a union with each of them, and a type whose release throws, which the template cannot know: `Task<void>`, or a `Shared` of a class with such a field if the bound asks for `Copyable`. The shared module `test/cases/generated/written.mjs` makes the two programs and the inputs. For a bound with fields it takes records with these fields, also with one more and with one whose release throws, for `Indexed` a list, and for an interface each class of the source that names it. A function is left out if its bound depends on another type parameter or names an interface that no class of the source has, or if no simple value exists for an input, and a choice if the frontend refuses the written body, for example because the answer of a test is known there.

### Evidence for the backend

Run every shared rule and the common check of the forms reached from calls in [part 12](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/12-cases.md#evidence-for-a-rule-a-form-and-a-target). After the actual answers agree, give the shared check the names of all cases run as written. The check derives its own set of required forms and follows only the entries in those calls. The adapter does not sample the corpus. The exact pending list must be empty before release.

## 4. Native runs

Node runs the text of the output as it is, so there is one way to build a program and one to run it. A whole program is written by the command of `dist` and started in a process of its own. The [high-level design](../HLD.md) names the supported Node line. The [release trial](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/21-command.md#release-archives) checks the native packages in clean projects.

## 5. Structure

Enforce the [module map and limits](01-output.md#modules) both ways. Check subject names, repeated first words, test locations, cycles, 600 lines per file and 20 units per folder. Put each test in its subject folder.

- The list of [part 1](01-output.md#1-directory-structure) and the disk agree in both directions, except in the folders that the list leaves open.
- The other files of the tests are named in section 1, and no page names a test that is gone.
- Enforce each module’s public imports and P24 “Files” through aliases, relative, type-only and literal dynamic imports, re-exports, generated files and transitive dependencies. Check members, constructors and unused declarations. Accept a reader per group. Reject the checker hidden by a re-export, unlisted public or private symbols, private construction, invented proofs or rows, mutation, raw tables, new ownership, reach or loop searches, missing answers defaulted to false and any second route choice including matching work lists.
- No written file has more than 600 lines, also in `test`.
- Resolve test imports too. `formats()` gives the platform module. Installed tests use built files. Chain tests read entry numbers from the manifest.

## 6. Cost

Use the same runner for the 29 shared comparisons, a JavaScript constructor and two recursive async calls.
In `test/cost/construction` build a four-field class in a loop and read all fields. Compare with handwritten `new C(a, b, c, d)` under the ordinary 1.10 limit. Check the same allocation count in the emitted function, key order and partial release on failure in the object tests.
The recursive calls use `test/cost/depth/input.ts` and `test/cost/depth/hand.js`, with 60,000 calls at depth 2
and 12,000 calls at depth 12. The controls check that the output uses native async functions.

Compare Tsumo and the self build with the previous build under the same conditions. Neither may regress. Verify self-built output byte for byte.

`test/cost/cost.test.mjs` checks the outputs and results of 18 loops against `control.mjs`, including
ordinary and worker versions of retaining and upgrading a shared reference. It does no timing.
The shared release tests exercise long chains in both field orders through
`test/emit/releases/chains.test.mjs`.

`test/cost/compiler.mjs` asks the frontend comparison catalog for the backend project in the form of the compiler being timed. This includes the frontend and the same target sources for both. The bindings of 0.2.0 use its contract declarations. A sample checks, emits and writes the project, one process per sample. The compilers alternate first place by round.

### Time against JavaScript written by hand

Apply the [shared cost limits](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/12-cases.md#cost-on-each-target).
Check the results of `@tsonic/simd` on JavaScript without a time limit.
Node has no native vector instructions for this API.

`test/cost/pairs.mjs` builds the five [shared cost inputs](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/12-cases.md#cost-on-each-target)
as libraries with the installed JavaScript command. For each group the file `hand.js` implements the same
algorithms in JavaScript. The basic operations include 64-bit chains, the list group includes heapsort and
matrix multiplication, and the growth group appends text to a local or a field. The other operations include
map removal, a caught exception and shared references. The waits compare a generator and five nested calls.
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
- The replay runs up to four cases at the same time.
- The tests need no network.

Apply the same limits to replay and the ordinary runner. A 16-second command is within the command limit. Report a timeout as a failed run.

## Appendix: comparison with 0.2.0

The released compiler 0.2.0 is the reference for what the new one does with a whole program. What it did is recorded once in the corpus. Any compiler can then be compared with the record. The comparison knows a compiler only as the path of its command, so nothing depends on the functions of the API.

The tests in `test/**/*.test.mjs` describe the new compiler. They do not know that another one existed.

### Differences

Differences from 0.2.0 that are intended. The comparison of both compilers names them, and any other difference is a defect.

1. If a release or a finalizer fails while a sequence is closed, no handler around the suspension catches the error. In 0.2.0 the handler ran, the body went on to its next `await`, and what it still owned was not released.
2. The numbers of the output modules follow the order of the modules in the program, which is the order of their names. 0.2.0 had another order. A caller finds the module of a function in the manifest.
3. Translate a historical `Cell` for `mut` to `Location`. Even `bump(p:mut<Point>)` takes base and key.
4. Test independent copies and P0 “Prefix links”.
5. 0.2.0 took contracts by the offset of a declaration, with a revision, and providers with evidence that loading them does nothing. Now a function without a body has an id. Its rules are in a file beside the declaration and its code in a native file beside both ([part 6](06-libraries.md#8-native-files)), or it belongs to a library. There is no revision, no evidence, no profile of a provider and no choice of a convention, so no program is refused because of them, and a row of `bindings` in the manifest has other fields.
6. Public fixed byte and float16 arrays use `Uint8Array` and `Float16Array`. Separately check native file conversion to ordinary arrays except for bytes.
7. The message of a failure of the language is a text, such as `Division by zero`. 0.2.0 had the name of the failure there. The name is still in `category`.
8. An array whose elements are released is empty afterwards. In 0.2.0 it kept the released elements.
9. A `Mutex` needs no worker, and its value can have any type. A main thread can wait for a lock. 0.2.0 refused a mutex outside of a worker, in a worker every value without a fixed size, and a lock on the main thread ([part 2](02-values.md#9-shared-weak-atomic-and-mutex)).

**The text of the output.** 
Replay checks behavior across spelling changes. Keep every Change address even when only fields change.
### Files

    test/
      replay/
        replay.test.mjs       tests of the comparison itself
        README.md             how to use the command
        run.mjs               the command: compare or record
        cases.mjs             reading and writing the corpus
        command.mjs           one process with a time limit, and one run of a compiler
        outcome.mjs           what a compiler does with a case
        translate.mjs         a case of 0.2.0 in the form that this command takes
        spelling.mjs          a source and a script of 0.2.0 in the present language
        difference.mjs        two outcomes compared, and the differences that are intended
        intended.mjs          the rows of intended differences

`cases`, `command` and `spelling` import nothing of the others, and `translate` only `spelling`. `outcome` uses `command`, and `run` uses all of them.

### A case

A file is `corpus/<group>/<name>.json`. The group is the test file that the program comes from. The name is taken from the title of the test, with a number if the test compiles several programs.

| Field | Content |
| --- | --- |
| `arguments` | the arguments of the command of 0.2.0, without the `node` and the driver before them. The output folder is always `out`. |
| `files` | the files by their name: sources, `contracts.json`, `providers.json`, the module behind external functions, and the scripts that use the output. The value is a text, or `{ "base64": … }` for a file that is not UTF-8. |
| `runs` | rows `{ arguments, environment }`: what to run with Node in the folder after the output was written |
| `recorded` | the outcome with 0.2.0 |

A script imports the output, calls it and tests the results. `./out/@entry` in a script stands for the module of the first entry in the manifest, because a compiler is free to name the output modules. A script that only loads every module names them by number. A test that fails is a run that fails, so the empty output and the status 0 of most runs contain what the script has tested.

The programs are those of the whole-program tests, and those contain every file of `examples`. Two differences between a test and its case:
- The provider for the C function `abs` is written in JavaScript in the corpus. The provider is not what is compared, and a case then needs no C compiler.
- A script that passes a loan to `amplify`, `mix` or `addTrack` reads its convention from the manifest. 0.2.0 has a convention `Cell` there.

Three groups are written for the comparison, because no test had such a program:
- `closing`: a finalizer that fails while a sequence or a task is closed;
- `language`: the intended differences of the frontend that a source file can show;
- `limits`: programs that reach a limit of the frontend.

### An outcome

`outcome(case, command, folder)` writes the files into a new folder, runs `node command arguments`, and then the runs, one after the other.

**The form of a case.** A case is written as 0.2.0 takes it. `translated(case)` makes the case for this command ([part 7](07-command.md)), with what was recorded. `record` and `--exact`, which run 0.2.0, use the case as it is.

| 0.2.0 | This command |
| --- | --- |
| `--app FILE` or `--library FILE --export NAME`, `--worker`, and every source in the arguments | `tsonic.json` with `main` or `exports`, `worker` and the folder itself as `source`; the arguments are `build` |
| `main.ts@30`, the place of a finding of the backend | the line and the column |
| `--contracts FILE`: rows with the offset of each function | `<name>.rules.json` beside the module, with the same facts under the names of the functions. The facts are translated as in the comparison of projects in the frontend (`test/comparisons/providers.mjs`). |
| `--providers FILE`: rows with a specifier and a symbol | the native file `<name>.mjs` beside the module. If the provider has another name, the native file exports its functions again, because the scripts of the case import the provider. If there are no providers for a module, it has no native file. |
| rows of `bindings` in the recorded manifest | the row that this command writes for the same function |
| `import { Shared } from "tsonic/resources"`, and the same for `tsonic/core` and `tsonic/collections` | nothing: the language knows these names. The import is replaced by blanks, so the positions in the messages stay. |
| `FixedArray<T, N>`, `Fin<N>` | `T[N]`, `Index<N>` |
| `new FixedArray<T, N>(a, b)`, `new FixedArray<T, N>()` | `[a, b]` with the type `T[N]`, `new T[N]()` |
| the name of a failure as the message of an error, in the scripts and in the recorded output | the text of the failure |
| array in a replay client | use the public representation of part 2 and separately the native file conversion of part 6 |

What a contract or a provider says beyond that, such as a revision or evidence, has no place in the new form. A case that 0.2.0 refused only for this reason has a row of intended differences.

| `result` | When | Further fields |
| --- | --- | --- |
| `accepted` | status 0 | `manifest`, `runs` |
| `refused` | status 1, and every line of the error output is a diagnostic or belongs to one | `diagnostics` |
| `limited` | status 1, and the error output begins with a limit of the frontend that is exceeded | `dimension` |
| `failed` | everything else: another status, a signal, the time limit, or a text that is not a diagnostic | `error` |

- `manifest` is the content of `manifest.json`. Number the modules in the order in which `exports` names them. For current comparisons translate the 0.2.0 fields `entries` and `launcher`, supply the current target and compiler identity and translate the three former export codes. Exact replay retains their original names.
- A row of `runs` is `{ status, output, error }`. `error` is the first line of the error output that names an error, or null. The other lines contain paths and positions in the output, which are not compared.
- A row of `diagnostics` is `{ code, place }` in the order of the command. `place` is `path:line:column` for a diagnostic of the frontend, `path@offset` for one of the emission, or null. The explanation is not part of it, because its wording is free. Related places are not part of it either.

- `dimension` is what the limit counts, for example `evaluationFrames`. The numbers and the exact place are not part of an outcome: the new compiler counts events of the language and has other numbers ([section 11 of the high-level design](https://github.com/tsoniclang/tsonic/blob/main/spec/current/HLD.md)).

The text of the output modules is never read. A compiler that ends with a stack trace is `failed`, so it cannot be mistaken for one that refuses the program.

### How outcomes are compared

Compare complete recorded and found outcomes, with the path of each difference. Translate a historical Cell convention only at a manifest parameter convention. Never normalize stdout, a thrown message, an arbitrary field, or expected JS. A change from "Cell" to "Direct" in stdout must fail. Keep replay translation entirely in tests.

Translate historical failure messages only where the recorded rule explicitly requires it. Compare category, operation and message, including unsigned shift and both half formats. A documented JS_ASYNC01 is a target refusal. An unrelated stack trace after a limit cannot be hidden as a known limit. Require the whole expected outcome and fail any extra error.
An intended difference is in one of two lists: the list above, or section 11 of `spec/current/HLD.md` in tsonic. A row `{ name, reason, expected }` belongs to one case:
- `name` is the case;
- `reason` is `{ document, entry }`: the document and the entry of its list. The entry is the number in the list above and the first words in `HLD.md`, whose list has no numbers;
- `expected` makes the complete outcome that the new compiler must have from the recorded one.

So a second, unintended difference in the same case is reported, and so is a row whose case does what was recorded. A row for a case that does not exist is an error.

#### The list of the frontend

One row for each entry of the list in `HLD.md`, in its order. The first column has the first words of the entry. A name in the last column is a case of this corpus. A name after the word case belongs to the [cases of the frontend](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/12-cases.md), whose `intended.mjs` has a row for it.

| Entry | Reason | Shown by |
| --- | --- | --- |
| Record types and object literals, `has`, `switch` over a union | They are new forms of the language. | the case groups `records` and `unions/switch`; the rule for the forms in `test/cases/comparison/forms.mjs` of the frontend |
| An import that no module of the program and no library answers is LINK07 | A library is found by its name and not by a file, so the finding says why the name has no answer. | the case group `modules/projects/modules` |
| `...` is one token | The reader takes the longest token, as for every other sign. | the case group `functions/arguments/parameters` |
| After an error in the head of a declaration | A finding that only follows from a broken name does not help. | the case group `modules/names/binding` |
| Generated JS changes | closed operations and uniform Change addresses | replay compares behavior. Separate tests check text, cost and generator stability |
| A function with a type error | A body with a type error has no complete operations. An ownership error in it can be a consequence of the first error. | `language/type-error-together-with-an-ownership-error` |
| Work limits count language events | The number of internal rows changes with every change of the compiler. The events belong to the program. | the group `limits`: the dimension is compared, the numbers are not |
| References from another program | The functions take texts and numbers, and a result is plain rows. A caller has no reference that could belong to another program. | not visible with the command |
| An input of a call can read what the call changes | The call changes the place after all its inputs were read. | the groups `loans/access/read-before-change`, `loans/access/compound` and `loans/origins/waiting-loans` of the frontend |
| `replace(place, value)` is new | It is a new operation of the language. | the groups `ownership/places/replace` and `ownership/places/replaced-values` of the frontend |
| Of several inputs that a result can come from, a number, a truth value or a text that is only read does not count | Nobody means the index of a function that gives an element. | the group `loans/choices/chosen-inputs` of the frontend |
| A written `null` can be lent for reading | It has no parts and no owner, so nothing can change or end it. | the group `loans/choices/null-loans` of the frontend |
| A class can implement a generic requirement | The requirement is compared after the substitution. `T \| null` is then the ordinary type `int32 \| null`. | `language/generic-requirement-that-becomes-nullable` |
| Moving a releasable arm out of a union | The new owner gets the value. 0.2.0 lost it on the way. | `language/releasable-arm-moved-out-of-a-union` |
| A copy of a project object | A project is an ordinary object with readonly fields. A check that an object is genuine costs an accessor for each field and cannot be written for another target. | not visible with the command; `test/project/input` of the frontend |
| An input row or a key | The functions take texts, so there is no such object. | not visible with the command |
| At the normal end of a block | The error happens where the scope ends. The range of the whole block does not say that. | case `classes/fields:constructor-completion-read-authority-visibility-2` |
| A hole on a failure edge | Each error needs its own repair, so one does not hide another. | cases `ownership/finish/scope-ends:two-owners-on-one-edge` and `a-hole-and-an-owner-on-one-edge` |
| Cleanup is a use of each loan | The hook runs after the value behind its loan was released, and reads it. | case `ownership/finish/scope-ends:hook-reads-an-owner-that-ends-first` |
| A temporary whose hook can read a loan | The hook runs at the end of the expression, after the last operand was read. It can change what that operand has read. | case `ownership/finish/scope-ends:later-operand-meets-the-loan-of-a-temporary` |
| An owner declared in the header of a `for` | The scope of the header ends after the loop on every path, also after a `break`. | case `ownership/fields/loops:outer-for-initializer-field-owners-5` |
| If the value of an assignment moves the owner | The destination no longer exists when the value is written. The access error alone does not say that. | case `ownership/finish/scope-ends:value-moves-the-owner-of-the-destination` |
| If one call has two independent access conflicts | Each conflict needs its own repair. | case `arrays/build:choice-indexing-protects-possible-bases-4` |
| When a loan escapes through a store | Both arms of a choice can lend the same storage. The place of one loan would hide the other path. | case `ownership/finish/scope-ends:either-arm-of-a-choice-escapes` |
| Source nesting is at most 128 levels | The compiler calls itself for nested source. A fixed number gives the same result on every host and target, and the stack of a host does not. | cases `limits/budgets:blocks-129` and `parentheses-of-a-value-129` |
| An arithmetic operation, conversion or shift that cannot fail | A path that does not exist needs no owner to be finished on it. The target leaves out the check for the same reason. | cases `failure/releases/cleanup:hook-handles-every-error-body-4` and `failure/handlers/paths:handler-counts-for-end-function-4` |
| Checks that depend on the paths to a place | Code that no path reaches never runs, so a second store or a wrong path in it changes nothing. | cases `failure/handlers/facts:code-no-path-reaches-says-1` and `failure/handlers/constructors:readonly-field-stored-once-on-7` |
| A type error behind an operand that never returns | The end of the function is not reached, so no result is missing there. | case `failure/handlers/paths:nothing-follows-operand-never-returns-9` |
| What a finalizer changes holds after the `try` | The finalizer runs last. The fact from before it can be wrong. | cases `failure/handlers/facts:finalizer-changes-holds-afterwards-5` and `-7` |
| `return` with its value on the next line | Both changed the meaning of a program without a word: the value was never returned, and the backslash was lost. | `examples/driver/points-to-unknown-escapes-and-the-first` and `-2` |
| A method such as `on(this: mut<Events>, f: owned<() => void>): void { this.all.add(move(f)); }` | The caller knows which loans a function holds, so the check is there. | the group `loans/origins/kept-inputs` of the frontend |
| A method that keeps an input cannot supply | A caller of the interface sees only what the interface says. | the group `loans/origins/kept-inputs` of the frontend |
| A function that stores a view in a `@reference` object | A loan is a value. Whoever gets it by read can store a copy of it just like an owner. | case `closures/callbacks/persistent:function-can-keep-view-only-1` |
| While a sequence or a task is being closed | Nobody asks the body for a value or gives it one while it is closed. | case `concurrency/waiting/loans:no-suspension-while-sequence-closed-2` |
| A value that a generator yields | The consumer can keep the value longer than the generator exists. | case `concurrency/waiting/suspend:task-sequence-as-value-6` |
| Closing a task or a sequence can fail | Closing runs finalizers and hooks of the body. | case `concurrency/waiting/sequences:closing-task-sequence-can-fail-1` |
| If a release fails after a `return` has its result | The result belongs to nobody then, and a value with a `@drop` method has to be released exactly once. | cases `failure/handlers/released-handlers`, `failure/releases/after-a-finalizer` and `failure/results/several-lost-results` |
| What a definition does only for some types is decided in the instance | The definition is right for the types for which nothing fails. The instance has the types and says which one is wrong. | cases `generics/instances/cleanup-methods`, `ownership/control/known-arms:an-open-arm-that-an-instance-lets-fail` |
| An assignment knows what the tests before it say about the old value | A place that was tested as `null` holds nothing that could be lost. | cases `ownership/control/conditions:a-field-that-was-null`, `ownership/control/conditions:an-arm-that-is-released-once`, `generics/instances/identity:after-an-early-return` and those behind it |
| A part of a condition that never returns is a way out of its own | Each way on which the owner is lost has its place. | case `ownership/control/conditions:with-an-owner-that-is-lost` |
| A local of a function type that only gets one arrow | What the arrow does is known, so nothing has to be assumed about its thread. | case `concurrency/threads/bounds:variable-that-gets-one-function` |
| `ast<T>()`, `ast(r)`, an input of the type `ast<F>` | They are new forms of the language. | the case groups `ast` and `code` of the frontend |
| A bound can be a union of numeric types | A function for several numeric types is written once, and each instance has the operations of its type. | cases `generics/numbers/bounds`, `generics/numbers/members`, `generics/numbers/operators`, `generics/numbers/values`, `generics/numbers/tests`, `generics/numbers/failures` |
| A generic method can have a result such as `F<B>` | The result is compared after the type constructor of the interface has its value. | cases `interfaces/interfaces:a-class` to `interfaces/interfaces:from-an-owned-value` |
| A function cannot return a closure whose release uses a loan | The type of a function does not say what its release reads, so a caller could change that value too early. | `test/verify` of the compiler; no older test returns such a closure |
| A captured value that is missing at the end of an arrow | The end of the body is the point where the captures have to be whole again. | cases `closures/captures/lifetimes:capture-whole-after-each-call-4` and `closure-without-move-cannot-take-2` |
| If the value of a local was refused | The second finding only follows from the first. | cases `closures/arrows/control:loop-rechecks-delayed-constant-demand-2` and `concurrency/waiting/suspension:task-frame-cannot-retain-borrowed` |
| FIELD04 names the member and the type of the value | A person sees what the value has instead of the name, and two types with the same short word can be told apart. | cases `classes/fields` and `functions/arguments/written-types` of the frontend |
| Returning an arrow that changes a local | Types are checked before ownership, and a function with a finding there is not checked for ownership. | cases `closures/captures/variables:move-takes-every-used-variable-8` and `ownership/finish/terminal-ownership:mandatory-owner-cannot-be-captured` |
| A generic function can put a value of an unknown type | Whether nobody could finish the value depends on the type argument. The same function is correct for a number. | cases `closures/captures/lifetimes:finish-in-closure-9` and `interfaces/interface-duties:interface-of-generic-class-1` of the frontend |
| FINISH02 for a value in shared storage | The class with the `@finish` method says what is missing. | cases `ownership/transfers/open-ownership:finish-in-shared-storage-1` to `-4` of the frontend |
| FINISH02 for a value that is overwritten | The declaration says what is lost. The write is already the place of the finding. | cases `ownership/finish/terminal-ownership:mandatory-owner-cannot-be-overwritten` and `classes/hook-declarations:finish-method-cannot-replace-receiver-2` |
| DROP03 for a hook that hands its receiver on | The place shows the value that has to change. | cases `ownership/finish/terminal-ownership:active-drop-receiver-cannot-be-more-more` and `-more-more-more` |
| If a place may not be written | The place and the value are two mistakes. A trial of an arrow needs the type of the value. | the group `syntax/recovery` of the frontend |
| A generic body is refused for an origin only | The body is correct for each `U` without a loan. Only an application knows more. | the group `closures/calls/contextual-calls` of the frontend |
| An arrow with more parameters | The arrow has to change, and not the choice of the function. | the group `closures/calls/contextual-calls` of the frontend |
| A hole in the receiver of a method call | The place is the expression with the hole and nothing else. | cases `ownership/fields/nested-fields:nested-field-holes-reject-ancestor-3` and `loans/access/argument-order:lifetime-runs-through-all-arguments-4` |
| An access in a branch that never returns | No path has both the access and the call. | cases `ownership/transfers/choices:prior-exclusive-grant-blocks-only-8` and `inactive-call-still-checks-own-2` |
| The thread rule decides a closed type | Whether a value may change its thread depends on the methods that really run. | `test/program` of the compiler |
| Each type argument that relies on a method | Each type argument needs its own repair. | the files `concurrency/threads/bounds` and `concurrency/threads/transfer` of the frontend |
| SEND01 is related to the first reason in the source | A release is a reason like an operation. | the group `concurrency/threads/bounds` of the frontend |
| A value that has to be finished and lives across | The body can be closed at each of these points. | case `concurrency/waiting/loans:what-caller-lends-task-sequence-2` |
| A task whose result has to be finished | The task still makes the value, and nobody is left who finishes it. | case `concurrency/waiting/suspend:operand-await-values-task-22` |
| A moving arrow that uses the payload | The payload stays in the shared storage. The arrow needs an owner of the storage. | the file `concurrency/guards/storage-operands` of the frontend |
| A changeable loan of only a part of a union | A write through the loan would change the value and not the tag. | case `unions/union:part-of-union-lent-for-change-2` |
| A yielded value gets the element type | A yielded value goes to the consumer as a returned value goes to the caller. | case `concurrency/waiting/sequences:open-types-yielded-values-3` |
| If the result of an async function depends | The function itself is correct. Only a caller knows how long the loan lasts. | the group `concurrency/waiting/suspension` of the frontend |
| An object with loans that is made from a temporary | An object whose loan is not used later reads nothing that is gone. | case `concurrency/waiting/sequences:stores-around-suspension-2` |
| A loan that a suspension has ended | The use is the place that has to change. | case `concurrency/waiting/suspension:view-remains-borrowed-through-owned` |
| An input that waits for the next one | The loan stays only if it surely refers to one temporary of the frame. | case `concurrency/waiting/suspension:temporary-waits-2` |
| An owner of an open type that lives across | The value may not live there at all, so its thread is a second question. | case `concurrency/waiting/suspend:owners-live-across-suspension-7` |
| A task and a sequence stay on the thread that started them | No other thread can go on with a body that waits, so nothing in it changes its thread. | the group `concurrency/threads/one-thread` of the frontend |
| `await` of something that is not a task | The type of the operand is checked before ownership. | case `concurrency/guards/storage-operands:operands-members-library-types-3` |
| A constructor that calls a method before | The method can read each field. | `test/verify` of the compiler |
| For `const x = true \|\| input` | The input is what makes the value unknown. | the group `constants/requests/comptime` of the frontend |
| If neither operand fits a declared operator | Both operands are wrong, and each can be corrected. | the group `classes/declared-operators` of the frontend |
| After a refused declaration | What follows from a refused declaration is not a second mistake. | the group `syntax/recovery` of the frontend |
| A refused expression gives one finding | The second finding only follows from the first. | the group `generics/arguments/wildcards` of the frontend |
| After `x += f(x)` | The type of a compound assignment is known without its value. | the group `numbers` of the frontend |
| In the choice between candidates | The answer that is missing can decide whether the body returns. | the group `closures/calls/contextual-calls` of the frontend |
| Copying a number in an evaluation charges no bytes | The limit for bytes counts what is allocated. | `limits/evaluation-bytes` |
| Calling a name that is no function | The name has to change. The type arguments follow from it. | case `syntax/names:call-of-name-3` of the frontend |
| The message of an error | A text says what is wrong. The name of the fault is in the field `category` of the output. | the group `faults`; the translation of a case knows both |
| A value of an open type that can be copied | It has no release, so nothing has to be finished. | not in the corpus |
| A value that has to be finished and is overwritten with `null` | A value is lost once. A second finding at the end of the block names a place where nothing is left. | case `ownership/control/known-arms:local-that-has-a-value-on-one-path` of the frontend |
| Generic definitions are proved before | The program is only formed from generic definitions that are in order. | case `ownership/finish/edges:generic-first-1` of the frontend |
| A shift width or an index that only the evaluation gives | What is wrong in a function does not depend on what the compiler ran before it checked the function. | the groups `constants/applications/results`, `constants/applications/places`, `constants/failure/later-failures` and `constants/values/captured-values` of the frontend |
| If the shift width of a function | The width is the mistake. The constant only follows from it. | case `constants/requests/order:width-from-constant-2` of the frontend |
| If an evaluation fails with an error that a cleanup method lets out | A cleanup method has one answer, whether a constant runs it or not. | the groups `constants/failure/cleanup/constants` and `constants/failure/later-failures` of the frontend |
| A finding that depends on the type arguments is related to the application that names them | The application gives the values that the finding depends on. | the case `constants/applications/deferred:a-shift-one-call-further` of the frontend |
| The operands of `&` | The expected type reaches every operand of the other arithmetic operators too. | the group `numbers/integers/bit-operands` of the frontend |
| A loan that is made from the payload | What is not there cannot be lent, so nothing can change under the loan. | the group `loans/choices/absent-arms` of the frontend |

The last entry of the list says that any other difference is a defect.

### The command

    node test/replay/run.mjs compare DRIVER [CASE ...]
    node test/replay/run.mjs record DRIVER [CASE ...]

`compare` prints the differences of each case and a count, and ends with status 1 if there is one. Without the name of a case or a group it takes all. For `DRIVER` it accepts the path of a file. `record` writes the outcomes into the corpus. It is used with 0.2.0 only, and again only if a case is added.

Rows apply to the new compiler. To compare 0.2.0 with its own record, `--exact` as the first option ignores them.

Cases are independent, and up to four run at the same time. The folders are created below `.temp` and stay there, so a difference can be examined.

### Tests

`test/replay/replay.test.mjs` uses a small command in place of a compiler. The source says what it does, so each form of an outcome has a test: accepted, refused with each form of a place, limited, a stack trace, and an end by a signal. The other tests change a copy of recorded data in every part (result, code, place, order, manifest, output of a run) and expect exactly this difference, and they check the rules for rows. One test reads the whole corpus: each case is complete, each file of `examples` occurs in one, each row has its case, and each number of `output.md` in a row exists there. Another test compares the table above with the list in `HLD.md`, which it reads beside the installed `@tsonic/host`.

The comparison of 0.2.0 with its record takes about 15 seconds with four at a time. It is done when the corpus changes, not with the tests, because the tests do not download a compiler.

### Tests of whole programs

Some of the older tests looked for the text of helper functions. This lists the rule behind each, and how it is tested now.

| Test | Looked for | Rule | Now |
| --- | --- | --- | --- |
| cost, all controls | no `Proxy`, `Reflect`, `checkSource`, `TypeRef`, `originParameter` | generated code does not look at types while it runs | the same, in every file of the output |
| cost, loops | `$index(`, `$OverflowInt32(` | the programs that are measured contain the checks, so the measurement includes them | `bounds(` and `overflow(` in the module |
| cost, shared | `BigUint64Array`, `Atomics.compareExchange` only for a worker | owners on one thread do not pay for shared memory | the runtime files: `shared.mjs` for the main thread, `shared-worker.mjs` for a worker |
| cost, worker | `Atomics.wait`, `Atomics.notify` | the measurement uses the real lock and the real atomic | the runtime files `atomic.mjs` and `mutex-worker.mjs` |
| cost, literal names | `"code": 42`, and not `["code"]:` | a computed name in an object literal is slow, so only `__proto__` has one | no `["code"]`, and one `["__proto__"]` at least |
| cost, private constants | one `$constant1 = ` | a comparison with a constant does not build the object again | the object is written once in the module, and `compare` calls no copy function |
| shared, strong copies | `owners: 1n`, one `SharedArrayBuffer`, no `BigUint64Array` | as for cost, shared | the runtime file `shared.mjs` only |
| foreign, signed minimum | no arrow and no function expression in the module | `unsafe` costs nothing while the program runs | the same |
| f03, two calls | one entry for both calls of `readSamples` | one function for equal type arguments | one function `readSamples`, called twice (the runs of F03 count this) |
| specialization, C05 | the entries of the checked program | one function for each width, and none for a value that is only an argument | the functions named `readSamples` and `ordinary`, and how often each was called |
| borrows, readers | one entry `run`, called through its input | a function type as input makes no copy of the function for each closure | one function `run` that all closures reach |
| numeric | the constants of the checked program | an operation has the same result in a constant of a module as in a call | the library returns the constants, and the script compares them with the expected bits |
| f03, provider | the program is accepted by the frontend | a missing provider is an error of the emission, not of the source | the code JS_PROVIDER, which only the emission reports |

These tests read what the command writes. The library that gave tests access to the checked program is not needed any more.

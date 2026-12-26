# 12. Cases of the language

[Design index](README.md) · [Interface of the compiler](11-interface.md) · [High-level design](../HLD.md)

A case is a program and what the language says about it: accepted, refused with these diagnostics, stopped by this limit, or not a valid project. A case is data. It does not use any object of a compiler, so the same case runs with the released compiler 0.2.0 and with the compiler of this repository.

The platform test of the pair index checks ordered keys and unchanged values across growth, collisions, duplicate insertion, removal of a suffix and reuse of the vacated positions.

Run shared cases through the same adapter on each implemented target. Keep one expected result for portable cases. Require native release and device checks where supported. Test close races and tool failures in the target suites. A device-free run provides no hardware evidence. Record C# and Rust results only when their drivers run.

## 1. Files

| File | Owns | Excludes |
| --- | --- | --- |
| `test/owners/collections.d.mts` | The declarations of PairIndex, TextIndex and Uint32Vector that `test/owners/client.d.mts` exports to tests by name | Exposing the local type aliases or implementing their operations |
| `test/owners/probes.mjs` | Read the declarations of the client and follow its re-exports of values once per declaration file to generate calls into the compiler | Type-only exports and direct platform operations of `providers.mjs`, which the JavaScript view supplies |
| `test/cases/corpus/<group>/<path>.json` | the cases about one subject | results that a compiler produced and nobody checked |
| `test/cases/read.mjs` | reading a file of cases, defaults, checking that a case is well formed | running |
| `test/cases/attributes.mjs` | a described library marker imported under an alias, accepted by the shared compiler | each target's support and refusal at the marker |
| `test/cases/boundary.mjs` | declarations and ownership facts of the native operations of shared cases | target links and implementations |
| `test/cases/text.mjs` | text of a source from lines, a file and repeated parts | |
| `test/cases/comparison/compare.mjs` | differences between an expectation and an outcome, as texts | |
| `test/cases/values.mjs` | arguments and results of calls, as a case writes them and as a JavaScript module has them | |
| `test/cases/comparison/limits.mjs` | the first sufficient allowance and the refusal one below it | |
| `test/cases/comparison/judge.mjs` | one case with one compiler: agrees, differs | |
| `test/applications/run.mjs` | complete applications from `test/applications/<name>`, arguments, expected streams and exits | native files and build flags |
| `test/cases/command/cases.mjs` | the steps of a command case and their observations | the executable of a target |
| `test/cases/command/tree.mjs` | names, contents and links of a folder | |
| `test/cases/command/faults.mjs` | failures and interruption at a selected filesystem call, confined to the test folder | |
| `test/cases/command/contract.mjs` | the invented target, recovery, limits and competing builds | package installation |
| `test/cases/command/packages.mjs` | the steps for a new application and library with the actual command | files of the platform and the invocation of a built application |
| `test/cases/generated/random.mjs` | the repeatable sequence of choices for release trees and output trees | the shape of a tree |
| `test/cases/generated/releases.mjs` | the nested owners, their expected order of release and the last error | |
| `test/cases/generated/chains.mjs` | long chains of owners and generated trees with their expected results | |
| `test/cases/generated/constants.mjs` | choices of constants read after another call and across a wait, with their expected values | |
| `test/cases/generated/run.mjs` | check generated sources, schedule batches and compare their outcomes | emission and platform settings |
| `test/cases/generated/bodies.mjs`, `test/cases/generated/pairs.mjs` | model comparisons for bodies, twins and results, with reduction of failing bodies | |
| `test/cases/generated/conditions.mjs`, `test/cases/generated/given-away.mjs`, `test/cases/generated/known-arms.mjs` | choices of paths and per-object accounting | |
| `test/cases/generated/number-bounds.mjs`, `test/cases/generated/numeric.mjs` | numerical operations against written types and exact values | |
| `test/cases/generated/unions.mjs`, `test/cases/generated/inputs.mjs`, `test/cases/generated/written.mjs` | union conversions, snapshots of inputs and generic instances compared to written types | |
| `test/cases/generated/combinations.mjs` | the six holders in each control path, the calls and the independent calculation of their traces | creating a platform thread |
| `test/cases/generated/forms/bodies.mjs` | statements for four forms of a function | |
| `test/cases/generated/forms/programs.mjs` | four compilations for each seed and the comparison between them | |
| `test/cases/generated/forms/values.mjs` | types, values and the release trace for the four forms | |
| `test/cases/evidence/definitions.mjs` | the unions and labels of the compiler and the generated tests of their alternatives | observations |
| `test/cases/evidence/invoked.tsonic.ts` | search from one entry along calls and releases, using the public rows of the program | edges from another export |
| `test/cases/evidence/reached.tsonic.ts` | the operations, exits, conversions, statements and value types of the invoked bodies | which alternatives are required |
| `test/cases/evidence/check.mjs` | the exact set of called cases, comparison with the definitions and controls against false marks | executing the calls |
| `test/cases/runner.mjs` | [all cases with a target](#all-cases-with-a-target) | what the target writes and how it runs |
| `test/cases/emitted.mjs` | the folder for the output of a case, and running calls with the functions of an output | who made the output |
| `test/cases/released.mjs` | the functions of 0.2.0: project, outcome, output of a module | |
| `test/cases/uses.tsonic.ts` | [declarations used by a library client](#declarations-used-by-a-library-client) in its checked program | deciding which declarations the library promises |
| `test/cases/current.mjs` | the functions of `index.ts` of this repository: project, outcome. A backend is an input. | a backend |
| `test/cases/comparison/intended.mjs` | names of the cases for which 0.2.0 gives another outcome on purpose, with the reason. Where 0.2.0 stops with an internal error, the entry has the text of this error too. `reasonOf` says for both commands whether an outcome of 0.2.0 is the listed one. | differences that nobody decided |
| `test/cases/comparison/forms.mjs` | the forms that 0.2.0 does not have, each with the sentence that brings it, and whether a finding of 0.2.0 stands at one | whether the outcome of today is right |
| `test/cases/run.mjs` | the command | |
| `test/cost/basics.ts` | integer chains, recursion, checked division, a floating series and text formatting | target timing |
| `test/cost/lists.ts` | sieve, matrix multiplication, heapsort, points, words, map counts and spreading a list | target storage |
| `test/cost/growth.ts` | appending the same text to a local and to a field | target representation |
| `test/cost/operations.ts` | dispatch, captures, text operations, records, maps, choices, errors, shared owners and a labelled break that releases an owner | target adapters |
| `test/cost/waits.ts` | iterating a sequence and waiting through five calls | target scheduling |
| `test/comparisons` | the comparison of whole projects ([section 6](#6-whole-projects)) | |
| `test/cases/shortest.mjs` | the shortest text of a number, worked out with whole numbers only, and numbers in the middle between two texts. The tests of a backend use it too. | |
| `test/cases/evaluation.mjs` | making a constant for each call and comparing the results or required refusals of the interpreter | running a backend |
| `test/cases/evaluated.test.mjs` | controls for these comparisons, the interpreter with texts in UTF-8 and the digits of numbers from [part 18](18-text-and-maps.md) | a backend |
| `test/cases/order.test.mjs` | the test: the declarations, imports, modules and roots of a case can stand in another order, and the outcome is the same. Each run of attributes moves with its declaration. Keep a final run without a subject at the end. `STEP=1` takes all cases. | the places of findings |
| `test/cases/added.mjs` | the same project with a text of `code` added to it ([below](#a-case-with-a-text-added)) | what a text can have |
| `test/cases/added.test.mjs` | the test: with the added text a case has the same outcome. `STEP=1` takes all cases. | the results of calls, which a backend compares |
| `test/cases/bytes.mjs` | the compiler of this repository with texts in UTF-8: a copy of the frontend or of a target with the frontend whose functions of `platform/strings` count bytes | |
| `test/cases/units.test.mjs` | the test: this compiler gives the same rows and the same program for every case with a character beyond ASCII, and with `EVERY_CASE` set for all cases. Both give modules, findings and wanted names in the same order. A number in UTF-16 is charged where the text is walked through, a pass walks through each text once, and a question for wanted modules only through the files that still want one ([part 1](01-source-to-signatures.md#2-base-and-source)) | |
| `test/cases/cases.test.mjs` | the test: every file is well formed, `intended.mjs` names existing cases, every case agrees with the current compiler and every call has its required outcome in the interpreter. No list names the cases, so a new one cannot be left out. | |

The comparison with the released compiler uses `check(project)` and `call(project, calls)` of `released.mjs` and `current.mjs`. Only these files need to know the two compiler interfaces. `current` checks a case without a backend. `compiler(api, emit)` of `current.mjs` also takes the function that emits a program. Checking once gives both the outcome for comparison and the program for emission. The program belongs to this project and this check. A check at a lower limit or with an added text cannot replace it.

### Cost on each target

Each backend builds the same five Tsonic sources in `test/cost` as libraries. The sources contain no timing code.
A backend pairs each measured function with one written by hand in the target language. The inputs, checks and
observable results must agree. Each backend owns its measurements, limits and reasons in part 8 of its design.
Compare elapsed time with a goal of at most 1.1 times the handwritten time. A limit above 1.1 needs a reason
beside it and may never exceed 1.5. A higher ratio is a defect. Keep the checks and readable code on both sides.
The GPU library measures kernels separately.

The TypeScript project for the tests excludes these Tsonic inputs, as it does the programs with the
`.tsonic.ts` suffix. The file inventory check covers all five inputs.

### All cases with a target

`runner.mjs` has what the test of every target does with the cases:

| Function | What it does |
| --- | --- |
| `calledCases()` | the cases with calls. Two with one name are an error. |
| `runCalls(compiler, cases, { runAll, pending })` | For each case: the findings, then the output for its calls. Then it runs all calls and compares the results. It returns `{ ran, wrong }`: how many cases ran, and one text for each difference. `pending` has the names of the cases that wait for something that the target does not have yet, and is empty without it. |
| `everyOutput(api, cases, { emit, single, check })` | For the additional parse check, try exporting the functions in accepted inline sources as library entries. The ordinary checks and calls still apply to all projects. `emit(program, positions)` writes the output for these entries. If `single(output)` says that one of them cannot be called from outside, try the entries separately and skip an entry that cannot be called from outside. `check(output)` returns a text if something is wrong. The result is `{ emitted, wrong }`. The count is of projects tried after checking the modified sources, including a project without a callable entry. |

A case waits if its text of `failed` begins with a code `<TARGET>_UNSUPPORTED` ([part 24](24-native-targets.md#13-a-refusal-of-a-target)). The names have to be exactly those of `pending`: one that waits and is not there, one that is there and does not wait, and a name that is there twice are differences. So the list only gets shorter, and a finished target has none.

`runAll(rows)` gets `{ name, calls, output }` for all cases at once and returns the results of the calls of each. Without it the calls run one case after the other with the functions of `emitted.mjs`, which is right for a target whose output Node can load. A target whose toolchain is slow puts all outputs in one program instead. The literals of that program and the way back to values belong to the target, because it calls exported functions as its own platform does.

### The adapter of a target

The caller supplies the public compiler functions as `api`. The target supplies the operations below. They may finish asynchronously. The runner owns the inputs, expectations, comparison, sampling and names of cases. Only the target chooses files of the output, links, representations of values and how many outputs fit in one build.

| Operation and inputs | Result | Excludes |
| --- | --- | --- |
| `emit(program, root, names)`, a checked program, index of the first root and names of called exports | an output for `runAll` or `{ failed }` with code and message. An output that `emitted.mjs` can load has `folder`, `exports` with `name` and `module`, and optionally `outcome(value)` to receive a task | checking the source again, choosing an expectation |
| `runAll(rows)`, rows of `name`, `calls` and `output` | one array per row, in order. Each call gives `{}`, `{ gives }` or `{ throws }` as in [section 2](#calls). A build failure or missing answer fails the test | retries with other expectations, counting a compiler failure as a thrown value |
| `emit(program, positions)`, `single(output)`, `check(output)` for `everyOutput` | output for these entry indices, whether entries need to be tried separately, and a problem text or null | changing entries to fit an output, executing the calls |
| `runProgram(files, inputs)`, paths and source texts of an application and its arguments | `{ code, output, errors }` with the exit code and the two streams. A failed build has no application result | deciding whether the exit is expected |
| `command(folder, words, options)`, a fresh package or an earlier step's folder, arguments and the environment and fault selected by the case | `{ code, output, errors }` of the invocation. The adapter supplies the command for the contract and for a real package, and the platform files and build line for the latter | parsing cases, deciding what changed or which failures count |

**A wait that actually suspends.** A single-source case with `"turn": true` gets one additional module, `turn.ts`, in the same package. Its source imports `later` from `"./turn"`, with a local name if needed. The module declares `export declare function later(): Task<void>;`. The named operation `later` takes no inputs, needs nothing, cannot fail or call back before returning and uses the current loop. Each adapter links it to a task that is still pending on return and completes in a later turn. It makes no promise about the order in which two such tasks finish. A program that needs an order has one task wait for the other. The same declaration and link serve generated programs. A case that only awaits an already completed task cannot require a suspension ([part 9](09-concurrency.md)).

One expected outcome applies to each shared case on every backend. Keep tests that depend on immediate closing of suspended tasks, unstarted inputs or target-specific release errors in the target suites. See [the test design](https://github.com/tsoniclang/tsonic-js/blob/main/docs/design/lld/08-tests.md#3-shared-cases) for the division. Use `turn` wherever a test requires a real wait. A stand-alone call of a task belongs to the background on every target. Exercise it from a process entry so that the test can observe completion and uncaught errors.

**A native call.** A single-source case with `"boundary": true` also gets `boundary.ts` in its package. Import from `"./boundary"`. The one module in `test/cases/boundary.mjs` owns the declarations, including overloaded names, and their facts. A target links the used operations by id to its native test module. It uses the usual calls, conversions, handling of errors and releases. No link may depend on a case name or its expected answer.

A rule about the description itself has to give its own modules, declarations, statements or omissions. It can use the same operations by the same ids, beginning with `boundary#`. An id identifies one operation regardless of the local spelling. A constructor has the id of its class followed by `.constructor`. The names of members are those of the declared class. The adapter supplies the following ordinary operations. The client observes their results or their effects.

| Operation | Contract |
| --- | --- |
| `size`, `mode`, `stop` | Count the characters of an ASCII input. A read mode gives 1 and a write mode 2. The last operation throws the error “stop”. |
| `join` | Join the texts of the rest input in order with a slash between adjacent texts. An empty input gives the empty text. |
| `same`, `first` | Return the input, or the first of two inputs. Preserve the caller's loans. |
| `invoke`, `twice`, `each`, `map` | Call an owned function once, a mutable one twice in succession, each of a list once, or map a slice in order. |
| `consumer`, `nested`, `forward`, `laterCall` | Return a function that calls its last argument. The nested form calls the outer argument before it returns the inner function. The delayed form calls the original argument only when its result is called. |
| `Stats`, `point`, `Port` | A handle measures its ASCII path and the zone supplied to its method. A point has its supplied coordinate. A port gives its address plus the offset. Its default address is zero. |
| `Left`, `Right`, `add`, `Cell` | The two operands hold 2 and 3. Addition uses their contents. A cell stores an input and gives it back. |
| `Deque`, `It`, `Conn` | A queue starts empty, appends to its end, removes the last element and reports its size. An empty iterator gives absence. A connection records each use and ends once. |
| `readUnknown`, `writeUnknown` | Read and replace one value under the supplied key. The value keeps its kind. |

Owned callbacks are released exactly once, also on failure. A target must pass opaque values through untouched and leave lookup of their fields and methods to the program. Test links are separate from the links of installed libraries.

| Operation | Effect observed by the caller |
| --- | --- |
| `reset` on a mutable loan of the transaction | Increment its integer field without replacing the receiver. Its finish method records the changed field. |
| `abs` on an integer or a boolean | Absolute value or the unchanged truth value. Only the integer overload requires exclusion of its minimum. |
| `apply` | Call the borrowed function once before returning its integer. Its owner still releases it. |
| `keep` and `callKept` | Take ownership without a call. A later call takes the saved function, invokes it and releases it, including on failure. No saved value may leak into another test. |
| `failClose`, `record` and `drain` | Count a close before raising an error. Recording appends an integer to a log local to one program. Reading the sum empties the log. |
| `notes` | Take the same log in order as a list of integers. A second read returns an empty list. The returned list belongs to the caller. |
| `B` | Construct with a nonminimum integer. Its method returns the stored value. |

Use these operations whenever a test needs the same contract. Check both the value and the observable order, including the lifetime of a capture after the function that supplied it has returned. The interpreter cannot evaluate an external call. Every such example still runs on each target.

### Programs, generated sets and commands

Small exported functions, their calls, and refusals belong to the corpus. The shared applications in `test/applications/run.mjs` run without arguments. Each must exit with code 0, write its expected output exactly and leave the error stream empty. The command tests of a target check failures of a complete program. The inputs in `test/applications/<name>` are the source files (the suffix `.tsonic.ts` becomes `.ts` in a package) and `expected.txt`. The printing declaration in `test/applications/console.tsonic.ts` is shared by these programs. The target receives only the sources and arguments. It supplies a native operation for the declared `print(text: string)` that writes the text followed by one newline. Extra observations of a heap or an instrumented build are checked separately by that target. A trace records the order and number of releases. The target can check other properties of the same source, such as mappings and the representation of a value. The common comparison has one answer for every target. It cannot depend on a platform stack, a file name of the output or an order the language leaves open.

The runner of `test/cases/generated` uses the same checking, emission and execution for each named batch. Shared generators produce runnable programs that every target accepts, and the target suites test dropping a running task. The models and generators of [section 5](#programs-that-are-made) stay in `test/escapes`. Record each seed and size, the numbers of programs, calls and refusals and the name and inputs of a difference. Keep explicit refusals, minimum numbers of accepted cases, reductions of failing examples and comparisons with the independent model as well as between twins. An absent result or an extra result fails. A large finite domain can be visited by a loop in the program. The expected values still come from the independent calculation.

A generated program can have one expected answer for each input, a predicate on its results, or other members of a group against which its results are compared. Use a predicate for a count that encodes all objects made and ended in a particular run. It must account for every object, including one ended twice. In the sets that intentionally include invalid programs the frontend judges the refusals independently. Count the refusals separately. A limit, a missing program without a diagnostic or an emitter failure is never such a refusal. A refused first member of a pair removes that pair from execution. If it is accepted, both members must give the result of the model for every input. Include a serial number where a generator reuses names.

In the corpus, use `record` and `notes` to observe the order of side effects at a boundary, including releases and failed operations. Check the log after the operation and before the next observation. Use Tsonic callers to create inputs containing loans, to consume sequences, to leave a task before it completes, and to read from the actual caller’s storage. Make a wait with `turn` where the observation requires a suspended task. An adapter can also check the delivery, cancellation and worker protocols of its own platform. The language comparison uses none of those protocols.

The choices of constants cover both arms of a conditional, a missing value, a switch, an optional projection and a block result. Use the result after another call, in a loop, across a wait and through a function returning a loan, wherever the source form can carry that loan. Include numbers, text, records, lists, slices, unions, absence and functions. Derive the expected answers from the choices of the generator.

Each set sends its prepared programs to `runBatch` in the same runner as the corpus. The runner matches pending names against actual refusals of the target and delivers each call's answer once. Checking and selection of generated sources precede this step. The comparison uses the model or the other members of the group. A missing member cannot make its siblings appear equal.

The four forms of a generic function are the generic and written versions, each with and without guards. Each accepted form must give the same trace with no live owners at the end. The forms of seed seven instead require `CLOSE01` for suspension during close. Each seed is a separate group.

Releases are compared with an order calculated from the construction of the value. Each step appends its number to a running hash, including the steps after a failure. The last failure is the one the caller sees. For nested values include clearing, removing, replacing and dropping. In all three sets the test boundary `started` takes the first item of a synchronous sequence and returns the suspended sequence. Releasing it runs its `finally`. This can fail even in a hook with no written operation that can fail. For long chains take both field orders for each of nine ways to own another node. Each chain runs once without errors and once with two. Each tree seed makes six trees with a mixture of fields. The full samples require multiple failures in more than fifty nested programs and more than forty trees.

The files by subject are:

- `test/cases/generated/run.mjs` schedules the sets and uses `runner.mjs`. `bodies.mjs`, `pairs.mjs`, `given-away.mjs`, `known-arms.mjs`, `conditions.mjs`, and `number-bounds.mjs` select the examples of section 5.
- In the same folder `releases.mjs` generates nested releases, `chains.mjs` chains and trees, and `written.mjs` generic functions paired with their written instances. `forms/bodies.mjs`, `forms/programs.mjs` and `forms/values.mjs` make the bodies, four forms, and types of another comparison of generic functions. `unions.mjs`, `inputs.mjs` and `numeric.mjs` cover uses of unions, inputs against constant evaluation and exact arithmetic.
- `test/applications/run.mjs` supplies each application's source files both to the target and to the structure test. The application sees `console.tsonic.ts` as `console.ts` and its own `NAME.tsonic.ts` files as `NAME.ts`. `test/cases/command/cases.mjs` reads and executes the steps of a command case, `tree.mjs` compares folders, and `faults.mjs` supplies faults for the file operations. [Part 21](21-command.md#10-tests) specifies what they prove.

Each target fixes a reproducible ordinary sample and provides the larger run for a release. Measure a set on a target before choosing its size. Count programs, calls and refusals per group before and after a move. Account for every difference and check that a deliberate mistake at the owning compiler operation fails the corresponding test.

### Evidence for a rule, a form and a target

The following checks are independent. An accepted source by itself proves that the compiler accepts it. Emitting an entry does not prove its result.

1. **Rules.** For each rule with an accepted case, `cases.test.mjs` requires a nonempty list of calls on an accepted case of that rule, a complete application that names the rule, or the reason described below. A complete application refers to a rule by the path and name of one of its accepted cases. The reader resolves that name to exactly one rule. A missing case or application is an error. A call or application must exercise the stated rule and have an independent expectation. Rules with refusals alone continue to require the specified findings.

   The map `applicationRules` in `test/applications/run.mjs` associates an application with the names of the accepted cases it exercises. Only an application in the set that all targets run can occur in the map. The comparison is by path and case name, independent of position or wording of a rule.
2. **Forms.** The same shared test for every backend compares the forms in the checked programs reached from the called entries with the compiler's closed sets of operations, statements, exits, conversions and types. Follow the bodies and the types used by those entries, including indirect calls and concrete instances. An unused declaration, an uncalled entry or an emitted file alone cannot give a mark. Derive the sets from the compiler's definitions. Adding an alternative must make the test fail until there is a program that exercises it. Do not keep a second list of alternatives in the test. A reached type must be closed. Check this before passing over type arguments such as a static value or a type constructor. An open `StaticCalculation` must fail that check. Its closed array supplies the evidence for the value type.
3. An unexecuted place is no defect by itself, and tests follow the [rule for required observations](../TESTING.md).

**Internal errors.** A throw names the required state in its message. A state that a source, project, platform or limit can cause has its own outcome and a case. Treat a capacity that an input can exhaust as a limit. Never add a throw to avoid a case.

**Observations.** A refusal includes the code and the exact location. A call observes the effect, such as the remaining elements and removed value, independent copies after a list grows, the selected field and its neighbours, or a loop step that fails when a suspended generator is closed.

In `unions/never.json`, check an abrupt operand of a text join, an index and a built-in call. A removal from a list of `never` reaches its handler and leaves the destination unchanged. A removal from a list of integers returns its element. The form without an index can report that the list is empty. Also check a missing map value, an empty iteration, a shared handle, a list of tasks and an abrupt index of a split. Reaching an empty list does not reach the payload or wait for a task.

In a failed constructor, observe the [order of arrival](03-ownership.md#3-releases) when a write replaces a field on one path and initializes it on the other. Check a constructor where each path initializes a different pair of three fields before failure. In a constant, count the releases of initialized fields, a conditional local and the entries of a map after removal. When replacing a view behind an input, compare a loan through the input with one through a local name.

In a constant, check two calls of a lent declared function, spreading part of a list, the two halves of a split and removing and inserting the same map key again. Observe the old and new values and the count.

For positions compare two offsets of the same text. The result for a comparison with another text must distinguish failure from either truth value. Check parsing by observing the number or null for each text, including a signed value with leading zeros and an exponent out of range. Exercise both the type and the value lookup of a qualified name, including a module constant as a static argument, a missing export and a class behind a type-only import.

A method without a body in an external class cannot be private ([part 14](14-descriptions.md)).

For a split, check both lengths and the elements of the original storage after writing both halves. For a resize check the member of a union copied to each element. For a map check the count, keys and order after removal, clearing and reinsertion. Compare a pattern and its flags across forms. Check that a carriage return in a template contributes one line feed and cannot join a pair of surrogate escapes. Check abrupt operands of assignments, array literals, spreads, split positions, indexes and loop sources, including which effects happened before the abrupt exit.

For loops with suspension, combine waits at each pair of the source, test, body, advance and step that the form admits, then at all of them together. Include nested loops, exits on either side of a wait and waits in the body, handler and finalizer of a `try`. Exercise generators with yields and with yields and waits together, wherever closing permits them. Use a task that actually suspends. Check the order of the items, skipped rounds and the effects of cleanup.

When a loop source fails before the loop begins, check the handler and a later local, also inside an arrow with captures. No item, statement in the loop or later argument of the source runs. For an inferred result, check a return of a void expression and a return whose operand is abrupt. In either case the finalizer still runs. Compare class fields, constructor arguments and missing fields in a description, and observe both copies after resizing a list with an object. Matching an agreed pattern still requires execution on the target.

Check which constants a test or a count needs, including an inferred result in a drop hook and a computed body whose parameter reads an extent. Compare the exported arrays of two forms when zero entries occur explicitly or by construction. A private class can lack a counterpart. The header of a common form selects only the names that it needs from a description.

For results that borrow, check the valid and incomplete bodies separately. A missing field or result retains its own finding when a loan has no matching place. Cover function fields of different types and positions that share a cell below a container, and check that a call that always fails does not install a loan in an unrelated place.

Compare unresolved names with names of the wrong kind in static arguments and array extents. Include class, interface and function arguments, labels of a switch and an operand of `comptime`. Test which name receives the finding when a re-export or ambient module is incomplete. A finding in the source file can be the only one.

Compare a sign after a complete expression with the same sign after a local annotation and a field name. Check the single lexical finding of an unfinished comment in the header of a computed arrow, at the place of `code` and inside the text. Compare a missing entry with null before checking the old value in a map.

For syntax, check the exact first bad token, the absence of a second finding for the tail of the same item and the presence of an independent error in the next declaration. Exercise a declaration without a body at end of input. Include contextual names in a failed list, a lexical error after a label and a conditional whose chosen arrow has a conditional body of its own.

For forwarding through an ambient module, vary which package comes first. Distinguish a declaration in the file, an actual dependency on the ambient export and a cycle of names. An incomplete module has its syntax finding without a second finding for a missing member.

For the interpreter, test the null member of an unlisted element of a filled array. To test the storage for a type description, read its fields, union members or constructor inputs inside the request and return a value that can be a constant.

A rule whose result cannot be observed by running a program uses the optional string `noRuntime` on the rule. It is one sentence explaining why the result exists only during compilation. A platform limitation, the cost of a test or a missing adapter is not a reason. Reject empty reasons and reasons on rules with no accepted cases or with runtime evidence. The same rule can have both accepted and refused cases.

A backend cannot select which of the shared cases it executes. A temporary refusal follows the exact `pending` check above. Before release its list must be empty. Verify the two checks by removing the only observation of a rule and by adding an unexercised form.

**Counting the forms of a call.** After all answers agree, the backend gives the shared check the names of the cases it ran. Require exactly the cases with calls. Compile the same sources with the test client and select only the names actually called in the first root. For one entry take only the bodies that `Reach` makes available from that entry. The test builds the forward edges from the public rows and the node numbers of [part 24](24-native-targets.md#2-who-reaches-what). A call reaches its concrete instance, the suppliers of its function type or the implementations of the selected interface member. A release reaches its hook and the releases of its contents. Follow these edges from the entry. Merely making an arrow or an interface table gives no mark for a body. This measures static reach from real calls. It does not say which branch a particular argument took.

Read the operations of the root block in written order, the exit of each leave and the rule of each conversion. Follow slots, places, the result and their constituent types and fields. For written statements take the source body of the reached instance or closure in the syntax of the same project. Skip nested arrows until they are reached themselves. Text made during checking has no written statement in those input modules and gets no mark for one. Its reached operations count as usual.

Derive the alternatives of `Operation`, `Statement`, `Exit`, `Type`, the `Kind` values and the `ConversionRule` labels from their definitions. `OpenCompute` ends at instantiation and `Quoted` at evaluation (part 0). Neither belongs in a published body. The open and type-level shapes `Variable`, `SelfType`, `Application`, `Wildcard`, `ConstructorType` and `StaticValue` and their kinds are not runtime value types. In particular, a static argument inside a type does not become a second value of the program. Check that every such distinction still points to a real alternative, and that a new alternative fails without a witness.

### Declarations used by a library client

The scope of each reference library lists the declarations a client can use. Its running clients, including the generated ones, must use each exported function and overload, constructor, method, field and constant. Each public name leads to the declaration in its defining module. Several names of the same declaration need one use. The library records any gaps by declaration. A new gap fails the comparison, as does an entry that has acquired a use.

Starting at the application entry, `clientUses(program, client)` follows `Reach` and visits the written operations in each closed body. A client call selects the declaration of the instance or external, or the requirement at the selected position of an interface. A call through an interface or a bound that selects its requirement uses that member. The class implementation needs its own client use. A read or write selects each field on its path and a module constant at its root. An actual client release step for a class uses its drop hook. Building a place for a release does not use its fields.

A use has the package instance, module and source position of the declaration, and for an interface the position of the requirement. A generic instance has the position of its declaration. A selected call in a reachable library body is marked indirect. This counts only for a declaration with an input containing a type that the library neither exports nor provides through any public declaration. This includes nested type arguments and applies to constructors and other functions alike. Only an actual type declaration in the library can establish a hidden input. A language type such as `Slice` or `owned` cannot, although its type argument can. The library adapter resolves names and re-exports in public modules, including public result types and fields, to decide which inputs meet this rule. Only the checked program selects the called declaration. A signature without a reachable call remains uncovered.

This measures presence in the checked bodies of clients that run and whose results are compared. A call in a branch counts even when that branch did not run. Imports, unused bodies and unresolved operations contribute nothing. In `test/program/corpus.test.mjs` a client selects one overload through an alias. The test compares direct uses separately from the one reachable call inside that overload. Neither set includes the unused overload. The same clients run on each target. Each reference library makes this comparison once for the suite.

### Groups

| Folder in `test/cases/corpus` | Subject |
| --- | --- |
| `syntax` | grammar, recovery after an error, positions |
| `modules` | projects, input errors, imports and exports, aliases, names, block scopes |
| `functions` | parameters, calls, overloads, inference, branches, loops, results |
| `numbers` | literals, domains, arithmetic, conversions, shifts, rounding |
| `classes` | fields, constructors, methods, hooks, operators |
| `unions` | narrowing, coalescing, type tests, `never` |
| `arrays` | indices, bounds, storage, grants for elements |
| `generics` | aliases, instances, bounds, kinds, static arguments, patterns, capabilities |
| `interfaces` | conformance, interface values, bounds |
| `closures` | arrows, callbacks, captures, retention |
| `constants` | module constants, `comptime`, evaluation |
| `loans` | mutable access, conflicts, origins, returned locations |
| `ownership` | moves, holes, restoration, owned inputs, finishing |
| `failure` | `throw`, `try`, `catch`, `finally`, errors, what holds in a handler and after a finalizer, cleanup on a failure |
| `concurrency` | locks, shared values, tasks, sequences, external modules |
| `limits` | resource limits |
| `ast` | descriptions of types and arrows, references, operations and limits |
| `code` | generated source, contexts, diagnostics and rounds of expansion |
| `lists` | growing storage, insertion, removal, spread, release and loans |
| `loops` | forms of iteration, labels, lending and changes of control |
| `maps` | lookup, order, key and value types, loans and release |
| `patterns` | regular expression literals, matches, captures and splitting |
| `records` | shapes, fields, parts, spread, sharing and loans |
| `results` | inference of result types, written results, calls and cycles |
| `slices` | views, loans, ends and splitting |
| `text` | characters, conversion, members, positions, templates and joining |
| `unknown` | values of unknown type, accepted uses and refusals |

Paths below are relative to `test/cases/corpus`. A group can have files of its own and folders for larger subjects. A subject can have subfolders. Each file contains the rules for its named part of the subject. Select either the whole group or one path prefix. A comparison that names an intended difference gives its full path, including the subject even when the other entries in its list have the same group.

| Group and subject | Files |
| --- | --- |
| `arrays` | `binders.json`, `build.json`, `element-lifetimes.json`, `factory.json`, `identity.json`, `literals.json`, `paths-in-programs.json`, `selection.json`, `static-collections.json`, `storage.json`, `whole-transfer.json` |
| `ast` | `arrow-code.json`, `arrows.json`, `json-classes.json`, `json.json`, `nodes.json`, `not-shown.json`, `order.json`, `ordering-pairs.json`, `places.json`, `quoted-operations.json`, `references.json`, `remaining-input.json`, `sql.json`, `type-limits.json`, `types.json`, `xml.json` |
| `classes` | `bound-methods.json`, `class-constants.json`, `classes.json`, `constructed-slots.json`, `constructor-access.json`, `declared-operators.json`, `declared-slot-identity.json`, `field-flow.json`, `field-storage.json`, `fields.json`, `hook-declarations.json`, `identity.json`, `methods.json`, `operator-slots.json`, `several-constructors.json`, `several-methods.json`, `under-construction.json` |
| `code` | `bounds.json`, `closed-inputs.json`, `effects.json`, `findings.json`, `later-values.json`, `quote-contexts.json`, `quotes.json`, `reached.json`, `refused.json`, `requests.json`, `rounds.json`, `text-positions.json`, `text-values.json`, `texts.json`, `wrong-texts.json` |
| `interfaces` | `bound-arguments.json`, `bounds.json`, `choices-by-arm.json`, `choices.json`, `computed-objects.json`, `indexed.json`, `interface-duties.json`, `interfaces.json`, `mutable-place.json`, `selected-slot.json`, `through-values.json`, `values.json` |
| `limits` | `budgets.json`, `instances.json` |
| `lists` | `append-sources.json`, `elements.json`, `evaluation.json`, `exchange.json`, `extension.json`, `insert.json`, `literals.json`, `loans.json`, `operations.json`, `parts.json`, `release.json`, `spread.json`, `types.json` |
| `loops` | `do.json`, `evaluation.json`, `form.json`, `generator-suspensions.json`, `indexed.json`, `labels.json`, `lending.json`, `parts.json`, `sequences.json`, `suspensions.json`, `values.json` |
| `maps` | `evaluation.json`, `generic.json`, `get-loans.json`, `loans.json`, `loops.json`, `operations.json`, `release.json`, `types.json` |
| `patterns` | `literals.json`, `members.json`, `results.json`, `splits-and-groups.json` |
| `records` | `fields-in-programs.json`, `inputs.json`, `literals.json`, `part-calls.json`, `parts.json`, `places.json`, `refused-parts.json`, `shape-loans.json`, `shapes.json`, `shared-fields.json`, `spread.json` |
| `results` | `calls.json`, `circles.json`, `inferred.json`, `written.json` |
| `slices` | `ends-in-instances.json`, `loans.json`, `parts-and-splits.json`, `parts.json`, `types.json` |
| `syntax` | `arrays.json`, `arrow-endpoint.json`, `arrow-groups.json`, `bound-members.json`, `declarations.json`, `diagnostics.json`, `groups.json`, `import-aliases.json`, `incomplete-expressions.json`, `index-errors.json`, `keyword-names.json`, `left-out.json`, `member-names.json`, `names.json`, `operator-keys.json`, `recovery.json`, `source-surfaces.json`, `statement-operands.json`, `statements.json` |
| `text` | `characters.json`, `joining.json`, `letter-cases.json`, `members.json`, `numbers.json`, `places.json`, `positions.json`, `replacing.json`, `templates.json` |
| `unions` | `advice.json`, `arms-that-end.json`, `closed-selection.json`, `coalesce.json`, `conditional-flow.json`, `copies.json`, `copy-on-membership.json`, `disjunctions.json`, `moved-arms.json`, `narrow-loans.json`, `never.json`, `null-results.json`, `open-parts.json`, `owners-in-another-union.json`, `switch.json`, `two-tests.json`, `type-tests.json`, `union.json`, `value-cases.json` |
| `unknown` | `libraries.json`, `refused.json`, `values.json` |
| `arrays/index` | `evaluation.json`, `grants.json`, `reads.json`, `storage.json` |
| `closures/arrows` | `context.json`, `control.json`, `cuts.json`, `grants.json`, `inputs.json`, `instances.json`, `lexical.json`, `sizes.json`, `unions.json` |
| `closures/callbacks` | `class-substitutions.json`, `integers.json`, `retaining-conversions.json`, `persistent.json`, `retention.json`, `storage-substitutions.json`, `substitutions.json`, `views.json` |
| `closures/calls` | `arguments.json`, `callables.json`, `changing-functions.json`, `contextual-calls.json`, `inferred-results.json` |
| `closures/captures` | `enclosing-constants.json`, `iteration-counters.json`, `lifetimes.json`, `moving-copies.json`, `request-captures.json`, `variables.json` |
| `concurrency/async` | `arrows.json`, `background.json`, `generator-items.json`, `generators.json`, `methods.json`, `names.json`, `reach.json`, `task-name.json` |
| `concurrency/guards` | `guarded-values.json`, `lifetime.json`, `locks.json`, `owners-and-guards.json`, `resource-grants.json`, `storage-operands.json` |
| `concurrency/inputs` | `advice.json`, `authority.json`, `boundaries.json`, `closure-frames.json`, `evaluation.json`, `external-finish.json`, `own-inputs.json`, `unnamed-releases.json` |
| `concurrency/sequences` | `close-at-loop.json`, `close-at-yield.json`, `handler-close.json`, `results-without-values.json`, `results.json`, `traversal.json` |
| `concurrency/threads` | `atomic-domains.json`, `bounds.json`, `one-thread.json`, `releases.json`, `transfer-bounds.json`, `transfer.json`, `weak-after-release.json` |
| `concurrency/waiting` | `loans.json`, `loops.json`, `optional-owners.json`, `sequences.json`, `suspend.json`, `suspension.json`, `wait-and-close.json` |
| `constants/applications` | `calls.json`, `deferred.json`, `instances.json`, `places.json`, `results.json` |
| `constants/failure` | `evaluation-limits.json`, `failed-questions.json`, `later-failures.json`, `refused-constants.json`, `refused-projects.json`, `repeated-causes.json` |
| `constants/failure/cleanup` | `conditional.json`, `constants.json`, `inputs.json`, `requests.json` |
| `constants/narrowing` | `narrowed-inputs.json`, `patterns.json`, `tested-inputs.json`, `types-of-a-test.json`, `union-inputs.json`, `values-in-a-test.json` |
| `constants/requests` | `advice.json`, `comptime.json`, `dependencies.json`, `early-code.json`, `local-inputs.json`, `module-constants.json`, `order.json`, `program-initializers.json`, `question-locals.json` |
| `constants/values` | `calls.json`, `collections.json`, `captured-values.json`, `copied-values.json`, `moved-inputs.json`, `number-text.json`, `operations.json`, `paths.json`, `positions.json`, `results.json`, `returned-receiver.json`, `text-costs.json`, `unicode.json`, `union-members.json`, `writable-arguments.json` |
| `failure/handlers` | `constructors.json`, `errors.json`, `facts.json`, `messages.json`, `numeric-origins.json`, `paths.json`, `released-handlers.json` |
| `failure/releases` | `async-advance.json`, `automatic.json`, `cleanup.json`, `failed-releases.json`, `open-releases.json`, `order.json`, `partial-fields.json` |
| `failure/results` | `and-suspensions.json`, `replaced-values.json`, `returned-before-handler.json`, `suspended-results.json`, `taken-inputs.json`, `waiting.json` |
| `functions/arguments` | `calls.json`, `entry.json`, `named-arguments.json`, `parameters.json`, `written-types.json` |
| `functions/control` | `branches.json`, `ended-returns.json`, `loops.json`, `program-exits.json`, `refused-in-loops.json`, `return-expressions.json` |
| `functions/overloads` | `literal-overloads.json`, `literal-ranking.json`, `resolution.json`, `slot-overloads.json` |
| `functions/remaining` | `arguments.json`, `choices.json`, `declared.json`, `refusals.json` |
| `functions/selection` | `cycles.json`, `loops.json`, `programs.json` |
| `functions/trial` | `effects.json`, `inference.json`, `overloads.json` |
| `generics/arguments` | `advice.json`, `aliases.json`, `annotation-types.json`, `calls.json`, `defaults.json`, `kinds.json`, `literal-arguments.json`, `type-constructors.json`, `union-arguments.json`, `wildcards.json` |
| `generics/bounds` | `capabilities.json`, `expanded-bounds.json`, `insufficient-width.json`, `partitions.json`, `plain.json`, `shape-bounds.json`, `transfer-bounds.json` |
| `generics/constructors` | `bounds.json`, `container-classes.json`, `container-functions.json`, `findings.json`, `forms.json` |
| `generics/instances` | `captured-projection.json`, `claims.json`, `cleanup-methods.json`, `endless-types.json`, `identity.json`, `origins.json`, `places.json`, `program-bodies.json`, `proofs-of-bodies.json`, `reads.json`, `templates.json` |
| `generics/numbers` | `bounds.json`, `by-width.json`, `failures.json`, `known-members.json`, `matrix-selection.json`, `members.json`, `operators.json`, `tests.json`, `values.json` |
| `generics/static` | `arguments.json`, `class-sizes.json`, `combined-sizes.json`, `computed.json`, `conditional-sizes.json`, `domains.json`, `extremes.json`, `imports.json`, `initializers.json`, `integer-sizes.json`, `local-pattern-inputs.json`, `named-types.json`, `open-sizes.json`, `owner-sizes.json`, `owner-values.json`, `patterns.json`, `required-values.json`, `signatures.json` |
| `loans/access` | `advice.json`, `argument-order.json`, `begun-loans.json`, `broken-writes.json`, `changed-fields.json`, `compound.json`, `exclusive-access.json`, `filled-fields.json`, `permission.json`, `read-before-change.json` |
| `loans/choices` | `absent-arms.json`, `chosen-inputs.json`, `constant-choices.json`, `null-loans.json` |
| `loans/origins` | `caller-storage.json`, `copied-inputs.json`, `exits.json`, `held-inputs.json`, `kept-inputs.json`, `loan-lifetimes.json`, `loan-sources.json`, `location-contracts.json`, `open-types.json`, `places.json`, `rebuilt-view.json`, `remaining-places.json`, `results.json`, `self-containing.json`, `through-fields.json`, `waiting-loans.json` |
| `modules/callbacks` | `given-functions.json`, `given-results.json`, `inputs.json`, `positions.json`, `returned-functions.json` |
| `modules/classes` | `arguments.json`, `class-heads.json`, `classes.json`, `conditions.json`, `interfaces.json`, `loans.json`, `owners.json`, `results.json` |
| `modules/descriptions` | `applied-externals.json`, `body-conditions.json`, `contracts.json`, `described-inputs.json`, `external-crossings.json`, `left-out-functions.json`, `left-out-members.json`, `libraries.json` |
| `modules/forms` | `classes.json`, `constant-forms.json`, `declarations.json`, `declared.json`, `imports.json`, `signatures.json`, `target-declarations.json`, `types.json`, `values.json` |
| `modules/attributes` | `places.json`, `requests.json` |
| `modules/kernels` | `barriers.json`, `calls.json`, `captures.json`, `features.json`, `storage.json` |
| `modules/names` | `aliases.json`, `all-names.json`, `binding.json`, `block-scopes.json`, `double-names.json`, `forwarded-exports.json`, `language-names.json`, `locals.json`, `missing-names.json`, `namespaces.json`, `resolution.json` |
| `modules/projects` | `bindings.json`, `entries.json`, `files.json`, `inputs.json`, `modules.json`, `packages.json`, `partial.json`, `reader.json`, `settings.json`, `structure.json` |
| `numbers/conversions` | `16-bits.json`, `32-bits.json`, `64-bits.json`, `8-bits.json`, `destination-interval.json`, `domains.json`, `floats.json`, `small-floats.json` |
| `numbers/expressions` | `arithmetic.json`, `core.json`, `literals.json`, `peers.json`, `power.json`, `steps.json`, `updates.json` |
| `numbers/floats` | `evaluation.json`, `operators.json`, `text.json` |
| `numbers/integers` | `bit-operands.json`, `operators.json`, `oracle.json`, `ranges.json`, `unsigned-shift.json` |
| `ownership/activation` | `begun-loans.json`, `callee.json`, `grants.json`, `hook-receivers.json`, `lent-values.json`, `owned.json`, `receiver.json`, `start.json` |
| `ownership/control` | `branches.json`, `conditions.json`, `early-ends.json`, `early-exits.json`, `jump-transfers.json`, `known-arms.json`, `loops.json`, `short-circuit.json` |
| `ownership/fields` | `calls.json`, `faults.json`, `grants.json`, `joins.json`, `loops.json`, `nested-fields.json`, `retry.json`, `whole.json` |
| `ownership/finish` | `arrival.json`, `edges.json`, `finishing.json`, `scope-ends.json`, `terminal-ownership.json`, `when-leaving.json` |
| `ownership/places` | `exchange-through-places.json`, `filled-places.json`, `held.json`, `idle-owners.json`, `reinstall.json`, `replace.json`, `replaced-values.json`, `roots.json` |
| `ownership/transfers` | `advice.json`, `choice-fields.json`, `choices.json`, `fields.json`, `inputs.json`, `open-ownership.json`, `paths.json`, `recursive-holders.json`, `refused-moves.json`, `signatures.json`, `transfer.json` |
| `records/instances` | `creation.json`, `handlers.json`, `members.json`, `values.json` |
| `slices/split` | `forms.json`, `instances.json`, `loops.json`, `positions.json` |

The table lists all shared case files. The document test compares the paths with the files on disk. The compiler checks the release edges of eleven closure forms in `test/program/ownership/ways.test.mjs` with its own inputs. The observations of immediate task cleanup belong to `test/cases/closures/calls/function-ends.json` in `tsonic-mojo`. In `test/program/prerequisites.mjs`, a budget that admits one evaluation distinguishes two methods of one class application from two applications.

The following files have these particular obligations. The check of each branch of a disjunction calls it for all four pairs of present and absent inputs, as for a conjunction.

| File in `test/cases/corpus` | Subject |
| --- | --- |
| `closures/callbacks/retaining-conversions.json` | the conversion that would give a retaining callback an input |
| `closures/callbacks/views.json` | callback origins through a view held in another type |
| `closures/callbacks/integers.json` | callback origins for signed and unsigned integers |
| `concurrency/inputs/authority.json` | what a foreign declaration has to establish about its preconditions |
| `concurrency/threads/transfer-bounds.json` | send and share bounds of tasks, views and protected state |
| `constants/values/collections.json` | contents after copying, moving, removing, replacing a key or replacing the entire collection, including failure |
| `constants/values/number-text.json` | reading and writing numbers in the evaluator |
| `constants/values/positions.json` | finding a position and testing its text, order and offset during evaluation |
| `constants/values/unicode.json` | the values of the bytes and characters of a constant, malformed sequences and whitespace |
| `failure/results/suspended-results.json` | results waiting for a finalizer in a task or sequence |
| `failure/results/returned-before-handler.json` | the pending result when a release reaches a handler or finalizer |
| `functions/selection/loops.json` | cycles through back edges and nested statements |
| `interfaces/bound-arguments.json` | exact, dependent and wildcard arguments to a bound |
| `modules/forms/target-declarations.json` | the declarations supplied by each target |
| `modules/forms/constant-forms.json` | types and values of constants in different forms of a module |
| `modules/callbacks/inputs.json` | function inputs inside collections, fields and interfaces |
| `modules/callbacks/positions.json` | order, merging and expansion of positions in a function result |
| `modules/kernels/captures.json` | captured values, stored loans and forbidden lifetimes |
| `modules/kernels/calls.json` | fixed functions and the source of a refused operation through calls |
| `modules/kernels/features.json` | literal requests, guarded calls and target-independent refusal |
| `modules/kernels/storage.json` | aliasing through helper calls and fields under compatible conditions |
| `modules/kernels/barriers.json` | uniform control, early exits, helpers and a direct acknowledgement |
| `modules/classes/loans.json` | a loan in the result of a handle method |
| `modules/classes/conditions.json` | conditions for comparing and sending handles |
| `modules/classes/arguments.json` | arguments of a class provided by a library |
| `syntax/incomplete-expressions.json` | member selection, conditional expressions, contextual names, templates and identifier escapes |
| `syntax/declarations.json` | required parts of declarations, type signatures and module lists |
| `syntax/diagnostics.json` | lexical findings after a label or an earlier error and independent checks of the entry |
| `syntax/statements.json` | missing tokens and reserved bindings in statements |
| `syntax/import-aliases.json` | aliases formed from names that are also keywords |
| `unions/disjunctions.json` | both branches of a disjunction of presence tests |

## 2. Format of a file

A file is a list of rules. A rule is a sentence of the language and the cases that show it.

```json
{
  "rules": [
    {
      "rule": "a writable grant does not widen storage",
      "cases": [
        {
          "name": "narrow-field-into-nullable-parameter",
          "source": "function clear(x:mut<int32|null>):void{x=null;}...",
          "refused": [
            { "code": "ACCESS02", "at": "x", "start": 98, "end": 99, "related": [{ "at": "x", "start": 84, "end": 85 }] }
          ]
        }
      ]
    }
  ]
}
```

The name of a case is unique in its file. Its full name is the path below `test/cases/corpus` without `.json`, followed by `:` and its name, for example `constants/failure/cleanup/inputs:pass-or-keep`. The path includes every subject folder between the group and the file.

### Input

| Field | Meaning | If absent |
| --- | --- | --- |
| `source` | the text of the only module: `app`, `entry`, with the paths `entry.ts` and `src/entry.ts` | `modules` is present |
| `modules` | a list of `{ instance, module, logical, path, text or bytes, named, said, form }`. `bytes` is base64 for texts that are not UTF-8. With `form: true` the reader supplies a common form. | `source` is present |
| `roots` | a list of `[instance, module]` | `[["app", "entry"]]` |
| `library` | `true` for a library | an application |
| `ambient` | names of ambient modules by package instance, as a list for each instance | none |
| `maps` | a list of `[instance, specifier, [instance, module]]` | none |
| `libraries` | a list of described modules: `{ instance, module, native, content, items, refers, passes, omitted }` | none |
| `statements` | further calls of the interface after all others, each `[function, input, …]`, for statements that are wrong | none |
| `limits` | the limits that matter, by dimension | the limits of the command of 0.2.0, with 10000 diagnostics |

Keep each subject together within the file limit in section 10 of the high-level design. Write short calls, places and lists together on a line. Source lines in a list remain separate strings so that their line breaks and offsets are exact.

A text is a string, a list of lines, `{ "file": "ast/json.tsonic.ts" }` for a file of the corpus, or `{ "parts": [...] }`. A part is a string or `{ "repeat": text, "times": n }`; `{i}` in the repeated text is the position of the repetition from 0, `{i+1}` a later number, and `{399-i}` a number that falls. A row of `modules` can also be `{ "repeat": module, "times": n }`, with the position in its texts. Large programs are written with parts.

`named` lists the functions of a file that have no body, each `{ id, name, facts }`. `said` is the text for which they were written, if it is not the text of the module. An item of a library is `{ id, name, native, text, facts }`. `refers` and `passes` are lists of `[name, id]`. `omitted` is a list of `{ id, name, count, reason, inputs }`, where an input is `{ at, type or kinds, values }`.

`facts` is `{ fails, ends, reenters, thread, requires, inputs }`, and each input `{ keeps, escapes, accepts, writes, calls, requires, values }`. The words are those of [the interface](11-interface.md); `true` and `false` stand for `yes` and `no`, `{ "text": … }` for a condition with a text, `{ "input": n }` for the thread of an input, and `calls` lists what is possible. A field that is absent is not stated. `bootstrap/statements.mjs` turns this form into calls, also for the functions of the platform.

### Expectation

A case has exactly one of these:

| Field | Meaning |
| --- | --- |
| `accepted` | `true`, or the list of exported names of the roots in the order of the program |
| `refused` | all diagnostics in their order |
| `limited` | `{ dimension }`, and `used` and `requested` for `modules`, `bytes` and `diagnostics`. `requested` is a text, because the number can be larger than 2^53. |
| `invalid` | `{ code, field, instance, module, path, item }` of the issue; absent fields are null |

A diagnostic has `code`, `start`, `end` and `related`. `module` is present if it is not the first root. `at` repeats the text between `start` and `end`, shortened with `…` after 40 characters, so that a reader does not have to count. The reader of the cases compares it with the source. `expected`, `actual`, `spelling`, `production` and `reason` are present where the detail is part of the rule. A field that is absent is not compared, except `module`, `related`, `text` and `applications`.

For a place in a text of `code`, the place is that of the `code`, and `text` has `at`, `start` and `end` in the text. `applications` has the `name` and the place of each application that leads to the text, the innermost first.

### Lower limits

`"cuts": ["work"]` selects the case that checks the boundary for work. Select one case per dimension. Each compiler finds its own smallest sufficient limit. At that limit it must give the same answer as the ordinary check. With one less it must report only that limit, with neither a program nor diagnostics. A regression in a particular operation has an ordinary case that names the defect.

### Calls

An accepted library can have `calls`. They run in their order in one instance of the module. If `accepted` is a list, the reader refuses a call of a function that is not in it.

```json
"calls": [
  { "call": "divide", "with": [7, 2], "gives": 3 },
  { "call": "divide", "with": [7, 0], "throws": "Division by zero" }
]
```

Numbers up to 32 bits and floats are JSON numbers. A 64-bit integer is `{ "integer": "9007199254740993" }`. A float that JSON has no number for is `{ "float": "NaN" }`, also `Infinity`, `-Infinity` and `-0`. A fixed array is a list. `throws` is the text of the error, for example `Division by zero` ([failure](08-failure.md)). A `void` result is absent. If the function is `async`, the result is that of its task, and the next call starts afterwards. An object cannot be an argument: the program makes it. A result that depends on order is best a number or text that the program builds step by step.

The shared check in `cases.test.mjs` asks the interpreter for every call. It adds one constant for each to the first root of the case. The constant calls the function and compares its result or the message of the error it throws. If the root only passes the function on, import its exported name for the check.

A call that reaches an operation forbidden in the compiler has one more field, `"evaluation": "CONST03"` or `"evaluation": "CODE03"` ([part 7](07-evaluation.md#7-what-may-not-run) and [part 23](23-code.md)). Require exactly that finding at the added constant of this call. A missing, misplaced, additional or different finding fails the test. A call without this field must give the requested answer. A call that gives a task asks for the task itself during evaluation, because its later result belongs to the running program.

The test of every backend runs all the calls and checks their results or errors, including the calls that evaluation refused. For JavaScript this is `test/cases/cases.test.mjs` in `tsonic-js`.

A call with a mutable input needs a place. The interpreter test initializes a separate mutable local of the underlying type with the supplied value, then passes that local. Check both a correct result and a wrong one after mutation. Keep the calls that require native recording or an arrow made by `code` in the cases that run on each target. A generic function can reach `code` through one or more nested arrows. The target runs the result in both cases. The evaluator reports CODE03 at the added constant ([part 23](23-code.md)). Include a read of the matching exported arrays in both forms.

For each constant check the added text belongs to the first root. Use the same extended text for its bytes and for naming its native declarations. A description whose text already differs is still invalid ([part 11](11-interface.md)). Look for the declaration of a call in the root before the other files. Compare the number of elements of an array or list through a slice of the whole value, then compare each element in order, also when an element is itself a collection ([part 17](17-arrays.md)).

## 3. Where the expectations come from

The expected outcome is what the language requires. Most cases were recorded from version 0.2.0 while its own tests ran, so its behaviour is the expectation unless section 11 of the high-level design decides something else. `intended.mjs` names these cases for 0.2.0, each with the reason. A program with a record, a `switch` or another form of [part 20](20-records-and-patterns.md), or with a name that 0.2.0 does not have, such as `Map`, `replace`, `ast` or an attribute directive in [part 27](target-access/27-attributes.md), needs no entry: `forms.mjs` looks at the first finding that 0.2.0 alone has. If it stands at such a form and has the code that 0.2.0 gives there, the form is the reason. If it is LINK01 at an import, 0.2.0 may have stopped at a module that it cannot read. Then the first new form of the syntax in another module of the case is the reason. Any other place or code is a difference. 0.2.0 knows some names of the language only by import. For it `released.mjs` puts an import of these names in front of the first line of a module and takes its length off each position again. It adds no name that the module declares. The faults of 0.2.0 have names as messages, which `released.mjs` replaces by the texts of the language. A case with an array, `Index` or another form that 0.2.0 does not have has no reference: `released` does not judge it and prints how many there are. An expectation is not changed to fit a compiler: a difference that section 11 does not decide is a defect.

## 4. The command

```sh
node test/cases/run.mjs current [NAME ...]
node test/cases/run.mjs released PACKAGE [NAME ...]
```

A name selects a case, a file or a group. Both print each difference and a table by group: agree, differ. The command ends with status 1 if a case differs that neither `intended.mjs` nor `forms.mjs` explains, or if a listed case agrees with 0.2.0. An entry with the text of an error explains only this internal error of 0.2.0, and an entry without one explains no internal error.

`npm test` runs `cases.test.mjs`. A case that does not agree with the compiler yet is committed together with the change that makes it agree.

### A case with a text added

A made function comes after the checks of the project, so each check has to be right for rows that are added later ([part 23](23-code.md#10-checks-that-run-once)). To find a check that is not, a case is checked once more with a [`code`](23-code.md) added. `addedTo(compiler)` of `added.mjs` makes a compiler from a compiler, with the same two functions, so `judge.mjs` compares as always.

- The project gets one more module beside the first root. It has a class with a bound and a function that calls a `code`. The text writes a record type and applies the class to it.
- The first root gets one more line at its end, which imports this function. So the search comes to the text, and no place in the case moves. A finding at the end of the root, such as a missing `main`, is compared with the end as it was.
- The outcome, all findings with their places, and the results of the calls have to be those of the case.
- An accepted case has to have the finding of a wrong text, if the added text is wrong. So it is known that the text was read.

One project with two causes is not a case. Without a text only the first is found, and with one both are ([part 7](07-evaluation.md#independent-failures)). `added.test.mjs` has it as a test of its own, which states both outcomes with their places.

Left out are

- the cases with `limits`, `cuts` or `limited`, because the added module counts in every account,
- the cases that are `invalid` or have a finding of the grammar (`SYN…`), because no text is read then. The line would also belong to a construct that has no end.

A case whose first root is not UTF-8 stays as it is.

## 5. What is no case

- Rows of the `Program`: `test/program` and `test/verify`.
- Exact numbers of steps: each compiler counts its own. `cuts` checks one below the first sufficient limit.
- What only a caller in JavaScript can do wrong: `test/project` and `test/public` ([interface](11-interface.md)).
- Reading files: the command of a backend does it.

### Programs that are made

`test/escapes` makes programs for rules that hold for many combinations. Some sets compare different forms of the same program. Others judge one program at a time by the rule or by a model.

For a row given to `check` in `outcomes.mjs`, the compiler must refuse the wrong program with the given code. It must have exactly one finding unless the row says `more`, in which case the code must come first. Its twin differs only in what makes the first program wrong and must be accepted. The row has `right: null` only when the language refuses the operation for every choice of the value.

**Loans that try to get out.** Each program puts a value with a loan of a local where it would outlive the local. It has to be ORIGIN02, once, or LOAN02 if the value is used in the same function after the local. Where the operation allows a value without such a loan, the twin uses it and has to be accepted. So a way that the compiler forgets shows up as an accepted program, and a rule that refuses too much as a refused twin.

| File | Has |
| --- | --- |
| `test/escapes/ways-in.mjs` | the ways to a place in an object: fields, loans one after the other, functions, methods, closures, bounds, views, interface values, the tests of a union, elements, slices, parts of a split. Each with the owners of the object: a result, the caller, an object with identity, a `Mutex` |
| `test/escapes/ways-out.mjs` | the containers, also one in another, and the ways out of a function: results, blocks, functions, patterns, fields, elements, maps, constructors, closures, functions that may keep the value, tasks, sequences, shared storage. What is held is a class with a loan, a function, an interface value or a slice |
| `test/escapes/open/types.mjs` | a loan of a local that comes into a value of an open type: `T` alone, in a record, classes, a list, a map, a union, with a bound and with a second parameter. Each with a function value, a method, an interface method, a generic function and the method of a bound as what lends the place, and with the uses of the value afterwards. Here the twin is the same program with a class in place of `T`, and an instance with this class. All three have the same findings |
| `test/escapes/threads/transfer.mjs` | what cannot go to another thread, in every container, by every way that asks: a handle, `Shared`, `Weak` and `Mutex` of one, an object with identity, a function, an interface value, a task, a sequence, `Unknown`, a class with a loan, and a class whose method or release is tied |
| `test/escapes/threads/bodies.mjs` | what a method does that ties it to its thread: calls, functions as values, functions for a library, every way to release something, and what stays unknown. Each in a method, behind a function, in a part, in a generic class and in its definition |
| `test/escapes/threads/library.mjs` | the library that these two use |
| `test/escapes/given-away.mjs` | what can happen to a place after its value was given away: 19 kinds of places, 35 ways to give a value away or to give it on some paths, and 13 uses, with 4 more for an object that has lost a part. The right program fills the place before |
| `test/escapes/unions/known-arms.mjs` | sequences of steps with a union that has an arm that somebody has to finish: writes, tests, branches, loops, returns, calls that can fail, loans for change, the end of the value, moves away and back. The place is a local, an input, a field of an object that ends or that is being made, and a field of a record. The file has the rule in its simplest form and says with it which programs are wrong |
| `test/escapes/no-owner.mjs` | places that do not own their value, or whose owner needs it later: elements, everything behind a loan, shared values, captures of a function that can run again, the fields of an object with a hook |
| `test/escapes/led.mjs` | what a function does in a handler or a finalizer that only a failed release leads to: 42 operations, in 8 places, with 8 callers. 13 things lead there, 3 of them returns whose result waits. The function gives a number or an owner. The twin gets there by a written `throw` |
| `test/escapes/open/ways.mjs`, `test/escapes/open/shapes.mjs` | generic functions in which only the error of a type parameter leads somewhere, with types whose release fails and with others. The twin has the types written into it |
| `test/escapes/results.mjs` | one to four results that nobody gets, one after the other in one body: 7 ways from one to the next, 5 forms of the return, 3 owners beside it, 3 ends. They have no twin |
| `test/escapes/unions/bodies.mjs` | random bodies with places whose type is a union: one arm has to be finished, one cleans itself up, the others need nothing. They have tests, `switch`, loops, handlers and finalizers in each other, jumps, calls and releases that fail, results that nobody gets, and loans. The places are locals, inputs, fields of an object that ends or is being made, a loan of a place, or stand in a task, in a sequence that can be closed early, or in a generic function: of the type parameter itself, or of a class with it. Two forms have no such place. Their bodies are only about regions, results that nobody gets, and releases that fail, in a function and in a task. They have no twin, and can be wrong. `least` makes a body smaller as long as it shows the same error |
| `test/escapes/unions/judge.mjs` | what such a body does, for every input and every place where it can be closed, and what is wrong with it: a value that nobody finishes, or a place that is used without a value |
| `test/escapes/unions/conditions.mjs` | conditions of several parts about a union of which somebody has to finish an arm, built at random. For each way of the condition one program needs the narrow type there, and the other one that nothing is owed: both are right, or both are wrong. The file runs the condition itself for all values. So it also says where nothing may be free of the duty. `small` gives all conditions with up to three tests, with `&&`, `\|\|`, `!` and `? :`. For these the answer of the compiler is exactly that of the values |
| `test/escapes/unions/writes.mjs` | a write behind such a condition, with a statement in between: a change of the place or of the one beside it, directly, by a `mut` input, by an arrow, in a loop or beside an error, or a way out. The places are lent, and in one form the union has a type parameter that is one of the other arms in the instance. The two programs of each condition are both right or both wrong, and a value is never lost in one that is accepted |
| `test/escapes/unions/model.mjs` | what these programs do by the rules of the language |
| `test/escapes/outcomes.mjs`, `test/escapes/escapes.test.mjs` | the comparison, and the tests |

**Released exactly once.** Every object in the programs of `given-away.mjs` counts when it is made, when it is released, and when it is released again. A backend runs the right programs, for both values of a condition, and compares. The JavaScript target does this in `test/emit/releases/given-away.test.mjs`. The ordinary tests take every eighth program, so that each pair of a place and a way, of a place and a use, and of a way and one of the 13 uses occurs. `EVERY=1` takes all of them. The right programs of `known-arms.mjs` count in the same way, for every answer of their conditions: each object has ended once.

**Two ways to the same place.** The programs of `led.mjs`, `open/ways.mjs` and `open/shapes.mjs` come in pairs of another kind: both are right, or both have findings of the same codes. So nothing has to be written down about what is right. Each has values with a cleanup method that cannot fail beside those that can, because an error that is taken for possible is a mistake too.

**A second opinion.** Two forms of a program can have the same mistake, and then comparing them shows nothing. So a backend also compares what a program gives with `model.mjs`. This walks over the source and does what [RESOURCES.md](../RESOURCES.md) and [part 8](08-failure.md) say, with one place for each value. It shares nothing with the compiler: no types, no facts, no exits. It knows only the part of the language that these programs use. What it gives has the order of all releases in it. The comparisons belong to the shared generated sets. The ordinary tests take a part of the programs. `EVERY` and `FROM` choose others, and `EVERY=1` takes all.

**Bodies that can be wrong.** The bodies of `bodies.mjs` are random, so the judge has to say which of them are right. The rule has one direction: a body that the frontend accepts is not wrong for any input, and a backend gives for it what the judge says. The other direction does not hold. The judge knows only the ways that a program takes, and the frontend also refuses for a way that no input takes. So the test asks only that more than half of the bodies are accepted and a fifth refused. The JavaScript target runs them in `test/emit/frame/bodies.test.mjs`. `COUNT` and `SEED` choose others.

**What cannot be written.** These combinations have no program, because the language does not have them:

| What | Why it cannot hold or carry a loan |
| --- | --- |
| `Set`, and the keys of a `Map` | keys are texts, truth values and integers (MAP01) |
| `Atomic` | integers and truth values only |
| an error that is thrown | only `Error` can be thrown, and it holds a text |
| a constant of a module | the compiler works out its value, so there is no local |
| a value for another thread | a class with a loan, a function and an interface value are not `Sendable` (BOUND01, SEND01) |
| the guard of a `Mutex` in a container | a lock is only taken with `using` (LOCK01) |
| a pin | it has no name in the source and ends with the write that made it |
| a name of a pattern for change | a pattern lends for reading only (PATTERN03), except the parts of a `split` |
| an item of `for…of` for change | the loop owns the item or lends it for reading |
| a function that goes to another thread, with what it has captured | no function type is `Sendable`. The work is a method of an object |
| an error that goes to another thread with something inside | `Error` holds a text |
| a class with a type parameter bounded by `Sendable`, as the input of a type function | the kinds do not fit (KIND02) |
| a function type whose result has a loan, for the result of a thread | it would have to name the origin (ORIGIN01) |
| a value that is given away by a `throw` | `Error` holds a text. The programs give it away and throw afterwards |
| a value that is given away by a `split` | a `split` only lends |
| an item that a loop takes and gives away | the loop owns the items and lends them (MOVE01) |
| a field that a constructor gives away | the object is not finished (MOVE01). It is in `no-owner.mjs` |

A combination that the language cannot write has its reason beside the list. The positions of the findings are in the corpus, in `loans/origins/places.json`.

### A value at a change of control

The unit is a holder in a particular control path. It is easy to test every way to hold something and every kind of exit separately, and still miss a release when that exit belongs to the scope that holds it. Use the full product, six rows by eight columns. Each pair has a runnable case. Each forbidden crossing has a second program with the operation on the wrong side. Refusing the runnable case fails the test too.

| Holder | What it keeps | How the program observes it |
| --- | --- | --- |
| function with a borrowed capture | a local object until the call | invoke the function and read the number of the object |
| function with an owned capture | the object given to the arrow | invoke the function and observe the release of the capture |
| loan | a read of the local object through an explicit loan | read the number through the loan and then observe release of its owner |
| owner | an object with a drop method | read its field directly |
| interface | an object reached through an interface value | call the method of the actual supplier |
| guard | a loan for change of the payload of a mutex | change the number and read it through the guard, then take the same lock again |

Use one object with the number of the occurrence. The drop method records that number with a distinct offset. The name of a guard can only occur before its value, so passing it to a logging function would test a different program. Instead a finalizer outside its scope takes the same lock and reports what it reads. A guard still held at that point would cause reentry. A stale payload would give the wrong number. Both observations are required.

| Place | Paths that have to run |
| --- | --- |
| if | choose the first and the second arm |
| switch | take a named case and the default. Each case ends by itself, so no break is written |
| loop | leave immediately, or continue into the next round and then break |
| try | leave normally, or throw to a handler. Both go through the finalizer |
| await | resume after a turn of the target and use the saved value, or use two scopes as below |
| yield | take the first item and stop, or advance to the last item and the end |
| task | finish after a real wait, or abandon the pending task before that wait completes |
| thread | run the body on another thread. Test the capability of what it receives separately |

The two arms have different numbers. An occurrence in the first round or the try has number 1, the next round or handler has number 2, the finalizer has number 3. Every path sums the numbers it actually reads. The program calls an external recorder and returns the sum or the yielded items. The test then asks for the ordered log, which empties it before another call. No source inspects a counter to choose the next branch.

#### What can cross

A closure that owns its object, the owner itself and the interface that owns it live across the wait or the yield. They must be used on resumption. Closing at the yield must release them without another use. Borrowing the local object in the closure, keeping a named loan of it or keeping a guard across that point is SUSPEND03 ([part 9](09-concurrency.md)). In the accepted program for each of these three holders one scope has already ended at the suspension. A second scope starts after the body resumes. In the refused program the first holder stays across that same suspension and the program needs it afterwards or its release needs it at the suspension. A guard that the body reads on resumption is needed twice. Its release on closing gives one SUSPEND03 at the suspension and the read of its payload gives a second at the use. The loan and the borrowing function each have only the use. There is no loop source or unnamed temporary that would allow the crossing.

The task column has a different question. The task starts on this thread, suspends and then makes the holder in its own frame. Even a holder that cannot cross a suspension is allowed there. A caller that gives up the pending task must never see an acquisition, a use or a release of something that was not made. A separate call waits for the result and checks all three. The task stays on the thread where it began ([part 9](09-concurrency.md#a-task-stays-on-its-thread)).

The language has no operation to start a thread. For this column the target runs the emitted body on another thread. The runner sends the inputs to the target's adapter. Never send an active task, a closure, an interface, a guard or a loan to that thread. The positive program demands a `Sendable` argument. It uses a concrete owner where one is transferable and otherwise a number from which it makes the holder locally. A second program for each forbidden transfer demands the capability of the holder itself. A function value, even with an owning capture, an interface value and an object containing a loan do not satisfy the bound (BOUND01). A guard cannot be passed as a value (LOCK01). A naked loan used as an ordinary input would just lend its referent to the call. Use a field holding the loan to test sending the loan itself. An adapter that cannot start a thread has no evidence for running this column. A call on the program thread alone cannot supply it.

#### Calculation and failures

The calculation has no input from the compiler or a target. For occurrence `i`, its four records are `10 + i` for acquisition, `20 + i` for use, `30 + i` for release or successful reacquisition, and `40 + i` for leaving the surrounding finalizer. Use the following order of occurrences.

- The selected branch alone for if and switch.
- 1 alone, or 1 then 2, for the loop.
- 1 and 3, or 1, 2 and 3, for the try.
- The first acquisition, marker 8 on resumption, then use and both closing records for a holder that can stay. For a holder that cannot stay, occurrence 1 in full, marker 8, then occurrence 2 in full.
- At an early close of the sequence, the first item is 8. For a holder that can stay, keep just the acquisition and the two closing records. Otherwise keep the complete first occurrence. There is no resumption marker. A full iteration also gives the sum as the last item.
- In a completed task the resumption marker precedes the complete occurrence. Only the caller's marker 7 is recorded if it gives up the pending task.
- In the thread, one complete occurrence with the received number.

The runner compares the returned values, any failure, and every record in order. It checks six holders at each place, both sides of each choice and the specified refusals. No leg of the product depends on a random sample. Each program names its holder and place so a missing pair and a wrong comparison identify the same small source.

## 6. Whole projects

The cases compare what the language says about small programs. A second command compares two compilers on whole projects: 0.2.0, and a compiler with the present interface and a backend. It also measures them. It is used until no comparison with 0.2.0 is needed.

Both the comparison and the separate measurement of the compiler read their inputs through the same catalog. A project can supply the form of its sources and bindings that 0.2.0 requires. The catalog returns it for the released compiler. Without such a form, it returns the ordinary project if 0.2.0 can read it and no reference otherwise. The present compiler always gets the ordinary project.

### Files

| File in `test/comparisons` | Owns | Excludes |
| --- | --- | --- |
| `run.mjs` | the command and its arguments | |
| `catalog.mjs` | the groups of projects, choosing by name and compiler | the contents of a project |
| `cases.mjs`, `recorded.mjs`, `samples.mjs`, `compilers.mjs` | the projects of one group | compiling |
| `shapes.mjs` | programs that are written in any size | |
| `variants.mjs` | changes to source positions, byte budgets and module order | new outcomes inferred from a run |
| `observations.mjs` | checks of the present compiler against a case and its calls, independent of the other compiler | interpretation of language rules |
| `interactions/*.json` | cases that compare two forms of a computation, using the format of section 2 | |
| `libraries/*.json`, `libraries/*.LICENSE`, `libraries/README.md` | small adaptations, their notices, versions, source hashes and input domains | third-party dependencies |
| `libraries.mjs`, `libraries/domains.mjs`, `libraries/sequences.mjs` | clients, independent calculations and the recorded digests of upstream results | network access |
| `closures.mjs` | random programs with closures, each selected by a number | |
| `providers.mjs` | named functions and providers in the form of a project | |
| `command.mjs` | a project from the arguments and files of the command of a backend | |
| `released.mjs`, `current.mjs` | compiling a project with one kind of compiler: outcome, output, times | running the output |
| `execution/worker.mjs` | one process that compiles projects and runs their output, one line of JSON for each | comparing |
| `execution/workers.mjs` | starting it, and going on after a project that ended the process | |
| `execution/output.mjs` | the folder of a project, and the runs in it | |
| `execution/profile.mjs` | time by stage from the samples of the profiler | |
| `judge.mjs` | two results: agree, intended, differ, not comparable, no reference | |
| `intended.mjs` | names of projects with an intended difference and the reason. Names of `test/cases/comparison/intended.mjs` count as well. | |
| `execution/report.mjs` | tables | |
| `runner.test.mjs` | the test of the parts that need no compiler, and of a small project with the frontend | the comparison itself, which takes minutes and needs 0.2.0 |

### Errors on the way out

The last error leaves ([part 0](00-core-and-program.md), section 5). If a body throws E and releases throw A and B in that order, the caller receives B. The cases check both the error and the order. Shared paths below are relative to `test/cases/corpus/failure`. Cases that observe immediate task or sequence cleanup are relative to `test/cases/failure` in `tsonic-mojo`.

| Files | Observation |
| --- | --- |
| Shared `releases/failed-releases`, `releases/order` | leaving a function, scope, loop or nested calls and releasing nested values |
| Shared `handlers/released-handlers`, `releases/open-releases` | reaching a handler only through a release, including for an open type |
| Shared and Mojo `results/and-suspensions` | leaving after a suspension |
| Mojo `releases/after-a-finalizer`, `results/several-lost-results` | a finalizer prevents delivery of a result |
| Mojo `releases/hooks`, `releases/tasks`, `releases/many-owners` | an error leaves a cleanup method or a closing task, including through nested owners |

### A project

A project has the fields of a case as `test/cases/read.mjs` completes them (`modules`, `roots`, `library`, `maps`, `limits`), and:

| Field | Meaning |
| --- | --- |
| `name` | `group/name` |
| `exports` | names of the first root that the output has to export, or `{ roots }`: every function that these roots export |
| `worker` | whether the output is for a worker |
| `providers` | rows `{ source, start, revision, specifier, symbol, locations, evidence }` |
| `files` | texts and bytes for the folder where the output is run. The output is in `out`. In a text, `./out/@entry` is the module of the first export. |
| `runs` | the arguments of Node for each run, one after the other |

| Group | Projects |
| --- | --- |
| `cases` | every case of the corpus. Its calls are one run. |
| `recorded` | the programs in `test/replay/corpus` of the backend, with their clients. A client of 0.2.0 reads `entries` from its manifest. For the current compiler, change only that access to `exports`. |
| `examples/main` | the program of `docs/examples`. Each handbook example is checked by the [handbook runner](10-self-build.md#5-handbook). |
| `closures` | 1,000 random programs in which closures read, change and take numbers, objects and owners, are passed on and are made inside of each other. Both compilers have to accept the same ones, with the same results. The findings are not compared, because 0.2.0 reports more of what follows from the first one. |
| `compilers` | `frontend` and `backend`: the sources of this repository, and these with the sources of the backend. A project can have another form for 0.2.0: here it is the declarations of the names that the language has now. The run checks a small program with the compiler that came out, and the backend translates it. |

### Groups selected by name

These four groups run only when named. Neither the ordinary case reader nor `npm test` includes their programs. They use the same case format, project adapters and result comparison as the other groups.

| Name | What the project checks |
| --- | --- |
| `variants` | Add a comment with a non-BMP character and a CRLF to a single source. Shift each expected diagnostic and related range in UTF-16 units and set the byte budget to the new UTF-8 length. For a project with several modules, reverse their enumeration and leave names, roots, maps and contracts unchanged. |
| `budgets` | Give each changed single source one byte less. The first admission request must fail with the exact byte count, even for a source with a syntax error. |
| `interactions` | Check equivalent forms of calls, constants, narrowing and imports, and field restoration on different paths. |
| `libraries` | Run the examples and the bounded clients described in [the library inventory](../../../test/comparisons/libraries/README.md), including sequence closure at every prefix. |

A variant is made only from a case without its own limits, cuts or input errors. A prefix would change an initial byte order mark or hashbang, so such sources are left alone. A variant inherits the reason for any intended difference of its original case. The one-byte-short project has its own expectation.

The catalog supplies an observation for these projects. During comparison the present compiler must satisfy it even when the two compilers agree or the original case has an intended difference. The case comparison checks the output of the frontend and the results of calls. Each additional library client must also finish successfully. Measurement does not run the clients.

### The commands

```sh
node test/comparisons/run.mjs compare [--list] RELEASED CURRENT [NAME ...]
node test/comparisons/run.mjs time CURRENT [NAME ...]
node test/comparisons/run.mjs scale CURRENT [SHAPE ...]
```

`RELEASED` is the folder of the package 0.2.0, `CURRENT` the folder of a backend after its build.

**compare.** Both compilers run in their own process with the same limits. For each project these are compared, and the first difference counts:

1. The kind of the outcome: accepted, refused, limited, invalid.
2. The findings: code, module, start, end and related places, in their order. For a limit its dimension, for an invalid project its code and field.
3. Whether the backend makes an output, and otherwise its code.
4. Each run: status, output, and the line that names an error.

| Result | Meaning |
| --- | --- |
| agree | no difference |
| intended | a difference that is listed, an internal error of 0.2.0 whose text is listed for the project, or a form that 0.2.0 does not have |
| differ | any other difference, and every internal error of the new compiler |
| not comparable | 0.2.0 failed with an error that is not listed for the project. A reason for another outcome does not count. |
| no reference | the project has a form that 0.2.0 does not have, as in section 3 |

The command prints each difference, then a table by group with the five numbers. A second table has for the projects that both compiled: time of the check, time of the emission, bytes of the output, each for 0.2.0, for the new compiler, and their quotient. `--list` prints this for each project. The output is all modules and the runtime files beside them, without the files of providers. The status is 1 if a project differs or is not comparable, or if no project was compiled by both. The command loads 0.2.0 once before the first project, so a wrong `RELEASED` ends it at once.

A project with more than 100000 bytes of source is compiled three times in a process of its own, and the smallest times count. The others share a process and are compiled once, so their times are only useful as a sum.

`current(folder)` of `current.mjs` loads the package of a backend. `adapted(api, publish)` makes the same object from the functions of a compiler that was loaded in another way. The backend uses it to measure a compiler that wrote itself.

**time.** Compiles the ten largest accepted projects, or the named ones, and prints the time by stage. It uses the profiler of Node: a sample belongs to the first folder of a stage on its stack, seen from the running function. So the time that `base` or `types` needs for `verify` counts to `verify`. Garbage collection is a row of its own. An output module does not name its source. It belongs to the source file that declares all functions and classes in it; `profile.mjs` looks for it, and an ambiguous one goes to the file with the fewest other names. A name that was taken has a number at its end, `same_1` or, in what 0.2.0 wrote, `same$1`. So the table is right for a compiler that wrote itself too. The result is a measurement, and nothing decides anything with it.

**scale.** A shape is a function from a number to a program, for example `statements(n)`: one function with `n` statements. Each shape grows one dimension: modules, functions, statements, locals, branches, loops, nested calls, fields, methods, classes, instances, interface claims, union arms, loans, owned locals, constants, array elements, text, findings. Some grow two at once, for example `live(n)`: `n` locals that live across `n` branches. It is compiled with its own size and 2, 4 and 8 times of it. The table has the time for each size and the exponent of growth between the last two: 1 means that the time grows like the input. Above 1.3 the row is marked, and the stages with an exponent above 1.3 are named. Times below 20 ms are not judged.

## Tests by subject

The structure check uses the same subject and size rules for source and test modules. In `test/comparisons/libraries` the license of an adapted program is a companion of that program. The companion and its JSON source form one unit. Each rule names its own tests. These are the other files of the same modules and the shared test clients. A client only constructs inputs or reads results. The test decides which result is required.

| Module | Tests or provides | Additional files |
| --- | --- | --- |
| `test/program` | construction, traversal and validation of a program | `test/program/bodies.mjs`, `test/program/build.mjs`, `test/program/client.tsonic.ts`, `test/program/collections.mjs`, `test/program/constants.mjs`, `test/program/corpus.test.mjs`, `test/program/nesting.test.mjs`, `test/program/prerequisites.mjs`, `test/program/templates.mjs`, `test/program/walk.test.mjs`, `test/program/walk.tsonic.ts` |
| `test/program/ownership` | checked loans, moves, releases and control flow | `test/program/ownership/constructor-origins.mjs`, `test/program/ownership/flow.test.mjs`, `test/program/ownership/flow.tsonic.ts`, `test/program/ownership/loans.test.mjs`, `test/program/ownership/loans.tsonic.ts`, `test/program/ownership/promises.test.mjs`, `test/program/ownership/promises.tsonic.ts`, `test/program/ownership/release-chain.test.mjs`, `test/program/ownership/ways.tsonic.ts` |
| `test/program/entry` | project inputs, external declarations and native queries | `test/program/entry/externals.test.mjs`, `test/program/entry/externals.tsonic.ts`, `test/program/entry/native.tsonic.ts`, `test/program/entry/project.test.mjs`, `test/program/entry/project.tsonic.ts`, `test/program/entry/queries.test.mjs`, `test/program/entry/queries.tsonic.ts`, `test/program/entry/slow.tsonic.ts` |
| `test/program/typing` | types and expressions exposed by a program | `test/program/typing/computed.mjs`, `test/program/typing/computed.tsonic.ts`, `test/program/typing/expressions.test.mjs`, `test/program/typing/expressions.tsonic.ts`, `test/program/typing/indexed.test.mjs`, `test/program/typing/inference.mjs`, `test/program/typing/instances.test.mjs`, `test/program/typing/instances.tsonic.ts`, `test/program/typing/known.test.mjs`, `test/program/typing/known.tsonic.ts`, `test/program/typing/literals.test.mjs`, `test/program/typing/literals.tsonic.ts`, `test/program/typing/members.test.mjs`, `test/program/typing/overloads.mjs` |
| `test/evaluate` | evaluation of hand-built programs | `test/evaluate/account.test.mjs`, `test/evaluate/build.mjs`, `test/evaluate/calls.test.mjs`, `test/evaluate/departures.test.mjs`, `test/evaluate/letter-digest.mjs`, `test/evaluate/letters.test.mjs`, `test/evaluate/limits.test.mjs`, `test/evaluate/log.mjs`, `test/evaluate/operations.test.mjs`, `test/evaluate/owners.mjs`, `test/evaluate/ownership.test.mjs`, `test/evaluate/parts.test.mjs`, `test/evaluate/releases.test.mjs`, `test/evaluate/unicode.test.mjs` |
| `test/evaluate/client` | rows and operations used to build interpreter inputs | `test/evaluate/client/bodies.tsonic.ts`, `test/evaluate/client/builder.tsonic.ts`, `test/evaluate/client/checked.tsonic.ts`, `test/evaluate/client/constants.tsonic.ts`, `test/evaluate/client/functions.tsonic.ts`, `test/evaluate/client/instances.tsonic.ts`, `test/evaluate/client/operations.tsonic.ts`, `test/evaluate/client/parts.tsonic.ts`, `test/evaluate/client/references.tsonic.ts`, `test/evaluate/client/releases.tsonic.ts`, `test/evaluate/client/session.tsonic.ts`, `test/evaluate/client/types.tsonic.ts` |
| `test/architecture` | structure, bootstrap, launcher and agreement between documents and code | `test/architecture/bootstrap.test.mjs`, `test/architecture/command.test.ts`, `test/architecture/documents.test.mjs`, `test/architecture/inventory.ts`, `test/architecture/language.test.mjs`, `test/architecture/platform.test.mjs`, `test/architecture/rules.ts`, `test/architecture/seed.test.ts`, `test/architecture/structure.test.ts`, `test/architecture/structure.ts`, `test/architecture/unused.test.ts`, `test/architecture/unused.ts` |
| `test/types` | type identities, lookup, arithmetic and formation | `test/types/arithmetic.test.ts`, `test/types/faults.test.ts`, `test/types/formation.test.ts`, `test/types/numbers.test.ts`, `test/types/origin-projection.test.ts`, `test/types/records.test.ts`, `test/types/trial-storage.test.ts` |
| `test/escapes` | conditions for retaining values and loans | `test/escapes/function-holders.mjs`, `test/escapes/function-slots.mjs`, `test/escapes/number-bounds.mjs` |
| `test/escapes/open` | generic holders and open types | See the tests of the corresponding rule. |
| `test/escapes/threads` | transfer of values to threads | See the tests of the corresponding rule. |
| `test/escapes/unions` | ownership of the live arm under tests and writes | See the tests of the corresponding rule. |
| `test/verify/random` | generated bodies compared with the ownership model | `test/verify/random/loans.test.mjs`, `test/verify/random/owners.test.mjs`, `test/verify/random/protected.test.mjs`, `test/verify/random/suspensions.test.mjs` |
| `test/cases/comparison` | expected calls, refusals, limits and differences with the release | Case runner table above |
| `test/comparisons/execution` | processes, output, profiling and reports for project comparisons | Project comparison table above |
| `test/cost` | Tsonic inputs for timed pairs on every target | Section 1 |
| `test/applications` | application runner and its shared console declaration | See the tests of the corresponding rule. |

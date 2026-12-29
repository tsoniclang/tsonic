# 12. Cases of the language

[Design index](README.md) · [Interface of the compiler](11-interface.md) · [High-level design](../../HLD.md)

[Package substitution, performance and removal gates](details/package-gates.md) cover the change to public contracts.

A case is a program and what the language says about it: accepted, refused with these diagnostics, stopped by this limit, or not a valid project. A case is data, independent of any compiler representation. Check the same complete input and expectation in shared and on each applicable target.

The platform test of the pair index checks ordered keys and unchanged values across growth, collisions, duplicate insertion, removal of a suffix and reuse of the vacated positions.

Run shared cases through the same adapter on each implemented target. Keep one expected result for portable cases. Require native release and device checks where supported. Test close races and tool failures in the target suites. A device-free run provides no hardware evidence. Record C# and Rust results only when their drivers run.

## 1. Files

The [source tree](../../../../../docs/architecture/structure.md) gives the component roots.
Compiler-local paths in this part start at `compilers/shared/`. Paths starting
with `cli/`, `tests/`, `tools/`, `docs/`, `compilers/` or `libs/` start at
the repository root.

| File | Owns | Excludes |
| --- | --- | --- |
| `tools/build/src/format.mjs`, `.githooks/pre-push` | Check the [source formatting rules](../../../../../docs/architecture/structure.md#source-formatting) across the checkout in root tests and on changed files before a push | Rewriting test inputs, generated tables, reviewed bytes or files during a check |
| `test/owners/collections.d.mts` | The declarations of PairIndex, TextIndex and Uint32Vector that `test/owners/client.d.mts` exports to tests by name | Exposing the local type aliases or implementing their operations |
| `test/owners/probes.mjs` | Read the declarations of the client and follow its re-exports of values once per declaration file to generate calls into the compiler | Type-only exports and direct platform operations of `providers.mjs`, which the JavaScript view supplies |
| `test/cases/corpus/<group>/<path>.json` | the rules and expectations of the cases about one subject | results that a compiler produced and nobody checked |
| `test/cases/corpus/<group>/<path>/<case>.ts`, `<case>/<instance>/<module>.ts` | the program of a case with one module, and each module of a case with several | expectations |
| `test/cases/read.mjs` | reading a file of cases, defaults, checking that a case is well formed | running |
| `test/cases/public-contracts.test.mjs` | Independently perturb a key trace, clone count, release trace, atomic order and case membership. Require the case runner to expose each difference. | Generating expected results from the compiler |
| `test/projects/public-contracts/install.test.mjs` | Install independent package sources under distinct identities and roots. Check explicit binding, automatic imports, aliases, ambiguity, local shadowing and missing providers against the same client. | Writer output or library substitutions in the compiler |
| `test/cases/read.test.mjs` | Repeated structured inputs and distinct module keys in case comparisons | Emitting code |
| `test/cases/attributes.mjs` | a described library marker imported under an alias, accepted by the shared compiler | each target's support and refusal at the marker |
| `test/cases/boundary.mjs` | declarations and ownership facts of the native operations of shared cases | target links and implementations |
| `test/cases/text.mjs` | text of a source from lines, a file and repeated parts | |
| `test/cases/comparison/compare.mjs` | differences between an expectation and an outcome, as texts | |
| `test/cases/values.mjs` | arguments and results of calls, as a case writes them and as a JavaScript module has them | |
| `test/cases/comparison/limits.mjs` | the first sufficient allowance and the refusal one below it | |
| `test/cases/comparison/judge.mjs` | one case with one compiler: agrees, differs | |
| `tests/programs/applications/run.mjs` | complete applications from `tests/programs/applications/<name>`, arguments, expected streams and exits | native files and build flags |
| `cli/command/test/cases.mjs` | the steps of a command case and their observations | the executable of a target |
| `cli/command/test/tree.mjs` | names, contents and links of a folder | |
| `cli/command/test/faults.mjs` | failures and interruption at a selected filesystem call, confined to the test folder | |
| `cli/command/test/archives.mjs` | the handbook binding and checks on selected native archives, their symbols, machines and real paths | executing an archive |
| `cli/command/test/contract.mjs` | the invented target, a call to readyWhile alone that selects the checked registration without reaching ready, rejection of a missing or incorrectly typed live question, recovery, limits and competing builds | package installation |
| `cli/command/test/executor.mjs` | a private loop selected without source calls, checked callback and port identities, re-exported post, invalid driver metadata and signatures | executing a real target loop |
| `cli/command/test/packages.mjs` | the steps for a new application and library with the actual command | files of the platform and the invocation of a built application |
| `cli/command/test/shutdown.mjs` | entry and background failures with and without an accepting listener, expected trace and exit status | process launch and target-specific cleanup trace |
| `cli/command/test/suspension.mjs` | waiting task liveness on the owning thread, changes while registered, failure, detachment, trace and exit status | process launch and bounded wait |
| `test/cases/generated.test.mjs` | preparation of every generated family without emission | target execution |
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
| `test/support/owners.mjs` | [generated owner fixtures](#what-the-shared-tests-may-read) in ordinary source. A second place reads the same value while its owner lives. The owner releases it last. A scoped guard lends a place for change. A container ends its items from last to first under [Resources](../../../../../docs/language/RESOURCES.md#values-with-many-elements). A reference log owns the counters. When a value moves into unrelated storage it carries only its number. Its release calls `record` and the program reads `notes` in order at the case boundary. | independent handles released in arbitrary order (tested with `common:allocation` in libs), native bindings and target code |
| `test/support/reference.mjs` | [all cases with a target](#all-cases-with-a-target) | save and compare emitted files for shared cases, generated programs and library clients without running them |
| `test/cases/emitted.mjs` | the folder for the output of a case, and running calls with the functions of an output | who made the output |
| `test/cases/uses.tsonic.ts` | [declarations used by a library client](#declarations-used-by-a-library-client) in its checked program | deciding which declarations the library promises |
| `test/cases/current.mjs` | the functions of `index.ts` of this repository: project, outcome. A backend is an input. | a backend |
| `test/cases/run.mjs` | the command | |
| `tests/cost/basics.ts` | integer chains, recursion, checked division, a floating series and text formatting | target timing |
| `tests/cost/lists.ts` | sieve, matrix multiplication, heapsort, points, words, map counts and spreading a list | target storage |
| `tests/cost/growth.ts` | appending the same text to a local and to a field | target representation |
| `tests/cost/operations.ts` | dispatch, captures, text operations, records, maps, choices, errors, shared owners and a labelled break that releases an owner | target adapters |
| `tests/cost/waits.ts` | sequence traversal, five nested waits and the eight generator pairs below | target scheduling |
| `tests/cost/clock.ts` | the declaration and effects of tick shared by the waiting pairs | the implementation of tick |
| `tests/programs/comparisons` | the comparison of whole projects ([section 6](#6-whole-projects)) | |
| `test/cases/shortest.mjs` | the shortest text of a number, worked out with whole numbers only, and numbers in the middle between two texts. The tests of a backend use it too. | |
| `test/cases/evaluation.mjs` | making a constant for each call and comparing the results or required refusals of the interpreter | running a backend |
| `test/cases/evaluated.test.mjs` | controls for these comparisons, the interpreter with texts in UTF-8 and the digits of numbers from [part 18](18-text-and-maps.md) | a backend |
| `test/cases/order.test.mjs` | the test: the declarations, imports, modules and roots of a case can stand in another order, and the outcome is the same. Each run of attributes moves with its declaration. Keep a final run without a subject at the end. `STEP=1` takes all cases. | the places of findings |
| `test/cases/added.mjs` | the same project with a text of `code` added to it ([below](details/12-case-format.md#a-case-with-a-text-added)) | what a text can have |
| `test/cases/added.test.mjs` | the test: with the added text a case has the same outcome. `STEP=1` takes all cases. | the results of calls, which a backend compares |
| `test/cases/bytes.mjs` | the compiler of this repository with texts in UTF-8: a copy of the frontend or of a target with the frontend whose runtime text functions count bytes | |
| `test/cases/units.test.mjs` | the test: this compiler gives the same rows and the same program for every case with a character beyond ASCII, and with `EVERY_CASE` set for all cases. Both give modules, findings and wanted names in the same order. A number in UTF-16 is charged where the text is walked through, a pass walks through each text once, and a question for wanted modules only through the files that still want one ([part 1](01-source-to-signatures.md#2-base-and-source)) | |
| `test/cases/cases.test.mjs` | the test: every file is well formed, every case agrees with the current compiler and every call has its required outcome in the interpreter. No list names the cases, so a new one cannot be left out. | |

`current` checks a case without a backend. `compiler(api, emit)` of `current.mjs` also takes the function that emits a program. Checking once gives both the outcome for comparison and the program for emission. The program belongs to this project and this check. A check at a lower limit or with an added text cannot replace it.

### Building and checking test programs

The following paths are relative to `test/`. Keep the generators apart
from the models that predict their results.

| Area | Construction and comparison |
| --- | --- |
| Command | `cli/command/test/packages.mjs` runs `runningScenarios` and `libraryAndFailureScenarios`. The command fixtures in `cli/command/src/contract` separate module resolution (`modules.txt`) from native declarations and names (`names.txt`). |
| Evidence | In `cases/evidence/definitions.mjs`, `definitions` passes the declarations from `readDefinitions` to `formDefinitions`. In `owners/probes.mjs`, `probes` uses `readDeclarations` and `methodText` to make calls from the client declarations. |
| Source inputs | `fixtures/unit.ts` keeps the module path and file path together in `SourcePaths`. `syntax/tree.test.ts` checks each node with `checkNode`. `syntax/declarations.test.ts` uses `single` for one declaration. |
| Program | `program/bodies.mjs` starts `generate` with `createContext`. In `program/nesting.test.mjs`, `run` calls `createState` and `prepareRun`, runs the operations with `execute` and returns the result of `summarize`. |
| Program checks | `program/collections.mjs`, `constants.mjs`, `templates.mjs` and `prerequisites.mjs` group cases under `checkCollections`, `checkConstants`, `checkTemplates` and `checkPrerequisites`. In `program/typing`, `inference.mjs` separates domains and equations. `overloads.mjs` separates selection and specialization. |
| Ownership | `verify/bodies.mjs` generates statements and builds the body with `prepareDraft`, `passInputs` and `operationHandlers`. `verify/owners.mjs` predicts the outcome with `owners`. `verify/loan-bodies.mjs` supplies `generateLoans` and `verify/loan-runs.mjs` computes `lendings` independently. |
| Verification | `verify/draft.tsonic.ts` combines `handler` and `finalizer` in `protect`. `verify/model.tsonic.ts` records each `originPromise` through `addPromise`. `verify/check.mjs` compares the steps and exits of the checked body. |
| Evaluation | `evaluate/client/functions.tsonic.ts` groups the result type and passing mode in `functionResult`. `evaluate/client/parts.tsonic.ts` uses `otherElements` in `unpacksList`. `evaluate/limits.test.mjs` separates `valueActionCases` and `flowActionCases`. |
| Escapes | `escapes/led.mjs` builds the source in `text` from the chosen place and caller. `escapes/number-bounds.mjs` uses `randomFunctions`. `escapes/unions/bodies.mjs` separates `declaration` and `assignment`. |

### Cost on each target

Each backend builds the same five Tsonic libraries in `tests/cost`. The sources contain no timing code.

Build waits with the shared declaration and rules of `tick(): Task<void>`. The target supplies one scheduling turn per tick. It cannot fail or reenter and requires no particular thread. Use the same clock on both sides. Check the sum and the number of turns. With 100,000 inputs `asyncReady` gives each item without waiting, `asyncWaiting` waits on every 1,024th index starting at zero, and `bodyWaiting` waits on the same indices only for yielded items. These take 0, 98 and 65 turns respectively.

Compare delegation (`delegated`), recursive traversal (`tree`), passing a sequence by ownership (`passed`), taking it from a field (`stored`) and two calls of the generator (`repeated`). In the last pair stop the first traversal early, close it and consume the new sequence to exhaustion. Never rewind an instance. Keep all eight inputs here. A target owns only its native implementation, bindings and measurements.

A backend pairs each measured function with one written by hand in the target language.
Use the same inputs and check observable results. Match the checks on both sides
unless a recorded exception below specifies extra work. Each backend owns its measurements, limits and reasons in part 8 of its design.
Take 15 measurements per side under the same conditions. Exclude any warmup calls. Check the results.
Divide the best generated time by the best handwritten time, even if they came from different rounds.
The default limit is 1.1 times the handwritten time. A higher limit up to 1.5
needs a written reason beside the limit. A limit above 1.5 requires a recorded
decision explaining the extra work the operation must do compared with the
handwritten version. No time limit can exceed 3.0. A ratio above the applicable
limit is a defect. Preserve correctness and readability on both sides.

- On Rust and Mojo, record `asyncReady`, `asyncWaiting` and `bodyWaiting` without a time limit until the async sequence and waiting loop performance work. Keep all measurements, result checks and turn counts for these pairs.
- Reading JSON on JavaScript has a limit of 3.0. The native `JSON.parse`
  accepts duplicate names and spellings such as `1.0` for an integer.
  The typed reader must detect duplicates and check the original integer
  token before conversion. This exception applies only to reading.
- [CPU vectors on JavaScript](target-access/29-simd.md#4-representation-and-checks)
  have no time limit. Node supplies no native vector instructions for this API.
  Check the results of every operation.

The GPU library measures kernels separately.

The TypeScript project for the tests excludes these Tsonic inputs, as it does the programs with the
`.tsonic.ts` suffix. The file inventory check covers the five library sources, the clock declaration and its rules.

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

The caller supplies the public compiler functions as `api`. The target supplies the operations below. They may finish asynchronously. The runner owns the inputs, expectations, comparison, sampling and names of cases. An adapter never receives an expected answer. Construct an argument that needs a program type in a Tsonic caller shared by all targets. Never change a caller in response to a failed emission. Only the target chooses files of the output, links, representations of values and how many outputs fit in one build.

| Operation and inputs | Result | Excludes |
| --- | --- | --- |
| `emit(program, root, names)`, a checked program, index of the first root and names of called exports | an output for `runAll` or `{ failed }` with code and message. An output that `emitted.mjs` can load has `folder`, `exports` with `name` and `module`, and optionally `outcome(value)` to receive a task | checking the source again, choosing an expectation |
| `runAll(rows)`, rows of `name`, `calls` and `output`. Each call has only `call` and optional `with` | one array per row, in order. Each call gives `{}`, `{ gives }` or `{ throws }` as in [section 2](details/12-case-format.md#calls). A build failure or missing answer fails the test | retries with other expectations, counting a compiler failure as a thrown value |
| `emit(program, positions)`, `single(output)`, `check(output)` for `everyOutput` | output for these entry indices, whether entries need to be tried separately, and a problem text or null | changing entries to fit an output, executing the calls |
| `runProgram(files, inputs)`, paths and source texts of an application and its arguments | `{ code, output, errors }` with the exit code and the two streams. A failed build has no application result | deciding whether the exit is expected |
| `command(folder, words, options)`, a fresh package or an earlier step's folder, arguments and the environment and fault selected by the case | `{ code, output, errors }` of the invocation. The adapter supplies the command for the contract and for a real package, and the platform files and build line for the latter | parsing cases, deciding what changed or which failures count |

**A wait that actually suspends.** A single-source case with `"turn": true` gets one additional module, `turn.ts`, in the same package. Its source imports `later` from `"./turn"`, with a local name if needed. The module declares `export declare function later(): Task<void>;`. The named operation `later` takes no inputs, needs nothing, cannot fail or call back before returning and uses the current loop. Each adapter links it to a task that is still pending on return and completes in a later turn. It makes no promise about the order in which two such tasks finish. A program that needs an order has one task wait for the other. The same declaration and link serve generated programs. A case that only awaits an already completed task cannot require a suspension ([part 9](09-concurrency.md)).

One expected outcome applies to each shared case on every backend. Keep tests that depend on immediate closing of suspended tasks or target-specific release errors in the target suites. See [the test design](https://github.com/tsoniclang/tsonic/blob/main/compilers/js/design/lld/08-tests.md#3-shared-cases) for the division. Use `turn` wherever a test requires a real wait. A stand-alone call of a task belongs to the background on every target. Exercise it from a process entry so that the test can observe completion and uncaught errors. Include close before the first request in the shared cases. For a generator with no language input end, compare generated JavaScript to the unchanged native form byte for byte. Check the guarded case for cleanup exactly once before entry and for normal queuing after the first request.

The overload cases in `generics/arguments/calls` distinguish an expression, a read-only binding and a writable place offered to an exact value form and a generic mutable form. Preserve the ambiguity for the writable place and the diagnostic for a lone illegal grant.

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

### What the shared tests may read

The tests of this repository read no file outside it. A case that needs a
graph package, a grammar or an owner of values uses a fixture of this
repository, which is an ordinary package with names of its own. The
fixtures for generated programs are ordinary classes: an owner of a shared
value, a guard that ends with its scope and a container of owned items. So
these programs need no installed library and no target package, and each
compiler proves the behavior for classes that anybody could write. Tests of
our own library classes stay with the libraries. An architecture test
refuses a path of a test that leads out of the repository. Check file
imports, module-relative URLs and paths to fixture files at the same
point as test imports. A string containing a sample program is data.
Use the five sources under `test/project/reader` for the graph schema
and `test/project/grammar.tsonic.ts` for the slash factory. A damaged
schema is a change to a private copy of the fixture.

### Programs, generated sets and commands

Small exported functions, their calls, and refusals belong to the corpus. The shared applications in `tests/programs/applications/run.mjs` run without arguments. Each must exit with code 0, write its expected output exactly and leave the error stream empty. The command tests of a target check failures of a complete program. The inputs in `tests/programs/applications/<name>` are the source files (the suffix `.tsonic.ts` becomes `.ts` in a package) and `expected.txt`. The printing declaration in `tests/programs/applications/console.tsonic.ts` is shared by these programs. The target receives only the sources and arguments. It supplies a native operation for the declared `print(text: string)` that writes the text followed by one newline. Extra observations of a heap or an instrumented build are checked separately by that target. A trace records the order and number of releases. The target can check other properties of the same source, such as mappings and the representation of a value. The common comparison has one answer for every target. It cannot depend on a platform stack, a file name of the output or an order the language leaves open.

The runner of `test/cases/generated` uses the same checking, emission and execution for each named batch. Shared generators produce runnable programs that every target accepts, and the target suites test dropping a running task. The models and generators of [section 5](details/12-case-format.md#programs-that-are-made) stay in `test/escapes`. Record each seed and size, the numbers of programs, calls and refusals and the name and inputs of a difference. Keep explicit refusals, minimum numbers of accepted cases, reductions of failing examples and comparisons with the independent model as well as between twins. An absent result or an extra result fails. A large finite domain can be visited by a loop in the program. The expected values still come from the independent calculation.

A generated program can have one expected answer for each input, a predicate on its results, or other members of a group against which its results are compared. Use a predicate for a count that encodes all objects made and ended in a particular run. It must account for every object, including one ended twice. In the sets that intentionally include invalid programs the frontend judges the refusals independently. Count the refusals separately. A limit, a missing program without a diagnostic or an emitter failure is never such a refusal. A refused first member of a pair removes that pair from execution. If it is accepted, both members must give the result of the model for every input. Include a serial number where a generator reuses names.

In the corpus, use `record` and `notes` to observe the order of side effects at a boundary, including releases and failed operations. Check the log after the operation and before the next observation. Use Tsonic callers to create inputs containing loans, to consume sequences, to await tasks and to read from the actual caller’s storage. Make a wait with `turn` where the observation requires a suspended task. An adapter can also check the delivery, cancellation and worker protocols of its own platform. The language comparison uses none of those protocols.

The choices of constants cover both arms of a conditional, a missing value, a switch, an optional projection and a block result. Use the result after another call, in a loop, across a wait and through a function returning a loan, wherever the source form can carry that loan. Include numbers, text, records, lists, slices, unions, absence and functions. Derive the expected answers from the choices of the generator.

Each set sends its prepared programs to `runBatch` in the same runner as the corpus. The runner matches pending names against actual refusals of the target and delivers each call's answer once. Checking and selection of generated sources precede this step. The comparison uses the model or the other members of the group. A missing member cannot make its siblings appear equal.

The generated release trees, chains and four forms call record at each
end. An object keeps only its number for tracing. In the four forms,
record a birth as the negative number, an end as twice the number plus
one and an ordinary note as twice its value. Fold notes and ends in order
by multiplying by 31, adding the value and taking the remainder modulo
1000003. A flip adds 1 and tests whether the result is even. Read notes
and restore the same events for an intermediate observation. Drain them
at the end. Require one end for each birth, including each fresh Held made
by an explicit clone under part 26 §3. Check the running number and
the release counts with an independent model of the event stream.

Makers take no input. They return fresh values with [no loan source](../../../../../docs/language/OWNERSHIP.md#no-source).
Declare `f(): origins<T, never>` and `fresh(): origins<MakerView<T>, never>`
on the interface, each adapter and each concrete maker. Keep this promise
on callbacks that return the produced value. The caller can then release
the maker independently of its result.
A nested task or sequence must own its maker.
In shared, reproduce the construction of a value without keeping a loan
into another suspended call. A library client can repeat its Arc or Rc
handle to share the same object. Shared reads no client source and
assumes no installed package. For a possibly nullable element, remove
the last element by index after checking the length. Part 17 excludes
pop on such a list.

The four forms of a generic function are the generic and written versions, each with and without guards. Each accepted form must give the same trace with no live owners at the end. The forms of seed seven instead require `CLOSE01` for suspension during close. Each seed is a separate group.

Releases are compared with an order calculated from the construction of the value. Each step appends its number to a running hash, including the steps after a failure. The last failure is the one the caller sees. For nested values include clearing, removing, replacing and dropping. In all three sets the test boundary `started` takes the first item of a synchronous sequence and returns the suspended sequence. Releasing it runs its `finally`. This can fail even in a hook with no written operation that can fail. For long chains take both field orders for each of nine ways to own another node. Each chain runs once without errors and once with two. Each tree seed makes six trees with a mixture of fields. The full samples require multiple failures in more than fifty nested programs and more than forty trees.

The files by subject are:

- `test/cases/generated/run.mjs` schedules the sets and uses `runner.mjs`. `bodies.mjs`, `pairs.mjs`, `given-away.mjs`, `known-arms.mjs`, `conditions.mjs`, and `number-bounds.mjs` select the examples of section 5.
- In the same folder `releases.mjs` generates nested releases, `chains.mjs` chains and trees, and `written.mjs` generic functions paired with their written instances. `forms/bodies.mjs`, `forms/programs.mjs` and `forms/values.mjs` make the bodies, four forms, and types of another comparison of generic functions. `unions.mjs`, `inputs.mjs` and `numeric.mjs` cover uses of unions, inputs against constant evaluation and exact arithmetic.
- `tests/programs/applications/run.mjs` supplies each application's source files both to the target and to the structure test. The application sees `console.tsonic.ts` as `console.ts` and its own `NAME.tsonic.ts` files as `NAME.ts`. `cli/command/test/cases.mjs` reads and executes the steps of a command case, `tree.mjs` compares folders, and `faults.mjs` supplies faults for the file operations. [Part 21](../../../../../cli/command/design/21-command.md#10-tests) specifies what they prove.

Each target fixes a reproducible ordinary sample and provides the larger run for a release. Measure a set on a target before choosing its size. Count programs, calls and refusals per group before and after a move. Account for every difference and check that a deliberate mistake at the owning compiler operation fails the corresponding test.

### Evidence for a rule, a form and a target

The following checks are independent. An accepted source by itself proves that the compiler accepts it. Emitting an entry does not prove its result.

1. **Rules.** For each rule with an accepted case, `cases.test.mjs` requires a nonempty list of calls on an accepted case of that rule, a complete application that names the rule, or the reason described below. A complete application refers to a rule by the path and name of one of its accepted cases. The reader resolves that name to exactly one rule. A missing case or application is an error. A call or application must exercise the stated rule and have an independent expectation. Rules with refusals alone continue to require the specified findings.

   The map `applicationRules` in `tests/programs/applications/run.mjs` associates an application with the names of the accepted cases it exercises. Only an application in the set that all targets run can occur in the map. The comparison is by path and case name, independent of position or wording of a rule.
2. **Forms.** The same shared test for every backend compares the forms in the checked programs reached from the called entries with the compiler's closed sets of operations, statements, exits, conversions and types. Follow the bodies and the types used by those entries, including indirect calls and concrete instances. An unused declaration, an uncalled entry or an emitted file alone cannot give a mark. Derive the sets from the compiler's definitions. Adding an alternative must make the test fail until there is a program that exercises it. Do not keep a second list of alternatives in the test. A reached type must be closed. Check this before passing over type arguments such as a static value or a type constructor. An open `StaticCalculation` must fail that check. Its closed array supplies the evidence for the value type.
3. An unexecuted place is no defect by itself, and tests follow the [rule for required observations](../../../../../tests/TESTING.md).

**Internal errors.** A throw names the required state in its message. A state that a source, project, platform or limit can cause has its own outcome and a case. Treat a capacity that an input can exhaust as a limit. Never add a throw to avoid a case.

**Observations.** A refusal includes the code and the exact location. A call observes the effect, such as the remaining elements and removed value, independent copies after a list grows, the selected field and its neighbours, or a loop step that fails when a suspended generator is closed.

In `unions/never.json`, check an abrupt operand of a text join, an index and a built-in call. A removal from a list of `never` reaches its handler and leaves the destination unchanged. A removal from a list of integers returns its element. The form without an index can report that the list is empty. Also check a missing map value, an empty iteration, a shared handle, a list of tasks and an abrupt index of a split. Reaching an empty list does not reach the payload or wait for a task.

In a failed constructor, observe the [order of arrival](03-ownership.md#3-releases) when a write replaces a field on one path and initializes it on the other. Check a constructor where each path initializes a different pair of three fields before failure. In a constant, count the releases of initialized fields, a conditional local and the entries of a map after removal. When replacing a view behind an input, compare a loan through the input with one through a local name.

In a constant, check two calls of a lent declared function, spreading part of a list, the two halves of a split and removing and inserting the same map key again. Observe the old and new values and the count.

For positions compare two offsets of the same text. The result for a comparison with another text must distinguish failure from either truth value. Check parsing by observing the number or null for each text, including a signed value with leading zeros and an exponent out of range. Exercise both the type and the value lookup of a qualified name, including a module constant as a static argument, a missing export and a class behind a type-only import.

A method without a body in an external class cannot be private ([part 14](14-descriptions.md)).

For a split, check both lengths and the elements of the original storage after writing both halves. For a resize check the member of a union copied to each element. For a map check the count, keys and order after removal, clearing and reinsertion. Compare a pattern and its flags across forms. Check that a carriage return in a template contributes one line feed and cannot join a pair of surrogate escapes. Check abrupt operands of assignments, array literals, spreads, split positions, indexes and loop sources, including which effects happened before the abrupt exit.

For loops with suspension, combine waits at each pair of the source, test, body, advance and step that the form admits, then at all of them together. Include nested loops, exits on either side of a wait and waits in the body, handler and finalizer of a `try`. Exercise generators with yields and with yields and waits together, wherever closing permits them. Use a task that actually suspends. Check the order of the items, skipped rounds and the effects of cleanup.

**Loan crossings.** In `use(local, await step())` compare `const local = new P(1)` with an inline `new P(1)`. Accept both when the frame owns P and step cannot interfere. Accept a view of independently supported frame storage and a reassigned holder when every incoming grant qualifies. Reject an ordinary borrowed caller input, a branch with one unsupported grant and a callback that could replace the backing. Require SUSPEND03 for an unprotected crossing. Keep direct access conflicts at the conflicting operation.

Run with immediate and genuinely delayed delivery. Fail during preparation and delivery, close before use and keep a dependent read made only by cleanup. Count a computed index once. Include an external loan with and without a checked retention guarantee, a guard and a second wait while closing. Check exact live storage and rights, the same element after movement and one end per owner on each route. An undelivered argument remains with the preparer.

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

**Counting the forms of a call.** After all answers agree, the backend gives the shared check the names of the cases it ran. Require exactly the cases with calls. Compile the same sources with the test client and select only the names actually called in the first root. For one entry take only bodies marked for code by the selection of that entry. The test builds the forward edges from the public rows and the node numbers of [part 24](24-native-targets.md#2-selection). A call reaches its concrete instance, the suppliers of its function type or the implementations of the selected interface member. A release reaches its hook and the releases of its contents. Follow these edges from the entry. Merely making an arrow or an interface table gives no mark for a body. This measures static reach from real calls. It does not say which branch a particular argument took.

Read the operations of the root block in written order, the exit of each leave and the rule of each conversion. Follow slots, places, the result and their constituent types and fields. For written statements take the source body of the reached instance or closure in the syntax of the same project. Skip nested arrows until they are reached themselves. Text made during checking has no written statement in those input modules and gets no mark for one. Its reached operations count as usual.

Derive the alternatives of `Operation`, `Statement`, `Exit`, `Type`, the `Kind` values and the `ConversionRule` labels from their definitions. `OpenCompute` ends at instantiation and `Quoted` at evaluation (part 0). Neither belongs in a published body. The open and type-level shapes `Variable`, `SelfType`, `Application`, `Wildcard`, `ConstructorType` and `StaticValue` and their kinds are not runtime value types. In particular, a static argument inside a type does not become a second value of the program. Check that every such distinction still points to a real alternative, and that a new alternative fails without a witness.

### Declarations used by a library client

The scope of each reference library lists the declarations a client can use. Its running clients, including the generated ones, must use each exported function and overload, constructor, method, field and constant. Each public name leads to the declaration in its defining module. Several names of the same declaration need one use. The library records any gaps by declaration. A new gap fails the comparison, as does an entry that has acquired a use.

Starting at the application entry, `clientUses(program, client)` follows the application selection and visits the reached operations in written order in each closed body. A client call selects the declaration of the instance or external, or the requirement at the selected position of an interface. A call through an interface or a bound that selects its requirement uses that member. The class implementation needs its own client use. A read or write selects each field on its path and a module constant at its root. An actual client release step for a class uses its drop hook. Building a place for a release does not use its fields.

A use has the package instance, module and source position of the declaration, and for an interface the position of the requirement. A generic instance has the position of its declaration. A selected call in a reachable library body is marked indirect. This counts only for a declaration with an input containing a type that the library neither exports nor provides through any public declaration. This includes nested type arguments and applies to constructors and other functions alike. Only an actual type declaration in the library can establish a hidden input. A language type such as `Slice` or `owned` cannot, although its type argument can. The library adapter resolves names and re-exports in public modules, including public result types and fields, to decide which inputs meet this rule. Only the checked program selects the called declaration. A signature without a reachable call remains uncovered.

This measures presence in the checked bodies of clients that run and whose results are compared. A call in a branch counts even when that branch did not run. Imports, unused bodies and unresolved operations contribute nothing. In `test/program/corpus.test.mjs` a client selects one overload through an alias. The test compares direct uses separately from the one reachable call inside that overload. Neither set includes the unused overload. The same clients run on each target. Each reference library makes this comparison once for the suite.

### Language cases and library clients

A shared case can assume the closed language catalog. Test implicit
duplication with Copy, explicit duplication with Clone and receiver
syntax, and thread bounds with Send and Sync. Keep declarations that
hide a language name distinct from uses of the language operation.
Use the current names also in repeated source fragments and native
declarations. A project with explicit ambient modules keeps that list.
Import the language names it uses explicitly. Both ast and code require
the three graph bindings in their own source module. Keep the private
variant names of the graph contract. Each package that uses the graph
fixture imports its declarations through an ordinary module mapping.
A former Movable bound supplies no evidence. An unconstrained type
parameter still tests move and finish obligations. There is no arithmetic
mode on an expression. Ordinary integer arithmetic follows part 18.

A case that needs a library declaration belongs with that library.
Use its real imports and the same inputs, observable results or reason
for refusal. In particular, checked arithmetic uses common:checked.
Record the original group and case with each client. A displaced rule
with no current meaning has no replacement expectation. On any spelling
change, update the source ranges and excerpts together, including related
locations and generic applications. An empty result position in a list
of native statements is null under part 14.

For a generated comparison or a command scenario, keep the generator,
the independent calculation and the observations together. Its program
imports the ordinary declarations that it uses. A repetition of an owner
uses the clone receiver. A guard is a local whose ordinary drop releases
the lock. Check ordinary integer results in shared. The models for checked
addition, division, remainder and exponentiation use common:checked
with the library clients. Use the same language imports as a corpus program. A test of a library
rule itself belongs with its other clients.

In the thread demand cases keep the same path through a call, constructor,
generic bound or release. Invoking or ending a function or interface alone
adds no demand under part 9. Exercise the path with a program-thread
operation as well. Link SEND01 to that operation. An open owner in part 5
carries its finish duty to the closed use. Keep the open body and exercise
both a type without a duty and a type with a finish method. Point FINISH02
at the application and relate it to the end in the body.

Keep each thread rule with all its contrasting cases. Group owner bounds,
calls through bounds and the origins of a method's demand separately.
For transfer, group type applications, calls and releases, and suspension
with the loans that cross it. A quoted operation about inference uses only
language operations on its inferred input. When a test damages the slash
factory, keep the body well typed for a malformed signature. To test a
malformed offset, return a position inside a surrogate pair. This exercises
the factory error of [part 19](19-regular-expressions.md) directly.

Exercise part 26 §4 with a mutable receiver on a dereference, an index
and a projection below a field. Bind a mutable local to the projection
as well. Pair each use with a read-only base. Compare testing a saved
value with testing one projection and reading another. For missing native
thread or condition facts, distinguish an unavailable reader description
at the call from an incomplete authored declaration under part 14.
In cases of generic handles, state hidden storage separately from the
crossing policy. A list retains its elements. A device buffer retains
the elements that its indexed operations change. Keep the expected
crossing and device feature results independent of this evidence.

Keep the graph imports on requests and the program-thread operation in
the function reached by a quoted call. An interface test of failure must
reach an implementation that can throw. The interpreter supplies its own
error binding without changing the project's packages. Count a suspension
refusal once for each surviving slot at each wait.

Compare a zero-argument fixed array constructor only at zero length. Exercise the constant text choice here and its split and join
operations with the library clients.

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
| `public-contracts` | independent users of storage, copying, places, cursors, orders, receivers, suspension, profiles and providers |
| `records` | shapes, fields, parts, spread, sharing and loans |
| `results` | inference of result types, written results, calls and cycles |
| `slices` | views, loans, ends and splitting |
| `text` | characters, conversion, members, positions, templates and joining |
| `unknown` | a local class named Unknown |

Paths below are relative to `test/cases/corpus`. The programs of a file stand in the folder of the same name beside it ([format](details/12-case-format.md)), and the table does not list them. The limit of 20 files in a folder does not count them. A group can have files of its own and folders for larger subjects. A subject can have subfolders. Each file contains the rules for its named part of the subject. Select either the whole group or one path prefix. A comparison that names an intended difference gives its full path, including the subject even when the other entries in its list have the same group.

| Group and subject | Files |
| --- | --- |
| `arrays` | `binders.json`, `build.json`, `element-lifetimes.json`, `factory.json`, `literals.json`, `paths-in-programs.json`, `selection.json`, `static-collections.json`, `storage.json`, `whole-transfer.json` |
| `ast` | `arrow-code.json`, `arrows.json`, `not-shown.json`, `places.json`, `quoted-operations.json`, `references.json` |
| `classes` | `bound-methods.json`, `class-constants.json`, `classes.json`, `constructed-slots.json`, `constructor-access.json`, `declared-operators.json`, `declared-slot-identity.json`, `field-flow.json`, `field-storage.json`, `fields.json`, `hook-declarations.json`, `identity.json`, `methods.json`, `operator-slots.json`, `several-constructors.json`, `several-methods.json`, `under-construction.json` |
| `code` | `bounds.json`, `closed-inputs.json`, `effects.json`, `findings.json`, `later-values.json`, `quotes.json`, `reached.json`, `refused.json`, `requests.json`, `rounds.json`, `text-positions.json`, `text-values.json`, `texts.json`, `wrong-texts.json` |
| `interfaces` | `bound-arguments.json`, `bounds.json`, `choices-by-arm.json`, `choices.json`, `computed-objects.json`, `interface-duties.json`, `interfaces.json`, `mutable-place.json`, `selected-slot.json`, `through-values.json`, `values.json`, `views.json` |
| `limits` | `budgets.json`, `instances.json` |
| `lists` | `append-sources.json`, `elements.json`, `evaluation.json`, `exchange.json`, `extension.json`, `insert.json`, `literals.json`, `loans.json`, `operations.json`, `parts.json`, `release.json`, `spread.json`, `types.json` |
| `loops` | `cursors.json`, `do.json`, `evaluation.json`, `form.json`, `generator-suspensions.json`, `labels.json`, `lending.json`, `parts.json`, `sequences.json`, `suspensions.json`, `values.json` |
| `maps` | `generic.json`, `loans.json`, `types.json` |
| `public-contracts` | `storage.json`, `copy.json`, `places.json`, `cursor.json`, `orders.json`, `receivers.json`, `suspension.json`, `profile.json`, `providers.json` |
| `records` | `fields-in-programs.json`, `inputs.json`, `literals.json`, `part-calls.json`, `parts.json`, `places.json`, `refused-parts.json`, `shape-loans.json`, `shapes.json`, `shared-fields.json`, `spread.json` |
| `results` | `calls.json`, `circles.json`, `inferred.json`, `written.json` |
| `slices` | `ends-in-instances.json`, `loans.json`, `parts-and-splits.json`, `parts.json`, `types.json` |
| `syntax` | `arrays.json`, `arrow-endpoint.json`, `arrow-groups.json`, `bound-members.json`, `declarations.json`, `diagnostics.json`, `groups.json`, `import-aliases.json`, `incomplete-expressions.json`, `index-errors.json`, `keyword-names.json`, `left-out.json`, `member-names.json`, `names.json`, `operator-keys.json`, `recovery.json`, `source-surfaces.json`, `statement-operands.json`, `statements.json` |
| `text` | `characters.json`, `joining.json`, `members.json`, `numbers.json`, `places.json`, `templates.json` |
| `unions` | `advice.json`, `arms-that-end.json`, `closed-selection.json`, `coalesce.json`, `conditional-flow.json`, `copies.json`, `copy-on-membership.json`, `disjunctions.json`, `moved-arms.json`, `narrow-loans.json`, `never.json`, `null-results.json`, `open-parts.json`, `owners-in-another-union.json`, `switch.json`, `two-tests.json`, `type-tests.json`, `union.json`, `value-cases.json` |
| `unknown` | `values.json` |
| `arrays/index` | `evaluation.json`, `grants.json`, `reads.json`, `storage.json` |
| `closures/arrows` | `context.json`, `control.json`, `cuts.json`, `grants.json`, `inputs.json`, `instances.json`, `lexical.json`, `sizes.json`, `unions.json` |
| `closures/callbacks` | `class-substitutions.json`, `integers.json`, `retaining-conversions.json`, `persistent.json`, `retention.json`, `storage-substitutions.json`, `substitutions.json`, `views.json` |
| `closures/calls` | `arguments.json`, `callables.json`, `changing-functions.json`, `contextual-calls.json`, `inferred-results.json` |
| `closures/captures` | `enclosing-constants.json`, `iteration-counters.json`, `lifetimes.json`, `moving-copies.json`, `request-captures.json`, `variables.json` |
| `concurrency/async` | `arrows.json`, `background.json`, `generator-items.json`, `generators.json`, `methods.json`, `names.json`, `reach.json`, `task-name.json` |
| `concurrency/guards` | `lifetime.json`, `locks.json`, `resource-grants.json`, `storage-operands.json` |
| `concurrency/inputs` | `advice.json`, `authority.json`, `boundaries.json`, `closure-frames.json`, `evaluation.json`, `external-finish.json`, `own-inputs.json`, `unnamed-releases.json` |
| `concurrency/sequences` | `close-at-loop.json`, `close-at-yield.json`, `results-without-values.json`, `results.json`, `traversal.json` |
| `concurrency/threads` | `bound-calls.json`, `bounds.json`, `calls-and-releases.json`, `method-origins.json`, `one-thread.json`, `releases.json`, `suspension.json`, `transfer-bounds.json`, `transfer.json` |
| `concurrency/waiting` | `arrival.json`, `loans.json`, `loops.json`, `sequences.json`, `suspend.json`, `suspension.json`, `wait-and-close.json` |
| `constants/applications` | `calls.json`, `deferred.json`, `instances.json`, `places.json`, `results.json` |
| `constants/failure` | `evaluation-limits.json`, `failed-questions.json`, `later-failures.json`, `refused-constants.json`, `refused-projects.json`, `repeated-causes.json` |
| `constants/failure/cleanup` | `conditional.json`, `constants.json`, `inputs.json`, `requests.json` |
| `constants/narrowing` | `narrowed-inputs.json`, `patterns.json`, `tested-inputs.json`, `types-of-a-test.json`, `union-inputs.json`, `values-in-a-test.json` |
| `constants/requests` | `advice.json`, `comptime.json`, `dependencies.json`, `early-code.json`, `local-inputs.json`, `module-constants.json`, `order.json`, `program-initializers.json`, `question-locals.json` |
| `constants/values` | `calls.json`, `collections.json`, `captured-values.json`, `copied-values.json`, `moved-inputs.json`, `number-text.json`, `operations.json`, `paths.json`, `results.json`, `returned-receiver.json`, `text-costs.json`, `union-members.json`, `writable-arguments.json` |
| `failure/handlers` | `constructors.json`, `errors.json`, `facts.json`, `messages.json`, `paths.json`, `released-handlers.json` |
| `failure/releases` | `automatic.json`, `cleanup.json`, `failed-releases.json`, `open-releases.json`, `order.json`, `partial-fields.json`, `remaining-parts.json` |
| `failure/results` | `replaced-values.json`, `returned-before-handler.json`, `taken-inputs.json`, `waiting.json` |
| `functions/arguments` | `calls.json`, `entry.json`, `named-arguments.json`, `parameters.json`, `written-types.json` |
| `functions/control` | `branches.json`, `ended-returns.json`, `loops.json`, `program-exits.json`, `refused-in-loops.json`, `return-expressions.json` |
| `functions/overloads` | `literal-overloads.json`, `literal-ranking.json`, `resolution.json`, `slot-overloads.json` |
| `functions/remaining` | `arguments.json`, `choices.json`, `declared.json`, `refusals.json` |
| `functions/selection` | `cycles.json`, `loops.json`, `programs.json` |
| `functions/trial` | `effects.json`, `inference.json`, `overloads.json` |
| `generics/arguments` | `advice.json`, `aliases.json`, `annotation-types.json`, `calls.json`, `defaults.json`, `kinds.json`, `literal-arguments.json`, `type-constructors.json`, `union-arguments.json`, `wildcards.json` |
| `generics/bounds` | `capabilities.json`, `expanded-bounds.json`, `partitions.json`, `plain.json`, `shape-bounds.json`, `transfer-bounds.json` |
| `generics/constructors` | `bounds.json`, `container-classes.json`, `container-functions.json`, `findings.json`, `forms.json` |
| `generics/instances` | `captured-projection.json`, `claims.json`, `cleanup-methods.json`, `endless-types.json`, `identity.json`, `origins.json`, `places.json`, `program-bodies.json`, `proofs-of-bodies.json`, `reads.json`, `templates.json` |
| `generics/numbers` | `bounds.json`, `by-width.json`, `failures.json`, `known-members.json`, `matrix-selection.json`, `members.json`, `operators.json`, `tests.json`, `values.json` |
| `generics/static` | `arguments.json`, `class-sizes.json`, `combined-sizes.json`, `computed.json`, `conditional-sizes.json`, `domains.json`, `extremes.json`, `imports.json`, `initializers.json`, `integer-sizes.json`, `local-pattern-inputs.json`, `named-types.json`, `open-sizes.json`, `owner-sizes.json`, `owner-values.json`, `patterns.json`, `required-values.json`, `signatures.json` |
| `loans/access` | `advice.json`, `argument-order.json`, `begun-loans.json`, `broken-writes.json`, `changed-fields.json`, `compound.json`, `exclusive-access.json`, `filled-fields.json`, `permission.json`, `projections.json`, `read-before-change.json` |
| `loans/choices` | `absent-arms.json`, `chosen-inputs.json`, `constant-choices.json`, `null-loans.json` |
| `loans/origins` | `caller-storage.json`, `copied-inputs.json`, `exits.json`, `held-inputs.json`, `kept-inputs.json`, `loan-lifetimes.json`, `loan-sources.json`, `location-contracts.json`, `open-types.json`, `places.json`, `rebuilt-view.json`, `remaining-places.json`, `results.json`, `self-containing.json`, `through-fields.json`, `waiting-loans.json` |
| `modules/callbacks` | `given-functions.json`, `given-results.json`, `inputs.json`, `positions.json`, `returned-functions.json` |
| `modules/classes` | `arguments.json`, `class-heads.json`, `classes.json`, `conditions.json`, `interfaces.json`, `loans.json`, `owners.json`, `results.json` |
| `modules/descriptions` | `applied-externals.json`, `authored-inputs.json`, `body-conditions.json`, `contracts.json`, `described-inputs.json`, `examples.json`, `external-crossings.json`, `left-out-functions.json`, `left-out-members.json`, `libraries.json` |
| `modules/forms` | `classes.json`, `constant-forms.json`, `declarations.json`, `declared.json`, `imports.json`, `signatures.json`, `target-declarations.json`, `types.json`, `values.json` |
| `modules/attributes` | `places.json`, `requests.json` |
| `modules/kernels` | `barriers.json`, `calls.json`, `captures.json`, `features.json`, `storage.json` |
| `modules/names` | `aliases.json`, `all-names.json`, `binding.json`, `block-scopes.json`, `double-names.json`, `forwarded-exports.json`, `language-names.json`, `locals.json`, `missing-names.json`, `namespaces.json`, `resolution.json` |
| `modules/projects` | `bindings.json`, `entries.json`, `files.json`, `inputs.json`, `modules.json`, `packages.json`, `partial.json`, `reader.json`, `settings.json`, `structure.json` |
| `numbers/conversions` | `16-bits.json`, `32-bits.json`, `64-bits.json`, `8-bits.json`, `domains.json`, `floats.json`, `small-floats.json` |
| `numbers/expressions` | `arithmetic.json`, `core.json`, `literals.json`, `peers.json`, `power.json`, `steps.json`, `updates.json` |
| `numbers/floats` | `evaluation.json`, `operators.json`, `text.json` |
| `numbers/integers` | `bit-operands.json`, `operators.json`, `oracle.json`, `ranges.json`, `unsigned-shift.json` |
| `ownership/activation` | `begun-loans.json`, `callee.json`, `grants.json`, `hook-receivers.json`, `lent-values.json`, `owned.json`, `receiver.json`, `start.json` |
| `ownership/control` | `branches.json`, `conditions.json`, `departures.json`, `early-exits.json`, `jump-transfers.json`, `known-arms.json`, `loops.json`, `short-circuit.json` |
| `ownership/fields` | `calls.json`, `faults.json`, `grants.json`, `joins.json`, `loops.json`, `nested-fields.json`, `retry.json`, `whole.json` |
| `ownership/finish` | `edges.json`, `finishing.json`, `scope-ends.json`, `terminal-ownership.json`, `when-leaving.json` |
| `ownership/places` | `filled-places.json`, `held.json`, `idle-owners.json`, `reinstall.json`, `replace.json`, `replaced-values.json`, `roots.json` |
| `ownership/transfers` | `advice.json`, `backing.json`, `choice-fields.json`, `choices.json`, `fields.json`, `inputs.json`, `open-ownership.json`, `paths.json`, `refused-moves.json`, `signatures.json`, `transfer.json` |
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
| `concurrency/threads/transfer-bounds.json` | send and share bounds of tasks, views and protected state, and failed checked claims on classes |
| `constants/values/collections.json` | contents after copying, moving, removing, replacing a key or replacing the entire collection, including failure |
| `constants/values/number-text.json` | reading and writing numbers in the evaluator |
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
| `unions/value-cases.json` | [Part 20 section 5](20-records-and-patterns.md#5-switch) on flat switches with 1,000 integer cases and 1,000 text cases. Call each program at the first, middle, last and default arms. |

### Independent observations of public contracts

Apply [the package gates](details/package-gates.md#2-observations-and-mutations).
Use the ordinary case reader and comparison functions. Each observation
has a hand-written expected value, ordered trace or exact finding. The
checker, evaluator and target runners consume the same sources. Keep
target-only executions, platform refusals and link closure in the target
runs. An interpreter result cannot stand in for a writer run.

| File in `public-contracts` | Shared observation |
| --- | --- |
| `storage.json` | Live slots, moves, failed ends, holes, transfer and competing loans |
| `copy.json` | Explicit clone, partial growth, failure and retirement of committed owners |
| `places.json` | Base, key, writable projection, right operand and replacement in order |
| `cursor.json` | Cursor advance, break, failure, cleanup and conflicting access |
| `orders.json` | Closed atomic orders and the observed old value |
| `receivers.json` | Independently exported receiver, selected mode and evaluation count |
| `suspension.json` | Generic and nested values that leave or survive a suspension |
| `profile.json` | Explicit and implicit lookup, shadowing and selected literal grammar |
| `providers.json` | Native declarations, conditions, identity and demand |

In `test/architecture/target-reads.test.mjs`, compare the shared answers
and boundary diagnostics with the expected demand, origin, receiver mode,
native precondition and unique supply. Change one expectation or input at
a time. Detect each missing demand, stale origin, wrong mode, missing
condition and duplicate link. The case runner owns the five independent
mutations of execution, order and coverage described in its table above.

## [2. Format of a file](details/12-case-format.md#2-format-of-a-file)

## [3. Where the expectations come from](details/12-case-format.md#3-where-the-expectations-come-from)

## [4. The command](details/12-case-format.md#4-the-command)

## [5. What is no case](details/12-case-format.md#5-what-is-no-case)

## 6. Whole projects

The case and project runners check the same current language. Preserve every corpus source, call and expectation, including ownership codes and positions, closure programs, failure order, concurrency and invalid inputs. A missing or malformed project uses the contract of [part 11](11-interface.md). A compiler failure can never satisfy a refusal. Each backend owns its recorded command projects, settings, clients and expected outcomes. Run those with the backend suite. Shared does not interpret another repository’s corpus.

Pair acceptance with refusal, destination with ordered effects and normal execution with failed release and close. Include missing-case mutations in tests of verification and a wrong destination in a consumer test. Keep the expected trace independent of the implementation under test.

Read the same sources, roots, libraries and contracts for verification and measurement. Each named project has one form. For verification, `judge.mjs` asks the project’s `checkOutcome` about the frontend result before inspecting output and client status, then asks `checkRuns` about the results of successful clients, where the project supplies these checks. Measurement alone cannot certify a result.

### Files

| File in `tests/programs/comparisons` | Owns | Excludes |
| --- | --- | --- |
| `run.mjs` | the command and its arguments | |
| `catalog.mjs` | the groups of projects, choosing by name | the contents of a project |
| `cases.mjs`, `samples.mjs`, `compilers.mjs` | the projects of one group | compiling |
| `shapes.mjs` | programs that are written in any size | |
| `variants.mjs` | changes to source positions, byte budgets and module order | new outcomes inferred from a run |
| `observations.mjs` | checks of the current result against a case and its calls | interpretation of language rules |
| `interactions/*.json` | cases that compare two forms of a computation, using the format of section 2 | |
| `libraries/*.json`, `libraries/*.LICENSE`, `libraries/README.md` | small adaptations, their notices, versions, source hashes and input domains | third-party dependencies |
| `libraries.mjs`, `libraries/domains.mjs`, `libraries/sequences.mjs` | clients, independent calculations and the recorded digests of upstream results | network access |
| `closures.mjs`, `closure-results.json` | the generated source by seed, its required disposition and the expected answers for the four calls of each accepted seed | deriving expectations in a test run |
| `providers.mjs` | named functions and providers in the form of a project | |
| `current.mjs` | compiling a project with one kind of compiler: outcome, output, times | running the output |
| `execution/worker.mjs` | one process that compiles projects and runs their output, one line of JSON for each | comparing |
| `execution/workers.mjs` | reading one JSON result per LF, keeping Unicode separators in strings, and continuing after a missing or truncated result | |
| `execution/output.mjs` | the folder of a project, and the runs in it | |
| `execution/profile.mjs` | time by stage from the samples of the profiler | |
| `judge.mjs` | compare one project against its expected outcome, report a missing run or a compiler failure | alternative outcomes |
| `execution/report.mjs` | tables | |
| `runner.test.mjs` | catalog, present compiler, required outcomes and deliberate changes to them, measurement and execution controls | running the whole catalog |

### Errors on the way out

The last error leaves ([part 0](program/checked-program.md), section 5). If a body throws E and releases throw A and B in that order, the caller receives B. The cases check both the error and the order. Shared paths below are relative to `test/cases/corpus/failure`. Cases that observe immediate task or sequence cleanup are relative to `test/cases/failure` in `tsonic-mojo`.

| Files | Observation |
| --- | --- |
| Shared `releases/failed-releases`, `releases/order` | leaving a function, scope, loop or nested calls and releasing nested values |
| Shared `handlers/released-handlers`, `releases/open-releases` | reaching a handler only through a release, including for an open type |
| Library clients and Mojo `results/and-suspensions` | leaving after a suspension |
| Mojo `releases/after-a-finalizer`, `results/several-lost-results` | a finalizer prevents delivery of a result |
| Mojo `releases/hooks`, `releases/tasks`, `releases/many-owners` | an error leaves a cleanup method or a closing task, including through nested owners |

### A project

A project has the fields of a case as `test/cases/read.mjs` completes them (`modules`, `roots`, `library`, `maps`, `limits`), and:

| Field | Meaning |
| --- | --- |
| `name` | `group/name` |
| `exports` | names of the first root that the output has to export, or `{ roots }`: every function that these roots export |
| `worker` | whether the output is for a worker |
| `providers` | rows `{ source, symbol, specifier }` for a declaration and its named function in a native file |
| `files` | texts and bytes for the folder where the output is run. The output is in `out`. In a text, `./out/@entry` is the module of the first export. |
| `runs` | the arguments of Node for each run, one after the other |

Select the exports with Choices. Prepare the request once and resolve each selected provider id once against the source and symbol of its project link ([part 24, section 12](24-native-targets.md#12-one-link-for-each-function)). Supply these links in the target options when emitting the request.

| Group | Projects |
| --- | --- |
| `cases` | every case of the corpus. Its calls are one run. |
| `examples/main` | the program of `docs/examples`. Each handbook example is checked by the [handbook runner](10-self-build.md#5-handbook). |
| `closures` | Keep all 1,000 fixed seeds, including nested closures that read, change and take values. Require the expected acceptance or refusal per seed. For each accepted program compare all four calls, including changes through mutable inputs. |
| `compilers` | `frontend` and `backend` build the compiler alone or with the backend using current declarations. The built compiler must accept the sum program and diagnose the wrong operand. With the backend check the result of the translated sum. |

### Groups selected by name

These four groups run only when named. Neither the ordinary case reader nor `npm test` includes their programs. They use the same case format, project adapters and result comparison as the other groups.

| Name | What the project checks |
| --- | --- |
| `variants` | Add a comment with a non-BMP character and a CRLF to a single source. Shift expected source ranges in UTF-16 units, keep ranges inside generated text unchanged and use the ordinary byte budget for both texts. For a project with several modules, reverse their enumeration and leave names, roots, maps and contracts unchanged. |
| `budgets` | Give each changed single source one byte less. The first admission request must fail with the exact byte count, even for a source with a syntax error. |
| `interactions` | Check equivalent forms of calls, constants, narrowing and imports, and field restoration on different paths. |
| `libraries` | Run the examples and the bounded clients described in [the library inventory](../../../../../tests/programs/comparisons/libraries/README.md), including sequence closure at every prefix. |

A variant is made only from a case without its own limits, cuts or input errors. A prefix would change an initial byte order mark or hashbang, so such sources are left alone. A variant inherits the expectation of its original case with the specified changes of position. The one-byte-short project has its own expectation.

The catalog supplies an observation for every case, variant, budget, interaction and library client. Check each outcome, the results of calls in order and successful completion of every additional client. Time and scale do not run clients.

### The commands

```sh
node tests/programs/comparisons/run.mjs check [--list] CURRENT [NAME ...]
node tests/programs/comparisons/run.mjs time CURRENT [NAME ...]
node tests/programs/comparisons/run.mjs scale CURRENT [SHAPE ...]
```

`CURRENT` is the folder of a backend after its build.

**check.** Run the selected projects in a worker. For a case check the full outcome of section 2. Require successful output for every executable project, check every requested run and compare the results with the project’s independent expectations. For `closures` keep the reviewed answers by seed outside the generator. Fail on a missing or surplus expectation. For the example require a successful start. The compilers check their own clients as described above. A crash or missing result is a difference. Report it by project and continue with the remaining projects. Exit with status 1 on any difference.

Print counts by group and the time for checking and emission with the size of the output, including runtime files and excluding providers. `--list` includes each project. Keep the output for inspection.

A project with more than 100000 bytes of source is compiled three times in a process of its own, and the smallest times count. The others share a process and are compiled once, so their times are only useful as a sum.

`current(folder)` of `current.mjs` loads the package of a backend. `adapted(api, publish, project, links)` makes the same object from a compiler loaded another way, using the backend’s `prepared`, `providers` and `emitted` from `project` and, for a case that needs native test files, the backend’s `links`. The backend uses it to measure a compiler that wrote itself.

**time.** Compiles the ten largest accepted projects, or the named ones, and prints the time by stage. It uses the profiler of Node: a sample belongs to the first folder of a stage on its stack, seen from the running function. So the time that `base` or `types` needs for `verify` counts to `verify`. Garbage collection is a row of its own. An output module does not name its source. It belongs to the source file that declares all functions and classes in it; `profile.mjs` looks for it, and an ambiguous one goes to the file with the fewest other names. A name that was taken has a number at its end, for example `same_1`. So the table is right for a compiler that wrote itself too. The result is a measurement, and nothing decides anything with it.

**scale.** A shape is a function from a number to a program, for example `statements(n)`: one function with `n` statements. Each shape grows one dimension: modules, functions, statements, locals, branches, loops, nested calls, fields, methods, classes, instances, interface claims, union arms, loans, owned locals, constants, array elements, text, findings. Some grow two at once, for example `live(n)`: `n` locals that live across `n` branches. It is compiled with its own size and 2, 4 and 8 times of it. The table has the time for each size and the exponent of growth between the last two: 1 means that the time grows like the input. Above 1.3 the row is marked, and the stages with an exponent above 1.3 are named. Times below 20 ms are not judged.

## Tests by subject

Use the [part 0 control cases](program/releases.md#independent-tests) as independent fixtures. Include an error that reaches a catch only through cleanup, a failed close of a held request, a handoff between pause and close, distinct entry and execution failures, a field replacement retaining its rank and a read of a borrowed map entry in a finalizer. Compare the observable order to the expected trace.

For [prefix permission](program/checked-program.md#prefix-links) check the published answer and the execution separately. Each row is a required test. Use an ordinary text and a list with a whole first spread where applicable.

| Construction or path | Required observation |
| --- | --- |
| `s += x`, `s = s + x + y`, template beginning with s, `xs = [...xs, n]` | True on the first read. One evaluation per suffix and correct order. |
| `s = s + (p ? x : y)` | True on the one prefix. Only the selected suffix runs. |
| `s = p ? s + x : s + y` and `s = (p ? s : s) + x` | True separately on both supplying arms. Only one transfer at the final Replace. |
| `s = s + independent()` in a try whose catch reads s | True on success even if the call can fail. On failure the handler sees the original. |
| Repeated assignment in a loop to a local, field or stable indexed place | True on each eligible iteration. Evaluate the index once. |
| `s = s + await next()` on a private frame local | True across immediate and delayed delivery. Keep the prior value on failure and close. |
| `if (s !== null) s = s + "!"` for nullable text, and the nullable list counterpart | True from the active arm through owned Widen. Preserve the tag. |
| `out = out + (out === "" ? "" : ", ") + item` | True. Test the old text before choosing the separator. |
| `out += repeatFor(out.byteCount())`, `s = s + indentOf(s)` or `xs = [...xs, next(xs)]` with a call that only reads | True. Finish the read before Replace. Preserve any copy kept by a callback and detach if still shared. |
| A suffix may change, move or invalidate the place directly, by callback or through an unresolved alias | False. Preserve the earlier snapshot. |
| `s = s + s` or `xs = [...xs, ...xs]` | False. The second use reads the old value. |
| Same value but a different destination, saved index or active payload | False. Do not use equality of contents to prove identity. |

For a true answer measure work across doubled lengths with unique storage and one initially shared buffer. Check at most one detachment for that sharing, an unchanged alias, geometric capacity where controlled and linear total growth work. For false check ordinary native behavior without imposing a growth bound.

**Providers.** Stage the shared compiler from `compilers/shared` and each target from its own directory under `compilers` at the same revision. Stage every library from `libs` at the same revision for a comparison, including the JavaScript and native pairs in [part 21](../../../../../cli/command/design/21-command.md#release-archives). Compare installed package identities and inputs independently of repository names.

**Inventory boundaries.** The shared checks for npm dependencies and native sources cover the compiler, its tools and the launcher. Count the entire source tree except the independent project roots listed in `test/architecture/inventory.ts`. The libraries own `libs/`. Each target owns its exact root under `compilers/`. The shared checks include the bridge under `tools/bridge/`, including its dependency on the shared compiler and its example manifest. Match those paths from the repository root, including their descendants. A similar name, a new unassigned folder or a nested occurrence inside shared stays in scope. Apply the same boundary in Git and in a source snapshot. Each independent project checks its own inventory in full.

**Test declarations.** Type-check test clients strictly with the declarations in `test/fixtures/node.d.ts` for the Node operations they use. Load no ambient packages. Check every npm dependency of the compiler, bootstrap, build tools and launcher against its exact expected inventory.

**Native source.** Each project checks its native source with `checkNativeFiles(root, approved, remaining, separate)` from `test/architecture/native-files.mjs`. Only the shared check supplies the separate project roots. The two lists in `test/architecture/native-files.test.mjs` for the shared compiler are empty. A row names a relative path, physical line count and SHA-256 of the bytes. Approved rows also identify the joint decision of the project owner and both core reviewers. No C file can be approved. Remaining rows freeze existing unapproved files, including tests. Remove a row with its file or move it to approved after a decision. Never add to the remaining list. No unapproved source may ship.

`nativeFiles(root, separate)` lists the C#, Rust, Mojo and C files in a source checkout or source snapshot. Include tracked files and new source, excluding generated build output and installed packages. Compare both lists exactly, including empty files. Reject duplicates, missing decisions, links in place of source and changes even at equal length. Use a separately reviewed inventory as the expectation, never the result of the scan.

The structure check uses the same subject and size rules for source and test modules. In `tests/programs/comparisons/libraries` the license of an adapted program is a companion of that program. The companion and its JSON source form one unit. Each rule names its own tests. These are the other files of the same modules and the shared test clients. A client only constructs inputs or reads results. The test decides which result is required.

| Module | Tests or provides | Additional files |
| --- | --- | --- |
| `test/program` | construction, traversal and validation of a program | `test/program/bodies.mjs`, `test/program/build.mjs`, `test/program/client.tsonic.ts`, `test/program/collections.mjs`, `test/program/constants.mjs`, `test/program/corpus.test.mjs`, `test/program/nesting.test.mjs`, `test/program/prerequisites.mjs`, `test/program/templates.mjs`, `test/program/walk.test.mjs`, `test/program/walk.tsonic.ts` |
| `test/program/ownership` | checked loans, moves, releases and control flow | `test/program/ownership/constructor-origins.mjs`, `test/program/ownership/flow.test.mjs`, `test/program/ownership/flow.tsonic.ts`, `test/program/ownership/loans.edges.mjs`, `test/program/ownership/loans.test.mjs`, `test/program/ownership/loans.tsonic.ts`, `test/program/ownership/promises.test.mjs`, `test/program/ownership/promises.tsonic.ts`, `test/program/ownership/release-chain.test.mjs`, `test/program/ownership/projection.mjs`, `test/program/ownership/ways.tsonic.ts` |
| `test/project` | Resolve both forms of [class claims](09-concurrency.md#class-claims), check unused and generic declarations, independent conditional promises, method obligations, native handle wrapping, task name diagnostics and public capability equivalence across target files | `test/project/language-inputs.test.mjs`, `test/project/platform-engine.test.mjs` |
| `test/program/entry` | project inputs, external declarations, trusted class facts independent of requested bounds and native queries | `test/program/entry/ends.mjs`, `test/program/entry/externals.test.mjs`, `test/program/entry/externals.tsonic.ts`, `test/program/entry/native.tsonic.ts`, `test/program/entry/project.test.mjs`, `test/program/entry/project.tsonic.ts`, `test/program/entry/queries.test.mjs`, `test/program/entry/queries.tsonic.ts`, `test/program/entry/slow.tsonic.ts`, `test/program/entry/platform-contracts.mjs`, `test/program/entry/outside-slots.mjs` |
| `test/program/typing` | types and expressions exposed by a program | `test/program/typing/computed.mjs`, `test/program/typing/computed.tsonic.ts`, `test/program/typing/expressions.test.mjs`, `test/program/typing/expressions.tsonic.ts`, `test/program/typing/cursors.test.mjs`, `test/program/typing/inference.mjs`, `test/program/typing/instances.test.mjs`, `test/program/typing/instances.tsonic.ts`, `test/program/typing/known.test.mjs`, `test/program/typing/known.tsonic.ts`, `test/program/typing/literals.test.mjs`, `test/program/typing/literals.tsonic.ts`, `test/program/typing/members.test.mjs`, `test/program/typing/overloads.mjs` |
| `test/evaluate` | evaluation of hand-built programs, with scalar arithmetic and comparisons in `scalars.test.mjs` and storage operations in `operations.test.mjs` | `test/evaluate/account.test.mjs`, `test/evaluate/build.mjs`, `test/evaluate/calls.test.mjs`, `test/evaluate/departures.test.mjs`, `test/evaluate/letter-digest.mjs`, `test/evaluate/letters.test.mjs`, `test/evaluate/limits.test.mjs`, `test/evaluate/log.mjs`, `test/evaluate/operations.test.mjs`, `test/evaluate/owners.mjs`, `test/evaluate/ownership.test.mjs`, `test/evaluate/parts.test.mjs`, `test/evaluate/releases.test.mjs`, `test/evaluate/scalars.test.mjs`, `test/evaluate/unicode.test.mjs` |
| `test/evaluate/client` | rows and operations used to build interpreter inputs | `test/evaluate/client/bodies.tsonic.ts`, `test/evaluate/client/builder.tsonic.ts`, `test/evaluate/client/checked.tsonic.ts`, `test/evaluate/client/constants.tsonic.ts`, `test/evaluate/client/functions.tsonic.ts`, `test/evaluate/client/instances.tsonic.ts`, `test/evaluate/client/operations.tsonic.ts`, `test/evaluate/client/parts.tsonic.ts`, `test/evaluate/client/references.tsonic.ts`, `test/evaluate/client/releases.tsonic.ts`, `test/evaluate/client/session.tsonic.ts`, `test/evaluate/client/types.tsonic.ts` |
| `test/architecture` | structure, bootstrap, launcher and agreement between documents and code | `test/architecture/bootstrap.test.mjs`, `test/architecture/command.test.ts`, `test/architecture/declarations.ts`, `test/architecture/documents.test.mjs`, `test/architecture/inventory.ts`, `test/architecture/language.test.mjs`, `test/architecture/native-files.mjs`, `test/architecture/native-files.test.mjs`, `test/architecture/platform.test.mjs`, `test/architecture/rules.ts`, `test/architecture/seed.test.ts`, `test/architecture/structure.test.ts`, `test/architecture/structure.ts`, `test/architecture/unused.test.ts`, `test/architecture/unused.ts` |
| `test/types` | type identities, lookup, arithmetic and formation | `test/types/arithmetic.test.ts`, `test/types/faults.test.ts`, `test/types/formation.test.ts`, `test/types/numbers.test.ts`, `test/types/origin-projection.test.ts`, `test/types/records.test.ts`, `test/types/trial-storage.test.ts` |
| `test/escapes` | conditions for retaining values and loans | `test/escapes/function-holders.mjs`, `test/escapes/function-slots.mjs`, `test/escapes/number-bounds.mjs` |
| `test/escapes/open` | generic holders and open types | See the tests of the corresponding rule. |
| `test/escapes/threads` | transfer of values to threads | See the tests of the corresponding rule. |
| `test/escapes/unions` | ownership of the live arm under tests and writes | See the tests of the corresponding rule. |
| `test/verify/random` | generated bodies compared with the ownership model | `test/verify/random/loans.test.mjs`, `test/verify/random/owners.test.mjs`, `test/verify/random/protected.test.mjs`, `test/verify/random/suspensions.test.mjs` |
| `test/cases/comparison` | expected calls, refusals, limits and differences from case expectations | Case runner table above |
| `tests/programs/comparisons/execution` | processes, output, profiling and reports for project comparisons | Project comparison table above |
| `tests/cost` | Tsonic inputs for timed pairs on every target | Section 1 |
| `tests/programs/applications` | application runner and its shared console declaration | See the tests of the corresponding rule. |

## Regression checks

- Any change to acceptance, a diagnostic code or its position must agree with the owning rule and have an independent regression case. Never regenerate the expectation from the implementation under test.

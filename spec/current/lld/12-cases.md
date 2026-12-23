# 12. Cases of the language

[Design index](README.md) · [Interface of the compiler](11-interface.md) · [High-level design](../HLD.md)

A case is a program and what the language says about it: accepted, refused with these diagnostics, stopped by this limit, or not a valid project. A case is data. It does not use any object of a compiler, so the same case runs with the released compiler 0.2.0 and with the compiler of this repository.

The cases come from the tests of the frontend before the redesign. Those tests called functions that no longer exist.

## 1. Files

| File | Owns | Excludes |
| --- | --- | --- |
| `test/cases/corpus/<group>/<name>.json` | the cases about one subject | results that a compiler produced and nobody checked |
| `test/cases/read.mjs` | reading a file of cases, defaults, checking that a case is well formed | running |
| `test/cases/text.mjs` | text of a source from lines and repeated parts | |
| `test/cases/compare.mjs` | differences between an expectation and an outcome, as texts | |
| `test/cases/values.mjs` | arguments and results of calls, as a case writes them and as a JavaScript module has them | |
| `test/cases/limits.mjs` | the check that every lower limit refuses | |
| `test/cases/judge.mjs` | one case with one compiler: agrees, differs, not written yet | |
| `test/cases/emitted.mjs` | the folder for the output of a case, and running calls with the functions of an output | who made the output |
| `test/cases/released.mjs` | the functions of 0.2.0: project, outcome, output of a module | |
| `test/cases/current.mjs` | the functions of `index.ts` of this repository: project, outcome. A backend is an input. | a backend |
| `test/cases/intended.mjs` | names of the cases for which 0.2.0 gives another outcome on purpose, with the reason | differences that nobody decided |
| `test/cases/agreed.txt` | the names of all cases with which the current compiler agrees, one in each line, sorted | |
| `test/cases/run.mjs` | the command | |
| `test/projects` | the comparison of whole projects ([section 6](#6-whole-projects)) | |
| `test/cases/cases.test.mjs` | the test: every file is well formed, both lists name existing cases, and every name in `agreed.txt` still agrees | |

`released.mjs` and `current.mjs` make an object with the same two functions, `check(project)` and `call(project, calls)`. They are the only files that know a compiler.

`compiler(api, emit)` of `current.mjs` makes it from the functions of the frontend and of a backend. `emit(program, root, names)` writes the output for these exported functions of the module at the position `root`. It returns `{ folder, exports }` with the rows `{ name, module }` of the exported functions, or `{ failed }` with a text. `current` is the compiler without a backend. A backend imports the files of this folder and runs the same cases with its own `emit`, so this repository does not depend on it. `released.mjs` and `intended.mjs` are removed when no comparison with 0.2.0 is needed any more.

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

The name of a case is unique in its file. Its full name is `group/file:name`.

### Input

| Field | Meaning | If absent |
| --- | --- | --- |
| `source` | the text of the only module: `app`, `entry`, with the paths `entry.ts` and `src/entry.ts` | `modules` is present |
| `modules` | a list of `{ instance, module, logical, path, text or bytes, contract }`. `bytes` is base64, for texts that are not UTF-8. | `source` is present |
| `roots` | a list of `[instance, module]` | `[["app", "entry"]]` |
| `library` | `true` for a library | an application |
| `maps` | a list of `[instance, specifier, [instance, module]]` | none |
| `prelude` | `false` without the prelude | with it |
| `limits` | the limits that matter, by dimension | the limits of the command of 0.2.0, with 10000 diagnostics |

A text is a string, a list of lines, or `{ "parts": [...] }`. A part is a string or `{ "repeat": text, "times": n }`; `{i}` in the repeated text is the position of the repetition from 0, `{i+1}` a later number, and `{399-i}` a number that falls. A row of `modules` can also be `{ "repeat": module, "times": n }`, with the position in its texts. Large programs are written with parts.

A contract is `{ instance, module, revision, text, operations }`, with the words of section 3 of the interface design. `text` is absent if it is the text of the module.

### Expectation

A case has exactly one of these:

| Field | Meaning |
| --- | --- |
| `accepted` | `true`, or the list of exported names of the roots in the order of the program |
| `refused` | all diagnostics in their order |
| `limited` | `{ dimension }`, and `used` and `requested` for `modules`, `bytes` and `diagnostics`. `requested` is a text, because the number can be larger than 2^53. |
| `invalid` | `{ code, field, instance, module, path }` of the issue; absent fields are null |

A diagnostic has `code`, `start`, `end` and `related`. `module` is present if it is not the first root. `at` repeats the text between `start` and `end`, shortened with `…` after 40 characters, so that a reader does not have to count. The reader of the cases compares it with the source. `expected`, `actual`, `spelling` and `production` are present where the detail is part of the rule. A field that is absent is not compared, except `module` and `related`.

### Lower limits

`"cuts": ["work"]` in an accepted or refused case says: with any lower limit of this dimension the check stops with this dimension and gives neither a program nor diagnostics, and from the smallest sufficient limit on it gives the expectation. The runner finds the smallest sufficient limit. If it is at most 400, all lower limits are tried, otherwise 400 with equal distances and the last ones. The number itself is not part of a case, because each compiler counts its own steps.

### Calls

An accepted library can have `calls`. They run in their order in one instance of the module.

```json
"calls": [
  { "call": "divide", "with": [7, 2], "gives": 3 },
  { "call": "divide", "with": [7, 0], "throws": "ZeroDivisor" }
]
```

Numbers up to 32 bits and floats are JSON numbers. A 64-bit integer is `{ "integer": "9007199254740993" }`. A float that JSON has no number for is `{ "float": "NaN" }`, also `Infinity`, `-Infinity` and `-0`. A fixed array is a list. `throws` is the name of the fault as in [CONST04](07-evaluation.md), for example `ZeroDivisor`. A `void` result is absent. An object cannot be an argument: the program makes it. A result that depends on order is best a number or text that the program builds step by step.

The calls need a backend. The frontend alone has none, so its cases with calls agree in their check and the calls are counted as not run. The test of a backend runs the cases of `agreed.txt` that have calls and expects that all agree. For JavaScript this is `test/cases.test.mjs` in `tsonic-javascript`.

## 3. Where the expectations come from

The old tests ran completely with the compiler that they were written for. While they ran, each project and each value that a test read was recorded. All assertions held, so the recorded values are what the tests demanded. A test that only asked for "refused" now has code and position from the same run.

The calls are new. The old tests asserted rows of the checked program, for example that an operator is `Subtract` or that a call selected the second declaration. A call with a result shows the same choice from outside.

0.2.0 gives the expected result for each of these calls.

A case for which 0.2.0 differs is a finding. The expectation is not changed for it.

Where section 11 of the high-level design decides another outcome, the case expects the decided one, and `intended.mjs` names it for 0.2.0. A difference of the current compiler that section 11 does not decide keeps the expectation of the old test.

The four files `application`, `bodies`, `branches` and `expressions` of `test/check` were removed in an earlier step together with the stage they tested. Their programs are cases of `modules/entries` and `functions/branches`.

## 4. The command

```sh
node test/cases/run.mjs current [NAME ...]
node test/cases/run.mjs released PACKAGE [NAME ...]
node test/cases/run.mjs agree
```

A name selects a case, a file or a group. The first two print each difference and a table by group: agree, differ, not written yet. `Unimplemented` of the current compiler is "not written yet". The command ends with status 1 if a case differs that `intended.mjs` does not list, or if a listed case agrees with 0.2.0. `agree` adds the names of all cases that agree now to `agreed.txt`. It never removes a name: if one of them no longer agrees, it prints it and changes nothing.

`npm test` runs `cases.test.mjs`. Whoever finishes a part of the compiler runs `agree` and commits the longer list.

## 5. Tests that are no cases

Each program that an old test checked is a case, with the exceptions below. The rest of the table lists what an old test asserted about objects that no longer exist.

| Old test | Reason |
| --- | --- |
| all: rows of the checked program, for example the kind, type or operator of a use, the slot of a local, the exits of a scope | The checked program has no public rows (HLD section 6). What the program does is covered by calls. The rows of `Program` are tested in `test/program` and `test/verify`. |
| all: exact numbers of nodes and steps, and the operation and position in a limit | Each compiler counts its own steps. `cuts` says that every lower limit refuses. |
| `test/e2e/reader`: a reference from another program, of another kind or out of range (REF01 to REF04) | The codes are removed (HLD section 6). |
| `test/e2e/reader`: two orders of asking give the same rows | There are no rows to ask for. |
| `test/e2e/interface-values`: "interface delivery has one verified slot for each live supplier and no foreign claim" | The program is the one of the rule before it. The slots are internal. |
| `test/e2e/matrix-selection`: "the matched wrapper reaches two concrete instances" | The program is the one of the rule before it. The result of the product is a call. |
| `test/checked/closure`: "published checked bodies survive changes to the original source buffer" | A test of JavaScript memory. `test/project/input.test.ts` shows that a buffer is not needed after its text is decoded. |
| `test/contracts/traversal`: "each public outcome grants exactly its own payload", and the complete dump of the graph | The outcome is one object with fields, and the graph is internal. The project of the dump is a case. |
| `test/contracts/javascript`: 105 projects with an object that no function returned, a copy, a wrong number of arguments or a detached buffer, and 11 such mappings | The functions take texts and numbers ([interface](11-interface.md), section 2). `test/project/input.test.ts` has the wrong values that a caller can still pass. |
| `test/contracts/external-contracts`: 5 contracts with a word or an offset of the wrong JavaScript type | The same: `test/project/input.test.ts` has them for the new functions. |
| `test/contracts/javascript`: "copied and wrong-domain references …", "prelude choice is Boolean and clients cannot forge …" | References are gone. The flag is tested in `test/project/input.test.ts`. |
| `test/contracts/direct`: the functions of the interface of 0.2.0 | `test/public/check.test.mjs` tests the new ones. A private module of another package is refused in `modules/modules`. |
| `test/contracts/isolated`: the check without globals of Node | It is no case. It is `test/public/isolated.test.mjs` now. |
| `test/contracts/isolated`: the first unpaid request of all ten limits, in two processes | `limits/budgets:accepted-program` and `refused-program` cut all ten limits. The request is not compared. |
| `test/contracts/declarations`: 27 uses of the types of the old reader | The types are gone. The other 5 are in `test/public/declarations.test.mjs`. |
| `test/project/node`: "reads files in supplied order …", "returns the first missing file as a read failure" | The compiler reads no files. The command does it, in `tsonic-javascript`. |
| `test/reader`, `test/contracts/record-projects.mjs`, `test/fixtures/consumer.ts`, `files.ts` and `marked.ts` | Helpers of the removed tests. |

## 6. Whole projects

The cases compare what the language says about small programs. A second command compares two compilers on whole projects: 0.2.0, and a compiler with the present interface and a backend. It also measures them. It is used until no comparison with 0.2.0 is needed.

### Files

| File in `test/projects` | Owns | Excludes |
| --- | --- | --- |
| `run.mjs` | the command and its arguments | |
| `catalog.mjs` | the groups of projects, choosing by name | the contents of a project |
| `cases.mjs`, `recorded.mjs`, `samples.mjs`, `tsumo.mjs`, `compilers.mjs` | the projects of one group | compiling |
| `shapes.mjs` | programs that are written in any size | |
| `providers.mjs` | contracts and providers in the form of a project | |
| `command.mjs` | a project from the arguments and files of the command of a backend | |
| `released.mjs`, `current.mjs` | compiling a project with one kind of compiler: outcome, output, times | running the output |
| `worker.mjs` | one process that compiles projects and runs their output, one line of JSON for each | comparing |
| `workers.mjs` | starting it, and going on after a project that ended the process | |
| `output.mjs` | the folder of a project, and the runs in it | |
| `profile.mjs` | time by stage from the samples of the profiler | |
| `judge.mjs` | two results: agree, intended, differ, not written yet, not comparable | |
| `intended.mjs` | names of projects with an intended difference and the reason. Names of `test/cases/intended.mjs` count as well. | |
| `report.mjs` | tables | |
| `projects.test.mjs` | the test of the parts that need no compiler, and of a small project with the frontend | the comparison itself, which takes minutes and needs 0.2.0 |

### A project

A project has the fields of a case as `test/cases/read.mjs` completes them (`modules`, `roots`, `library`, `maps`, `prelude`, `limits`), and:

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
| `recorded` | the programs in `test/replay/corpus` of the backend, with their clients |
| `handbook` | the samples of `docs/handbook` that compile or are refused, and the program of `docs/examples` |
| `tsumo` | Tsumo, if its folder is given. The run makes the sites of its examples and prints a digest of each file. |
| `compilers` | `frontend` and `backend`: the sources of this repository, and these with the sources of the backend. The run checks a small program with the compiler that came out, and the backend translates it. |

### The commands

```sh
node test/projects/run.mjs compare [--tsumo FOLDER] [--list] RELEASED CURRENT [NAME ...]
node test/projects/run.mjs time [--tsumo FOLDER] CURRENT [NAME ...]
node test/projects/run.mjs scale CURRENT [SHAPE ...]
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
| intended | a difference that is listed |
| differ | any other difference, also if a compiler fails with an internal error |
| not written yet | the frontend stopped with `Unimplemented`. This is no difference. |
| not comparable | 0.2.0 failed, so there is nothing to compare with |

The command prints each difference, then a table by group with the five numbers. A second table has for the projects that both compiled: time of the check, time of the emission, bytes of the output, each for 0.2.0, for the new compiler, and their quotient. `--list` prints this for each project. The output is all modules and the runtime files beside them, without the files of providers. The status is 1 if a project differs.

A project with more than 100000 bytes of source is compiled three times in a process of its own, and the smallest times count. The others share a process and are compiled once, so their times are only useful as a sum.

**time.** Compiles the ten largest accepted projects, or the named ones, and prints the time by stage. It uses the profiler of Node: a sample belongs to the first folder of a stage on its stack, seen from the running function. So the time that `base` or `types` needs for `verify` counts to `verify`. Garbage collection is a row of its own. An output module does not name its source. It belongs to the source file that declares all functions and classes in it; `profile.mjs` looks for it, and an ambiguous one goes to the file with the fewest other names. The result is a measurement, and nothing decides anything with it.

**scale.** A shape is a function from a number to a program, for example `statements(n)`: one function with `n` statements. Each shape grows one dimension: modules, functions, statements, locals, branches, loops, nested calls, fields, methods, classes, instances, interface claims, union arms, loans, owned locals, constants, array elements, text, findings. Some grow two at once, for example `live(n)`: `n` locals that live across `n` branches. It is compiled with its own size and 2, 4 and 8 times of it. The table has the time for each size and the exponent of growth between the last two: 1 means that the time grows like the input. Above 1.3 the row is marked, and the stages with an exponent above 1.3 are named. Times below 20 ms are not judged.

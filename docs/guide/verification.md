# Checking the compiler

[Documentation](../README.md) / [Rebuilding](rebuild.md) / [Required observations](../../spec/current/TESTING.md)

This page lists the checks and what each of them can show. The [design of the cases](../../spec/current/lld/12-cases.md) describes the files.

## Checks of this repository

`npm test` builds the compiler with the released version 0.2.0 and runs all of these:

| Folder | What it checks |
| --- | --- |
| `test/architecture` | which folder may import which, the length and the inputs of functions, the forms of code that the design rules out, names that nothing uses, and that every file of the design exists |
| `test/cases` | the case corpus: programs with the outcome that the language requires. Every case has to agree with the compiler. |
| `test/binding`, `test/model`, `test/platform`, `test/signatures`, `test/syntax`, `test/types` | the stages up to the types of declarations, called directly |
| `test/program` | lowering and the driver: the operations of a body in order, instances, constants, limits |
| `test/verify` | the ownership rules on random bodies, compared with a small reference model in the test |
| `test/escapes` | generated programs and their controls for loans, transfers, failures and cleanup |
| `test/evaluate` | the interpreter: numbers, places, releases, failures |
| `test/project`, `test/public` | input of a project, the interface for JavaScript, the package without this repository |
| `test/comparisons` | the parts of the comparison of whole projects |

A case is a program and its outcome: accepted, refused with these codes at these places, or stopped by a limit. The corpus runs with any compiler that has one of the two interfaces:

```sh
node test/cases/run.mjs current                 # the compiler in dist
node test/cases/run.mjs released PACKAGE        # 0.2.0 in the folder PACKAGE
```

`test/cases/comparison/intended.mjs` names the cases for which 0.2.0 has another outcome, each with its reason.

## Checks with a backend

The tests of [`tsonic-js`](https://github.com/tsoniclang/tsonic-js) take the same corpus, emit every accepted case that has calls, and run the calls in Node. They also run programs with workers, locks, tasks and external functions.

The comparison of whole projects checks, emits and runs each project with two compilers and compares outcome, findings, output and errors:

```sh
node test/comparisons/run.mjs compare RELEASED CURRENT
node test/comparisons/run.mjs time CURRENT
node test/comparisons/run.mjs scale CURRENT
```

`RELEASED` is the folder of the package 0.2.0, `CURRENT` the folder of a backend after its build. The projects are the corpus, recorded programs, the samples of the handbook, and the compiler itself.

### Optional projects

Select one or more of these groups by name. Running the command without names leaves them out, as does `npm test`.

```sh
node test/comparisons/run.mjs compare RELEASED CURRENT variants budgets
node test/comparisons/run.mjs compare RELEASED CURRENT interactions libraries
node test/comparisons/run.mjs compare RELEASED CURRENT libraries/ms
```

- `variants` adds Unicode text and a CRLF before the source or changes the order of the modules. Each diagnostic must still point to the same text. The client calls the emitted functions with the original arguments.
- `budgets` allows one byte less than each changed source needs and checks the exact refused request.
- `interactions` compares equivalent callback types, compile-time and ordinary calls, ways of handling absence and generic re-exports. It also checks restoring a moved field across a branch.
- `libraries` runs [nine bounded adaptations](../../test/comparisons/libraries/README.md). The results of the original packages were recorded once. Checking the examples and the larger domains works offline.

The present compiler must also meet the written expectations. A wrong result shared by both compilers fails the comparison.

## The compiler as its own input

The compiler emits itself, and the result does it again. From the first text of the current compiler on, all files must stay equal in every byte. [Rebuilding](rebuild.md) has the commands. Equal files do not show that the output is right, so the emitted compiler also runs the corpus.

## Known limits

- **Workers.** [Only documented handles](../handbook/javascript/embedding.md#use-the-same-output-in-workers) with transferable payloads can move between agents running the same build. Mutexes need a supported fixed layout. A receiver that dies before releasing a transferred owner leaks it. Cloning a raw interface value can silently discard methods and cleanup.
- **Platform.** The complete tests run on Linux x64.
- **Origins.** A generic [pair with ambiguous inputs](../handbook/ownership/views.md) needs explicit field origins. A returned callable or interface may retain an input. Use `owned<boolean>` for the flag of a factory when its result must be independent.
- **Fixed arrays.** The compiler refuses implicit and explicit copies of an array.

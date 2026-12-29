# Checking the compiler

[Documentation](../README.md) / [Rebuilding](rebuild.md) / [Required observations](../../tests/TESTING.md)

This page lists the checks and what each of them can show. The [design of the cases](../../tests/TESTING.md) describes the files.

## Checks of this repository

Run `npm test` at the repository root. It checks formatting, builds the shared compiler with release 0.2.0, runs the shared suite and checks the design. The folders below are relative to `compilers/shared`.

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

Each case specifies whether the compiler must accept the program, refuse it at particular locations or stop at a limit. Run the corpus from `compilers/shared` with the compiler in `dist`.

```sh
node test/cases/run.mjs current
```

## Checks with a backend

The tests of [`tsonic-js`](https://github.com/tsoniclang/tsonic/tree/main/compilers/js) take the same corpus, emit every accepted case that has calls, and run the calls in Node. They also run programs with workers, locks, tasks and external functions.

Run the [project runner](../../tests/programs/comparisons/run.mjs) from the repository root. It checks each case against its own expectations. For an executable project it also runs the clients and checks their answers.

```sh
node tests/programs/comparisons/run.mjs check CURRENT
node tests/programs/comparisons/run.mjs time CURRENT
node tests/programs/comparisons/run.mjs scale CURRENT
```

`CURRENT` names the built JavaScript backend. The projects are the corpus, 1,000 generated closure programs, the example under `docs/examples` and the compilers themselves. The JavaScript target checks its own recorded programs. The handbook has a separate runner.

### Optional projects

Select one or more of these groups by name. Running the command without names leaves them out, as does `npm test`.

```sh
node tests/programs/comparisons/run.mjs check CURRENT variants budgets
node tests/programs/comparisons/run.mjs check CURRENT interactions libraries
node tests/programs/comparisons/run.mjs check CURRENT libraries/ms
```

- `variants` adds Unicode text and a CRLF before the source or changes the order of the modules. Each diagnostic must still point to the same text. The client calls the emitted functions with the original arguments.
- `budgets` allows one byte less than each changed source needs and checks the exact refused request.
- `interactions` compares equivalent callback types, compile-time and ordinary calls, ways of handling absence and generic re-exports. It also checks restoring a moved field across a branch.
- `libraries` runs [nine bounded adaptations](../../tests/programs/comparisons/libraries/README.md). The results of the original packages were recorded once. Checking the examples and the larger domains works offline.

A missing client result or a difference from the written expectation fails the check.

## The compiler as its own input

The compiler emits itself, and the result does it again. From the first text of the current compiler on, all files must stay equal in every byte. [Rebuilding](rebuild.md) has the commands. Equal files do not show that the output is right, so the emitted compiler also runs the corpus.

## Known limits

- **Workers.** [Only documented handles](../handbook/javascript/embedding.md#use-the-same-output-in-workers) with transferable payloads can move between agents running the same build. Mutexes need a supported fixed layout. A receiver that dies before releasing a transferred owner leaks it. Cloning a raw interface value can silently discard methods and cleanup.
- **Platform.** The complete tests run on Linux x64.
- **Origins.** A generic [pair with ambiguous inputs](../handbook/ownership/views.md) needs explicit field origins. A returned callable or interface may retain an input. Use `owned<boolean>` for the flag of a factory when its result must be independent.
- **Fixed arrays.** The compiler refuses implicit and explicit copies of an array.

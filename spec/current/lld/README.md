# Low-level design

The [high-level design](../HLD.md) says what the compiler consists of. These files say how each part is built. A file is written and agreed before the code of its part.

| Part | Contents | File | State |
| ---: | --- | --- | --- |
| 0 | core and `Program`: the types between all later stages and the backends | [00-core-and-program.md](00-core-and-program.md) | agreed |
| 1 | base, source, diagnostics, syntax, names, types, signatures | [01-source-to-signatures.md](01-source-to-signatures.md) | agreed |
| 2 | functions, numbers, strings, locals, branches, loops | [02-functions.md](02-functions.md) | agreed |
| 3 | classes, moves, copies, borrows, origins, releases | [03-ownership.md](03-ownership.md) | agreed |
| 4 | unions, narrowing, coalescing, fixed arrays | [04-unions.md](04-unions.md) | agreed |
| 5 | generics, interfaces, instances, overloads, operators | [05-generics.md](05-generics.md) | identity and specialization agreed, selection and delivery in review |
| 6 | closures, retention | [06-closures.md](06-closures.md) | agreed |
| 7 | constants and compile-time evaluation | [07-evaluation.md](07-evaluation.md) | interpreter agreed, driver not written yet |
| 8 | failure, protected regions, finish | [08-failure.md](08-failure.md) | in review |
| 9 | tasks, sequences, locks, `using`, thread transfer, external modules | [09-concurrency.md](09-concurrency.md) | in review |
| 10 | the compiler compiles itself | [10-self-build.md](10-self-build.md) | in review |
| 2 | what a caller of the compiler uses: project, result | [11-interface.md](11-interface.md) | in review |
| | programs with their expected outcome, for every compiler | [12-cases.md](12-cases.md) | in review |
| | JavaScript tree, printer, runtime, project | `docs/design/output.md` in tsonic-javascript | |

## Contents of a file

1. Files, with one line each: what the file owns and what it must not do.
2. Data types with their fields.
3. Main functions with inputs and outputs.
4. The language rules that the part decides, with their codes.
5. Tests.
6. Open questions.

A file does not repeat the high-level design. It stays short enough to be read before a review.

## Changing the design

Work that does not fit the design stops. The design is changed in a commit of its own that gives the reason, the change is agreed, and then the code is finished. In a review, code that differs from the design is a defect.

# Low-level design

The [high-level design](../HLD.md) says what the compiler consists of. These files say how each part is built. A file is written and agreed before the code of its part.

| Part | Contents | File | State |
| ---: | --- | --- | --- |
| 0 | core and `Program`: the types between all later stages and the backends | [00-core-and-program.md](00-core-and-program.md) | agreed |
| 1 | base, source, diagnostics, syntax, names, types, signatures | [01-source-to-signatures.md](01-source-to-signatures.md) | agreed |
| 2 | functions, numbers, strings, locals, branches, loops | [02-functions.md](02-functions.md) | agreed |
| 3 | classes, moves, copies, borrows, origins, releases | [03-ownership.md](03-ownership.md) | agreed |
| 4 | unions, narrowing, coalescing, fixed arrays | [04-unions.md](04-unions.md) | agreed |
| 5 | generics, interfaces, instances, overloads, operators | [05-generics.md](05-generics.md) | agreed |
| 6 | closures, retention | [06-closures.md](06-closures.md) | agreed |
| 7 | constants and compile-time evaluation | [07-evaluation.md](07-evaluation.md) | agreed |
| 8 | failure, protected regions, finish | [08-failure.md](08-failure.md) | agreed |
| 9 | tasks, sequences, locks, `using`, thread transfer, external modules | [09-concurrency.md](09-concurrency.md) | agreed |
| 10 | the compiler compiles itself | [10-self-build.md](10-self-build.md) | agreed |
| 2 | what a caller of the compiler uses: project, result | [11-interface.md](11-interface.md) | agreed |
| | programs with their expected outcome, for every compiler | [12-cases.md](12-cases.md) | agreed |
| | modules, files of a target, libraries, building | [13-modules.md](13-modules.md) | agreed; imports, collecting and the names of the language are built |
| | what a target tells the checker about a library | [14-descriptions.md](14-descriptions.md) | agreed; functions and constants are built |
| | loops over values, async methods and generators, the text of an error, unknown values | [15-iteration-and-async.md](15-iteration-and-async.md) | agreed; built |
| | our libraries, ambient modules | [16-our-libraries.md](16-our-libraries.md) | agreed, not built |
| | arrays, lists and slices | [17-arrays.md](17-arrays.md) | agreed; built, without `split` |
| | text, maps and sets | [18-text-and-maps.md](18-text-and-maps.md) | agreed; built |
| | regular expressions | [19-regular-expressions.md](19-regular-expressions.md) | agreed; the frontend is built, JavaScript is not |
| | records, shapes, `switch`, destructuring, inferred results | [20-records-and-patterns.md](20-records-and-patterns.md) | approved; steps 1 and 2 and inferred results built, patterns not yet |
| | the command line | [21-command.md](21-command.md) | approved; `check`, `build` and `new` built for JavaScript |
| | JavaScript tree, printer, runtime, project | `docs/design/output.md` in tsonic-js | |
| | reading npm packages | `docs/design/libraries.md` in tsonic-js | first part built |

## Contents of a file

1. Files, with one line each: what the file owns and what it must not do.
2. Data types with their fields.
3. Main functions with inputs and outputs.
4. The language rules that the part decides, with their codes.
5. Tests.
6. Differences from version 0.2.0, if there are any.

A file does not repeat the high-level design. It stays short enough to be read before a review.

## Changing the design

Work that does not fit the design stops. The design is changed in a commit of its own that gives the reason, the change is agreed, and then the code is finished. In a review, code that differs from the design is a defect.

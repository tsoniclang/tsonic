# Low-level design

The [high-level design](../HLD.md) says what the compiler consists of. These files say how each part is built. A file is written before the code of its part.

| Part | Contents | File | State |
| ---: | --- | --- | --- |
| 0 | core and `Program`: the types between all later stages and the backends | [00-core-and-program.md](00-core-and-program.md) | built |
| 1 | base, source, diagnostics, syntax, names, types, signatures | [01-source-to-signatures.md](01-source-to-signatures.md) | built |
| 2 | functions, numbers, strings, locals, branches, loops | [02-functions.md](02-functions.md) | built |
| 3 | classes, moves, copies, borrows, origins, releases | [03-ownership.md](03-ownership.md) | built |
| 4 | unions, narrowing, coalescing, fixed arrays | [04-unions.md](04-unions.md) | built |
| 5 | generics, interfaces, instances, overloads, operators | [05-generics.md](05-generics.md) | built |
| 6 | closures, retention | [06-closures.md](06-closures.md) | built |
| 7 | constants and compile-time evaluation | [07-evaluation.md](07-evaluation.md) | built |
| 8 | failure, protected regions, finish | [08-failure.md](08-failure.md) | built |
| 9 | tasks, sequences, locks, `using`, thread transfer, external modules | [09-concurrency.md](09-concurrency.md) | built for JavaScript and Mojo |
| 10 | the compiler compiles itself | [10-self-build.md](10-self-build.md) | built |
| 11 | what a caller of the compiler uses: project, result | [11-interface.md](11-interface.md) | built for JavaScript and Mojo |
| 12 | programs with their expected outcome, for every compiler | [12-cases.md](12-cases.md) | built |
| 13 | modules, files of a target, libraries, building | [13-modules.md](13-modules.md) | built for JavaScript and Mojo |
| 14 | what a target tells the checker about a library | [14-descriptions.md](14-descriptions.md) | shared contract and JavaScript and Mojo readers within their [documented limits](14-descriptions.md#11-what-is-built-and-what-a-target-needs) |
| 15 | loops over values, async methods and generators, the text of an error, unknown values | [15-iteration-and-async.md](15-iteration-and-async.md) | built for JavaScript and Mojo |
| 16 | our libraries, ambient modules | [16-our-libraries.md](16-our-libraries.md) | JavaScript reference packages, partial Mojo packages |
| 17 | arrays, lists and slices | [17-arrays.md](17-arrays.md) | built for JavaScript and Mojo |
| 18 | text, maps and sets | [18-text-and-maps.md](18-text-and-maps.md) | built for JavaScript and Mojo |
| 19 | regular expressions | [19-regular-expressions.md](19-regular-expressions.md) | built for JavaScript and Mojo |
| 20 | records, shapes, `switch`, destructuring, inferred results | [20-records-and-patterns.md](20-records-and-patterns.md) | built for JavaScript and Mojo |
| 21 | the command line | [21-command.md](21-command.md) | built for JavaScript and Mojo |
| 22 | code as data: `ast`, its classes, where they can be | [22-ast.md](22-ast.md) | built |
| 23 | code from a text: `code`, rounds, made functions | [23-code.md](23-code.md) | built |
| 24 | what a native target gets: answers about a program | [24-native-targets.md](24-native-targets.md) | built |
| | JavaScript tree, printer, runtime, project | [JavaScript part 1](https://github.com/tsoniclang/tsonic-js/blob/main/docs/design/lld/01-output.md) | built |
| | reading npm packages | [JavaScript part 6](https://github.com/tsoniclang/tsonic-js/blob/main/docs/design/lld/06-libraries.md) | built |

The [JavaScript](https://github.com/tsoniclang/tsonic-js/blob/main/docs/design/HLD.md), [Mojo](https://github.com/tsoniclang/tsonic-mojo/blob/main/docs/design/HLD.md) and [.NET](https://github.com/tsoniclang/tsonic-cil) backends each describe the scope of their implementations.

## Contents of a file

1. Files, with one line each: what the file owns and what it must not do.
2. Data types with their fields.
3. Main functions with inputs and outputs.
4. The language rules that the part decides, with their codes.
5. Tests.
6. Differences from version 0.2.0, if there are any.

A file does not repeat the high-level design. It stays short enough to be read before a review.

## Changing the design

Work that does not fit the design stops. The design is changed in a commit of its own that gives the reason, and then the code is finished. In a review, code that differs from the design is a defect.

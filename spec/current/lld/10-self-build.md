# Self build

The compiler and the JavaScript backend are Tsonic projects. The compiler checks and emits its own sources, and the result does the same again. This file says which steps there are, what is compared, and what is measured. Commands are in the rebuild guides of [the frontend](../../../docs/guide/rebuild.md) and of the backend.

## 1. Files

The frontend and its launcher declare `>=26.13.1` in `engines.node`. Node 26 is supported from 26.13.1. Each later LTS line, starting with Node 28, is added after it passes the tests. The bootstrap host stays pinned in `bootstrap/lock.json`. The tests of letters and Unicode data run unconditionally. They require Unicode 17.0 and compare the generated tables and the compiler's results with the platform.

The recovery guide uses the scripts of each pinned checkout. The historical target has its scripts directly under `scripts`. Only the metadata for repacking is read from the current sibling `tsonic-js`.

No stage of the compiler knows about the self build. There is no option and no branch for it.

| File | Owns | Does not |
| --- | --- | --- |
| `scripts/frontend-project.mjs` | writes the project of the frontend: sources, contracts of the platform modules | compile |
| `scripts/platform/verify.mjs` in `tsonic-js` | compares the platform files with their recorded digests and exported names | build a project |
| `scripts/compiler/build-frontend.mjs`, `scripts/compiler/check-frontend.mjs` in `tsonic-js` | one step: a given compiler checks a project and writes it | compare generations |
| `scripts/build.mjs`, `bootstrap/build.mjs`, `bootstrap/build.d.mts` | the build: `dist` from `src`, with the released compiler. `build.mjs` of `bootstrap` is also what a backend imports to read the sources. | decide what a backend gets |
| `bootstrap/sources.mjs` | the list of the source files | their contents |
| `bootstrap/declarations.mjs` | the functions of the platform with their rules, for the released compiler and for this one | implement one |
| `bootstrap/statements.mjs` | the short form of the rules of a function, and the calls of the interface for it | check a rule |
| platform/catalog | The declarations and operations supplied by the host | Read a project |
| `bootstrap/catalog.mjs` | compiles `src/platform/catalog.ts` before everything else | |
| `bootstrap/project.mjs` | the frontend as a project: files, roots, limits, findings as text | write files |
| `bootstrap/emit.mjs` | writes what a compiler has emitted | choose names or modules |
| `bootstrap/compiler.mjs`, `bootstrap/load.mjs` | the build of one frontend in a folder, and loading one | |
| `bootstrap/client.mjs` | compiles a program that uses files of the frontend, for the tests | |
| `bootstrap/node.mjs` | the functions of the platform for Node | |
| `bootstrap/host.d.ts` | the interface of the package for TypeScript | |
| `bootstrap/archive.mjs`, `bootstrap/tar.mjs`, `bootstrap/lock.json` | the released compiler: its archive, reading it, its digests. A download is checked and then kept in `.temp/bootstrap`, because each build and each process of the tests needs it. | use an archive with another digest |
| `bootstrap/runtime.mjs`, `bootstrap/runtime.json` | the platform files of the released compiler and their digests | |
| `bootstrap/integrity.mjs`, `scripts/check-dist.mjs` | that `dist` was built from these sources | |
| `scripts/bootstrap.mjs` | unpacks the released compiler and checks it | build |
| `scripts/letters.mjs` | writes `src/evaluate/operations/letter-rows.ts` and `src/patterns/name-rows.ts` | |
| `scripts/unicode.mjs` | the data of Unicode for the engines and the letters of a target ([part 24](24-native-targets.md#11-tables-of-unicode)) | the form in which a target writes them |
| `test/program/entry/sources.test.mjs` | the compiler of `dist` accepts its own sources, and refuses one changed expression in them at its place | |
| `scripts/handbook.mjs` | compiles and runs the code of the handbook. `test/handbook/SUBJECT/CHAPTER` has packages that stand in for those of npm. | |
| `test/comparisons/catalog.mjs` | the two projects `compilers/frontend` and `compilers/backend` of the comparison ([cases](12-cases.md), section 6) | have a list of files of its own |

The path of a compiler file follows the [module map](README.md#compiler-modules). A move preserves the order of roots, including those not reached from the host interface. The build uses the full path below `src` as the module name. Imports of the compiler by the command and a target use the same path after `@`, without the extension.

A test client imports frontend files by paths relative to the client. The platform declarations in memory have paths under `src/platform` just like files on disk. The structure test in each repository resolves each relative import, re-export and literal dynamic import in the test files against its own folder. Tsonic files can be named without the ending or with `.js`. A declaration file resolves such an import to another declaration file. Other explicit endings, including `.mjs` in the test driver, are used as written. The imported file must be on disk, a declaration of the platform or a source supplied under that path by the application runner. The reader gets the exact paths from the runner. The test client in `test/owners/views.mjs` loads the generated index from the build folder and stays beside `test/owners/client.mjs`. The same reader in `test/architecture/rules.ts` checks both repositories.

`test/architecture/modules.ts` reads the map and the file owners in the parts. The structure tests compare them with all source files, including the entry and the platform catalog. They check the module imports, the public boundary, and the order of layers, including type imports and re-exports. A cycle of permitted imports is a defect even if no pair of files forms a cycle. The checks cover an unlisted file, a private file used from another module, a forbidden import within a layer and a cycle. Section 10 of the high-level design governs folder names, direct units and repeated first words.

## 2. Generations

| Generation | Written by | Equal to |
| --- | --- | --- |
| 0 | the released compiler, from the current sources | nothing: another compiler wrote the text |
| 1 | generation 0 | nothing: it is the first text of the current compiler |
| 2 | generation 1 | generation 1, in each byte |
| 3 | generation 2 | generation 2, in each byte |

Each step runs in a new process and writes a new folder. Generation 1 shows that the current compiler accepts its sources. Generation 2 shows that the code it emitted works: it did a complete check and emission. Generation 3 shows that the text no longer changes.

Equal generations do not prove that the output is right. A fault that both the compiler and its output have is not visible in the bytes. So generation 1 also runs the client of the catalog and the case corpus, with the outcomes of [cases](12-cases.md).

## 3. Rules

- A source of the compiler is not changed to avoid a defect of the compiler. A source that a language rule refuses is changed, and the commit names the rule.
- A cause that the self build finds gets a case in the corpus, with a source of a few lines, before or with its correction. The self build is too large to show a cause.
- The released compiler is used for generation 0 only. When a release is made from generation 2, it takes this place.

## 4. Measurement

The commands of `test/comparisons/run.mjs` measure ([part 12](12-cases.md)): `compare` gives the time of check and emission for the released and the current compiler, each in a process of its own, `time` gives the time by stage for the current one, and `scale` shows how the time grows with the size. Peak memory is the largest resident size of the process. Numbers belong into the report of a run with its commit and machine. The design has no numbers.

A stage that needs much more time or memory than in the released compiler has a named reason. If the reason is work that nobody needs, the work is removed. The design is not changed for speed ([high-level design](../HLD.md), section 12).

## Handbook chapters

`docs/handbook/README.md` orders all chapters and is the source of navigation for the web site. The handbook runner and project comparisons read every chapter below the subject folders. Each sample keeps its chapter path. The package inputs for the libraries chapter are `test/handbook/libraries/packages/express/index.js` and `test/handbook/libraries/packages/express/package.json`. The same folder limits apply to handbook chapters and tests.

| Subject | Files |
| --- | --- |
| `start` | `docs/handbook/start/from-typescript.md`, `docs/handbook/start/install.md`, `docs/handbook/start/restrictions.md` |
| `basics` | `docs/handbook/basics/modules.md`, `docs/handbook/basics/variables.md`, `docs/handbook/basics/numbers.md`, `docs/handbook/basics/text.md`, `docs/handbook/basics/regular-expressions.md`, `docs/handbook/basics/absence.md`, `docs/handbook/basics/functions.md`, `docs/handbook/basics/control.md`, `docs/handbook/basics/classes.md` |
| `types` | `docs/handbook/types/records.md`, `docs/handbook/types/unions.md`, `docs/handbook/types/patterns.md`, `docs/handbook/types/interfaces.md`, `docs/handbook/types/generics.md`, `docs/handbook/types/type-constructors.md`, `docs/handbook/types/overloads.md`, `docs/handbook/types/operators.md` |
| `compile-time` | `docs/handbook/compile-time/comptime.md`, `docs/handbook/compile-time/static.md`, `docs/handbook/compile-time/ast.md`, `docs/handbook/compile-time/code.md` |
| `collections` | `docs/handbook/collections/arrays.md`, `docs/handbook/collections/lists.md`, `docs/handbook/collections/slices.md`, `docs/handbook/collections/maps.md` |
| `ownership` | `docs/handbook/ownership/ownership.md`, `docs/handbook/ownership/copying.md`, `docs/handbook/ownership/places.md`, `docs/handbook/ownership/origins.md`, `docs/handbook/ownership/views.md`, `docs/handbook/ownership/partial.md`, `docs/handbook/ownership/closures.md` |
| `failure` | `docs/handbook/failure/errors-in-programs.md`, `docs/handbook/failure/cleanup.md`, `docs/handbook/failure/finish.md` |
| `concurrency` | `docs/handbook/concurrency/async.md`, `docs/handbook/concurrency/sequences.md`, `docs/handbook/concurrency/threads.md`, `docs/handbook/concurrency/locks.md`, `docs/handbook/concurrency/shared.md` |
| `libraries` | `docs/handbook/libraries/packages.md`, `docs/handbook/libraries/external.md`, `docs/handbook/libraries/embedding.md` |
| `reference` | `docs/handbook/reference/types.md`, `docs/handbook/reference/library.md`, `docs/handbook/reference/errors.md`, `docs/handbook/reference/targets.md` |

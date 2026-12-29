# Self build

The compiler and the JavaScript backend are Tsonic projects. The compiler checks and emits its own sources, and the result does the same again. This file says which steps there are, what is compared, and what is measured. Commands are in the rebuild guides of [the frontend](../../../../../docs/guide/rebuild.md) and of the backend.

## Native commands

The 0.3.0 release includes four native compilers and their libraries on
Linux x64 and Apple silicon. The Mojo toolchain builds the JavaScript and
Mojo commands from Mojo output. The .NET 11 SDK builds the C# command
with NativeAOT. Rust 1.98 builds the Rust command with Cargo.
The npm [launcher](../../../../../cli/command/design/21-command.md#12-installation-with-npm) remains a script.
The compiler's build route does not select the target of a user's program.

The [C# compiler project](https://github.com/tsoniclang/tsonic/blob/main/compilers/csharp/design/lld/01-output.md#3-names-and-source-locations)
groups generated methods by module. It disables the trim, AOT and
single-file analyzers and retains the IL checks at publication.

Each compiler must reproduce its own output from the same sources as
its bootstrap before release. Compare the complete generated tree,
including the manifest. See [release archives](../../../../../cli/command/design/21-command.md#release-archives)
for the installation and host checks.

## 1. Files

The frontend and its launcher declare `>=26.13.1` in `engines.node`. Node 26 is supported from 26.13.1. Each later LTS line, starting with Node 28, is added after it passes the tests. The bootstrap host stays pinned in `bootstrap/lock.json`. For releases on Apple silicon, prepare `dist` for the frontend and each backend and assemble the portable command sources on Linux x64, then compile and package the native commands on the Mac. The tests of letters and Unicode data run unconditionally. They compare the generated tables and the compiler’s results with the platform. Case mappings and pattern properties use Unicode 17.0. Source names follow the pinned TypeScript tables for Unicode 15.1 (part 24 §11).

The recovery guide uses the scripts of each pinned checkout. The historical target has its scripts directly under `scripts`. Only the metadata for repacking is read from the current sibling `tsonic-js`.

No stage of the compiler knows about the self build. There is no option and no branch for it.

| File | Owns | Does not |
| --- | --- | --- |
| `tools/release/src/editor.mjs` | turn staged library sources into editor declarations, preserving overloads (part 21) | compiler lookup and runtime execution |
| `scripts/frontend-project.mjs` | writes the project of the frontend: sources, contracts of the platform modules | compile |
| `scripts/platform/verify.mjs` in `tsonic-js` | compares the platform files with their recorded digests and exported names | build a project |
| `scripts/compiler/build-frontend.mjs`, `scripts/compiler/check-frontend.mjs` in `tsonic-js` | one step: a given compiler checks a project and writes it | compare generations |
| `scripts/build.mjs`, `bootstrap/build.mjs`, `bootstrap/build.d.mts` | the build: `dist` from `src`, with the released compiler. `build.mjs` of `bootstrap` is also what a backend imports to read the sources. | decide what a backend gets |
| `bootstrap/target-sources.mjs` | reads a target root in path order, adds the four text functions of `src/platform/format.ts` and maps its frontend imports | native implementations |
| `bootstrap/sources.mjs` | the list of the source files | their contents |
| `bootstrap/declarations.mjs` | the functions of the platform with their rules, for the released compiler and for this one | implement one |
| `bootstrap/statements.mjs` | `nameAll` receives the instance and module together and translates compact function rules into interface calls | check a rule |
| platform/catalog | The declarations and operations supplied by the host | Read a project |
| platform/self/strings | Common compiler indexing, matching and slicing of valid text | Choosing the host encoding |
| platform/self/units8 | Map a byte position to a character boundary and back | Text algorithms |
| platform/self/units16 | Map a UTF-16 position to a character boundary and back | Text algorithms |
| platform/self/ieee | Pack and unpack the two words of a floating-point value | Reinterpreting machine bits |
| platform/self/wide | Exact signed arithmetic using a normalized magnitude of 32-bit words | Selecting numeric conversions |
| platform/self/format | Format a source literal from its exact words | Choosing a target's syntax |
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
| `scripts/letters.mjs` | writes `src/syntax/tokens/name-rows.ts`, the letters that a name may have | |
| `scripts/unicode.mjs` | the data of Unicode for the engines and the letters of a target ([part 24](24-native-targets.md#11-tables-of-unicode)) | the form in which a target writes them |
| `test/program/entry/sources.test.mjs` | the compiler of `dist` accepts its own sources, and refuses one changed expression in them at its place | |
| `tests/handbook/handbook.mjs` | selects examples and drivers, checks outcomes and diagnostics | platform build commands |
| `tests/handbook/handbook-native.mjs` | shared Tsonic caller for native targets, local C# and Rust projects, builds and execution | selecting examples or expected outcomes |
| `tests/programs/comparisons/compilers.mjs`, registered by `tests/programs/comparisons/catalog.mjs` | the two projects `compilers/frontend` and `compilers/backend` of the comparison ([cases](12-cases.md), section 6) | have a list of files of its own |

The path of a compiler file follows the [module map](README.md#compiler-modules). A move preserves the order of roots, including those not reached from the host interface. The build uses the full path below `src` as the module name. Imports of the compiler by the command and a target use the same path after `@`, without the extension.

A test client imports frontend files by paths relative to the client. Test clients compiled by the pinned seed spell relative source imports with the `.js` ending. The platform declarations in memory have paths under `src/platform` just like files on disk. The structure test in each repository resolves each relative import, re-export and literal dynamic import in the test files against its own folder. Tsonic files can be named without the ending or with `.js`. A declaration file resolves such an import to another declaration file. Other explicit endings, including `.mjs` in the test driver, are used as written. The imported file must be on disk, a declaration of the platform or a source supplied under that path by the application runner. The reader gets the exact paths from the runner. The test client in `test/owners/views.mjs` loads the generated index from the build folder and stays beside `test/owners/client.mjs`. The same reader in `test/architecture/rules.ts` checks both repositories.

`test/architecture/modules.ts` reads the map and the file owners in the parts. The structure tests compare them with all source files, including the entry and the platform catalog. They check the module imports, the public boundary, and the order of layers, including type imports and re-exports. A cycle of permitted imports is a defect even if no pair of files forms a cycle. The checks cover an unlisted file, a private file used from another module, a forbidden import within a layer and a cycle. Section 10 of the high-level design governs folder names, direct units and repeated first words.

For each choice or vocabulary position listed by a compiler, the shared structure check requires the named file to declare that class. Check the declaration during the same traversal that checks the owner of each construction and the uniqueness of its labels or positions. An unrelated class of the same name in another file does not satisfy the entry.

The shared inspector in `test/architecture/rules.ts` checks verified-body readers in `program/targets`, `program/rows`, `program/loans`, `program/reads` and the backends. Use `Verified.reached` and `Verified.nextReached`. Never read the entry fact directly. Neither `body.operationCount()` nor `rows.operations.count()` may bound an ordinary walk, even through a local. A structural walk explicitly binds the full count as `allOperations`. A dense table can pass the count straight to `zeros`. These checks apply after verification.

See the [shared build order](details/shared-build.md) for the changes to the source and writer contracts.

## 2. Generations

| Generation | Written by | Equal to |
| --- | --- | --- |
| 0 | the pinned seed, from the current sources | nothing: another compiler wrote the text |
| 1 | generation 0 | nothing: it is the first text of the current compiler |
| 2 | generation 1 | generation 1, in each byte |
| 3 | generation 2 | generation 2, in each byte |

Pin one seed version. Update it at each release. Between releases change it only when the compiler or the common layer itself needs a new form. In either case make the update a separate step after all tests pass and generations 1, 2 and 3 agree byte for byte. Include the emitted common layer in both comparisons. There is no separate build of that layer.

Until the update, both sets of sources use only forms the seed accepts. For example, the compiler can first learn to check and emit `compareExchange`. The common layer can call it only after a seed with that support is in place.

**Compiler host sources.** The seed still checks the portable bodies against the reviewed host declarations. The current compiler can compile the implementations of those declarations in a self-build. Keep them in `src/platform/self`. This source does not change the declarations or require a new feature of the seed. Compare generation 2 and generation 3 with identical host inputs. Reject a second copy of an implementation in a backend.

These sources use the text library as any program does. `strings`, `units8` and `units16` import `Position`, `at8`, `at16`, `offset8`, `offset16`, `end`, `slice`, `find` and `findLast` by name from `common:text`. They use neither automatic imports nor a name that the compiler knows. The project of the self build maps this specifier to the installed library like every other import. The platform test of this repository maps the same specifier to a small text module of its own, which has only these names and walks the characters of the text. It proves the host sources, and the tests of the library prove the library.

Store the magnitude of a `Wide` least significant word first. Zero has no words and no sign. Preserve the arithmetic of part 7, including signed division towards zero, remainder of the dividend’s sign and arithmetic right shift. Compare results with an independent integer implementation across word boundaries, including correction of an estimated quotient and conversion to explicit widths.

`selfBuildSources(encoding)` in `bootstrap/target-sources.mjs` returns the package paths and Tsonic source texts for the current compiler. Place `strings`, `units`, `ieee` and `wide` in `frontend/platform` and `format` in `backend/src/platform`. Apply the normal import mapping. The host supplies the encoding, `utf8` or `utf16`, independently of the output target. Select `units8` or `units16` once. A unit in a UTF-8 host is one byte and in a UTF-16 host one code unit. Reject interior boundaries for indexing and slicing. A search beginning inside a character starts at the next boundary. An empty needle has no search result. Check incoming text at the host boundary before using the algorithms on Tsonic strings.

The host supplies `frontend/platform/bitcast.ts` with the ordinary platform operations `bits32(float32): uint32`, `bits64(float64): uint64`, `floatFrom32(uint32): float32` and `floatFrom64(uint64): float64`. Preserve the bit pattern, including signed zero. Only the host knows the platform's operation. The shared formatter widens single precision after decoding. Interpret a signed word in two's complement. No formatter chooses a spelling by examining the target name.

Each step runs in a new process and writes a new folder. Generation 1 shows that the current compiler accepts its sources. Generation 2 shows that the code it emitted works: it did a complete check and emission. Generation 3 shows that the text no longer changes.

Equal generations do not prove that the output is right. A fault that both the compiler and its output have is not visible in the bytes. So generation 1 also runs the client of the catalog and the case corpus, with the outcomes of [cases](12-cases.md).

## 3. Rules

The build entry exports `targetSources`, `formats` and `targetInputs`. Each
backend supplies its own root. The helper lists its `src` files and the
in-memory format declarations in path order and maps each distinct
`@folder/name` once. This helper goes away with the seed and reads only
our compiler sources, whose frontend imports end with ` from "@folder/name";`
at the end of a line, with no such ending in comments or text.
The rules and the operation offsets used at bootstrap
come from the same declarations. Only the released compiler needs a
`uint32` import. Compute offsets after selecting that header. Preserve
the contract bytes and the digest of each existing generation.

- A source of the compiler is not changed to avoid a defect of the compiler. A source that a language rule refuses is changed, and the commit names the rule.
- A cause that the self build finds gets a case in the corpus, with a source of a few lines, before or with its correction. The self build is too large to show a cause.
- Use the pinned seed for generation 0 only. Take its replacement from generation 2 under section 2.

## 4. Measurement

Use the [whole project catalog](12-cases.md#6-whole-projects) to measure the current compiler. Record checking time, emission time and output size. `time` separates stages and `scale` measures growth with input size. Peak memory is the largest resident size of the process. Record the commit, machine, inputs and results with each run. A regression on the same inputs needs an explanation and unnecessary work must be removed. Keep the architectural guarantees of [HLD section 11](../../HLD.md#11-proof).

## 5. Handbook

The handbook describes the entire language, including the forms it shares with TypeScript. `docs/handbook/README.md` alone lists the groups and pages and orders them for the web site. The handbook runner reads the pages below the subject folders. Each sample keeps its page path. The same folder limits apply to handbook pages and tests.

A page teaches one feature. It starts with the simplest use, describes the complete rule and shows how it works with other features. A mistake and its correction show what the diagnostic means. Where TypeScript differs, the page explains the difference. YAML front matter gives the `title`, a `description` of one or two sentences and `spec`, a list of paths relative to `docs/language`. The first heading in the body is a section. Aim for 60 to 200 lines and four to ten examples. Split a longer subject. Reference pages can be longer.

### Examples

A TypeScript fence starts with `ts` and attributes in braces. An attribute value is in single or double quotes. Markdown removes a backslash before ASCII punctuation, so write `\\"` in the source to show `\"`, while `\n` and `\t` stay as written. `file` gives the file name relative to the source folder. Every example is complete as printed, without hidden declarations. A file alone is a package. Files with the same `project` on one page form one package, with the outcome on one file. The same example runs on all four targets unless a fence selects one with `target="js"`, `target="mojo"`, `target="csharp"` or `target="rust"`. Put the JavaScript form first. A project can have shared source and different files or commands for each target. For each target, select the shared fences and those naming that target, then check the project as a unit. Every fence of a checked example belongs to at least one complete project. Unrecognized targets and incomplete projects fail the check. Keep the expected answer with the example.

The checker uses these forms:

| Example | Check |
| --- | --- |
| `{file="total.ts" call="total()" gives="42"}` | Build the package, call the exported function and compare the result with the value of the given JavaScript expression, including its type. |
| `{file="total.ts" call="total()" throws="No prices"}` | Build and run the call. It must throw with exactly this message. |
| `{file="total.ts" result="compiles"}` | The compiler accepts the package. |
| `{file="total.ts" refused="LOCAL01"}` | The compiler refuses it with the listed codes in order, separated by spaces. The following `errors` block shows the source lines and actual messages. |
| `{file="main.ts" prints="Tea\nCoffee\n"}` | Select this file as the application entry, build and run the program in the package folder. Require exit status zero and exactly this standard output, including the final line feed. Each `\n` represents one line feed. |
| `{file="main.ts" entry="main" refused="ENTRY02"}` | Select this file as the application entry for a refusal or a `result="compiles"` check. Without an explicit entry these checks use a library. |
| `{file="price.ts" project="shop"}` | Include this file in the package checked by the outcome on another file with `project="shop"`. |

For a native example call an exported function by name. Use literal arguments and answers (text, numbers including big integers, `Infinity` and `NaN`, booleans, `null`, or arrays of these). Give one answer per call in a nonempty list, or spread a single result as in `[...items()]`. Use `throws` with a single call. In a call, `await` takes the result of a Tsonic task, including in a list such as `[await page(3), await page(5)]`.

For a command example, the outcome is a `sh` block with the same `{project="shop"}`. The commands run in order in that package and must succeed. The example gives its own settings. Files in `js`, `mojo`, `csharp`, `rust` and `json` blocks with the same project have paths relative to the package folder. Mark a JavaScript file or `package.json` for JavaScript, a Mojo file for Mojo, a C# file for C# and a Rust file for Rust. They can supply native files and rules for any example, but only command projects supply their own `tsonic.json` and `package.json`. TypeScript files stay relative to `src`.

`tests/handbook/handbook.mjs` checks a page, a folder or the whole handbook. `--target=js` is the default. `--target=mojo` uses the Mojo driver. `--target=csharp` and `--target=rust` use the same `tests/handbook/handbook-native.mjs` driver with the selected compiler. Each run reports the number of examples checked, the number for other targets alone, commands run and failures. The JavaScript run checks the printed diagnostics and `--write` updates them. All runs check the codes in order. A `ts sketch` fence is allowed only when the text explains why the example cannot be checked. Shell commands and native examples run where possible. Every page shows its own files, including those of packages it supplies for a command example.

An example sees only imported libraries. For each target suffix `JS`, `MOJO`, `CSHARP` or `RUST`, read `TSONIC_NODE_<suffix>` and `TSONIC_GLOBALS_<suffix>`. The defaults are `libs/modules/node/js` and `libs/modules/js/js` for JavaScript, `libs/modules/node/native` and `libs/modules/js/native` for C#, Rust and Mojo. The other packages in `libs` use `TSONIC_JSON`, `TSONIC_GPU`, `TSONIC_SIMD`, `TSONIC_MEMORY` and `TSONIC_POINTERS`. By default, a package uses the corresponding lowercase folder, for example `libs/packages/simd`. A GPU import brings its SIMD dependency too. Check [target coverage](../../../../../docs/handbook/reference/targets.md#which-features-can-i-use) before selecting a provider. Report a missing library by name. No downloaded code is needed.

For C# and Rust the driver uses the corresponding `TSONIC_CSHARP_COMMAND` or
`TSONIC_RUST_COMMAND`. Set `TSONIC_CSHARP_RUNTIME` for the bootstrap command and
`TSONIC_RUST_RUNTIME` to the staged runtime crate. Prepare native project
references from the packages of the example. Use local SDK and Cargo inputs.
When the example puts the C# companion in a subfolder, place the shared
source files and their rules beside it and use the printed entry path.
JavaScript checks kernels and discovers no devices. Mojo executes them on supported Linux hardware. C# and Rust must reject each of the thirteen GPU examples at
the import. Check the diagnostic codes in order and the named GPU modules.
The expected refusals belong to the example data in the runner.

Each JavaScript call runs in a new process. For native targets, put the calls of a page in one application, with a folder per project. Run native files with path-dependent names in separate applications so their names stay unchanged. Choose unused paths for the generated caller and entry, including when the example already supplies `src/main.ts` or `src/verify0.ts`. A generated caller checks the same values and failures in the order written. If a group fails, run each of its projects separately to locate the error. Entries, refusal checks and command projects stay separate.

### Coverage

Every name of the closed list in [Language](../../../../../docs/language/LANGUAGE.md) and every diagnostic code has an explanation in the handbook. `tests/handbook/coverage.json` maps each form in “Every form” and each refused form to a page. A test compares the entries with the language description and checks that their pages exist. The web site checks the navigation, links, search entries and redirects from old chapter addresses.

## Regression checks

- Keep the behavior of generated JavaScript. Its size and speed must be no worse on the cost tests and Tsumo.

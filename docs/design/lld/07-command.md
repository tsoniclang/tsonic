# 7. Command

What `tsonic-mojo` adds to the command line of the shared compiler. [Part 21](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/21-command.md) of the specification has the commands, the messages, the rounds in which sources are found, the rules for the output folder and the interface `Target`. The rules for packages are in [part 13](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/13-modules.md).

Report target-specific input paths to the [shared writer](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/21-command.md#7-writing-the-output).
Its single ordered set includes every installation path and the resolved
package folder, even when several paths identify the same installation.

## 1. Files

| File | Owns | Excludes |
| --- | --- | --- |
| `main` | the start: makes the target, runs the shared command, ends with its code | everything else |
| `target` | the class that implements `Target`: which file answers which question | the answers |
| `describe` | the rows of the reader as calls of `Answer` | reading a package |
| `links` | the rows of the reader and the functions of native files as links of the backend | which functions are reached |
| `manifest` | the text of `manifest.json` | its data, which `project/manifest` has |
| `build` | quoting the Mojo invocation printed by `build` | selecting the output folder |

`command` is the only folder that knows both `src` and `libraries`.

## 2. Settings

For both `check` and `build`, set `options.test` from `Plan.test`.
An embedded compiler sets the same boolean field on `MojoOptions`.
The field defaults to false. At the single
emission site for `Bound`, ask `Bound.check(test)` before emitting either
a host check or a device comparison. Preserve operand evaluation.
[Part 28](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/target-access/28-access.md)
defines the decision and its effect on cleanup.

| Field | Default | Meaning |
| --- | --- | --- |
| `exports` | none | `readExports` from the shared `settings/exports` reads one or more source files, each with a nonempty list of function names. Only a package without `main` may select them. |
| `output` | `out/mojo` | [part 13](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/13-modules.md#3-form-of-a-package) of the specification |

    { "targets": { "mojo": { "exports": { "src/greet.ts": ["greet", "leave"] } } } }

`pixi.toml` sets the Mojo version and dependencies. Users can pass options to `mojo build`. No field in `tsonic.json` grants trust to a package.

## 3. New packages

The shared command creates `tsonic.json`, an initial source and a
missing `tsconfig.json`. Its editor settings use `"moduleSuffixes": [".mojo", ""]`.
The target supplies `mojo` for the handbook link and the Pixi and npm
commands of the build chapter for `new` and `help`. A missing or
incompatible compiler names the `pixi add` command and the same page.
The author creates
the npm and Pixi projects separately. `new` creates no platform
manifest or task and invokes no platform command.

## 4. Check and build

| Function of `Target` | Here |
| --- | --- |
| `name`, `program`, `ending` | `mojo`, `tsonic-mojo` with its version, `.mojo` |
| `input` | transfer owned file bytes to the platform’s `InputBytes` |
| `configure` | the fields of section 2 |
| `installed` | the shared npm resolver of part 13 returns each direct dependency with its identity and real folder |
| `describe` | runs `mojo --version` once even with no imports, checks all reached npm packages for missing or incompatible native dependencies (MOJO_DEPENDENCY), then runs `mojo doc` once per imported Mojo package |
| `emit` | select entries, link imports and native declarations, call `emitMojo` and collect generated files, the copied runtime package and manifest |
| `setup`, `handbook` | platform commands and `mojo`, for the build page of the target |

- For applications and libraries with selected entries, `check` and `build` both emit and check the destination. Only `build` writes the output. A source library with no selected entry stops after checking. Its `build` reports that there is nothing to build and exits with code 2.
- **`build`** writes the folder of [part 1](01-output.md#9-files-of-a-build), with a link to the native files of each package (`output.link`), and never starts `mojo build` (rule B1).
- **The next step.** For an application the target gives the whole line for `mojo build` with `output.next`, and the command prints it. There is no command that prints only the options.

      tsonic-mojo build
      mojo build -I out/mojo out/mojo/start.mojo -o app

- **Version.** A missing tool, a failed version query or a different version ends the question with `Answer.refuse` and MOJO_VERSION at `tsonic.json`. The finding names the required version and the installed one if known. On success the reader uses the checked version for `std`. The command’s own `--version` needs no Mojo.
- Read each native package once. Match each closed use and supply the implementation once per declaration, with each use’s bounds. Distinguish a missing file from a file outside a Mojo package. A failure to read a native package is reported once, as in [part 6](06-libraries.md#3-reading).
- Attach a diagnostic to its source if available. For a target file use `name.mojo.ts`. A refusal without a source site uses `tsonic.json`.

## 5. Manifest

| Field | Contents |
| --- | --- |
| `target`, `program` | `mojo`, the name and version of `tsonic-mojo` |
| `mojo` | the pinned version |
| `start` | `start.mojo` for an application and `null` for a library |
| `files` | paths of generated Mojo modules. The command adds the runtime, native links and manifest separately. |
| `exports` | one or more selected functions, each with its module, name in Tsonic, name in Mojo and two flags. `fails` says the call can fail and `waits` says it returns a task. The task keeps its own error. |
| `types` | generated types visible to a caller of the selected functions. Give the native module, name, kind, constituent parts, origin, additional aliases and whether a structural code was extended. |
| `packages` | name, version and content of each Mojo package that was described, once in the order the reader first read the packages |

`command/manifest` writes the fields in order with the package identities the reader already holds. It uses the shared `output/json` functions `quoted`, `texts` and `listed` for strings, lists of strings and lists of written objects.

## 6. How the command is built

- The command, library reader and backend use Tsonic. The host files for packages, digests, installation and byte input are listed in [part 6](06-libraries.md#1-files). The runtime and the host replacements below also contain Mojo.
- The [build inputs](../../../README.md#requirements) are siblings. The released compiler uses the platform declarations from `src/platform/catalog.ts` of the shared compiler. Its `core` module supplies the names the released compiler needs, and `list`, `strings` and `unicode` have the same declarations as in the JavaScript build. `scripts/target.mjs` supplies the repository root to `targetInputs` from `@tsonic/host/build` to get the format declarations with their `uint32` import. The command package uses `portable()` to obtain those modules for a compiler that knows the names of the language. The package resolves imports directly against the current file names.
- The command tests use a JavaScript build on Node. `TSONIC_MOJO_COMMAND` can supply its absolute path to reuse one build.
- For the native command, compile the same sources with `tsonic-mojo build` in the package that `scripts/command-package.mjs` writes, then `mojo build -O3`. `scripts/native-command.mjs` does both and puts the program and its files into a new folder, in the layout of its npm binary package: `bin/tsonic-mojo`, and `share/tsonic-mojo` with `version` and `mojo/tsonic_runtime`. The program finds them through its own path.
- The same builder currently takes the sources of the JavaScript target.
  The [compiler build plan](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/10-self-build.md#native-commands) distinguishes this release from later builds.
  Both commands use `libraries/installation.mojo` for their directory and version (resolve `/proc/self/exe` on Linux and the path from `_NSGetExecutablePath` on Darwin through `realpath`), `command/package/metadata.ts` for metadata and `platform/backend/bytes.ts` for input. The builder resolves `@mojo/bytes` to the input source. The JavaScript command owns its reader and its files in `share/tsonic-js`, specified in part 7 of that target. Only a request that needs JavaScript analysis or Node resolution starts the reader process.
- **`platform`** keeps the replacements for the shared compiler at the top level and those for the Mojo backend in `backend/`. It has for Mojo what the shared compiler and `src` declare and leave to the platform. The package has these files in the place of the declarations, with the same names. What the language can say is written in Tsonic, and only the rest has a native file.

| File of `platform` | In Tsonic | Native |
| --- | --- | --- |
| `core`, `words`, `choice` | everything | |
| `list` | a class around `T[]`. Check the index against the original count. Exchange appends the incoming owner, swaps it with the chosen row and returns the last row. A list owns the incoming value on failure and the old value on replacement. An unconstrained element on its own or in a fixed array could require finishing. | |
| `names` | a `Map<string, uint32>` and the texts in their order | |
| `unicode` | a text is built as a list of parts, because the last part can be taken away again | |
| `input`, `backend/bytes` | hold an owned `uint8[]` and construct `InputBytes` for `backend/libraries/bytes` | |
| `utf8` | enforce the byte limit, call `string.fromBytes` and distinguish an oversized source from invalid UTF-8 | |
| `strings` | | units are bytes. Reading a scalar or slicing at an interior byte returns no result. |
| `ieee` | the pair of words | the bits of a float |
| `wide` | the pair of words | whole numbers of any size: a sign and a `List[UInt32]`, the lowest word first. A conversion or a shift that computes the length in words allocates the result once. Division is the one of Knuth (volume 2, 4.3.1, algorithm D). |
| `backend/format` | | numbers for source literals. Both targets use the exact value widened to `float64` before formatting. On the JavaScript target the literal itself must give the rounded `float32` value. The language conversion to text keeps the original width. |

- **Offsets.** Inside of the finished command an offset counts bytes, and on Node units of UTF-16. The shared compiler converts what it gives to a caller ([part 1 of the specification](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/01-source-to-signatures.md#2-base-and-source)), so both write the same lines and columns.
- The native executable itself needs neither Node nor npm. The project installs and selects it through the npm launcher of part 21, section 12.
- The release trial below checks the four shared Mojo libraries of the staged compiler. The application’s own packages can have additional native dependencies.

### Release archives

The builder passes the canonical project directory with a trailing slash as
`-strip-file-prefix` to Mojo. The release check rejects paths to the build
host in the executable or its library search path. For a release command on
Apple silicon, set `MACOSX_DEPLOYMENT_TARGET=11.0` for linking and compile
with `--target-triple arm64-apple-macosx11.0 --target-cpu apple-m1`.
The compiler never appends these flags to a user's build line.

`launcher/archives.mjs` in the shared compiler stages both backend packages
and checks the runtime libraries, licences and notices. The [release
design](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/21-command.md#release-archives)
specifies which files may appear in the archives and how to check the installed packages.

The shared packager runs `scripts/editor.mjs` on staged Tsonic library
sources. It ships overloads and target-specific declarations under `types/`.
The launcher supplies `types/index.d.ts`. These files serve the editor.
Neither the Mojo reader nor native linking uses them as package inputs.

Install the compiler and Tsonic libraries from their npm archives with scripts
disabled. The target lists in `tsonic.json` stay intact. Use the project's
Pixi environment for Mojo and the native dependencies of the installed
packages ([part 6](06-libraries.md)). When the command reports missing or
outdated native dependencies, run its `pixi add` suggestion and check again.
Require a clean check before `tsonic build`. Run the printed Mojo invocation
in that environment and compare the application's output with its expected result.

## 7. Tests

| Proof | Group |
| --- | --- |
| At the count and one above it, exchange and replacement fail without changing any row. Check texts and the release of each owner exactly once. | command |
| packages that `check` and `build` accept and refuse; the files, the messages, the exit code; the printed line builds the program | command |
| `new` in an empty folder and with an existing `pixi.toml`. Check that the command invokes no platform tool and leaves platform files unchanged. Repeat `new` and check that it keeps editor settings. | command, contract |
| an installed package imports a package that only the application depends on: refused | command |
| `check` must report the same findings as `build` before any write. The version tests exercise both. The missing native function test runs `check`. | command |
| one version query with and without imports, refusal for missing or wrong Mojo, none for `--version` | command |
| Check and build with `node` and `npm` replaced by failing commands at the front of `PATH`. | self |
| the compiler that Mojo built gives the same output as the one on Node, and the compiler built from that result gives the same output again | self |

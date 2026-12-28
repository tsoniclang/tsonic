# 7. Command

[Shared part 0](https://github.com/tsoniclang/tsonic/blob/checked-program/spec/current/lld/00-core-and-program.md) defines meaning. [Shared part 24](https://github.com/tsoniclang/tsonic/blob/checked-program/spec/current/lld/24-native-targets.md) supplies target queries.

The Mojo command configures package discovery, emission and output. Build settings and installed packages cannot change any checked row.

Report target-specific input paths to the [shared writer](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/21-command.md#7-writing-the-output).
Its single ordered set includes every installation path and the resolved
package folder, even when several paths identify the same installation.
Keep the actual path at each read of a conda record, a native dependency’s `pixi.toml`
or the selected Mojo package directory or archive. Reader retains them in read order
until emit hands them to `output.uses` for check and build. Shared part 21 §7
owns duplicate removal and checks both the spelling and real path before replacement.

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

For both `check` and `build` pass the command test setting to the Mojo options. Embedding defaults to false. Use the one Bound rule in part 4 §2 on both host and device.

| Field | Default | Meaning |
| --- | --- | --- |
| `exports` | none | Convert shared settings into ordered ByName requests. Preserve repeated spellings for `select`. |
| `output` | `out/mojo` | [part 13](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/13-modules.md#3-form-of-a-package) of the specification |

    { "targets": { "mojo": { "exports": { "src/greet.ts": ["greet", "leave"] } } } }

`pixi.toml` sets the Mojo version and dependencies. Users can pass options to `mojo build`. No field in `tsonic.json` grants trust to a package.

## 3. New packages

The shared command creates `tsonic.json`, an initial source and a
missing `tsconfig.json`. Its editor settings use `"moduleSuffixes": [".mojo", ""]`.
Part 21 derives editor paths from compatible direct installations.
The shared fallback for an empty installation maps `*` to
`./node_modules/*/types/index.d.ts` followed by
`./node_modules/*/src/index.ts`. Installed schemes add `scheme:*`.
An ordinary named package contributes its name and `name/*`. There
is no target selection of providers for editor paths.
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
| `describe` | runs `mojo --version` once even with no imports, checks all reached npm packages for missing or incompatible native dependencies (MOJO_DEPENDENCY), then runs `mojo doc` once per imported Mojo package or explicit file (part 6 §2.1) |
| `emit` | shared selection, provider matching in part 6, files, runtime and manifest |
| `setup`, `handbook` | platform commands and `mojo`, for the build page of the target |
 Inspect installed dependencies and imported declarations in either command. Inspect reached native implementation files only during emit. Resolve sources before provider matching. Keep native files in place and check the identities used by the reader. A stale document cannot supply a current link. Generating metadata can run third-party code. Use trusted inputs. See [the reader](06-libraries.md#3-reading).
- For applications and libraries with selected entries, `check` and `build` both emit and check the destination. Only `build` writes the output. A source library with no selected entry stops after checking. Its `build` reports that there is nothing to build and exits with code 2.
- **`build`** writes the folder of [part 1](01-output.md#9-files-of-a-build), with a link to each source root of explicit imports (part 6 §2.1) and to the native files of each provider package (`output.link`), and never starts `mojo build` (rule B1).
- **The next step.** For an application the target gives the whole line for `mojo build` with `output.next`, and the command prints it. There is no command that prints only the options.

      tsonic-mojo build
      mojo build -I out/mojo out/mojo/start.mojo -o app

- **Version.** A missing tool, a failed version query or a different version ends the question with `Answer.refuse` and MOJO_VERSION at `tsonic.json`. The finding names the required version and the installed one if known. On success the reader uses the checked version for `std`. The command’s own `--version` needs no Mojo.
- Apply `Supply` and the first-use diagnostics of [part 6](06-libraries.md#7-links-and-calls) identically in check and build. Distinguish a missing file from a file outside a Mojo package. Unused declarations require no binding.
- Attach a diagnostic to its source if available. For a target file use `name.mojo.ts`. A refusal without a source site uses `tsonic.json`.

## 5. Manifest

| Field | Contents |
| --- | --- |
| `target`, `program` | `mojo`, the name and version of `tsonic-mojo` |
| `mojo` | the pinned version |
| `start` | `start.mojo` for an application and `null` for a library |
| `files` | paths of generated Mojo modules. The command adds the runtime, native links and manifest separately. |
| `exports` | source module name of the selected `root`, exported `name`, defining Mojo `module`, `symbol`, `fails` and `waits` |
| `types` | transitive public forms, names, modules, kinds, parts, origins, selected aliases and code extensions from part 1 |
| `packages` | name, version and content of each Mojo package that was described, once in the order the reader first read the packages |

Use shared output/json helpers and the reader’s package identities. Read `root` from the module at Entry.root. Print part 1’s allocated module and symbol verbatim. For two roots re-exporting one implementation, publish two root and name pairs with the same module and symbol. Exercise colliding functions from a native client.

## 6. How the command is built

- The command, library reader and backend use Tsonic. The host files for packages, digests, installation and byte input are listed in [part 6](06-libraries.md#1-files). The runtime and the host replacements below also contain Mojo.
- The [build inputs](https://github.com/tsoniclang/tsonic-mojo/blob/f91e8c3756b46a9af58c46ecdcc1ee8b7260f6f2/README.md#requirements) are siblings. The published compiler uses the platform declarations from `src/platform/catalog.ts` of the shared compiler. Its `core` module supplies the names the published compiler needs, and `list`, `strings` and `unicode` have the same declarations as in the JavaScript build. `scripts/target.mjs` supplies the repository root to `targetInputs` from `@tsonic/host/build` to get the format declarations with their `uint32` import. The command package uses `portable()` to obtain those modules for a compiler that knows the names of the language. The package resolves imports directly against the current file names.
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
| `bitcast` | the four equal-width scalar operations of shared part 10 through part 6 §19 | |

**Shared host sources.** A compiler running on Mojo uses
`selfBuildSources("utf8")` from shared part 10, whichever target
it emits. Place every returned path and resolve its imports as for
the other compiler files. Supply no native rules for these sources.
This provides `strings`, `units`, `ieee`, `wide` and `backend/src/platform/format`.
Do not ship a second implementation. Only the Mojo host supplies
`bits32`, `bits64`, `floatFrom32` and `floatFrom64` in the new
`frontend/platform/bitcast.ts`. Each delegates to `std.memory.bitcast`
without a numeric conversion. Keep byte validation at input.

Build a small application from the placed sources, including the
backend formatter and the frontend codec at their actual paths.
Check interior UTF-8 offsets, negative zero, a widened single, and
the same high and low words as both signed and unsigned integers.
The Node build uses its own host sources.

**Whole numbers in the compiler.** Use `frontend/platform/wide.ts`
from shared part 10 through the same codec as the formatter.
Keep no arithmetic or replacement module in the target.
Test the sign and word boundaries,
carry, borrow, the quotient and remainder identity with both
signs, the add-back case, bit operations, width zero, oversized
right shifts, both word projections, and conversion of finite
and nonfinite binary64 values against independent expected results.

**Text and number operations of the compiler.** Build these three
modules from Tsonic alone. Keep the existing compiler interfaces.
No native companion or rules file supplies any of their operations.

- A unit is a byte. Use `offset8(end)` for the size, and `at8` for a
  position. Reject a reversed slice before slicing. Find the first
  matching byte at or after the starting offset. For an interior
  starting byte advance to the next boundary, at most three bytes.
  A nonempty UTF-8 string cannot start at a continuation byte. An
  empty prefix fits at any in-range offset, including an interior
  one. Both searches report absence for an empty pattern.
- Convert binary32 through `float32` before taking its bits. Keep
  all binary64 bits in two unsigned words, high word first. Import
  `bitcast` from `std.memory` for equal widths only. For signed text
  reinterpret the combined words as a signed value. Preserve the
  distinction between formatting a source literal here and the
  language conversion at the original width.

Run the compiler operations in an application built for Mojo. Include
interior bytes, end, empty patterns, a reversed slice, both directions
of search, signed zero, the two-word split, a single requiring more
digits after widening and the entire unsigned range.

- **Offsets.** Use `site(origin)` and `position(module,offset)` in UTF-16 even in the native command. Display the zero-based line and column plus one. Never reinterpret a program position as a byte index.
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

Exercise both check and build with a read path leading into an earlier output. Require FILE04 before any replacement. Check two distinct roots exporting aliases of one function in the manifest.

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

## 8. Language inputs and selected device methods

This section replaces the filename-based provider search in §4 and
part 6. It applies to the language and kernel tables of shared
`d96f43f5b`. The other provider checks and host calling rules remain
in force.

**Sources and providers.** Resolve language names in shared. Omission
of `autoImport` selects `lang:defaults`. An explicit list replaces
those defaults, including the empty list. A package supplies its own
list. Set the compiler's list on its assembly alone. A parameter
marker retains the shared parameter subject without the receiver.
Apply the existing target decision to that subject. No target module
implements `lang:` and no target getter implements a fixed member.

Use the source path on the resolved import to ask the reader for a
Mojo declaration. Only the reader's selected roots enter the output.
Keep the checked runtime roles and the archive requests on their own
existing paths. Selection refuses a missing or repeated binding.
A declaration beside a similarly named native file cannot grant a
link. The compiler bootstrap supplies an explicit mapping from the
compiler platform and tool modules to their host implementations.
It must not restore sibling discovery for applications.

**Character representation.** A `char` is one Unicode scalar. Use
`UInt32` for its low word, zero initialization, value passing, equality,
order and cases. It remains a separate source type. A native variant
containing another arm with the same representation needs distinct
wrappers as in lowering §19. Text iteration consumes one complete
scalar and commits the next byte position before the body. `code`
reads the scalar. For `code8` and `code16` evaluate the receiver once,
check against 127 or 65535, then narrow. An excess follows the ordinary
conversion-range failure and cleanup route at the source operation.
A text position still returns an optional code. A character adds no
general arithmetic, foreign layout permission or implicit conversion.

**Device method calls.** Use the closed method body only on the
device. Look up the child at `(operation, 0)` in the current kernel
instance. Pass the device context, receiver and each written argument
once in order. Append the diagnostic site of the original method
call exactly when `devicePlace` requires it. No executable native
binding is needed for this wrapper. The helper's selected callbacks,
primitive leaves, features and barrier checks are those of shared
part 25. Host calls retain their original route.

Assign a scratch identifier to each pair of original method site
and inner allocation site. An ordinary allocation has a distinct
absent method site. Repeated visits to a pair must reuse its number.
Keep the element and extent in the native specialization. A diagnostic
location is independent of scratch identity.

Compile the command with the matching JavaScript seed. Cover the
character boundaries, control flow, explicit input selection and
marker refusal. Compile device helpers and inspect their binding,
site arguments and distinct scratch specializations without running
on a graphics card. Exercise the installed modules available on the
matching library branch.

**Two direct loans.** For an owned root, use shared `jointActivation`
to establish the common call interval. Distinct proved positions of
one collection are still required. Keep the existing separate case
for a borrowed input. A saved named loan gets no new permission,
and the fact grants no right to move a third element.

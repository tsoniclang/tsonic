# 7. Command

What the target `js` adds to the command line of the shared compiler.

The command line is written in Tsonic in the folder `command` of the repository `tsonic`. [Part 21](../../../../cli/command/design/21-command.md) of its design has the commands, the settings, the rounds in which sources are found, and the interface `Target`. The rules for packages, files and names are in [the module rules](../../../../docs/language/LANGUAGE.md#project-and-names). This file says what this repository adds.

Report target-specific input paths to the [shared writer](../../../../cli/command/design/21-command.md#7-writing-the-output).
Its single ordered set includes every installation path and the resolved
package folder, even when several paths identify the same installation.

## 1. Files

| File | Owns | Excludes |
| --- | --- | --- |
| `main` | the start | everything else |
| `target` | dispatch of command questions, including delegation of installed Tsonic packages to the shared `cli/command/src/package/npm.ts` | the answers |
| `settings` | `worker` and the call to the shared `readExports` | `output`, which every target has |
| `describe`, `links` | one call for each word of a step | the form of the answer in JavaScript |
| `maps` | the text of a source map ([part 9](09-source-maps.md#3-files-of-the-output)) | the mappings |
| `manifest` | the fields of `manifest.json` and texts in it | what is exported |
| `reader.mjs` | the reader on Node, including TypeScript and native module resolution | the calls of the frontend and the backend |
| `reader.mojo.ts`, `reader.mojo` | files and the lifetime of the reader process on a Mojo host | analysis of JavaScript or npm types |
| `reader-process.mjs` | requests and answers for the existing reader on Node | its decisions |
| `steps.mjs` | the order of the steps, and the comparison of a library with the one that was described | reading types |
| `support.mjs` | what is left out with the reason `not supported yet` | the steps |

For a fixed field of a data class the reader reports the form of the value as `text`, `number`, `truth` or `null`. The command adds the corresponding field to the link. A required field whose value is `null` has a name and no input from the program. It is present on the object that the package receives.

## 2. Settings

Pass `--test` to the emitter. `BoundCheck.policy` selects Proven, AlwaysCheck or TestOnly. Keep evaluation of both operands in either mode and preserve the selected failure edge when a test is emitted.

| Field | Default | Meaning |
| --- | --- | --- |
| `worker` | `false` | values can be posted to other threads ([part 5](05-tasks-and-threads.md#10-threads)) |
| `exports` | none | `readExports` from the shared `settings/exports` reads one or more source files, each with a nonempty list of function names. Pass the choices to P24 for validation. Use the logical path `src/greet.ts` also when `src/greet.js.ts` is in force. |
| `output` | see the module contract | |

    { "targets": { "js": { "exports": { "src/greet.ts": ["greet", "leave"] } } } }

## 3. New packages

The shared command creates `tsonic.json`, one source and a missing
`tsconfig.json`. The editor opens `render.js.ts` before `render.ts`.
The target gives `javascript` as the handbook folder and the npm setup
steps for `new` and `help`. They match the platform and Tsonic commands
in the JavaScript build chapter.
The author creates the npm project separately. `new` never calls npm
or writes `package.json`.

## 4. Check and build

Pass `mut<Assembly>` to `emit` and `prepareJavaScript`. Give part 1 empty application choices. For libraries pass ordered `ByName(root, name)` requests or all published `ById` entries when the filter is absent. Report P24’s first issue, including `Repeated`, at its zero-based position or whole request for null.

- `check` finds everything that `build` finds and writes nothing.
- Both hosts use `read` for requested bindings and `link` for selected sites. Follow explicit and star re-exports for each requested name. Record each file spelling before resolving symlinks. Omit Node built-ins. In `links` pass the input paths to `output.uses` in discovery order. Shared part 21 checks both spellings and real paths.
- If `bell.mjs` re-exports `now` from inside `out/js`, require FILE04 on check, including through a link. Keep that output untouched. Exercise a link inside the output to a file outside as well.
- The rounds in which sources are found, the comparison of a folder with what would be written, and the exchange of the output folder are in part 21 of the specification.
- `target` asks the backend with `emitJavaScript`. When the emission has an internal error, the adapter calls `output.fail` with its message and cause, then returns so the command reports a compiler defect and exits with 3. A refusal of the program has a code of [section 5 of the high-level design](../HLD.md#5-limits-and-refusals) and is printed like one of the frontend. Nothing is written then.
- `build` does not run the output. An application ends with `node out/js/start.mjs`, using the shared `output/line` formatter with the actual path of the launcher. A library has no next command.

## 5. Manifest

`manifest.json` lists what a caller has to know: the exported functions with their modules and the conventions of their inputs, and the functions of libraries and native files that the output uses. `project/manifest` has the data ([part 1](01-output.md#9-files-of-a-build)), and `command/manifest` writes the text.

Write `target` (`js`), `program` (the command name and version), `profile`, `start` (the launcher path or `null`), `exports` and `bindings` in that order. Use the shared `output/json` functions `quoted`, `texts` and `listed` for strings, lists of strings and lists of written objects.

For libraries, copy the [declaration files](01-output.md#typescript-callers-of-a-library)
into the output and include the relative `types` path on each export. Write its `takeBack` rows as supplied by the project.

## 6. How the command is built

For the frontend select the [shared compiler entries](../../../shared/design/hld/interface.md#host-binding)
in both builds, including the private projections used by the inspection binding.
The shared builder owns the names and checks the final selection. Only its public
names and the binding are visible at the package root.

The program consists of the frontend, `src`, `command` of `tsonic` and `command` of this repository. `commandSources` in `build/command-package.mjs` has this list. A name `@folder/name` is a path there. It is one library with these exports: `main` of `command/main.ts`, and the functions of `index.ts` of the frontend and of `src/index.ts`. So the command and the programming interface are the same modules, and the frontend is in the package once.

| Build | By | Result |
| --- | --- | --- |
| the first compiler | the installed release 0.2.0, from the frontend and `src` | a folder in `.temp`. Nothing of it is in the package. |
| the package, a part of `npm run build` | the first compiler, with `build/first-command.mjs`. It knows all files, so it has no settings, no patterns and no search. A library has the same package identity as in the command, `name@version:node_modules/name`. | `dist/compiler` |
| by the command itself, a test | `node build/command-package.mjs FOLDER` writes the same sources as one package, with the exports in `tsonic.json`, and `tsonic-js build` builds it | the same modules as in `dist/compiler`. The build of the package writes no source maps, because the archive has no sources, and it names the native files and the sources of `@tsonic/node-js` from another folder. |

Use the same installation layout for both builds. Read the package sources and
their native declarations from that installation. A link in a developer checkout
can resolve outside the application and would give the same package a second
identity during native inspection. Keep the compiler host files relative to their
final location in the package.
The first build and the self-build use the same checked external metadata, word validation and bindings. For `new Box(x)` use the declaration's constructor role to write `new Box(x)`. Never parse a provider id to tell a method from a constructor.
The names that are exported are in `build/target.d.ts` and in the declarations of the frontend. Beside `dist/compiler` the build writes three files with a fixed form:

| File | Contents |
| --- | --- |
| `dist/start.mjs` | `startModule` in `project/start` enables source maps, imports `main` and calls it. `bin` in `package.json` names it. |
| `dist/index.js`, `index.d.ts` | the functions of the interface under their names, from the modules that `manifest.json` names |

All four command launchers use the same checked selection of one zero-input Direct main. Check unique names, safe module paths, conventions and actual exports before loading a compiler. The package index reads the manifest, re-exports Direct functions unchanged, passes its own argument slot and key for a Location builder in first position, and rejects a Location result or any other unsupported convention.

The compiler imports the language defaults, classes, capabilities and the common prelude. The native files are used in place. So `dist/compiler` refers to `../../command/reader.mjs` and to `./platform.mjs`, and `@tsonic/node-js` is a dependency of this package.

`build/project.mjs` builds an in-memory project, handles compiler questions and facts from programmatic readers, and writes output. Stop at the first finding. Supply the compiler functions as inputs so each generation works without npm dependencies ([rebuild.md](../../docs/rebuild.md)).

The installation test packs the checkout with `dist`, `reader` and three native files of `command`. The exported compiler functions serve the bootstrap and tests in the checkout. The [release archives](../../../../cli/command/design/21-command.md#release-archives) supply the backend entry and its matching platform executable. They expose no programmatic compiler interface.

### The command on a Mojo host

The launcher script `tsonic` starts the native compiler in `@tsonic/javascript-linux-x64`
or `@tsonic/javascript-darwin-arm64`. The [shared launcher](../../../../cli/command/design/21-command.md#12-installation-with-npm)
owns selection, versions and host requirements. `bin/tsonic-js` is the private executable.
The [compiler build](../../../../docs/guide/rebuild.md) currently uses Mojo. The package builder of tsonic-mojo uses this target’s `commandSources` and substitutes its Mojo platform and `reader.mojo.ts` with the native operations in `reader.mojo`. The command on Node keeps calling `reader.mjs` directly.

The native command finds `share/tsonic-js` beside the directory of its executable in the same way as tsonic-mojo. It contains the version, runtime, reader and its JavaScript dependencies. Both commands built on Mojo use the same input conversion and JSON reader from tsonic-mojo. The native host looks for direct dependencies up the chain of `node_modules` folders, resolves links, reads package metadata and computes relative paths. A command that needs neither JavaScript files nor npm types works without Node.

At the first request for exports of a JavaScript file, a named import, or a description of an npm module, start `node <command>/reader-process.mjs`. Keep one process for the build. It inherits the full environment so that a launcher for Node finds the same toolchain and settings as on the command line. Each request and reply occupies one line of JSON. Retry interrupted transfers using the error reported by Mojo’s standard `get_errno` immediately after the call. A description carries the uses, names and members collected so far. Linking supplies the sites to the same reader. The reply contains the steps of `reader.mjs` in order, with the same strings, numbers, booleans and nulls. Export and name queries return the names in order. Loading TypeScript happens in this process. A missing tool or failed start names the requesting file or module in one diagnostic. Closing the command closes the connection, ends and reaps the process. The child also exits on end of input.

The command gives Node only its end of a Unix socket pair. Linux sets close-on-exec on creation and suppresses SIGPIPE per send. macOS sets close-on-exec on both descriptors before starting Node and suppresses SIGPIPE on the command’s socket. Both clear close-on-exec only on the end passed to Node. The command reads the environment through `environ` on Linux and `_NSGetEnviron` on macOS.

Run the command cases of this target with both executables. Check a package without Node on the search path and a native file that needs Node. For the command’s own sources compare generated files, including maps, with the command on Node through two generations.

### The compiler as a project

The compiler as a project selects the functions of `index.ts` of the frontend and of `src/index.ts`. Its functions without a body are linked in the form `native` to `./platform.mjs`. The exported frontend, `project.json`, names them and says how they behave, in the form of a file with rules ([part 6](06-libraries.md#8-native-files)). The name and `arity` of each one are compared with the function that the platform has, and the text with the rules is compared with a digest in `runtime/node.json`.

### Scripts

| File | Owns |
| --- | --- |
| build/build.mjs, target.mjs | building the package with the two builds of [section 6](#6-how-the-command-is-built): `dist` has the compiled files in `dist/compiler`, the runtime files in `dist/runtime` and the files with a fixed form. `target.mjs` supplies this repository root to `targetInputs` from `@tsonic/host/build`. The released compiler gets the explicit `uint32` import. The current compiler uses the same declarations without that header. |
| build/command-package.mjs, first-command.mjs | the sources of the command, and its first build ([section 6](#6-how-the-command-is-built)) |
| build/project.mjs | a project of files that a script knows, its check, and writing an output |
| build/compiler/compiler-project.mjs | the compiler as a project: the exported frontend, and this repository if it is wanted. All files are roots. |
| build/compiler/generate.mjs | emitting the compiler with its platform |
| build/compiler/build-frontend.mjs, check-frontend.mjs | the commands of [rebuild.md](../../docs/rebuild.md): the first uses the installed package, the second an emitted compiler |
| build/load-compiler.mjs | the functions of an emitted compiler, by its manifest |
| build/platform/files.mjs, build/platform/verify.mjs | comparing the platform files with `runtime/node.json`, and showing that loading them does nothing |
| build/platform/inputs.mjs | the files that the build reads, also those of the frontend and of `node-js` |
| build/check-dist.mjs | that `dist` was built from these files, before packing |

## 7. Tests

Every test of a whole program starts the command of `dist`. `faults.mjs`, which makes the calls that change files fail, refuses every path outside of the temporary folder of the case.

The proof that the command builds itself is in [section 6](#6-how-the-command-is-built): the output is the same as that of the build after it. The files of the tests are in [part 8](08-tests.md#1-files).

### Provider package names

The JavaScript target returns `js` from `name()`. The shared command
owns editor paths under part 21 §8. Derive them from compatible direct
packages in installation order. Give types priority over source.
An empty installation has only the wildcard fallback. Never infer a
provider package by suffix. The JavaScript help names the two packages
a user can install, @tsonic/node-js and @tsonic/globals-js.

## 8. Shared command and driver

Under [shared part 21](../../../../cli/command/design/21-command.md)
leave `plan.system` unset for portable output. Resolve the selected system
branch on the running host. Use the installed package's ordinary source
graph to register the following inputs from `@tsonic/javascript`.
Forward every declared driver input by declaration id.

| Slot | Module | Export |
| --- | --- | --- |
| launch | `common:executor/driver` | `launch` |
| executor | `common:executor/driver` | `Executor` |
| install | `common:tasks/install` | `install` |
| frame | `common:tasks/frame` | `frame` |
| report | `common:executor/loop` | `reportUncaught` |
| host | `common:host-failure` | `raise` |
| claim | `common:host-failure` | `claim` |

The shared project checks the driver roots. Use [part 10](10-machine.md#application-entry)
for the reached entry and external ids. A programmatic caller uses its
own checked project. Do not discover a package from a type name.

`Question.libraries` contains installed Tsonic packages that supplied
a module, in discovery order. Preserve the folder and instance together,
also for multiple installations of one name. Pass these to the reader
along with the project folder, library flag, uses and member names.
`Use.source` is the resolved explicit file or null. Never scan for an
alternative dependency. Bind a reference into those sources with
`referSource`. Test an empty list, a transitive import and two packages
with equal module paths but different instance ids.

### 8.1. First command imports

The four first command builds use the same installed source resolver.
Register launch, executor, install, frame, report, host and claim with
the project before asking for imports. Add each module once using the
installed package identity and variant. These entries are driver inputs,
never extra public roots. A source-only compiler bootstrap has no installed
resolver and no package driver.

The Node URL provider imports Address from common:url/endpoint. During
the first command build, collect common: modules from the wrapper's
installed @tsonic/common source, including their relative imports and
rules. Keep the two package identities distinct. Only the remaining
JavaScript dependencies go to the TypeScript reader. Reject a missing
library there by name before constructing a TypeScript source path.
Bind the checked runtime role once for command linking and direct emission. Use the selected host and claim exports for failures. No separate report factory is installed.

#### Installed Tsonic source selection

The first command and the client checker use the target file before
the default, as in the installed command. For example a request for
`common:hash/equal` reads `src/hash/equal.js.ts` when present, else
`src/hash/equal.ts`. Keep the logical module `hash/equal.ts` in both
cases. Apply this to installed relative dependencies too. For an
installed pair only the selected file enters the project. The common
file establishes portability by its presence. Do not read its body,
follow its imports or add a form. Supply the file and address targets per command 21 §6. Mark
a common-only public module of a multi-target library for the shared
form check. The command still checks both files for the root project
under [part 21](../../../../cli/command/design/21-command.md). A literal
JavaScript import still follows the explicit file rule below.

#### Explicit files in a compiler build

The compiler being built and the reference client checker select `.js`
before the first question. Resolve each canonical relative name within
the importing instance. Keep the ordinary Tsonic alias only when the
JavaScript path is absent. Refuse an ambiguous pair or a path outside
the source root. An installed library can be reached by a symlink.
Use the library's own source directory in that case. The compiler's
virtual source map owns the Tsonic aliases of the assembled project.

For the first build and installed commands use the same JavaScript reader
for the selected source, its declaration when required by part 6, and the actual import
from the output folder. Use one set of selected function identities.
A reader binding excludes a second search for a companion. Keep runtime
operations separate. Plain library imports still use the first command's
installed Node, common and platform packages. Declarations are inputs,
never public Tsonic client modules. Verify a real build with an installed
wrapper that imports its own file and a reference client using a shared
dependency. The seed does not compile the assembled command.

### 8.2. Declarations of built-in modules in the first command

For a short name such as process in @tsonic/node-js, ask the reader
from the installed directory of the importing package. Only its own
node-types can describe that import. Use the same rule for common and
for the project. Preserve the reader's reason when a lookup fails.
The first build must require no copy of another package's declarations
in the command root.

### 8.3. Build receipt and installed command checks

Fingerprint the common and JavaScript platform sources and Node declarations read by the
bootstrap, beside the Node sources and wrapper metadata. Keep the
same receipt for building and packing. Exercise a real installation
with the wrapper and its exact common dependency. Keep a missing
or mismatched provider visible to the command. In an isolated fixture
use a separate package directory for a deliberately broken wrapper.
Check an ordinary Node failure by observing the checked detail twice
and rethrowing the same error. A pure application needs no factory
in its emitted modules. A foreign call fails at demand before any
archive lookup in the JavaScript writer.

### 8.4. Checkout and command fixtures

Follow part 21 §12 for the checkout. Pin the direct JavaScript Node
provider and common. Link their sources from the sibling libs checkout
in the lock, including the four platform packages reached through
common. The first build uses the JavaScript platform package as a development dependency because npm does not install the dependencies of linked checkout directories. Resolve the installed supplier through common in a release. Keep the inventory closed over all declared dependencies.
Pack the actual packages in the installation trial. Never supply a
replacement runtime or omit a required transitive dependency.

A command project needs the wrapper installed above or in its source
folder. Give each independent test root an installation of the real
wrapper. Keep its modules separate from the application's own library
fixtures. Give the self-build a private module directory with the
wrapper and its dependencies. Do not write a circular link into the
checkout's node_modules. Keep the missing-provider tests isolated.
Cover the new runtime exports separately from the fault constructors
and include both new source roots in relocation and stale-file checks.

#### 8.4.1. Runtime installation closure

Identify the JavaScript supplier as @tsonic/platform-js in the wrapper
metadata. The shared launcher validates the installation. The checkout
lock follows the service edge from the Mojo and C# platform packages
to libs/service. Discover the archives for the offline installation
from the actual package dependencies. Resolve local packages by the
lock's package paths and check their identities and exact versions.
Pack each once. A missing transitive package fails the trial. Never
use a fabricated package to make that trial pass.

### 8.5. Installed source closure

Compare the module list with the exact roots and active edges of the
installed project. Check the selected native imports separately. An
unreachable registration adds no emitted file. Run a synchronous starter,
an application that needs launch and a library with no start.

### 8.6. Shared language inputs and character values

The shared command applies `autoImport` per package. Omission selects
`lang:defaults`, an empty list selects nothing and an explicit list
replaces the defaults. A host-created project begins each explicit list
once, even when it is empty. The frontend resolves `lang:` imports.
The JavaScript reader never searches the filesystem for them. Native
fixed enum members require no new JavaScript binding. Keep the existing
attribute check for every selected subject, including parameters of
methods and constructors. A library marker still fails at its site.

Use the same default imports as applications. Import `lang:storage`,
`lang:cell` and `lang:atomic` where needed. Package operations resolve
under the selected profile. A lexical owner is a `let` binding. Its
checked end controls cleanup. Exercise reached and unused declarations
and verify the position of an unavailable binding.

Represent `kindChar` (48) with a distinct plain scalar shape whose
JavaScript form is number. Its value is one Unicode scalar. Store it
in four bytes in plain memory. Constants use the low word. Zero-filled
arrays start at U+0000. Compare numbers and switch on their exact values.
A string step yields one scalar and advances past the entire code point.
A public `.d.ts` spells `char` as `number`. A JavaScript caller supplies
a scalar in 0 through 0x10ffff outside the surrogate range.

Read `.code` as the same value. For `.code8` and `.code16` evaluate the
input once. Above 127 or 65535 respectively raise `ConversionRange`
at the operation through the usual failure path, including cleanup.
Return the unchanged value otherwise. The shared checker owns literal
validity and known width errors.

The shared plan registers package and source folders with `packagePaths`.
Use the exact file that collection resolved inside the source folder.
Read its adjacent `.d.ts` for direct use. For a native binding check the export shape under part 6. Use the same reader identity for the emitted
import, including the installed-package lookup of part 6 §8. Reject a
demanded declaration with no binding. A filename match never selects an
implementation. Use the selected external’s checked discriminant. For the first compiler
build, bind the compiler host inputs explicitly to the verified platform
and the command reader. Use the ordinary reader for installed dependencies.

Exercise non-BMP iteration, constants, storage, selection and width failures
through cleanup, the public type, package import settings, parameter markers,
explicit JavaScript sources and library clients in the same run.

### 8.7. Inputs of the installed command build

Keep the private host assignments of section 6 across installation.
The program that packages the command writes its explicit source to host
map in the private package.json field tsonicCompilerHosts. The only
roles are the compiler platform and the command reader. Use the same
commandSources entries as the first build. Never derive an implementation
from the spelling of a file, an external id or an adjacent file.

The first build records the private bindings in dist/compiler/hosts.json.
Record the checked declaration's source, name and operation id, the role,
the fingerprint of the exact source bytes and the native link steps. Use the
declaring class, constructor and receiver facts supplied by the frontend.
Use those same steps for the first build. The installed reader admits a
mapping only for the project, with that same source, operation and
role. Resolve the host in the installed compiler itself. Track these inputs
with the other files of the reader. An ordinary program gets no new
native path setting. A missing assignment still fails at its use.

At declaration boundaries in part 6 section 5 a slice can be a direct
borrowed parameter. A nullable arm must have a size. Use the held list
type for that arm in all input positions, including setters and callbacks.
Keep the same element conversions, absence and ownership. Exercise both
values and absence in the same run as the installed self-build and the
module clients. Use `Task` in Tsonic tests. A host declaration can still
spell Promise<T>. Send and Sync are checked by the shared
compiler. They introduce no JavaScript value or marker.

### 8.8. Native declarations in source

Apply the external contract. An authored Tsonic declaration carries
its contract in `attr(native({...}))` and its input facts in the final
map keyed by written parameter name. A class states its capabilities in
`implements`. The shared frontend binds each marker to its subject and
checks all declarations, including unused ones. The JavaScript writer
consumes the checked `external(id)` and the selected provider steps.
The `binds` field selects an explicit JavaScript import. The marker
itself emits no runtime call.

Pass the selected source bytes once in the first build, the installed
command and dependency collection. Retain directives when placing
imports. Package the same bytes and explicit host assignments as in
section 8.7. Use SHA-256 of those bytes for each private host source.
A change confined to an attribute must invalidate the assignment.
Record the selected source among the reader inputs. Never probe, emit
or hash adjacent contract files. A platform reader can still supply
facts directly for a declaration it describes. Never combine both
suppliers for the same fact.

Exercise the ordinary import path, selected and missing native links,
an edited source contract on a private compiler host and a checked
parameter contract with a renamed marker. Keep programmatic reader
tests separate from source fixtures. Check the same declarations and
links in the first and installed builds.

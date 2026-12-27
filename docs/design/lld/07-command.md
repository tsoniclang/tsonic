# 7. Command

What the target `js` adds to the command line of the shared compiler.

The command line is written in Tsonic in the folder `command` of the repository `tsonic`. [Part 21](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/21-command.md) of its design has the commands, the settings, the rounds in which sources are found, and the interface `Target`. The rules for packages, files and names are in [part 13](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/13-modules.md). This file says what this repository adds.

Report target-specific input paths to the [shared writer](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/21-command.md#7-writing-the-output).
Its single ordered set includes every installation path and the resolved
package folder, even when several paths identify the same installation.

## 1. Files

| File | Owns | Excludes |
| --- | --- | --- |
| `main` | the start | everything else |
| `target` | dispatch of command questions, including delegation of installed Tsonic packages to the shared `command/package/npm.ts` | the answers |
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

The command option `--test` sets `Plan.test` for the build. The target
passes that value to the JavaScript emitter as `JavaScriptOptions.test`. Acknowledged array accesses
keep their bounds checks in this mode, as described in
[part 28](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/target-access/28-access.md).

| Field | Default | Meaning |
| --- | --- | --- |
| `worker` | `false` | values can be posted to other threads ([part 5](05-tasks-and-threads.md#10-threads)) |
| `exports` | none | `readExports` from the shared `settings/exports` reads one or more source files, each with a nonempty list of function names. Only a package without `main` may select them. Use the logical path `src/greet.ts` also when `src/greet.js.ts` is in force. |
| `output` | see part 13 | |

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

- `check` finds everything that `build` finds, and writes nothing.
- The rounds in which sources are found, the comparison of a folder with what would be written, and the exchange of the output folder are in part 21 of the specification.
- `target` asks the backend with `emitJavaScript`. When the emission has an internal error, the adapter calls `output.fail` with its message and cause, then returns so the command reports a compiler defect and exits with 3. A refusal of the program has a code of [section 5 of the high-level design](../HLD.md#5-limits-and-refusals) and is printed like one of the frontend. Nothing is written then.
- `build` does not run the output. An application ends with `node out/js/start.mjs`, using the shared `output/line` formatter with the actual path of the launcher. A library has no next command.

## 5. Manifest

`manifest.json` lists what a caller has to know: the exported functions with their modules and the conventions of their inputs, and the functions of libraries and native files that the output uses. `project/manifest` has the data ([part 1](01-output.md#9-files-of-a-build)), and `command/manifest` writes the text.

Write `target` (`js`), `program` (the command name and version), `profile`, `start` (the launcher path or `null`), `exports` and `bindings` in that order. Use the shared `output/json` functions `quoted`, `texts` and `listed` for strings, lists of strings and lists of written objects.

For libraries, copy the [declaration files](01-output.md#typescript-callers-of-a-library)
into the output and include the relative `types` path on each export.

## 6. How the command is built

The program consists of the frontend, `src`, `command` of `tsonic` and `command` of this repository. `commandSources` in `scripts/command-package.mjs` has this list. A name `@folder/name` is a path there. It is one library with these exports: `main` of `command/main.ts`, and the functions of `index.ts` of the frontend and of `src/index.ts`. So the command and the programming interface are the same modules, and the frontend is in the package once.

| Build | By | Result |
| --- | --- | --- |
| the first compiler | the installed release 0.2.0, from the frontend and `src` | a folder in `.temp`. Nothing of it is in the package. |
| the package, a part of `npm run build` | the first compiler, with `scripts/first-command.mjs`. It knows all files, so it has no settings, no patterns and no search. | `dist/compiler` |
| by the command itself, a test | `node scripts/command-package.mjs FOLDER` writes the same sources as one package, with the exports in `tsonic.json`, and `tsonic-js build` builds it | the same modules as in `dist/compiler`. The build of the package writes no source maps, because the archive has no sources, and it names the native files and the sources of `@tsonic/node-js` from another folder. |

The names that are exported are in `compiler/target.d.ts` and in the declarations of the frontend. Beside `dist/compiler` the build writes three files with a fixed form:

| File | Contents |
| --- | --- |
| `dist/start.mjs` | `startModule` in `project/start` enables source maps, imports `main` and calls it. `bin` in `package.json` names it. |
| `dist/index.js`, `index.d.ts` | the functions of the interface under their names, from the modules that `manifest.json` names |

The native files are used in place. So `dist/compiler` refers to `../../command/reader.mjs` and to `./platform.mjs`, and `@tsonic/node-js` is a dependency of this package.

`scripts/project.mjs` is what the scripts need to compile sources that they know: a project from files in memory, the rounds of questions, the rules of functions, and writing the output. A finding ends the script. It gets the functions of the compiler as an input, so it works with any generation of it. It imports nothing from npm, because the compiler has to be built where there are no packages ([rebuild.md](../../rebuild.md)).

The installation test packs the checkout with `dist`, `libraries` and three native files of `command`. The exported compiler functions serve the bootstrap and tests in the checkout. The [release archives](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/21-command.md#release-archives) supply the backend entry and its matching platform executable. They expose no programmatic compiler interface.

### The command on a Mojo host

The launcher script `tsonic` starts the native compiler in `@tsonic/javascript-linux-x64`
or `@tsonic/javascript-darwin-arm64`. The [shared launcher](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/21-command.md#12-installation-with-npm)
owns selection, versions and host requirements. `bin/tsonic-js` is the private executable.
The [compiler build](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/10-self-build.md#native-commands) currently uses Mojo. The package builder of tsonic-mojo uses this target’s `commandSources` and substitutes its Mojo platform and `reader.mojo.ts` with the native operations in `reader.mojo`. The command on Node keeps calling `reader.mjs` directly.

The native command finds `share/tsonic-js` beside the directory of its executable in the same way as tsonic-mojo. It contains the version, runtime, reader and its JavaScript dependencies. Both commands built on Mojo use the same input conversion and JSON reader from tsonic-mojo. The native host looks for direct dependencies up the chain of `node_modules` folders, resolves links, reads package metadata and computes relative paths. A command that needs neither JavaScript files nor npm types works without Node.

At the first request for exports of a JavaScript file, a named import, or a description of an npm module, start `node <command>/reader-process.mjs`. Keep one process for the build. It inherits the full environment so that a launcher for Node finds the same toolchain and settings as on the command line. Each request and reply occupies one line of JSON. Retry interrupted transfers using the error reported by Mojo’s standard `get_errno` immediately after the call. A description carries the uses, names and members collected so far. Linking supplies the sites to the same reader. The reply contains the steps of `reader.mjs` in order, with the same strings, numbers, booleans and nulls. Export and name queries return the names in order. Loading TypeScript happens in this process. A missing tool or failed start names the requesting file or module in one diagnostic. Closing the command closes the connection, ends and reaps the process. The child also exits on end of input.

The command gives Node only its end of a Unix socket pair. Linux sets close-on-exec on creation and suppresses SIGPIPE per send. macOS sets close-on-exec on both descriptors before starting Node and suppresses SIGPIPE on the command’s socket. Both clear close-on-exec only on the end passed to Node. The command reads the environment through `environ` on Linux and `_NSGetEnviron` on macOS.

Run the command cases of this target with both executables. Check a package without Node on the search path and a native file that needs Node. For the command’s own sources compare generated files, including maps, with the command on Node through two generations.

### The compiler as a project

The compiler as a project selects the functions of `index.ts` of the frontend and of `src/index.ts`. Its functions without a body are linked in the form `native` to `./platform.mjs`. The exported frontend, `project.json`, names them and says how they behave, in the form of a file with rules ([part 6](06-libraries.md#8-native-files)). The name and `arity` of each one are compared with the function that the platform has, and the text with the rules is compared with a digest in `runtime/node.json`.

### Scripts

| File | Owns |
| --- | --- |
| scripts/build.mjs, target.mjs | building the package with the two builds of [section 6](#6-how-the-command-is-built): `dist` has the compiled files in `dist/compiler`, the runtime files in `dist/runtime` and the files with a fixed form. `target.mjs` supplies this repository root to `targetInputs` from `@tsonic/host/build`. The released compiler gets the explicit `uint32` import. The current compiler uses the same declarations without that header. |
| scripts/command-package.mjs, first-command.mjs | the sources of the command, and its first build ([section 6](#6-how-the-command-is-built)) |
| scripts/project.mjs | a project of files that a script knows, its check, and writing an output |
| scripts/compiler/compiler-project.mjs | the compiler as a project: the exported frontend, and this repository if it is wanted. All files are roots. |
| scripts/compiler/generate.mjs | emitting the compiler with its platform |
| scripts/compiler/build-frontend.mjs, check-frontend.mjs | the commands of [rebuild.md](../../rebuild.md): the first uses the installed package, the second an emitted compiler |
| scripts/compiler/load-compiler.mjs | the functions of an emitted compiler, by its manifest |
| scripts/pattern-reader.mjs, join.mjs | `runtime/reader.mjs`: the reader of patterns of the frontend, compiled by the compiler that was just built, and several modules joined into one file ([part 4](04-functions.md#13-regular-expressions)) |
| scripts/platform/files.mjs, scripts/platform/verify.mjs | comparing the platform files with `runtime/node.json`, and showing that loading them does nothing |
| scripts/platform/inputs.mjs | the files that the build reads, also those of the frontend and of `node-js` |
| scripts/check-dist.mjs | that `dist` was built from these files, before packing |

## 7. Tests

Every test of a whole program starts the command of `dist`. `faults.mjs`, which makes the calls that change files fail, refuses every path outside of the temporary folder of the case.

The proof that the command builds itself is in [section 6](#6-how-the-command-is-built): the output is the same as that of the build after it. The files of the tests are in [part 8](08-tests.md#1-files).

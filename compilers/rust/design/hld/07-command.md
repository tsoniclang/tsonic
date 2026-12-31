# 7. Command

Report all Rust input paths to the shared output writer.
Include every installation path and resolved package folder in the ordered set.

## 1. Files

| File | Owns | Excludes |
| --- | --- | --- |
| `main` | the start: makes the target, runs the shared command, ends with its code | everything else |
| `target` | the class that implements `Target`: which file answers which question | the answers |
| `describe` | the versions of Rust, the edition and the runtime; the rows of the reader as calls of `Answer` | reading a crate |
| `links` | the rows of the reader and the functions of native files as links of the backend | which functions are reached |
| `manifest` | order and content of the Rust fields | JSON quoting and lists |
| `build` | the line for `cargo` that `build` prints | running it |
| `project` | verify the selected Cargo target and its output path | Cargo profile settings |

`command` is the only folder that knows both `src` and `libraries`.

The command implements `emit(this: mut<Rust>, assembly: mut<Assembly>, plan: Plan, output: mut<Output>): void`.
Pass the accepted assembly to shared selection once. Borrow its program after
selection and use the returned bodies for the entire output. The target never
allocates a stamp source.

## 2. Settings

The key is `rust`. An application with the default settings has

    { "main": "src/main.ts", "targets": ["rust"] }

The shared command reads `name`, `main`, `targets`, `source`, `files`,
`output`, `autoImport` and `internal`. The default source folder
is `src`. The object form of `targets` can override the output for Rust.
Read requested exports in settings order. Resolve them only after publication.

| Field | Default | Meaning |
| --- | --- | --- |
| `exports` | none | functions that code of Rust calls: for each file a list of names. Only a package without `main` can have it. |
| `output` | `out/rust` | generated Rust directory |

    { "targets": { "rust": { "exports": { "src/greet.ts": ["greet", "leave"] } } } }

Each key of `exports` is the path of the common file relative to the package.
Pass the ordered choices with the assembly. The command and API use ByName for a root and a name. Numbered API requests use ById. Keep erroneous requests too. For RUST_EXPORT use the first shared issue with its zero-based position. ApplicationChoices and NoLibraryEntry have no position. InvalidId, InvalidRoot, Missing, Ambiguous and Repeated identify the choice. Libraries use `[lib]` with `lib.rs`.
Shared part 21 exposes a source library without a main or exports as
`Question.library`. Its `check` visits all applicable modules and skips
emission, including native link inspection. Its `build` is a usage error.
In `describe`, return without a Cargo project or runtime check exactly when
`question.library` is true and `question.uses` is empty. A crate request
still needs the installed dependencies. An application or exported Rust
library still needs its Cargo project even without any crate request.

Install Tsonic libraries with npm. Pure libraries need no Cargo entry. For a native Rust library add its installed path to the project once, for example `cargo add --path node_modules/@tsonic/platform-rust`. RUST_LINK supplies the command for the resolved instance as described in [part 6](06-libraries.md#2-finding). Neither check nor build edits Cargo.toml.

The crates, their versions and features, the profiles and the options for the linker are in `Cargo.toml` (rule B3). There is no field here that repeats one of them, and none that says whether a crate can be trusted.

## 3. New packages

`tsonic new rust` and `tsonic help rust` print the setup steps and
[the Rust handbook](https://tsonic.org/handbook/rust/build/). Include
this address with each Cargo project diagnostic. A diagnostic and the setup text name the command for the package that Node finds
from this folder, for example `cargo add --path ../../node_modules/@tsonic/rust/runtime`. Without an installation they name
`npm install @tsonic/rust`. A missing Cargo.toml names `cargo init --bin --name app` and `cargo init --lib`, because the same
project can give either output. The text also has the npm lines for the compiler and the common library.

The shared command writes tsonic.json, tsconfig.json and src/main.ts
(or src/index.ts with `--library NAME`). Rust supplies no project files.
For a new application use Rust 1.98.1 or later and run these steps in an empty folder.

    cargo init --bin --name app
    npm init -y
    npm install --save-dev tsonic @tsonic/rust
    npm install @tsonic/common
    npx tsonic new rust

Move the unused Cargo sample src/main.rs outside src. Keep edition 2024.
Append these tables to Cargo.toml.

    [[bin]]
    name = "app"
    path = "out/rust/main.rs"

Cargo’s default panic profile works. The optional release setting `panic = "abort"` can reduce binary size. The runtime guards calls into native code under either profile.

Add the runtime, the platform crate and the crate used directly by generated platform calls.

    cargo add --path node_modules/@tsonic/rust/runtime
    cargo add --path node_modules/@tsonic/platform-rust
    cargo add libc@0.2

For a Rust library output use `cargo init --lib` and [lib] with
`path = "out/rust/lib.rs"` in place of [[bin]]. Substitute the configured
output folder where applicable. Pure source libraries need no Cargo files
for distribution. See [part 1](01-output.md#9-files-of-a-build).

Check and build identify tool and runtime version problems with RUST_VERSION,
and missing crate edges or output paths with RUST_LINK. Give the exact
command or manifest lines. Neither command changes the Cargo project.
Build writes target files, prints the next command and stops. Users run
Cargo separately for setup, fetching, compiling, running and publishing.
No flags pass through. Only inspection of imported types may run platform tools.

## 4. Check and build

Editor paths come from the shared command (shared part 21, sections 8
and 12) and the directly installed compatible libraries. Without them only
the wildcard for types and source remains. The first module suffix stays
`.rust`.

| Function of `Target` | Here |
| --- | --- |
| `name`, `program`, `ending` | `rust`, `tsonic-rust` with its version, `.rs` |
| `input` | the bytes of a source, through `reader/bytes`, without transcoding the file |
| `configure` | the fields of section 2 |
| `installed` | the shared npm reader resolves Tsonic dependencies from each importing folder. Use the selected package identity, version, content and folder. The Rust reader looks up native dependencies only. |
| `describe` | checks the manifest and reads imported crate signatures on demand ([part 6](06-libraries.md#3-reading)) |
| `setup`, `handbook` | instructions and the folder `rust`. The shared command appends the handbook URL once. |
| `emit` | inspect required native files, bind provider paths to the published rows and write the project of part 1 |

- **Versions.** Check edition 2024 and the exact `tsonic_runtime` dependency against the project manifest. Reject an incompatible declared `rust-version`. When the target needs the Rust tools, check their availability, `rustc -V` against the pinned minimum and Rustdoc's answer against the known formats. Apply [the Cargo availability rule](06-libraries.md#3-reading) even for a plain program. Cargo checks the installed compiler when it builds the output. No version probe is needed for launcher help or version. A global failure in `describe` uses `answer.refuse` once at `tsonic.json`, including with no imports. A later failure of a native link uses `output.refuseAt` at the declaration. Report the required and observed versions and the remedy.
- **Inspection failures.** Use [part 6](06-libraries.md#3-reading) for the tools. A missing executable, a rustc below the pin or an unknown document format gives RUST_VERSION. Report it at the settings file for imports and at the first affected declaration for a native file. An unavailable tool never suggests fetching a crate.
- **`check`** performs the same work as `build` through emission and checks the output location. The writer confines its inspection output to `target/tsonic/read`. This restriction does not constrain code run by Cargo. On a cache miss, Rustdoc can execute build scripts and procedural macros of imported crates and dependencies, even during `check`. Give the advance warning of [part 6](06-libraries.md#3-reading) in `new`, `help` and the handbook. The shared command owns all printing. No separate preparation step is needed.
- **`build`** writes the folder of [part 1](01-output.md#9-files-of-a-build) and never starts `cargo build` (rule B1). Only the shared writer replaces the marked output folder. It checks `output.uses` and the old and new paths, and recovers an interrupted replacement as in shared part 21 §7. A failed check leaves the old output intact.
- **The next step** is printed with `output.next`:

      cargo build --release

- The shared command reports findings on stderr using one-based lines and UTF-16 columns. It prints successful results on stdout. Its exit codes are 0 for success, 1 for findings, 2 for usage and 3 for an I/O error or compiler defect. A refusal is distinct from a defect. See the [code table](../HLD.md#5-limits-and-refusals).
- A generated project must pass Rust type, move, lifetime, visibility and native trait checks. A rejection of a supported program attributable to generated Rust is a writer defect. Preserve the native diagnostic, target version and originating Tsonic site. Never reclassify it as an ownership error.
- **`cargo build` alone** does not look at the sources in Tsonic. A `build.rs` that starts `tsonic-rust` would make every build of the output depend on the compiler and would run it inside of Cargo's lock. So there is none.

## 5. Manifest

| Field | Contents |
| --- | --- |
| `target`, `program` | `rust`, the name and version of `tsonic-rust` |
| `profile` | `release`, the profile of the printed Cargo command |
| `start` | `main.rs`, or `lib.rs` for a library |
| `exports` | selected entries in order, root module, source and Rust names, printed input types including companion names, `fails`, `waits` and `task` |
| `types` | public name under `types`, kind, constituent parts, origin, aliases, `nativeOwner` and `extended` from facts.names.collided |
| `rust` | the lowest version of Rust and the edition |
| `runtime` | the version of `tsonic_runtime` |
| `files` | the files of the output |
| `packages` | name, version and checksum of each crate that was described, in the order in which they were read |

For each public type, `nativeOwner` is the boolean from the same
layout/class decision that wraps a foreign class in Native. True means
that an owned binding of T carries `tsonic_runtime::Owned<tsonic_runtime::Native<T>>`.
A loan still uses T by reference. Store the whole owner, lend from it
and retire it once. False excludes this particular wrapper pair. Other
release policies follow their own contracts. Aliases share the decision.

Publish the fact in project/exposure.ts and project/manifest.ts, the
public declaration in build/target.d.ts and command/manifest.ts.
Consumers never deduce it from a type name or generated code. Check a
foreign owner and an implicitly copied class in the same export set,
including aliases, and compare the JSON to the public binding.

Publish the same export facts in memory and on disk. `fails` describes the outer Rust Result. `waits` marks the async entry that starts a task. `task` marks a synchronous entry returning a task as its value. These last two flags exclude each other. For example, `async function work(): Task<int32>` has `waits`. An ordinary function returning `work()` has `task`. A failure delivered by the task belongs to its wait.

Write these fields in order using shared JSON. Both commands pass the effective fields reported by Cargo to `reader/cargo`.

## 6. How the command is built

- `src`, `libraries` and `command` are written in Tsonic. The inspection hosts are `reader/tool.mjs` and `reader/tool.rs`. Both execute the requests of the Tsonic reader. `reader/probe.ts` prepares Rustdoc arguments and its package environment.
- Node hosts the bootstrap command. Exercise the same command inputs with the native executable when supplied.
- Run `npm run build -- --runtime` in the backend before staging the bootstrap command. This builds the JavaScript API first and then its runtime. If `dist/compiler/platform.mjs` is missing, `command-package.mjs` names this command and stops before creating the destination.
- **The native command.** `build/command-package.mjs` enumerates the shared compiler, `command`, `libraries` and `src` once. Run `node build/native-command.mjs NEW_DIRECTORY STAGED_RUNTIME LIBS` to stage that inventory, the Rust platform sources, native tool bindings and the installed library tree from LIBS. Generate the initial lock with `cargo generate-lockfile --offline` in the new directory. Reuse that lock unchanged across generations. Run the bootstrap command with `build` there, then `cargo build --offline --locked`. Repeat with the resulting native command in a fresh copy of the same inputs.
- **Comparison.** For `test/self/self.test.mjs` set `TSONIC_RUST_COMMAND` to the bootstrap entry, `TSONIC_RUST_NATIVE` to the executable and `TSONIC_RUST_GENERATIONS` to a JSON array of the three distinct `out/rust` directories in build order. An absent prerequisite skips its comparison. A skipped comparison supplies no release evidence.

### Building the inspection host

Both command packages include common for SHA-256. The seed uses the
JavaScript host of the reader. When staging the native package, bind each
tool declaration by an ordinary named import from `./tool.rs` and a
`binds` attribute. Keep the same signature, parameter contracts and
effects in both packages. Expose each list of text at the public Rust
boundary as `Vec<Text>`. Private implementation aliases stay inside the
host. Exercise both command forms with a damaged copy of a registry
archive and an intact lock. Compare self-hosted outputs with installed
libraries and a locked project. The native process must find all required
Rust tools and must succeed without Node on its search path.

The native command uses the Rust standard library, our runtime and
platform, and rust-lang's libc for platform operations. The runtime
itself needs only the standard library. No other registry crate enters
the command. Cargo supplies manifest data. Stage the same JSON library
sources for both builds. The reader owns all Cargo and rustdoc decisions
as described in part 6. The host supplies process and file operations.

The external contract owns the declarations in reader/bytes.ts and
reader/tool.ts. Keep native facts on each declaration and parameter.
The shared checker supplies all contract decisions through external(id).
The seed needs an implementation for each selected host operation. Keep
one inventory in build/command-package.mjs. Portable and backend
platform rows identify the platform implementation. Assign bytes and
tool explicitly by module identity. Preserve the same inventory for
the ordinary command, the projected reader and the reader fixtures.

In build/bootstrap.mjs use the installed JavaScript first build to
collect, check and select the entry. Supply library operations through
the installed library reader. For each remaining project operation use
the checked module identity to look up its assigned host, and the
checked operation to link its export. A missing host stops the build.
No adjacent filename inference, scanning for declarations or exception
in the JavaScript command is needed. Resolve paths from the physical
output directory, including when staging through a symbolic link.

Use the shared launcher's stageBackend for the Rust wrapper, including
its selected driver exports. Stage common, globals-native,
node-native and platform-rust from the same library checkout. Check
package names, versions and Rust targets before copying their declared
files. Only platform_rust and tsonic_runtime are local Cargo dependencies
of the command. Include libc when generated native imports use it.
Check the staged paths, package licenses and Cargo sources in the
dependency tests and script for notices. Run the shutdown clients on
the same installation as the command.

For the native command, nativeSources
in build/command-package.mjs starts with a fresh commandSources map.
It asks the compiler build for selfBuildSources("utf8"). Stage each source at
its supplied path with the path translation of build/command-package.mjs
and no native binding. This replaces the seed declarations for strings, IEEE
conversion, Wide and formatting, and adds the UTF-8 unit operations.
Keep NumericBits from the shared sources. The Node bootstrap uses the
original seed. Never mix the two sets of compiler platform modules.

In platform/bitcast.ts import f32 and f64 from std::primitive.
Implement bits32, bits64, floatFrom32 and floatFrom64 with their
ordinary to_bits and from_bits operations at the same width. Stage
the file as frontend/platform/bitcast.ts. Keep core, words, choice,
list, names, unicode, input, utf8 and backend/bytes in Tsonic.
A text unit on this host is one UTF-8 byte. Use the shared at8 and
offset8 operations including the end boundary. Validate file input
before interpreting bytes as text.

Use the same path translation for Rust platform inputs. Require a
matching declaration path for each replacement. The unit operations
and bitcast are additions. Use the package's normal text and slash dependencies. The native command consumes the same source graph as the selected build.

In test/architecture/dependencies.test.mjs compare the five staged
modules with the placed shared bodies. Check the bit conversions,
absence of native files and bindings for those bodies, and the unchanged
seed. Update the exact native inventory in test/architecture/native.test.mjs
when retiring the former implementations. Check both widths through
the installed reader with signed zero and nontrivial finite values.

- **Size.** Build the native command as one crate. Record peak resident memory for the largest process and for the whole build, together with time and generated size. If the distribution build exceeds 4 GB, identify excessive emitted forms first. Consider a division along acyclic dependencies only after measuring the corrected output.

### Distribution

Install the shared launcher and the Rust backend in the project. The backend supplies
the [native compiler build](../../../../docs/guide/rebuild.md) for that host.

After the setup in section 3 run

    cargo fetch
    npx tsonic check
    npx tsonic build
    cargo build --release
    cargo run --release

This example uses the empty application from `new`. Cargo supplies the
toolchain dependencies and lock file. A missing crate or lock file needed for [inspection](06-libraries.md#3-reading)
gives RUST_LINK with `cargo fetch` as the remedy.
The Rust compiler and Cargo are installed separately. The launcher needs
Node on a [supported host](https://github.com/tsoniclang/tsonic/blob/main/cli/command/design/21-command.md#12-installation-with-npm).
The installed compiler executable and the generated application
have no Node dependency.

The shared launcher owns the host table and the backend mapping. Generate
the exact-version `optionalDependencies` of `@tsonic/rust` from that table.
The initial rows give `@tsonic/rust-linux-x64` (Linux x64, glibc) and
`@tsonic/rust-darwin-arm64` (Apple silicon). macOS Intel is excluded.
Linux ARM64 is planned. Add its package and tests when the shared row
is enabled. Do not advertise it before then.
Check each executable against the shared installation floor. The Linux
x64 build requires glibc 2.39. The Apple silicon binary targets macOS
11.0 and the launcher requires 13.5. Record the version needs and
deployment target from the actual executables for each release.

Use the same Rust toolchain and command project as the native build.
Run `node build/notices.mjs COMMAND/Cargo.lock INSTALL [CARGO_HOME ...]`.
The script reads the standard library notices from the installed Rust
documentation and the crate archives from the local Cargo caches. It
takes the inventory from locked offline Cargo metadata for all targets
and features. Match each archive to its complete Cargo lock record as in
[part 6](06-libraries.md#2-finding) before reading license and attribution files with tar. The full lock includes dependencies for
other platforms. Set extra cache roots if needed. Missing source texts,
unknown packages or unexpected lock entries stop collection for review.
The script writes LICENSE and NOTICE-rust.txt into INSTALL.
The packer adds NOTICE-frontend.md from the shared compiler's license.

Use `node build/binaries.mjs INSTALL INSTALL FRESH_DIRECTORY` with the
shared launcher checkout. Its release functions stage each native build
and the notices with the
matching `os`, `cpu` and, for Linux, `libc` filters. Export the executable
as `./compiler`, retain execute permission and include the toolchain and
runtime version requirements. No install script, network download on
first use or search of PATH for a compiler backend. The launcher resolves
the backend from the project and the exact binary from that package.
Missing backend, unavailable platform, omitted optional package, version
mismatch and process start failure are launcher errors. For an absent
binary on a supported machine name the package and suggest
`npm install --include=optional`.

For `check` and `build` the launcher resolves all configured backends and
binaries before invoking any. Run in settings order with the same folder,
streams, arguments and environment. Stop at the first failure, preserving
its exit status. Atomic replacement applies to one target at a time.
Forward SIGINT, SIGTERM and SIGHUP to the active command. Propagate
termination by signal. Bare `--help` and `--version` belong to the launcher.
The shared installation proposal owns release compatibility and minimum
host libraries. Confirm both against the packaged executables before
distribution.

npm distributes the runtime sources and Cargo.toml in @tsonic/rust/runtime.
No Tsonic crate goes to crates.io. Cargo resolves the application and
native dependencies to one physical path. A copy of the same struct in
each crate fails Rust type checking with E0308 when passed across the
boundary. A shared dependency preserves type identity. See
[the library layout](https://github.com/tsoniclang/tsonic/blob/main/compilers/rust/docs/libraries.md#2-the-crate-of-a-library).
The command verifies the installed crate name and version and records
the runtime manifest among its inputs. The distribution check installs
the packed npm backend and native libraries into a clean client.

## 7. Tests

| Proof | Group |
| --- | --- |
| packages that `check` and `build` accept and refuse; the files, the messages, the exit code; the printed line builds the program | command |
| `new` in an empty folder, in one after `cargo init`, and for a library. Keep Cargo files unchanged. Check the setup text and the single handbook link for both `new` and `help`. | command |
| Check a source library without Cargo files, then import a Rust crate in it. Both need the tools. Only the second needs a Cargo project. With the same empty imports an application and a library with exports must both diagnose absent Cargo files. | command |
| each check of versions. Run `--version` and help without platform tools or a Cargo project. | command |
| Remove the tools from PATH for a Rust import and for a reached native file. Substitute an older compiler. Require RUST_VERSION and a location in each case. | command |
| no `Cargo.lock`, a crate that is not fetched, a crate that does not build | command |
| every finding of `build` comes from `check` too, such as a function that is missing in a native file | command |
| a second `check` reuses a current answer. A feature change triggers a fresh inspection. Check file changes are confined to the inspection cache. When cargo or rustc is absent, both check and build give one setup message naming the missing tool and the install command. A broken cargo or malformed manifest always fails | command |
| a source nested 128 deep is accepted by the finished command on the stack of an ordinary process, and 129 is refused at its place, in the dev profile too. If the stack is too small, the command does its work in a thread with a larger one. | self |
| the finished command checks and builds a package in a folder in which `node` and `npm` cannot be found | self |
| the compiler that Rust built gives the same output as the one on Node, and the compiler built from that result gives the same output again | self |
| pack and install from a lock file with scripts disabled on both hosts, exercise the example and the launcher errors above, including a missing second backend and omitted optional packages | command |
| check the native compiler executable independently of the launcher. A Rust project needs no Mojo development files | self |

### Editor declarations

Follow [part 21](https://github.com/tsoniclang/tsonic/blob/main/cli/command/design/21-command.md#editor-declarations).
The launcher supplies `types/index.d.ts`. Use only `tsonic` in
`compilerOptions.types`, with no ambient platform libraries. Use no emit,
bundler resolution and the Rust suffix first. Map `node:*`, `js:*`,
and package subpaths to the actual installed declarations, with
source fallback for unpackaged projects. Keep user settings intact.

Run shared `tools/release/src/editor.mjs` at packaging. Preserve paths and suffixes
from `src` under `types`. Convert overload bodies to signatures on a copy
and omit origin arguments only from editor identities. Preserve visibility,
re-exports and generic, optional and rest parameters. Include all declarations
in the archive. Missing or malformed output fails packaging. TypeScript
is a packaging dependency. Do not load a target or execute a library.
Verify archive contents and editor resolution separately from source
checking. Rust package archive checks await the installed packages.

## 8. Checked input for the shared Rust service

The shared service design in tools/bridge/design/LLD.md owns the contract
selection, version 2 ABI, generator and admission rules for both consumers.
One generator uses the Rust supplier's actual checked entry points and
the Rust writer's actual export symbols. Keep these together. No list
of filesystem names or second status encoding belongs to this target.

### One compiler instance

`build/command-package.mjs` accepts the path to the typed reader
source as the optional second argument to `commandPackage`. With it,
stage the reader and `build/host-command.ts` beside the command.
Resolve shared imports to the very same modules. Use this entry instead
of `command/main.ts` only for the explicit service build. The ordinary
command needs neither the reader nor the private build artifacts.

`command/target.ts` accepts an optional checked projection from the
entry point. Resolve the real platform imports through the usual
Rust reader and the project's locked Cargo inputs including libc.
After successful selection, emission and project checks, apply the
projection to that same Program in the same compilation. Write
`host-graph.json` alongside `manifest.json` through the command output.
Never pass a Program to a separately compiled reader.

`build/host-command.ts` projects the reader's checked operations
and all reachable shapes once per type id. Seed with input and result
parts, then follow each shape's ordered parts. Preserve cycles as ids
for the generator to diagnose. Use arrays named `operations` and
`shapes` matching the reader's Operation and Shape records, including
instance, module, source and body ids, receiver, effects, passing modes,
visibility, open types, extent and exact labels. Shape ids may be sparse.
In each shape write the boolean `implicit` from Shape.implicit beside
`open`. This is the checked implicit-copy permission. A foreign
storage choice such as `nativeOwner` cannot supply that permission.
Write `aliases` from checkedAliases with module, instance, name and
type id. Include each selected alias and externally exposed failure type
as an ordinary shape root. Preserve the checked native type and the
platform error identity. The projection has no separate `failurePlan`
field. Follow the same ids as for any other alias or operation.
Write the bridge reader's checked `roles` with key, ordered input
type ids and result type id. Seed the same shape traversal with the
role inputs and result. The checked host external supplies the
failure boundary. An empty role list is valid for an infallible
standalone service.
Use the shared JSON encoder without reconstructing types from names.

`test/command/host-graph.test.mjs` checks separate staging and projection
including repeated shapes and failures. Check a real native import
through the staged command and absence of the graph in ordinary builds.

### Packaging and admission

`build/build-host.mjs` stages a fresh platform project with the
selected common provider, typed reader, matching versions, a locked
Cargo project and a private runtime. Require a library and use its
emitted manifest and checked graph together. Pass those inputs to
generateDetached with the package identity, version, instance, chosen
prefix, requested systems and consumer targets. Resolve the manifest's
library path before handing its entries to the generator. Put generated
Rust entries in that crate and use the same runtime as the selected native bindings. Never overwrite an installation. Build the static library
offline with unwinding and verify the generated symbols for the requested
system and architecture. No consumer installs a partial service.

## 9. Output system

In configure register the selected system with plan.system before source
collection. In `command/target.ts` use the same selection as the native
descriptions. Read CARGO_BUILD_TARGET and RUSTC through the environment()
view of node:process. A missing value comes back as null. If the target is absent,
run the compiler selected by RUSTC, defaulting to rustc, with the single
argument -vV in the project folder. Use node:child_process without a
shell. Require success and read the host field. This early step needs no
Rustdoc data, Cargo graph, new tool binding or native helper.

Choose linux for Linux x64 and macos for Darwin arm64. Refuse unsupported
or malformed triples before requesting native declarations. Never infer
the output from the JavaScript machine. Exercise both explicit targets,
the selected compiler host, an invalid override and a native import
guarded by the selected system. Check the unchanged native inventory.

## 10. Driver inputs

In `command/target.ts` read the installation's driver bindings. Register the wrapper, slot, specifier and export with `plan.driver` under shared part 21 §6. Resolve each through the installed package, without altering a user's import map. Use exactly the installed inputs. Reject an executor registration without launch. Only launch admits a private driver module. Shared selection supplies the closed identities, which may be absent on a synchronous path.

`command/describe.ts` reads `Question.libraries` in discovery order. Each row gives the instance and folder of an installed package that supplied a module. Resolve its native manifest under that folder. Key paths and dependencies by that instance, preserving two installations with the same name. Use `Question.uses` for requested names and exact native paths, `members` for the member spellings and `library` for the output kind. An installation alone demands no emitted call.

The compiler packages for both builds take the compiler auto imports
from the JavaScript bootstrap project. Keep this input beside the
ordinary entry and service projection. Use one copy for the Rust
native build as well. Application auto imports belong to that project.

The installed wrapper registers frame from common:tasks/frame with
export frame beside install. Its selected id, its caller requirements
and the result fields come from the same checked driver as launch.
The common frame offers failures from poll and end to its executor.
Register `reportUncaught` from `common:executor/loop` as `report`
for a background statement whose admission fails before polling.

For the native reader request the exported `Pointer` from
`common:pointers` using `plan.sourceType` on this wrapper. Publish
the resolved instance, module and export through `answer.referSource`
only in descriptions with a pointer. A second installation in the
application never supplies the wrapper's type.

Check one synchronous application, a plain job without launch, a job whose end needs an executor, both suspend overloads, one application with a driving wrapper and a library that requires a caller. Inspect the manifest and source. Only a reached wrapper or helper is emitted. Check two installations with distinct native sources and a missing registered export.

## 11. Platform functions are ordinary imports

Use a Rust import with its native name or a source alias. Shared
module and external contracts own discovery, overload selection and the operation
contract. In command/describe.ts publish the same reader item as for
any Rust import. In command/links.ts close that identity with the
selected actuals. A rule for a foreign archive continues to name its
archive. Remove the parallel declaration lookup and its projection,
including command/requests.ts. Keep package folder discovery with
the ordinary adjacent source collector. In reader/native.ts keep
signature comparison private to the reader.

A variadic address still requires a single selected storage type
and an unsafe Rust operation. In src/emit/adapters/foreign.ts pass
the checked address without a Rust type argument. No special case
for empty actuals remains. In test/command/host-graph.test.mjs use a
renamed ordinary import, a call with a nominal lookalike, a wrong
result and a call lacking the required safety premise. Check the
rejections on actual uses. A removed declaration form contributes
no unused request to validate.

## 12. Native source suffix

In command/target.ts Rust supplies `.rs` to Target.sourceEnding().
The module contract uses it for an explicit file import. Use.source holds
the resolved absolute file or null for a library. Only the reader links an explicit import. See part 6 §8.

## 13. Missing package modules

In command/describe.ts a request left after shared module resolution
may still name a package namespace. A single colon separating a prefix
from a module path cannot name a Cargo crate. Keep that request out of
the documentation queue. Answer missing at its original position with
the full specifier and the absence of a Rust file. Shared owns the site
and the installation lookup. Do not search a parent folder for a crate
or propose fetching dependencies of the package that made the import.
Continue to read Rust paths with double colons through the ordinary
crate reader, including its errors for missing locked dependencies.

In test/command/host-graph.test.mjs import through an installed package
with no Cargo manifest. Its source re-exports a missing platform module.
Check the full module name and absence of Cargo repair advice. The
ordinary Rust imports in the same fixture must still resolve.

## 14. Shared inputs and the necessity of each Rust form

Use the language imports of the selected package. Omission supplies
lang:defaults. A written list replaces it, including the empty list.
The compiler assembly uses the shared compiler package list of automatic imports, including common:prelude. A language module has no Rust
path. Preserve the parameter subject of a method or constructor marker
on the written input, excluding the receiver. Apply the reader's subject
check there. An unsupported subject remains a diagnostic.

| Shared input | Rust form and the limit that requires it |
| --- | --- |
| Fixed member | Publish fixed only for a total effect-free unit variant of the exact closed enum with no receiver or input. Keep the path without call brackets at the original evaluation. Payload constructors still take arguments. |
| Character | Use Rust char at both sides of a call, in scalar constants, zero, comparisons, cases and text advance. Its code is the scalar as uint32. For code8 and code16 accept through 127 and 65535 respectively, then take the ordinary conversion failure and cleanup path. |
| Native type argument or owned part | Rust owns ordinary destruction, including native Drop. The local guard that schedules disposal is insufficient reason to reject a transfer. Propagate only an ets end or a fallible end through the published owned edges for this restriction. Keep the independent bounds, transfer and lifetime checks of part 6 §7. |
| wholeBacking | Use a reference to the original whole variant storage only where that storage is proved for every delivery of this representation. A bare alternative can be widened without a containing enum. Such deliveries retain the tagged loan. |
| stableArm | Bind the arm once over the proved interval of direct projections. Reread fields at their actual operations. A replacement, different root, cleanup or unknown effect ends the interval. |
| jointActivation | For the two checked disjoint index arguments of the same call use one simultaneous access at activation. Keep address formation and bounds in order. Separate loans retain their individual starts and ends. |
| Selected items | Instantiate only reached native conversions, task types and callable and payload forms. Keep names and required evaluations. Suppress no lint on an enclosing module. |

A call has one loan representation from storage to the formal parameter.
When wholeBacking selects a whole reference and Nesting.original permits
a direct read through an implicit copy, carry that selection to the
copy's result. Borrow the original field, including its Option wrapper.
Pass the same reference through the final borrow. A widening or a
source already represented by separate arm loans needs the actual copy
before borrowing it as a whole. Do not reconstruct a missing owner from
payload addresses. In a matches! scrutinee print a dereference without
the grouping required when selecting a field from it.

Use the same native I/O conversion link for the command and direct API. Keep the checked declaration id and its site through binding, including conversions in delayed bodies.

Exercise the input boundaries with explicit file and language imports,
a unit member, scalar limits and cleanup, native Send and refused bounds,
whole and widened variants, consecutive field writes and a disjoint call.
Build and run the affected installed clients with the same writer.

For an external declared with the caller executor, Rustdoc includes one additional final `&` input before the result.
Validate that physical slot in the command. Supply conversions only for declared inputs and the result. The native
adapter already appends the selected executor reference once. For example, the reservation call has two source
inputs and three Rust inputs. A missing or mutable final executor does not match that binding.

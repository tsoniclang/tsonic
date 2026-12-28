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

## 2. Settings

The key is `rust`. An application with the default settings has

    { "main": "src/main.ts", "targets": ["rust"] }

The shared command reads `name`, `main`, `targets`, `source`, `files`,
`native`, `output`, `ambient` and `internal`. The default source folder
is `src`. The object form of `targets` can override the output for Rust.
Read requested exports in settings order. Resolve them only after publication.

| Field | Default | Meaning |
| --- | --- | --- |
| `exports` | none | functions that code of Rust calls: for each file a list of names. Only a package without `main` can have it. |
| `output` | `out/rust` | generated Rust directory |

    { "targets": { "rust": { "exports": { "src/greet.ts": ["greet", "leave"] } } } }

Each key of `exports` is the path of the common file relative to the package.
Pass the published Program and ordered choices to part 24 `select` once. The command and API use ByName for a root and a name. Numbered API requests use ById. Keep erroneous requests too. For RUST_EXPORT use the first shared issue with its zero-based position. ApplicationChoices and NoLibraryEntry have no position. InvalidId, InvalidRoot, Missing, Ambiguous and Repeated identify the choice. Libraries use `[lib]` with `lib.rs`.
Shared part 21 exposes a source library without a main or exports as
`Question.library`. Its `check` visits all applicable modules and skips
emission, including native link inspection. Its `build` is a usage error.
In `describe`, return without a Cargo project or runtime check exactly when
`question.library` is true and `question.uses` is empty. A crate request
still needs the installed dependencies. An application or exported Rust
library still needs its Cargo project even without any crate request.

Install Tsonic libraries with npm. Pure libraries need no Cargo entry. For a native Rust library add its installed path to the project once, for example `cargo add --path node_modules/@tsonic/node-rust`. RUST_LINK supplies the command for the resolved instance as described in [part 6](06-libraries.md#2-finding). Neither check nor build edits Cargo.toml.

The crates, their versions and features, the profiles and the options for the linker are in `Cargo.toml` (rule B3). There is no field here that repeats one of them, and none that says whether a crate can be trusted.

## 3. New packages

`tsonic new rust` and `tsonic help rust` print the setup steps and
[the Rust handbook](https://tsonic.org/handbook/rust/build/). Include
this address with each Cargo project diagnostic.

The shared command writes tsonic.json, tsconfig.json and src/main.ts
(or src/index.ts with `--library NAME`). Rust supplies no project files.
For a new application use Rust 1.98.1 or later and run these steps in an empty folder.

    cargo init --bin --name app
    npm init -y
    npm install --save-dev tsonic @tsonic/rust
    npx tsonic new rust

Move the unused Cargo sample src/main.rs outside src. Keep edition 2024.
Append these tables to Cargo.toml.

    [[bin]]
    name = "app"
    path = "out/rust/main.rs"

Cargo’s default panic profile works. The optional release setting `panic = "abort"` can reduce binary size. The runtime guards calls into native code under either profile.

Add the runtime with `cargo add --path node_modules/@tsonic/rust/runtime`.

For a Rust library output use `cargo init --lib` and [lib] with
`path = "out/rust/lib.rs"` in place of [[bin]]. Substitute the configured
output folder where applicable. Pure source libraries need no Cargo files
for distribution. See [part 1](01-output.md#9-files-of-a-build).

Check and build identify version and dependency problems with RUST_VERSION,
and missing output paths with RUST_LINK. Give the exact
command or manifest lines. Neither command changes the Cargo project.
Build writes target files, prints the next command and stops. Users run
Cargo separately for setup, fetching, compiling, running and publishing.
No flags pass through. Only inspection of imported types may run platform tools.

## 4. Check and build

| Function of `Target` | Here |
| --- | --- |
| `name`, `program`, `ending` | `rust`, `tsonic-rust` with its version, `.rs` |
| `providerSuffix` | Return `native` for the shared editor paths to `@tsonic/node-native` and `@tsonic/globals-native`. The target name and first module suffix stay `rust` and `.rust`. |
| `input` | the bytes of a source, through `libraries/bytes`, without transcoding the file |
| `configure` | the fields of section 2 |
| `installed` | the shared npm reader resolves Tsonic dependencies from each importing folder. Use the selected package identity, version, content and folder. The Rust reader looks up native dependencies only. |
| `describe` | checks the manifest and reads imported crate signatures on demand ([part 6](06-libraries.md#3-reading)) |
| `setup`, `handbook` | instructions and the folder `rust`. The shared command appends the handbook URL once. |
| `emit` | inspect required native files, bind provider paths to the published rows and write the project of part 1 |

- **Versions.** Check edition 2024 and the exact `tsonic_runtime` dependency against the project manifest. Reject an incompatible declared `rust-version`. When the target needs the Rust tools, check their availability, `rustc -V` against the pinned minimum and Rustdoc's answer against the known formats. A program without Rust imports or native files starts no tool. Cargo checks the installed compiler when it builds the output. No version probe is needed for launcher help or version. A global failure in `describe` uses `answer.refuse` once at `tsonic.json`, including with no imports. A later failure of a native link uses `output.refuseAt` at the declaration. Report the required and observed versions and the remedy.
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
| `types` | public name under `types`, kind, constituent parts, origin, aliases and `extended` from selection.names.collided |
| `rust` | the lowest version of Rust and the edition |
| `runtime` | the version of `tsonic_runtime` |
| `files` | the files of the output |
| `packages` | name, version and checksum of each crate that was described, in the order in which they were read |

Publish the same export facts in memory and on disk. `fails` describes the outer Rust Result. `waits` marks the async entry that starts a task. `task` marks a synchronous entry returning a task as its value. These last two flags exclude each other. For example, `async function work(): Task<int32>` has `waits`. An ordinary function returning `work()` has `task`. A failure delivered by the task belongs to its wait.

Write these fields in order using shared JSON. The bootstrap uses `smol-toml`, the native command Rust TOML. Both pass Cargo fields to `libraries/cargo`.

## 6. How the command is built

- `src`, `libraries` and `command` are written in Tsonic. Code outside of the language is only in `libraries/tool`, with one file for each platform, and in `platform`.
- Node hosts the bootstrap command. Exercise the same command inputs with the native executable when supplied.
- Run `npm run build -- --runtime` in the backend before staging the bootstrap command. This builds the JavaScript API first and then its runtime. If `dist/compiler/platform.mjs` is missing, `command-package.mjs` names this command and stops before creating the destination.
- **The native command.** `scripts/command-package.mjs` enumerates the shared compiler, `command`, `libraries` and `src` once. Run `node scripts/native-command.mjs NEW_DIRECTORY STAGED_RUNTIME NODE_RUST` to stage that inventory, the Rust platform sources, native tool bindings and the two local dependencies. Generate the initial lock with `cargo generate-lockfile --offline` in the new directory. Reuse that lock unchanged across generations. Run the bootstrap command with `build` there, then `cargo build --offline --locked`. Repeat with the resulting native command in a fresh copy of the same inputs.
- **Comparison.** For `test/self/self.test.mjs` set `TSONIC_RUST_COMMAND` to the bootstrap entry, `TSONIC_RUST_NATIVE` to the executable and `TSONIC_RUST_GENERATIONS` to a JSON array of the three distinct `out/rust` directories in build order. An absent prerequisite skips its comparison. A skipped comparison supplies no release evidence.
- **`platform`** has for Rust what the shared compiler and `src` declare and leave to the platform. Write portable operations in Tsonic and platform bindings in Rust.

| File of `platform` | In Tsonic | Native |
| --- | --- | --- |
| `core`, `words`, `choice`, `list`, `names`, `unicode`, `input`, `backend/bytes` | everything | |
| `utf8` | everything: `string.fromBytes` | |
| `strings` | | a unit is a byte. A position inside of a character is none. |
| `ieee` | the pair of words | `to_bits`, `from_bits` |
| `wide` | the pair of words | whole numbers of any size: a sign and a `Vec<u32>`, the lowest word first; division is the one of Knuth (volume 2, 4.3.1, algorithm D) |
| `backend/format` | | implement the four functions of shared part 10. Print integral words exactly. For binaryDigits widen a single exactly to the bootstrap number, then use runtime number_text::show. A decimal tie such as 1000000000000000.25 ends in .2 on both hosts. The Rust printer keeps float bits. |

- Use part 0 `site` and `position`. Keep UTF-16 offsets. Add one to lines and columns for display only.
- **Size.** Build the native command as one crate. Record peak resident memory for the largest process and for the whole build, together with time and generated size. If the distribution build exceeds 4 GB, identify excessive emitted forms first. Consider a division along acyclic dependencies only after measuring the corrected output.

### Distribution

Install the shared launcher and the Rust backend in the project. The backend supplies
the [native compiler build](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/10-self-build.md#native-commands) for that host.

After the setup in section 3 run

    cargo add --path node_modules/@tsonic/rust/runtime
    cargo fetch
    npx tsonic check
    npx tsonic build
    cargo build --release
    cargo run --release

This example uses the empty application from `new`. Cargo supplies the
toolchain dependencies and lock file. A missing crate or lock file needed for [inspection](06-libraries.md#3-reading)
gives RUST_LINK with `cargo fetch` as the remedy.
The Rust compiler and Cargo are installed separately. The launcher needs
Node on a [supported host](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/21-command.md#12-installation-with-npm).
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
Run `node scripts/notices.mjs COMMAND/Cargo.lock INSTALL [CARGO_HOME ...]`.
The script reads the standard library notices from the installed Rust
documentation and the crate archives from the local Cargo caches. It
verifies each archive against its lock checksum before reading license
and attribution files with tar. The full lock includes dependencies for
other platforms. Set extra cache roots if needed. Missing source texts,
unknown packages or unexpected lock entries stop collection for review.
The script writes LICENSE and NOTICE-rust.txt into INSTALL.
The packer adds NOTICE-frontend.md from the shared compiler's license.

Use `node scripts/binaries.mjs INSTALL INSTALL FRESH_DIRECTORY` with the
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
[the library layout](https://github.com/tsoniclang/tsonic-rust/blob/f08d74041fb55b58f2c356b8330fe6b06093245b/docs/libraries.md#2-the-crate-of-a-library).
The command verifies the installed crate name and version and records
the runtime manifest among its inputs. The distribution check installs
the packed npm backend and native libraries into a clean client.

## 7. Tests

| Proof | Group |
| --- | --- |
| packages that `check` and `build` accept and refuse; the files, the messages, the exit code; the printed line builds the program | command |
| `new` in an empty folder, in one after `cargo init`, and for a library. Keep Cargo files unchanged. Check the setup text and the single handbook link for both `new` and `help`. | command |
| Check a source library without Cargo files, then import a Rust crate in it. Only the second needs Cargo. With the same empty imports an application and a library with exports must both diagnose absent Cargo files. | command |
| each check of versions. Run `--version` and help without platform tools or a Cargo project. | command |
| Remove the tools from PATH for a Rust import and for a reached native file. Substitute an older compiler. Require RUST_VERSION and a location in each case. | command |
| no `Cargo.lock`, a crate that is not fetched, a crate that does not build | command |
| every finding of `build` comes from `check` too, such as a function that is missing in a native file | command |
| a second `check` reuses a current answer. A feature change triggers a fresh inspection. Check file changes are confined to the inspection cache. A program without Rust imports or native files runs without tools | command |
| a source nested 128 deep is accepted by the finished command on the stack of an ordinary process, and 129 is refused at its place, in the dev profile too. If the stack is too small, the command does its work in a thread with a larger one. | self |
| the finished command checks and builds a package in a folder in which `node` and `npm` cannot be found | self |
| the compiler that Rust built gives the same output as the one on Node, and the compiler built from that result gives the same output again | self |
| pack and install from a lock file with scripts disabled on both hosts, exercise the example and the launcher errors above, including a missing second backend and omitted optional packages | command |
| check the native compiler executable independently of the launcher. A Rust project needs no Mojo development files | self |

### Editor declarations

Follow [part 21](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/21-command.md#editor-declarations).
The launcher supplies `types/index.d.ts`. Use only `tsonic` in
`compilerOptions.types`, with no ambient platform libraries. Use no emit,
bundler resolution and the Rust suffix first. Map `node:*`, `js:*`,
and package subpaths to the actual installed declarations, with
source fallback for unpackaged projects. Keep user settings intact.

Run shared `scripts/editor.mjs` at packaging. Preserve paths and suffixes
from `src` under `types`. Convert overload bodies to signatures on a copy
and omit origin arguments only from editor identities. Preserve visibility,
re-exports and generic, optional and rest parameters. Include all declarations
in the archive. Missing or malformed output fails packaging. TypeScript
is a packaging dependency. Do not load a target or execute a library.
Verify archive contents and editor resolution separately from source
checking. Rust package archive checks await the installed packages.

## 8. The private file service

Build only on an explicit request. `node scripts/build-host.mjs <libs-root> <fresh-output-directory>` stages the private host package, platform-rust and common at one release. Require the Rust provider and the service entry from the pinned manifests, the checked service contract and an ordinary library build with exactly the selected exports. Use a locked offline Cargo build, staticlib and unwind. Keep all generated inputs and Cargo output under that directory. The link file is `libtsonic_host.a`. No other build links the service.

For the approved host:fs.rename request use the fixed symbol `tsonic_host_fs_rename_v1`. The service takes two UTF-8 ranges, source then target. Each is a read address and a u64 byte count. The caller owns the initialized allocation, readable and unchanged through return. Empty needs no read. Reject a nonempty null range, an unrepresentable extent or invalid UTF-8 before calling the service. Keep byte lengths including zeros. Neither input is retained. Isolate the export attribute and approved slice construction in the service boundary alone. Catch panic before crossing back. Emit no address operation without specific core approval.

Return u64 zero on success. Otherwise the high word contains the kind below and its bit 31 marks an absent code. The low word has the exact bits of the signed i32 code or zero for absence. Invalid input has InvalidInput and no code. Panic or a failure with no host detail has Other and no code. Return neither a Rust enum ordinal nor a Rust allocation. Use the common message function at the receiving site.

| Kind | Code | Kind | Code |
| --- | --- | --- | --- |
| NotFound | 1 | ReadOnlyFilesystem | 8 |
| NotDirectory | 2 | CrossesDevices | 9 |
| PermissionDenied | 3 | TooManyLinks | 10 |
| AlreadyExists | 4 | Busy | 11 |
| IsDirectory | 5 | NameTooLong | 12 |
| DirectoryNotEmpty | 6 | NoSpace | 13 |
| InvalidInput | 7 | Other | 14 |

### Additional approved file operations

Use the same status for all entries in the [approval register](../lowering.md). Require an explicit service selection matching the entire checked export list from the private project. Reject unknown, duplicate and missing names. Each symbol has prefix `tsonic_host_fs_` and suffix `_v1`. A path has the rename range form. Check input flags as u8 zero or one. Check every length against the addressable limit before making a view. A nonempty range lies wholly inside one live initialized allocation for the duration of the call. The caller keeps storage stable and each output exclusive and disjoint from every input.

| Symbol stem | Inputs in order | Result in addition to status |
|---|---|---|
| stat_numbers | path, follow | eight i64 words |
| directory_page | path | ticket for names and kinds |
| read_link | path | ticket for target text |
| remove_entry | path, force, recursive | none |
| truncate_file | path, nonnegative i64 | none |
| change_mode | path, u32 | none |
| change_owner | path, i32 user, i32 group, follow | none |
| change_times | path, access seconds and nanoseconds then modification seconds and nanoseconds, all i64, follow true | none |
| copy_contents | source path, target path | none |
| create_dir | path | none |
| hard_link | existing path, new path | none |
| remove_file | path | none |
| take | u64 ticket | exact byte result |
| release | u64 ticket | none |

Append one writable address and u64 byte count only for entries with output. Require the exact size before running the operation. Write little-endian words as bytes without padding. Stat uses 64 bytes for mode, size, modification seconds and nanoseconds, device, inode, access seconds and nanoseconds. Keep all identity bits. A ticket uses 16 bytes for a nonzero u64 token and its u64 byte length.

Finish a variable result before publication. Link text uses UTF-8 with no terminator. Each directory record is a u64 name byte count, one kind byte and that many UTF-8 bytes. Validate names, count arithmetic and kind before storage. Keep one immutable result in a synchronized table by slot and generation. Never reuse an exhausted generation. A failed operation publishes nothing. The caller installs release before allocating, narrowing or suspending. Check token and exact size under the same lock before claiming. A refused take leaves the ticket live. On success retire it and copy once outside the lock. A zero length consumes without making a slice. Release consumes without copying. Reject stale, concurrent second and repeated consumption. No re-observation or callback. Do not enable access checks, filesystem statistics or changing times of the link itself under this decision.

### Packaging and admission

The producer stages the pinned wrapper manifest with the private common dependency and a project-local copy of the runtime. Install the generated fault module in that copy before compiling the selected crate. Never overwrite the installed package. The wrapper, service, common and Rust provider must agree on the release and target. The explicit private build selects only named approved functions in its checked fs module. Require a library, ordinary calls, exact arity, modes, scalar widths and output layout. A matching spelling in a different module or an arbitrary user export is insufficient. The generated status function consumes the same typed detail as a Rust catch.

The service boundary is a separate sibling of the forbidden trees. Reject an inconsistent flag, out-of-range timestamp fraction, negative file length or malformed range before entering the operation. The time input uses normalized nanoseconds in 0 through 999999999. Generate take and release exactly once when a variable result is selected. Check each permitted unsafe site against the files decision, including the consumer and direction. Keep safe result assembly and the generation table outside the address operations.

Write exports.json beside libtsonic_host.a. Record the target operating system and architecture, release, service symbol, ordered ABI arguments and status type. Derive that list from the selected export manifest. Check agreement with the requested set and the archive's defined symbols before delivery. Use separate fresh output directories on Linux and macOS. No service archive is portable between those targets.

Build staticlib and cdylib together from the same selected crate in one Cargo invocation. Deliver libtsonic_host.so on Linux or libtsonic_host.dylib on macOS beside the static archive. Require the dynamic exports to equal the approved symbol set. A static archive may also contain Rust dependencies. Compare its defined service symbols with the same set. Include both file names in exports.json. The createDirectory source export supplies create_dir. At the checked call assemble the four signed change_times words into the shared int64[4] argument in order.

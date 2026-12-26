# 7. Command

What `tsonic-rust` adds to the command line of the shared compiler. [Part 21](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/21-command.md) of the specification has the commands, the messages, the rounds in which sources are found, the rules for the output folder and the interface `Target`. The rules for packages are in [part 13](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/13-modules.md).

## 1. Files

| File | Owns | Excludes |
| --- | --- | --- |
| `main` | the start: makes the target, runs the shared command, ends with its code | everything else |
| `target` | the class that implements `Target`: which file answers which question | the answers |
| `settings` | the fields of `rust` in `tsonic.json` | `output`, which every target has |
| `describe` | the versions of Rust, the edition and the runtime; the rows of the reader as calls of `Answer` | reading a crate |
| `links` | the rows of the reader and the functions of native files as links of the backend | which functions are reached |
| `manifest` | the text of `manifest.json` | its data, which `project/manifest` has |
| `build` | the line for `cargo` that `build` prints | running it |
| `create` | the files of `new` | |

`command` is the only folder that knows both `src` and `libraries`.

## 2. Settings

| Field | Default | Meaning |
| --- | --- | --- |
| `exports` | none | functions that code of Rust calls: for each file a list of names. Only a package without `main` can have it. |
| `output` | `out/rust` | [part 13](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/13-modules.md#3-form-of-a-package) of the specification |

    { "targets": { "rust": { "exports": { "src/greet.ts": ["greet", "leave"] } } } }

The crates, their versions and features, the profiles and the options for the linker are in `Cargo.toml` (rule B3). There is no field here that repeats one of them, and none that says whether a crate can be trusted.

## 3. New packages

`tsonic-rust new` writes `tsonic.json`, `src/main.ts` or `src/index.ts`, and these files if they do not exist:

| File | Contents |
| --- | --- |
| `Cargo.toml` | [part 1, section 9](01-output.md#9-files-of-a-build): name, version `0.1.0`, `edition = "2024"`, `rust-version` with the pinned version, `[[bin]]` with the path of the output, `tsonic_runtime` with the version of the command, `[profile.release]` with `panic = "abort"`. For a library `[lib]` with `path = "src/native.rs"` and `include` with `src`, `tsonic.json` and the license. |
| `src/native.rs` | empty, only for a library |
| `tsconfig.json` | `"moduleSuffixes": [".rust", ""]`, so that an editor opens the files of this target ([part 13, section 4](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/13-modules.md)) |

- The name in `Cargo.toml` is that of the folder, with `-` for every character that Cargo does not allow.
- If a `Cargo.toml` exists, for example from `cargo init`, it stays as it is, and the command prints the lines that it needs.
- `.gitignore` is not written. `target` and `out` belong into it.

## 4. Check and build

| Function of `Target` | Here |
| --- | --- |
| `name`, `program`, `ending` | `rust`, `tsonic-rust` with its version, `.rs` |
| `configure` | the fields of section 2 |
| `installed` | the direct dependencies of the package that asks, with their versions and folders, from one run of `cargo metadata`. It gives this for the package of the command and for each installed crate. |
| `describe` | compares the versions, then runs `cargo rustdoc` once for each crate that is imported and has no answer in `target/tsonic/read` |
| `emit` | reads the native files that the program reaches, compares them with their declarations, and gives the links, the backend, the files of the output. `output.uses` names what was read: `Cargo.toml`, `Cargo.lock` and each native file. |
| `created` | the files of section 3 |

- **Versions.** `describe` checks four things and ends the question with `Answer.refuse` and RUST_VERSION at `tsonic.json` if one is wrong: `rustc -V` is at least the pinned version, the package has the edition 2024, `tsonic_runtime` has the version of the command, and, only if a crate is read, the format of `rustdoc` is a known one. The sentence says what is there, what is needed and the command that changes it, such as `cargo update -p tsonic_runtime --precise 1.0.0`. `--version` of the command needs no Rust.
- **`check`** does the same as `build`, also `emit`, and looks at the place of the output. It writes nothing but the answers of `rustdoc` below `target`, which is a cache of Cargo. So both find the same.
- **`build`** writes the folder of [part 1](01-output.md#9-files-of-a-build) and never starts `cargo build` (rule B1). The tool `rustdoc` compiles the crates that are read, as part 14 allows.
- **The next step** is printed with `output.next`:

      tsonic-rust build
      cargo build --release

- **What Cargo finds** in the output is a defect of this backend, except for a crate that does not build itself.
- **`cargo build` alone** does not look at the sources in Tsonic. A `build.rs` that starts `tsonic-rust` would make every build of the output depend on the compiler and would run it inside of Cargo's lock. So there is none.

## 5. Manifest

| Field | Contents |
| --- | --- |
| `target`, `program` | `rust`, the name and version of `tsonic-rust` |
| `rust` | the lowest version of Rust and the edition |
| `runtime` | the version of `tsonic_runtime` |
| `start` | `main.rs`, or `lib.rs` for a library |
| `files` | the files of the output |
| `exports` | the selected functions, each with its module, name in Tsonic, path in Rust, whether it can fail and whether it gives a task |
| `packages` | name, version and checksum of each crate that was described, in the order in which they were read |

`command/manifest` writes the text field by field, as the Mojo target does.

## 6. How the command is built

- `src`, `libraries` and `command` are written in Tsonic. Code outside of the language is only in `libraries/tool`, with one file for each platform, and in `platform`.
- Node builds and runs the command for the tests, until the command builds itself.
- **The native command.** `scripts/command-package.mjs` writes the shared compiler, `command`, `libraries` and `src` as one package of Tsonic. `tsonic-rust build` compiles it, and `scripts/native-command.mjs` makes a crate of the output: the sources, `Cargo.toml` and `Cargo.lock`.
- **`platform`** has for Rust what the shared compiler and `src` declare and leave to the platform. What the language can say is written in Tsonic, and most of these files are those of the Mojo target.

| File of `platform` | In Tsonic | Native |
| --- | --- | --- |
| `core`, `words`, `choice`, `list`, `names`, `unicode`, `input`, `backend/bytes` | everything | |
| `utf8` | everything: `string.fromBytes` | |
| `strings` | | a unit is a byte. A position inside of a character is none. |
| `ieee` | the pair of words | `to_bits`, `from_bits` |
| `wide` | the pair of words | whole numbers of any size: a sign and a `Vec<u32>`, the lowest word first; division is the one of Knuth (volume 2, 4.3.1, algorithm D) |
| `backend/format` | | numbers for source literals, with the function of the runtime for text |

- **Offsets.** Inside of the finished command an offset counts bytes, and on Node units of UTF-16. The shared compiler converts what it gives to a caller, so both write the same lines and columns.
- **Size.** The compiler, as the Mojo target emits it, has 277,000 lines. A generated program of 267,000 lines was built as one crate with `opt-level = 3` in 45 s, with 2.3 GB for the largest process (R25). This is below the limit of 4 GB that we set for `cargo install`, so the command is one crate, and its `Cargo.toml` leaves the units and debug information at the defaults of Cargo. [Work](../../work.md) says when this is measured again with the real compiler, and what follows if it needs more.

**Crates.** Three things are published at crates.io, each from its own repository:

| Crate | Contents | Installed with |
| --- | --- | --- |
| `tsonic-rust` | the native command, as sources in Rust | `cargo install tsonic-rust` |
| `tsonic_runtime` | `src/runtime` with the generated reader of patterns | a line in `Cargo.toml` |
| `node-rust`, `globals-rust` and other libraries | sources in Tsonic, native files, `tsonic.json` | `cargo add node-rust` |

`tsonic_runtime` has one dependency, `libc`. Before a release `scripts/crates.mjs` packs the crates with `cargo package`, uses them from a local folder in a new project, runs `new`, `build` and `cargo build --release`, and compares the output of the program. It publishes nothing.

A finished program needs only the C library of the system.

## 7. Tests

| Proof | Group |
| --- | --- |
| packages that `check` and `build` accept and refuse; the files, the messages, the exit code; the printed line builds the program | command |
| `new` in an empty folder, in one after `cargo init`, and for a library | command |
| each of the four checks of versions, and none for `--version` | command |
| no `Cargo.lock`, a crate that is not fetched, a crate that does not build | command |
| every finding of `build` comes from `check` too, such as a function that is missing in a native file | command |
| a second `check` reads no crate again; a change of a feature does | command |
| a source nested 128 deep is accepted by the finished command on the stack of an ordinary process, and 129 is refused at its place, in the dev profile too. If the stack is too small, the command does its work in a thread with a larger one. | self |
| the finished command checks and builds a package in a folder in which `node` and `npm` cannot be found | self |
| the compiler that Rust built gives the same output as the one on Node, and the compiler built from that result gives the same output again | self |

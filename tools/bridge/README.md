# Building a library for C# and Mojo

The [author module](index.mjs) and its [types](index.d.mts) are available on the work branch. See the [handbook draft](docs/handbook/libraries/sharing-a-rust-build.md) for a complete example. The public command name and settings file remain open. Pin the writer, host and author tool together. Use a clean directory for each build. A consumer installs the resulting package and the compiler for its target. All Cargo work belongs to the producer.

## Outside example

[examples/outside](examples/outside) defines a package outside the platform namespace. Its package name and version identify the native library. Select ordinary functions once in `targets.rust.exports` in [tsonic.json](examples/outside/tsonic.json). The example includes a list of records, a nullable union, a fixed group, a retained resource, borrowed handles and failure.

Prepare the author's ordinary Rust dependencies, including the exact runtime of that writer. Give Cargo its library path and both crate types as in [Cargo.toml](examples/outside/Cargo.toml). Use a committed lockfile or prepare one in the private project before emission. The build needs unwinding for caught native panics.

From this module call `await stageCommand(commandPackage, freshCommand)` with the pinned writer’s `commandPackage` function and a new directory. This gives the Rust command its projection. Build that command with the JavaScript bootstrap. Run its `out/js/start.mjs build` in the author project. Its normal Rust output includes `manifest.json` and the optional reader supplies `host-graph.json`. The two files and all emitted sources must come from this one build.

## Preparing and packing

Run the [build driver](examples/outside/build.mjs) from this directory with a checked producer and a new destination. It uses the exported operations of `index.mjs`. The example supplies the consumer package name, provider prefix, native symbol prefix, local system, consumer targets and the action for retiring a credit.

```sh
node examples/outside/build.mjs "$producer" "$fresh"
```

The tool stages the library in `fresh/project`. It copies the Cargo inputs, the selected Rust modules and the writer runtime, then installs the selected failure module into the private runtime. Use `output` or `runtime` for other project-relative layouts. List additional project-relative Cargo dependencies under `dependencies`. Paths must be confined to the staging tree. The tool never writes into the installed runtime.

The [Cargo compiler artifact](https://doc.rust-lang.org/cargo/reference/external-tools.html) identifies both results. Packing checks the selected library root, target, architecture and actual exported definitions. It localizes private symbols in the archive so independent Rust libraries can coexist. The checked archive and its companion belong together under `lib/<system>`. This check assumes a trusted author build. It does not authenticate a distributor.

For two systems configure the same `systems` array on both machines. Call `stageSystem(build, messages)` for the first. Supply its returned directory keyed by system as the third argument to `packLibrary` on the second. The generated public sources and binding facts must agree byte for byte. Package only the completed directory returned by `packLibrary`. Do not include the private project or object files.

## Calling the package

```ts
import { issue, balance, retire } from "sample:credits";

export function example(): int64 {
    const credit = issue(42);
    try {
        return balance(credit);
    } finally {
        retire(credit);
    }
}
```

The resource input identifies a checked retirement operation. Its single read argument defines the nominal type shared by all calls. The consumer holds a token. Keep it live through each operation and explicitly retire it. Reading or retiring a stale token reports the configured failure. A variable result containing tokens is published as one set only after the complete result has been decoded.

A selected unsupported type, ambiguous public projection, missing failure plan or missing ownership proof stops generation. The tool does not silently remove functions. A development inventory is not a packable project.

## Focused checks

Only the conformance tests need a combined build. Run `node scripts/build.mjs /path/to/tsonic-rust` with the same pinned writer, then `node test/checked.mjs` against a freshly built reader for checked and detached plan equivalence. Run `node test/author.mjs /path/to/staged/runtime` with Node 26.13.1 and a matching local Cargo cache in a resource-limited environment to exercise the private build and the Linux foreign calls. The Node test uses the experimental FFI module. Native tests do not cover the target compiler’s own import lowering.

## Two installed libraries

Use the [pair test](../../libs/test/contracts/platform/together.mjs) with a platform service containing
`clock.now` and all six `descriptor` operations and the outside package produced above. From this directory run

```sh
TSONIC_TEST_GRAPH="$producer/out/rust/host-graph.json" node ../test/contracts/platform/together.mjs "$service" "$fresh/package" "$pair"
```

Set `pair` to a fresh directory for the link. The test links both static archives, checks
the complete public symbol set, and holds two live replies at once. It repeats those calls
with both shared libraries loaded in one process. Repeat with a new outside build from a
second supported Rust toolchain and a new link directory. The consuming application still
needs a run on each intended target and system.

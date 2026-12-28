# Building a library for C# and Mojo

This is the author API on the work branch. The public command name and settings file remain open. Pin the writer, host and author tool together. Use a clean directory for each build. A consumer installs the resulting package and the compiler for its target. All Cargo work belongs to the producer.

## Outside example

[examples/outside](examples/outside) defines a package outside the platform namespace. Its package name and version identify the native library. Select ordinary functions once in `targets.rust.exports` in [tsonic.json](examples/outside/tsonic.json). The example includes a list of records, a nullable union, a fixed group, a retained resource, borrowed handles and failure.

Prepare the author's ordinary Rust dependencies, including the exact runtime of that writer. Give Cargo its library path and both crate types as in [Cargo.toml](examples/outside/Cargo.toml). Use a committed lockfile or prepare one in the private project before emission. The build needs unwinding for caught native panics.

Build the reader with the matching writer using `node scripts/build.mjs /path/to/tsonic-rust` from this directory. For the detached path, pass the absolute path of `src/index.ts` as the second argument of the writer's `commandPackage` when staging the Rust command. Build that command with the JavaScript bootstrap. Run its `out/js/start.mjs build` in the author project. Its normal Rust output includes `manifest.json` and the optional reader supplies `host-graph.json`. The two files and all emitted sources must come from this one build.

## Preparing and packing

Call the author API from the build driver. The following example uses one supported system. `producer` is the checked project directory and `fresh` is a path that does not exist. Choose the installation name and provider prefix for the generated package.

```js
import { execFileSync } from "node:child_process";
import { prepareLibrary, packLibrary } from "./scripts/author.mjs";

const build = prepareLibrary(producer, fresh, {
    prefix: "service",
    systems: [process.platform === "darwin" ? "macos" : "linux"],
    consumers: ["csharp", "mojo"],
    consumerPackage: "@example/client",
    provider: "sample:",
    resources: [{
        retire: "credits.retire",
        closed: { kind: "Other", code: "CLOSED", message: "Closed credit" }
    }]
});
const messages = execFileSync("cargo", [
    "build", "--locked", "--offline", "--message-format=json"
], { cwd: build.project, encoding: "utf8" });
const product = packLibrary(build, messages);
console.log(product.directory);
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

Run `node test/checked.mjs` against a freshly built reader for checked and detached plan equivalence. Run `node test/author.mjs /path/to/staged/runtime` with Node 26.13.1 and a matching local Cargo cache in a resource-limited environment to exercise the private build and the Linux foreign calls. The Node test uses the experimental FFI module. Native tests do not cover the target compiler’s own import lowering.

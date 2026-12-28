---
title: "Share a Rust build with C# and Mojo"
description: "Build one package that C# and Mojo programs can import without a Rust toolchain."
spec: ["lld/13-modules.md", "lld/14-descriptions.md", "lld/16-our-libraries.md"]
---

## What the author builds

The [example](../../../examples/outside) defines `@example/vendor` version `1.0.0` in Tsonic.
Its author builds the Rust library and gives users a package named `@example/client`.
The users import `sample:items` and `sample:credits`. They need their own target compiler and
the supplied package. The author runs Cargo.

This draft uses the [JavaScript module](../../../index.mjs) on the work branch.
The proposed command name and settings file are still open. The commands below use
a local checkout. Set `host` to the absolute path of this directory's `host` package,
`writer` to the matching Rust writer checkout and `bootstrap` to the absolute path
of the JavaScript compiler's `start.mjs`. Use the same pinned compiler and writer throughout.

## Choose the functions

Work in a private copy of [the example](../../../examples/outside). Set `producer` to
its absolute path. Keep its `package.json` name and version. They distinguish this
library's native symbols from those of other packages. In [tsonic.json](../../../examples/outside/tsonic.json)
the field `targets.rust.exports` selects functions by source file. For instance,
`src/credits.ts` supplies `issue`, `balance` and `retire`. List each function once.
Its parameters, result, ownership and possible failure come from the checked program.

Install the pinned Rust package with its matching runtime and common dependency in
the producer. Use the [example Cargo manifest](../../../examples/outside/Cargo.toml).
It selects `out/rust/lib.rs` and both `staticlib` and `cdylib`. Keep panic unwinding enabled.
Prepare and save the Cargo lockfile. The example driver uses a populated offline cache.

## Build the checked producer

Build the pinned writer and its runtime first. Set `command` and `fresh` to two
different absolute paths that do not yet exist. Run this from the author tool directory.

```sh
cd "$host"
node --input-type=module - "$writer" "$command" <<'JS'
import { pathToFileURL } from "node:url";
import { stageCommand } from "./index.mjs";
const [, , writer, destination] = process.argv;
const { commandPackage } = await import(pathToFileURL(writer + "/scripts/command-package.mjs"));
await stageCommand(commandPackage, destination);
JS
(cd "$command" && node "$bootstrap" build)
(cd "$producer" && node "$command/out/js/start.mjs" build)
```

The Rust command writes the selected modules, `manifest.json` and `host-graph.json`
in the producer's output directory. Keep these files from the same run.
The author tool refuses an unsupported selected function and identifies the field
or parameter when it can.

## Build and pack for the local system

```sh
node examples/outside/build.mjs "$producer" "$fresh"
```

The [driver](../../../examples/outside/build.mjs) chooses `sample:` as the import prefix
and `@example/client` as the package name. `prepareLibrary` stages the Rust project
and a private copy of the runtime. The driver builds that project and passes the
complete [Cargo messages](https://doc.rust-lang.org/cargo/reference/external-tools.html)
to `packLibrary`. Keep the original object returned by `prepareLibrary` until packing finishes.

The printed directory contains the package. Its `src` directory contains the readers.
Its `lib` directory contains the archive and the matching shared library. Ship the
whole package directory. The producer, build directory and compiler are private inputs.

For a package covering Linux and macOS, use `["linux", "macos"]` on both systems.
On the first machine, use `stageSystem` in place of `packLibrary`. Copy that staged
directory to the second machine. Pass its location to `packLibrary` as the third
argument, for example `{ linux: linuxDirectory }` when finishing on macOS.
The tool compares the generated sources and requires all declared systems.

## Use a credit

Install the packed directory as a direct dependency named `@example/client` in
the consuming project. The [consumer](../../../examples/consumer/src/main.ts)
uses the package's import prefix.

```ts
import { requireName } from "sample:items";
import { issue, balance, retire } from "sample:credits";

export function example(name: string): int64 {
    requireName(name);
    const credit = issue(42);
    try {
        return balance(credit);
    } finally {
        retire(credit);
    }
}
```

`example("Ada")` returns `42`. An empty name fails with `Missing item name` before
the program acquires a credit. The Rust library owns the credit. The author identifies
`credits.retire` as the function that ends its lifetime. The `finally` block calls it
even if checking the balance fails. Using the credit again reports `Closed credit`.

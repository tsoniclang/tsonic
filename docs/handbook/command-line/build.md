---
title: "Building and running a program"
description: "Generate the output for each target, then use its tools to run the program. Keep the output separate from your sources."
spec: ["../../cli/command/design/21-command.md", "LANGUAGE.md"]
---

## Build the program and run it

`tsonic build` writes the target files, prints the next command as text and stops. You run Node, `mojo build`, `dotnet build` or `dotnet publish`, or `cargo build` separately. Set up the project and restore dependencies with the platform tools. Keep their options in the platform manifest. Tsonic forwards no build options. To inspect imported types it can use `mojo doc`, `cargo metadata` or `rustdoc`.

| Target | 1. Tsonic writes the files | 2. The platform builds them |
| --- | --- | --- |
| [JavaScript](../javascript/build.md) | `npx tsonic build` → `out/js` | Node runs the modules directly with `node out/js/start.mjs` |
| [Mojo](../mojo/build.md) | `npx tsonic build` → `out/mojo` | `pixi run mojo build -I out/mojo out/mojo/start.mojo -o app` then `./app` |
| [C#](../csharp/build.md) | `npx tsonic build` → `out/csharp` | The printed `dotnet build` line, then `dotnet run -c Release --no-build` |
| [Rust](../rust/build.md) | `npx tsonic build` → `out/rust` | `cargo build --release` then `cargo run --release` |

Run `npx tsonic build` from the folder with `tsonic.json`. Use `npx tsonic build js` to generate JavaScript alone. Without a target key, the command builds all configured targets. The launcher checks that every selected backend and its binary are installed before starting any of them. It builds in settings order and stops at the first failure. An earlier successful target keeps its new output.

For a [new project](new.md) with one backend, start with the commands
below. Run the platform command in your target’s row above. For a
[C# application](../csharp/build.md), keep the generated files in the
SDK project. For a [Rust application](../rust/build.md), point the
binary target in `Cargo.toml` at the generated `main.rs`.

```sh {project="empty"}
npx tsonic new
npx tsonic build
```

For JavaScript, run the generated module.

```sh {project="empty" target="js"}
node out/js/start.mjs
```

For Mojo, compile the generated source and run the executable.

```sh {project="empty" target="mojo"}
pixi run mojo build -I out/mojo out/mojo/start.mojo -o app
./app
```

The [JavaScript target](../javascript/build.md) writes modules ready for Node. For [Mojo](../mojo/build.md), activate the project's Pixi environment first with `pixi shell`. The Tsonic build prints the command to compile its output. The `-I` option names the import directory and `-o` names the executable.

## Change the output location

Set `output` in [`tsonic.json`](../modules/settings.md). Here `build` writes to `artifacts/js` or `artifacts/mojo` and stops after at most ten diagnostics if something is wrong.

With the same `output` pattern and the keys `csharp` or `rust`, the
directories are `artifacts/csharp` and `artifacts/rust`. On C# make sure
the project includes the generated files exactly once. On Rust set
`path = "artifacts/rust/main.rs"` in the `[[bin]]` entry of `Cargo.toml`.
Remove stale generated sources from the SDK’s input list if you switch
output folders.

```json {file="tsonic.json" project="out"}
{
    "targets": ["js", "mojo", "csharp", "rust"],
    "main": "src/main.ts",
    "output": "artifacts/{target}"
}
```

```ts {file="main.ts" project="out"}
export function main(): void {
    const labels = ["First", "Second"];
    if (labels[0] !== "First") {
        throw new Error("Order changed");
    }
}
```

```sh {project="out"}
npx tsonic build --diagnostics 10
```

For JavaScript, run the generated module.

```sh {project="out" target="js"}
node artifacts/js/start.mjs
```

For Mojo, compile the generated source and run the executable.

```sh {project="out" target="mojo"}
pixi run mojo build -I artifacts/mojo artifacts/mojo/start.mojo -o app
./app
```

## Build again

A successful build replaces the entire output folder. An earlier build leaves a `.tsonic` marker naming its target and version. The next build recognizes that folder even when the compiler version changes.

```sh {project="twice"}
npx tsonic new
npx tsonic build
```

For JavaScript, run the generated module.

```sh {project="twice" target="js"}
npx tsonic build
node out/js/start.mjs
```

For Mojo, compile the generated source and run the executable.

```sh {project="twice" target="mojo"}
pixi run mojo build -I out/mojo out/mojo/start.mojo -o app
npx tsonic build
pixi run mojo build -I out/mojo out/mojo/start.mojo -o app
./app
```

Keep every file you edit outside that folder. A nonempty directory without a valid marker for this target gives `FILE04`. So does a destination containing a build input, or one whose path passes through a symbolic link inside the package.

## Recover after an interrupted build

The compiler prepares the next build beside the destination. For example, with the JavaScript defaults that directory is `out/js.new`. When replacing existing output it can temporarily put the previous build in `out/js.old`.

If either directory is already there, the command stops. First check whether another build is still running. Inspect both directories before moving anything. The old one could hold the last complete build. Move leftover work to a separate safe folder and [check](check.md) the project before retrying.

## Build a library

A source library ships its sources. Use `check` on the library and `build` on the application that imports it. A build of a library without host entries returns status 2. For a library called directly from another language, [select entries for the host](../modules/programs.md#choose-host-entries).

## Keep index checks for testing

Use `npx tsonic build --test` for all configured targets or
`npx tsonic build mojo --test` for Mojo alone. This keeps bounds checks
on [unchecked subscripts](../collections/unchecked.md). It does not
validate arbitrary pointer operations or run the resulting program.

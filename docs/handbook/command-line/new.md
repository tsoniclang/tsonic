---
title: "Starting a package with new"
description: "Create an application or source library for the chosen target in the current folder. See which files the command writes and which existing files it leaves alone."
spec: ["lld/21-command.md", "lld/13-modules.md"]
---

## Run the compiler in the project folder

[Install the command](../start/install.md) and each backend the project needs. Check the version and see the available commands.

```sh {project="version"}
npx tsonic --version
npx tsonic --help
```

With one backend installed, use `npx tsonic new`. With several installed, choose the target for the initial settings, for example `npx tsonic new rust`. The keys are `js`, `mojo`, `csharp` and `rust`. Add any other targets to [the settings](../modules/settings.md) before checking or building.

## Make an application

Run `new` in the directory that will contain the package. It takes no directory argument. These commands assume one backend. The last step of each example depends on the target.

```sh {project="app"}
npx tsonic new
npx tsonic build
```

For JavaScript, run the generated module.

```sh {project="app" target="js"}
node out/js/start.mjs
```

For Mojo, compile the generated source and run the executable.

```sh {project="app" target="mojo"}
pixi run mojo build -I out/mojo out/mojo/start.mojo -o app
./app
```

| File | What to put there |
| --- | --- |
| `src/main.ts` | The first function your program runs |
| `tsonic.json` | The [entry file and targets](../modules/settings.md) |
| `package.json` | The launcher, backends and any npm dependencies |
| `pixi.toml` | The Mojo environment and its dependencies |
| `app.csproj` | The root .NET library and NuGet references for C# |
| `Cargo.toml` | The crate, runtime and output paths for Rust |
| `tsconfig.json` or a target editor file | TypeScript editor settings |

See the build for [JavaScript](../javascript/build.md), [Mojo](../mojo/build.md), [C#](../csharp/build.md) or [Rust](../rust/build.md) for the files a backend creates. The starting function has no instructions, so the program prints nothing. The compiler reads `tsonic.json`. Its meaning does not depend on the options in `tsconfig.json`.

## Fill in the entry function

Here is a small application with the default paths. This example needs both backends in the list. The entry is `main` in `src/main.ts`. It checks the sum of a delivery and a pickup.

```json {file="tsonic.json" project="delivery"}
{ "main": "src/main.ts", "targets": ["js", "mojo"] }
```

```ts {file="main.ts" project="delivery"}
export function main(): void {
    const delivery = 8;
    const pickup = 4;
    if (delivery + pickup !== 12) {
        throw new Error("Wrong total");
    }
}
```

```sh {project="delivery"}
npx tsonic check
npx tsonic build
```

For JavaScript, run the generated module.

```sh {project="delivery" target="js"}
node out/js/start.mjs
```

For Mojo, compile the generated source and run the executable.

```sh {project="delivery" target="mojo"}
pixi run mojo build -I out/mojo out/mojo/start.mojo -o app
./app
```

## Make a library

Run the next commands in a separate folder. `--library` takes the name a Tsonic caller will import. The command makes an empty `src/index.ts` and sets `name` in place of `main`.

```sh {project="fare"}
npx tsonic new --library fare
npx tsonic check
```

Add exported functions to the index or [pass names on](../modules/reexports.md) from other files. A [source library](../modules/writing-libraries.md) is checked on its own and built with its callers.

## Keep existing files

When settings name several targets, run `new` with each target key to fill in missing platform files. It preserves existing ones. This package keeps its own source. For JavaScript it also keeps its npm name.

```json {file="package.json" project="existing" target="js"}
{ "name": "shop", "private": true, "type": "module" }
```

```json {file="tsonic.json" project="existing"}
{ "main": "src/shop.ts", "targets": ["js", "mojo"] }
```

```ts {file="shop.ts" project="existing"}
export function main(): void {}
```

```sh {project="existing" target="js"}
npx tsonic new js
```

```sh {project="existing" target="mojo"}
npx tsonic new mojo
```

```sh {project="existing"}
npx tsonic check
```

If `tsonic.json` already exists but leaves out the requested target, add it to `targets` first. If there are no settings and the starter source already exists, the command stops without writing files. Keep the existing source and write the [settings](../modules/settings.md) for it.

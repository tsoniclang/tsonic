---
title: "Starting a package with new"
description: "Create an application or source library for the chosen target in the current folder. See which files the command writes and which existing files it leaves alone."
spec: ["../../cli/command/design/21-command.md", "LANGUAGE.md"]
---

## Run the compiler in the project folder

| 1. Platform | 2. Tsonic |
| --- | --- |
| Prepare the [platform project](../start/install.md) and install its native dependencies with its own tools. | Install the backend and Tsonic libraries through npm. Use `npx tsonic new` only for the starter files. |

| 1. Tsonic writes the files | 2. The platform builds them |
| --- | --- |
| `npx tsonic build` writes the selected output and stops. | [Run the platform command](build.md) separately. Node runs JavaScript directly. |

### 1. Platform

Prepare your platform project with [npm, Pixi, the .NET SDK or Cargo](../start/install.md). Keep the platform manifest and tool options there.

### 2. Tsonic

[Install the command](../start/install.md) and each backend the project needs. Check the version and see the available commands.

```sh {project="version"}
npx tsonic --version
npx tsonic --help
```

Run `npx tsonic help js` to see the setup instructions and handbook address without writing files. Substitute `mojo`, `csharp` or `rust` for another target. The command `new` also prints these instructions.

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

The application form of `new` writes only these files.

| File | Contents |
| --- | --- |
| `src/main.ts` | The entry function |
| `tsonic.json` | The [entry file, targets and automatic imports](../modules/settings.md) |
| `tsconfig.json` | Editor settings |

Create the platform project first. Use npm for all Tsonic packages. Pixi manages Mojo and its platform dependencies, NuGet manages .NET dependencies and Cargo manages Rust crates. Tsonic does not initialize, restore or build a platform project.

The settings contain the entry, the target and the two entries for the [common library](../start/install.md#turn-on-the-common-library), so `Map`, `trim` and patterns work without an import. Install that library with `npm install @tsonic/common`. `new` does not change `package.json` and reminds you if the library is missing there.

See the build for [JavaScript](../javascript/build.md), [Mojo](../mojo/build.md), [C#](../csharp/build.md) or [Rust](../rust/build.md) for the files a backend creates. The starting function has no instructions, so the program prints nothing. The compiler reads `tsonic.json`. Its meaning does not depend on the options in `tsconfig.json`.

For C# and Rust finish the platform setup before building. C# needs
the SDK project in the current folder. Rust needs a Cargo binary path
and runtime dependency. After `npx tsonic build`, run the command it
printed. Then use `dotnet run -c Release --no-build` or `cargo run --release`.

## Fill in the entry function

Here is a small application with the default paths. Install each backend in the list. The entry is `main` in `src/main.ts`. It checks the sum of a delivery and a pickup.

```json {file="tsonic.json" project="delivery"}
{ "main": "src/main.ts", "targets": ["js", "mojo", "csharp", "rust"] }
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

In an existing platform project keep your manifest. Install the launcher and backend locally, then run `new` if you need a starter. For example, add Tsonic to an existing Node project with these commands.

```sh
npm install --save-dev tsonic @tsonic/javascript
npx tsonic new js
```

To add Mojo as a second target, set up the [Mojo environment](../mojo/build.md#setup) in the same folder. Keep your source and add `"mojo"` to `targets` as shown below. Install the second backend and the Mojo implementations of any imported libraries.

```sh
npm install --save-dev @tsonic/mojo
npm install @tsonic/globals-native @tsonic/node-native
```

Here the application already uses `src/shop.ts`. Both targets will check that file.

```json {file="package.json" project="existing" target="js"}
{ "name": "shop", "private": true, "type": "module" }
```

```json {file="tsonic.json" project="existing"}
{ "main": "src/shop.ts", "targets": ["js", "mojo", "csharp", "rust"] }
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

```sh {project="existing" target="csharp"}
npx tsonic new csharp
```

```sh {project="existing" target="rust"}
npx tsonic new rust
```

```sh {project="existing"}
npx tsonic check
```

If `tsonic.json` already exists but leaves out the requested target, add it to `targets` first. If there are no settings and the starter source already exists, the command stops without writing files. Keep the existing source and write the [settings](../modules/settings.md) for it.

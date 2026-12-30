---
title: "Install Tsonic and run a program"
description: "Set up the command, select a backend and build a small application. Use the tool for your target to run it."
spec: ["../../cli/command/design/21-command.md", "LANGUAGE.md"]
---

## Install the command

The `tsonic` script starts the installed native compiler for the target you select.
Choose a target and set up its platform before creating the source files.
For a project with several targets, follow the setup for each one in the
same folder.

If you used `tsonic@0.0.84` or `@tsonic/javascript@0.2.0`, start with a new project. Port the source by hand and recreate the settings. The new compiler does not accept those earlier projects.

Use the linked setup for your platform. For C# and Rust, move the
sample entry supplied by the SDK or Cargo out of the project and follow
the linked instructions for the project file before running `new`. Run `npm init -y` before installing Tsonic if there is no `package.json`.

| Target | 1. Platform | 2. Tsonic |
| --- | --- | --- |
| [JavaScript](../javascript/build.md) | `npm init -y` | `npm install --save-dev tsonic @tsonic/javascript`, `npm install @tsonic/common`, then `npx tsonic new js` |
| [Mojo](../mojo/build.md) | `pixi init -c https://conda.modular.com/max/ -c conda-forge` then `pixi add "mojo==1.3.0"` | `npm install --save-dev tsonic @tsonic/mojo`, `npm install @tsonic/common`, then `npx tsonic new mojo` |
| [C#](../csharp/build.md) | `dotnet new console -n app -o . -f net11.0` and configure the SDK properties | `npm install --save-dev tsonic @tsonic/csharp`, `npm install @tsonic/common`, then `npx tsonic new csharp` |
| [Rust](../rust/build.md) | `cargo init --bin --name app` and configure the binary path | `npm install --save-dev tsonic @tsonic/rust`, `npm install @tsonic/common`, then `npx tsonic new rust` |

### 1. Platform

On Linux x64 the Rust compiler needs glibc 2.39 or later. The other compilers need glibc 2.38 or later. On Apple silicon the Node 26.13.1 launcher needs macOS 13.5 or later and the C# compiler needs macOS 14.0 or later. Install the arm64 build of Node and run npm in a native terminal. Check `node -p process.arch` if npm selects the wrong binary. It should print `arm64`.

For deployment, check the application, its runtime and its libraries. Rust and Mojo applications use the libraries selected by Cargo and Pixi.

A compiled [Mojo program](../mojo/build.md) can run on macOS 11 or later if its linked libraries support that version. A JavaScript program running under Node still needs the system required by Node. See the [Mac differences for Node modules](../libraries/modules.md#apple-silicon). GPU execution is unavailable on macOS.

For [C#](../csharp/build.md), install the .NET 11 SDK for your machine.
For [Rust](../rust/build.md), install Rust 1.98.1 or later with Cargo.
Use arm64 tools and libraries on an Apple silicon Mac. The generated
sources use the same project and restore steps on both hosts.

If macOS is newer than the installed SDK, the linker may warn that a Mojo object “was built for newer 'macOS' version”. The program can still run on the Mac that built it. To target macOS 11, set `MACOSX_DEPLOYMENT_TARGET=11.0` for the linker and pass `--target-triple arm64-apple-macosx11.0` to Mojo.

```sh
MACOSX_DEPLOYMENT_TARGET=11.0 pixi run mojo build \
    --target-triple arm64-apple-macosx11.0 \
    -I out/mojo out/mojo/start.mojo -o app
```

Create a JavaScript project with [npm init](https://docs.npmjs.com/cli/v11/commands/npm-init/). Start in an empty folder with Node and npm installed. Skip the first command if you already have a package manifest.

```sh
npm init -y
```

### 2. Tsonic

```sh
npm install --save-dev tsonic
```

This adds `tsonic` to the project's development dependencies. Run it with `npx tsonic` from this folder. Install a backend separately. This example uses [JavaScript](../javascript/build.md) under Node. For this example use Node 26 from 26.13.1. Install the common library and the console library as application dependencies.

```sh
npm install --save-dev @tsonic/javascript
npm install @tsonic/common @tsonic/globals-js
```

For a different target follow the instructions for [Mojo](../mojo/build.md), [C#](../csharp/build.md) or [Rust](../rust/build.md). The compiler package supplies a backend. It does not install your platform's tools or your program's libraries.

The program below uses `js:console`. On Mojo, C# and Rust install `@tsonic/globals-native` for it in place of `@tsonic/globals-js`.

## Check the installation

Each backend lists its binary packages as optional dependencies. npm selects the one that fits the operating system, processor and, on Linux, system C library. There is no download step in an install script. The backend and its platform package must have the same version. Commit the lock file. If those versions differ, restore the locked dependencies with `npm ci --include=optional`. After switching machines install the dependencies on the new machine.

If the command names a missing backend, install that package in this project. If it names a missing platform binary after `npm install --omit=optional`, restore the optional dependencies.

```sh
npm install --include=optional
```

An unsupported system or processor requires a different build host. Installing another machine's binary will not help.

## Create the files

With a single backend installed, run [new](../command-line/new.md).

```sh
npx tsonic new
```

With several backends installed, specify the first target, for example `npx tsonic new js`. [Add another target](../command-line/new.md#keep-existing-files) by preparing its platform and editing the settings.

Open `tsonic.json` to see the first source file and the project's targets. Here `js` selects the JavaScript backend.

```json
{
    "main": "src/main.ts",
    "targets": ["js"],
    "autoImport": ["lang:defaults", "common:prelude"],
    "slash": { "module": "common:pattern", "export": "literal" }
}
```

With no target word, `check` and `build` first locate all configured backends.
They run in project order and stop at the first error. An earlier successful build keeps its output.
Use `npx tsonic build js` to select only JavaScript. Only that backend needs to be installed.

The three files written by `new` are `tsonic.json`, `src/main.ts` and `tsconfig.json`. The `package.json` file belongs to npm. The compiler reads its own [project settings](../modules/settings.md).

The `tsconfig.json` file supplies editor settings.
TypeScript declarations help with completion, but the editor can report false errors on fixed array sizes and overloads.
Use `npx tsonic check` for the language rules. A dedicated language server and editor extension are planned for later.

## Turn on the common library

Lists, numbers and ownership need no library. The text functions such as `trim`, the classes `Map` and `Set` and regular expressions come from `@tsonic/common`. The last two entries that `new` writes make them available in every file without an import.

`autoImport` lists the modules whose names are available everywhere. `slash` names the function that reads a pattern such as `/tea/i`. The examples of this handbook assume both entries. Remove them for a program without the common library. In a project whose settings you wrote yourself, add them. If the package is not installed, the compiler reports `LINK07` with the name `common:prelude`. See [automatic imports](../modules/package-settings.md) for the rules.

## Print a first line

Replace the contents of `src/main.ts` with this file. The import brings the name `console` into this file. The program starts by calling the exported function `main`. The empty parentheses mean that the function takes no inputs. The result type `void` means that the call returns no value.

```ts {file="main.ts" prints="Tea costs 125 cents\n"}
import { console } from "js:console";

export function main(): void {
    console.log("Tea costs 125 cents");
}
```

## Check, build and run

### 1. Tsonic writes the files

Run [check](../command-line/check.md) to report problems without writing output. Then [build](../command-line/build.md) the application for the target configured above.

```sh
npx tsonic check
npx tsonic build
```

### 2. The platform builds them

```sh
node out/js/start.mjs
```

The command above runs the JavaScript output. For a different target,
run the command in its row after `npx tsonic build`.

| Target | Run the program |
| --- | --- |
| Mojo | `pixi run mojo build -I out/mojo out/mojo/start.mojo -o app` then `./app` |
| C# | The `dotnet build` line that Tsonic printed, then `dotnet run -c Release --no-build` |
| Rust | `cargo run --release` |

The application prints `Tea costs 125 cents`. If a name or package is missing, [read the compiler error](diagnostics.md) and check the project's dependencies.

## Calculate the total

Change `src/main.ts` to this version. A second function calculates the price of several cups. The program calls it with a count of three and puts the result inside a [template](../basics/strings.md).

```ts {file="main.ts" prints="3 cups cost 375 cents\n"}
import { console } from "js:console";

function price(cups: int32): int32 {
    return cups * 125;
}

export function main(): void {
    const cups = 3;
    console.log(`${cups} cups cost ${price(cups)} cents`);
}
```

Build again after each change. Running the application without rebuilding uses the last successful build.

## Give the application a valid entry point

A program exports one `main` with a body, no type parameters and no inputs. An ordinary entry returns `void`. A program that [waits for work](../concurrency/waiting.md) returns `Task<void>`.

```ts {file="main.ts" entry="main" refused="ENTRY02"}
export function main(): int32 {
    return 375;
}
```

```errors
export function main(): int32 {
                        ^ ENTRY02 expected void or Task<void> found int32 The application entry must return void or Task<void>.
```

Move a calculation with a result into its own function as above. To let another program call the calculation, make a [library](../modules/writing-libraries.md).

```ts {file="main.ts" prints=""}
export function main(): void {
}
```

An empty program is valid. It exits without writing anything. A program that uses packages still needs those packages installed where it runs.

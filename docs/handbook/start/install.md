---
title: "Install Tsonic and run a program"
description: "Install the compiler in a new project folder. Build a program that prints a price and run it with Node or as a native application."
spec: ["lld/21-command.md", "lld/13-modules.md", "lld/16-our-libraries.md"]
---

## Check Node and install the compiler

Use Node 26, starting with 26.13.1, and npm. These instructions are for Tsonic 0.3.0. The commands of 0.2.0 differ. Open a terminal in an empty folder for the program.

```sh
node --version
npm init -y
npm install --save-dev @tsonic/javascript@0.3.0
npm install @tsonic/globals-js@0.1.0
```

The compiler is a development dependency. The second package supplies [JavaScript globals](../libraries/globals.md), including the console used by the program. The command `npx` runs the compiler installed in this project.

## Install the Mojo target with Pixi

On Linux x86-64 with glibc 2.38 or later, use Pixi and Mojo 1.3.0. The Mojo packages are still local. You need a channel containing `tsonic-mojo`, `globals-mojo`, `node-mojo` and `json`. The [installation test](https://github.com/tsoniclang/tsonic-mojo#test-installation-with-pixi) builds one.

Start with an empty project folder. Put the following in `pixi.toml`, replacing `file:///path/to/channel` with the absolute URL of that channel. The package `globals-mojo` supplies the console.

```text
[workspace]
name = "app"
channels = ["file:///path/to/channel", "https://conda.modular.com/max", "conda-forge"]
platforms = [{ subdir = "linux-64", glibc = "2.38" }]

[dependencies]
tsonic-mojo = "*"
mojo = "==1.3.0"
globals-mojo = "*"

[tasks]
build = "tsonic-mojo build && mojo build -I out/mojo --fp-mode contract=off -D TSONIC_BUILD out/mojo/start.mojo -o app"
```

Run `pixi install` in that folder. Use `pixi run` for the compiler commands so Mojo can find its standard library.

## Create the files

Run [new](../command-line/new.md) in the same folder. The version command prints the version of the compiler you are running.

```sh {project="shop" target="js"}
npx tsonic-js --version
npx tsonic-js new
npx tsonic-js check
```

For Mojo, run these commands.

```sh {project="shop" target="mojo"}
pixi run tsonic-mojo --version
pixi run tsonic-mojo new
pixi run tsonic-mojo check
```

The source goes in `src/main.ts`. The file `tsonic.json` selects the first file of the program and the target. For JavaScript the settings are as follows.

```json
{
    "main": "src/main.ts",
    "targets": ["js"]
}
```

For Mojo the entry is the same and the list is `"targets": ["mojo"]`. The command leaves your `pixi.toml` in place.

The `package.json` file belongs to npm. The `tsconfig.json` file supplies editor settings. The compiler reads its own [project settings](../modules/settings.md).

## Print a first line

Replace the contents of `src/main.ts` with this file. The import brings the name `console` into this file. The program starts by calling the exported function `main`. The empty parentheses mean that the function takes no inputs. The result type `void` means that the call returns no value.

```ts {file="main.ts" prints="Tea costs 125 cents\n"}
import { console } from "js:globals";

export function main(): void {
    console.log("Tea costs 125 cents");
}
```

## Check, build and run

From the project folder, [check](../command-line/check.md) the source, [build](../command-line/build.md) the program and run it. For JavaScript the compiler writes modules under `out/js`.

```sh
npx tsonic-js check
npx tsonic-js build
node out/js/start.mjs
```

On Mojo the [build task](../command-line/build.md) in `pixi.toml` generates the sources in `out/mojo` and compiles them into the executable `app`. Run that command with `pixi run` too.

```sh
pixi run tsonic-mojo check
pixi run build
./app
```

The program prints `Tea costs 125 cents`. If a library is missing, check your dependencies in `package.json` or `pixi.toml` and run `npm install` or `pixi install` again. [Read a compiler error](diagnostics.md) explains the file, position and code in the message.

## Calculate the total

Change `src/main.ts` to this version. A second function calculates the price of several cups. The program calls it with a count of three and puts the result inside a [template](../basics/strings.md).

```ts {file="main.ts" prints="3 cups cost 375 cents\n"}
import { console } from "js:globals";

function price(cups: int32): int32 {
    return cups * 125;
}

export function main(): void {
    const cups = 3;
    console.log(`${cups} cups cost ${price(cups)} cents`);
}
```

Build again after each change. Running `node out/js/start.mjs` or `./app` alone runs the last successful build.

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

Move a calculation with a result into its own function as above. To return that number directly to a JavaScript caller, make a [library](first-library.md).

```ts {file="main.ts" prints=""}
export function main(): void {
}
```

An empty program is valid. It exits without writing anything. A program that uses packages still needs those packages installed where it runs.

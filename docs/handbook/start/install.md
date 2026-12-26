---
title: "Install Tsonic and run a program"
description: "Set up the command, select a backend and build a small application. Use the tool for your target to run it."
spec: ["lld/21-command.md", "lld/13-modules.md", "lld/16-our-libraries.md"]
---

## Install the command

Use Linux x64 with glibc or macOS on Apple silicon. Start in an empty folder with Node and npm installed.

```sh
npm init -y
npm install --save-dev tsonic
```

This adds `tsonic` to the project's development dependencies. Run it with `npx tsonic` from this folder. Install a backend separately. This example uses [JavaScript](../javascript/build.md) under Node. For this example use Node 26 from 26.13.1. Install its console library as an application dependency.

```sh
npm install --save-dev @tsonic/javascript
npm install @tsonic/globals-js
```

For a different target follow the instructions for [Mojo](../mojo/build.md), [C#](../csharp/build.md) or [Rust](../rust/build.md). The compiler package supplies a backend. It does not install your platform's tools or your program's libraries.

## Check the installation

Each backend lists its binary packages as optional dependencies. npm selects the one that fits the operating system, processor and, on Linux, system C library. There is no download step in an install script. Commit the lock file. After switching machines install the dependencies on the new machine.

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

With several backends installed, specify the first target, for example `npx tsonic new js`. Add other targets to the settings when you need them.

Open `tsonic.json` to see the first source file and the project's targets. Here `js` selects the JavaScript backend.

```json
{
    "main": "src/main.ts",
    "targets": ["js"]
}
```

For `check` and `build`, the command first looks for every backend named in `targets`. It then runs them in order and stops at the first error. An earlier successful build keeps its output.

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

Run [check](../command-line/check.md) to report problems without writing output. Then [build](../command-line/build.md) the application and run it with Node.

```sh
npx tsonic check
npx tsonic build
node out/js/start.mjs
```

The application prints `Tea costs 125 cents`. If a name or package is missing, [read the compiler error](diagnostics.md) and check the project's dependencies.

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

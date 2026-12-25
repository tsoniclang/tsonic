---
title: "Install Tsonic and run a program"
description: "Install the JavaScript compiler in an empty project folder. Build a program that prints a price, then run the generated JavaScript with Node."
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

## Create the files

Run [new](../command-line/new.md) in the same folder. The version command prints the version of the compiler you are running.

```sh {project="shop"}
npx tsonic-js --version
npx tsonic-js new
npx tsonic-js check
```

The source goes in `src/main.ts`. The file `tsonic.json` selects the first file of the program and the target. The name `js` selects JavaScript. These are the settings for the example.

```json
{
    "main": "src/main.ts",
    "targets": ["js"]
}
```

The `package.json` file belongs to npm. The `tsconfig.json` file supplies editor settings. The compiler reads its own [project settings](../modules/settings.md).

## Print a first line

Replace the contents of `src/main.ts` with this file. The import brings the name `console` into this file. Node starts the generated program by calling the exported function `main`. The empty parentheses mean that the function takes no inputs. The result type `void` means that the call returns no value.

```ts {file="main.ts" prints="Tea costs 125 cents\n"}
import { console } from "js:globals";

export function main(): void {
    console.log("Tea costs 125 cents");
}
```

## Check, build and run

Run these three commands from the project folder. [Check](../command-line/check.md) reports mistakes without generating code. [Build](../command-line/build.md) also checks the program and writes JavaScript under `out/js`. The last command runs the generated starting file.

```sh
npx tsonic-js check
npx tsonic-js build
node out/js/start.mjs
```

The program writes one line to the console. If the compiler reports a missing package, check the package names in `package.json` and make sure npm has installed them in the project. [Read a compiler error](diagnostics.md) explains the file, position and code in the message.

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

Build again after each change. Running `node out/js/start.mjs` alone runs the last successful build.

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

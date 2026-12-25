---
title: "Programs and libraries"
description: "Choose where execution begins. A program starts in main. A library gives functions to another program."
spec: ["lld/13-modules.md", "lld/15-iteration-and-async.md", "lld/21-command.md"]
---

## Choose an entry file

A package has a `tsonic.json` file at its root. Give it a `main` path to build a program. The path starts in the package folder. Here the source goes in `src/greeting.ts`.

Install the [globals library](packages.md) for the console. The program prints one line.

```ts {file="greeting.ts" prints="Ready\n"}
import { console } from "js:globals";

export function main(): void {
    console.log("Ready");
}
```

Select that file in `tsonic.json`.

```json
{
    "main": "src/greeting.ts",
    "targets": ["js"]
}
```

```sh
npx tsonic-js build
node out/js/start.mjs
```

The compiler starts with the chosen file, then follows its imports. Other files are outside the program unless an import leads to them.

## Export main without inputs

The program calls `main` once. It takes no type parameters or arguments. An application that needs command-line arguments reads them from [`node:process`](../libraries/process.md).

```ts {file="main.ts" entry="main" refused="ENTRY03"}
export function main(name: string): void {}
```

```errors
export function main(name: string): void {}
                     ^ ENTRY03 The application entry cannot take parameters.
```

Read arguments from the process inside the body. Node starts the list with the executable and script name. The example prints a default when there is no third entry.

```ts {file="main.ts" prints="Hello, visitor\n"}
import { console } from "js:globals";
import { argv } from "node:process";

export function main(): void {
    const args = argv();
    const name = args.count > 2 ? args[2] : "visitor";
    console.log("Hello, " + name);
}
```

An entry can return `Task<void>` if the program needs to [wait for work](../concurrency/waiting.md). A plain `void` entry ends when it returns. Neither passes a number back as the exit status.

## Check a library for other Tsonic programs

Leave `main` out of the settings. A [source library](writing-libraries.md) installs its source files. Another program compiles the modules it imports. Check a library on its own with `check`. That checks every module available to the target.

```json {file="tsonic.json" project="amounts"}
{ "name": "amounts", "targets": ["js"] }
```

```ts {file="index.ts" project="amounts"}
export function total(price: int32, count: int32): int32 {
    return price * count;
}
```

```sh {project="amounts"}
npx tsonic-js check
```

A source library has no operation to start, so `build` needs a program that uses it or a list of functions for a host to call.

## Build a library for JavaScript

The JavaScript settings can name the functions a JavaScript caller will use. The compiler starts with those modules. It writes a manifest that maps the names to generated files.

```json {file="tsonic.json" project="host"}
{
    "targets": {
        "js": { "exports": { "src/amounts.ts": ["total"] } }
    }
}
```

```ts {file="amounts.ts" project="host"}
export function total(price: int32, count: int32): int32 {
    return price * count;
}
```

```sh {project="host"}
npx tsonic-js build
```

See [calling Tsonic from JavaScript](embedding.md) to load this output. The [settings page](settings.md) explains the other fields in `tsonic.json`.

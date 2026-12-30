---
title: "Programs and libraries"
description: "Choose where execution begins. A program starts in main. A library gives functions to another program."
spec: ["LANGUAGE.md", "RESOURCES.md", "../../cli/command/design/21-command.md"]
---

## Choose an entry file

| 1. Tsonic writes the files | 2. The platform builds them |
| --- | --- |
| `npx tsonic build` writes the selected output and stops. | [Run the platform command](../command-line/build.md) separately. Node runs JavaScript directly. |

A package has a `tsonic.json` file at its root. Give it a `main` path to build a program. The path starts in the package folder. Here the source goes in `src/greeting.ts`.

Install the [globals library](packages.md) for the console. The program prints one line.

```ts {file="greeting.ts" prints="Ready\n"}
import { console } from "js:console";

export function main(): void {
    console.log("Ready");
}
```

Select that file in `tsonic.json`.

```json
{
    "main": "src/greeting.ts",
    "targets": ["js", "mojo"]
}
```

```sh
npx tsonic build
node out/js/start.mjs
```

Compile the [Mojo output](../mojo/build.md) separately.

```sh
pixi run mojo build -I out/mojo out/mojo/start.mojo -o app
./app
```

To build the same entry in a C# or Rust project, set `main` to
`src/greeting.ts` and choose `["csharp"]` or `["rust"]` in `targets`.
After `npx tsonic build`, run the `dotnet build` line it printed and then
`dotnet run -c Release --no-build`, or run `cargo run --release`.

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

Read arguments from the process inside the body. User arguments start
at position 2 on all four targets. The [first two entries](../libraries/process.md#read-the-first-argument)
identify the host and program. The example prints a default when there
is no third entry.

```ts {file="main.ts" prints="Hello, visitor\n"}
import { console } from "js:console";
import { argv } from "node:process";

export function main(): void {
    const args = argv();
    const name = args.len() > 2 ? args[2] : "visitor";
    console.log("Hello, " + name);
}
```

An entry can return `Task<void>` if the program needs to [wait for work](../concurrency/waiting.md). A plain `void` entry ends when it returns. Neither passes a number back as the exit status.

## Check the files reached by imports

The compiler checks every function in the selected modules, even one that has no callers. Here an unused function returns text where its signature requires a number.

```ts {file="sales.ts" refused="BODY02"}
function total(): int32 { return "250"; }
export function ready(): boolean { return true; }
```

```errors
function total(): int32 { return "250"; }
                                 ^ BODY02 expected int32 found string The value does not have the type that this place asks for.
```

A cycle of declarations is allowed. The compiler knows the exported names and their signatures before checking the bodies. The two steps below each return a number and the calls stop when there are no more items. A cycle that needs the value of a [constant](../compile-time/constants.md) to compute itself is a different problem.

```ts {file="first.ts" project="turns" call="first(5)" gives="3"}
import { second } from "./second.ts";
export function first(items: int32): int32 {
    if (items <= 0) { return 0; }
    return 1 + second(items - 1);
}
```

```ts {file="second.ts" project="turns"}
import { first } from "./first.ts";
export function second(items: int32): int32 {
    if (items <= 0) { return 0; }
    return first(items - 1);
}
```

`first` counts the turns that belong to the first of two people taking an item in turn. Importing the files starts no work. Put a [call that starts the program](../start/restrictions.md) inside `main`.

## Check a library for other Tsonic programs

Leave `main` out of the settings. A [source library](writing-libraries.md) installs its source files. Another program compiles the modules it imports. Check a library on its own with `check`. It checks all public modules available on that target and the modules they depend on.

```json {file="tsonic.json" project="amounts"}
{ "name": "amounts", "targets": ["js", "mojo", "csharp", "rust"] }
```

```ts {file="index.ts" project="amounts"}
export function total(price: int32, count: int32): int32 {
    return price * count;
}
```

```sh {project="amounts"}
npx tsonic check
```

A source library has no operation to start, so `build` needs a program that uses it or a list of functions for a host to call.

## Choose host entries

A backend can select library functions for callers in another language. See the [JavaScript example](../javascript/first-library.md), [Mojo settings](../mojo/first-library.md), [C# settings](../csharp/first-library.md) and [Rust settings](../rust/first-library.md).

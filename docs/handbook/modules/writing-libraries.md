---
title: "Writing a source library"
description: "Put a public module and its helpers in one package. Check the package on its own, then call it from a separate application."
spec: ["LANGUAGE.md", "../../cli/command/design/21-command.md"]
---

## Choose an import name

| 1. Platform | 2. Tsonic |
| --- | --- |
| Prepare the [platform project](../start/install.md) and install its native dependencies with its own tools. | Install the backend and Tsonic libraries through npm. Use `npx tsonic new` only for the starter files. |

| 1. Tsonic writes the files | 2. The platform builds them |
| --- | --- |
| `npx tsonic build` writes the selected output and stops. | [Run the platform command](../command-line/build.md) separately. Node runs JavaScript directly. |

An installed Tsonic library has a `name` in `tsonic.json` and no `main`. Here the name is `fare`. Its public entry is `src/index.ts`. Importing `fare` will find that file.

```json {file="tsonic.json" project="fare"}
{
    "name": "fare",
    "targets": ["js", "mojo", "csharp", "rust"],
    "internal": ["rates"]
}
```

A package name cannot begin like a relative path or use a [name reserved by the language](packages.md). A name ending in a colon supplies a family of modules, as in `node:`.

## Keep calculations inside the library

In `internal` list the paths of private modules relative to the source folder, without `.ts`. Only files of this package can import the `rates` module directly.

When checking a source library, the command starts at every public module available on the selected target. It follows imports and re-exports into private modules. It checks the entire selected implementation, including functions that nobody calls.

For example, suppose only `ticket.rust.ts` imports a private `rates.ts`. A Rust check follows that import. A JavaScript check leaves `rates.ts` alone if no JavaScript root needs it. Remove `rates` from `internal` and both checks include it as a public module.

To offer a public module only on Rust, supply `ticket.rust.ts` and omit `ticket.ts` under the [default file pattern](targets.md#select-a-file-by-its-suffix). A common `ticket.ts` offers the module on every target of the package. Check each declared target before distributing the library.

```ts {file="rates.ts" project="fare"}
export function offPeak(cents: int32): int32 {
    return cents * 3 / 4;
}
```

The public entry uses a relative import to reach the helper. It exports only the function callers need.

```ts {file="index.ts" project="fare"}
import { offPeak } from "./rates.ts";

export function ticket(cents: int32, peak: boolean): int32 {
    if (cents < 0) {
        throw new Error("Negative fare");
    }
    return peak ? cents : offPeak(cents);
}
```

Another public file has the name `fare/pass`. It can use any of the package's modules, even one that a caller cannot import.

```ts {file="pass.ts" project="fare"}
import { ticket } from "./index.ts";

export function week(cents: int32): int32 {
    return ticket(cents, false) * 10;
}
```

## Package the source

The npm package needs its own name and version. Here they are independent of the import name. Include `src` and `tsonic.json` so that consumers get both parts. This local example stays private.

```json {file="package.json" project="fare" target="js"}
{
    "name": "city-fares",
    "version": "1.0.0",
    "private": true,
    "files": ["src", "tsonic.json"]
}
```

Check all three modules from the library directory.

```sh {project="fare"}
npx tsonic check
```

Include `src` and `tsonic.json` in the npm package for every supported target.

The package needs no generated output. Share source across targets and put a different implementation in a [target file](targets.md) when needed. Include the [native files](native-files.md) required by each supported target.

## Call the package from an application

Save the library in a folder called `city-fares`. Create a [new application](../command-line/new.md) in a separate folder beside it. Run the next command in the application folder that contains its own `package.json`. Without that file npm may choose a package higher in the directory tree.

```sh
npm install ../city-fares
```

The same command installs the package for Mojo, C# and Rust. Before
packing, include the backends you support in `targets`. For this source
library you can use `["js", "mojo", "csharp", "rust"]`.
A package containing native files also needs a platform dependency on
[C#](../csharp/native-files.md#supply-a-native-function-in-an-npm-package)
and [Rust](../rust/native-files.md#supply-a-native-function-in-an-npm-package).

On either target, the application's entry file can import `ticket` with `import { ticket } from "fare";` and `week` with `import { week } from "fare/pass";`. A ticket at the off-peak fare of 400 cents costs 300 cents. A weekly pass costs 3000 cents.

Build the application from its folder with [`npx tsonic build`](../command-line/build.md). The compiler includes the modules that the application uses.

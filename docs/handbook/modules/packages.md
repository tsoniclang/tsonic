---
title: "Using an installed package"
description: "Choose a library by its import name. Find out which package supplies a module and when the compiler reads TypeScript declarations."
spec: ["lld/13-modules.md", "lld/14-descriptions.md", "lld/16-our-libraries.md"]
---

## Install one package

For JavaScript, add the source library for Node in the folder containing your application's `package.json`.

```sh
npm install @tsonic/node-js@0.1.0
```

For Mojo, add `node-mojo = "*"` under `[dependencies]` in the [Pixi project](../start/install.md#install-the-mojo-target-with-pixi) and run `pixi install`.

Import one function in `src/main.ts`. The program checks that `basename` keeps just the file name.

```ts {file="main.ts" prints=""}
import { basename } from "node:path";

export function main(): void {
    const file = basename("orders/report.txt");
    if (file !== "report.txt") throw new Error(file);
}
```

```sh
npx tsonic-js build
node out/js/start.mjs
```

For Mojo, run these commands.

```sh
pixi run build
./app
```

This test finishes without output. To print the result, install the globals package and use the [console](../libraries/process.md).

## Match the import to the package

Use the package name for your target when you install a library. The name to import comes from the library's `tsonic.json`.

| JavaScript (npm) | Mojo (Pixi) | Import | What it supplies |
| --- | --- | --- | --- |
| `@tsonic/node-js@0.1.0` | `node-mojo` | `node:path` | Operations on file names |
| `@tsonic/globals-js@0.1.0` | `globals-mojo` | `js:globals` | Console, dates and other JavaScript operations |
| `@tsonic/json@0.1.0` | `json` | `@tsonic/json` | Reading and writing JSON |

```sh
npm install @tsonic/globals-js@0.1.0 @tsonic/json@0.1.0
```

For Mojo add `globals-mojo = "*"` and `json = "*"` under `[dependencies]`, one per line. Run `pixi install` after changing the dependencies.

A name ending in `:` supplies the modules that start with it. A library with an ordinary name supplies that name and paths below it. Importing the name alone chooses its `index.ts`.

```ts {file="receipt.ts" call="receipt()" gives="35"}
import { parse } from "@tsonic/json";

type Order = { price: int32 };

export function receipt(): int32 {
    const order = parse<Order>('{"price":35}');
    return order.price;
}
```

## Find the owner of a name

The compiler first looks at the direct dependencies of the package containing the import. The installed package instance and the module within it identify a declaration. Two relative paths to that same module share it. Identical files in two separate installations have separate declarations.

Two installed Tsonic libraries claiming the same import give `LINK02`. The compiler will not guess which one you meant. Different packages in the program may depend on different versions.

If one library owns the import, the module must exist there and be public. Keep file endings off library imports. A [private module](writing-libraries.md) stays inaccessible even when you know where the file lives.

```ts {file="reader.ts" refused="LINK07"}
import { read } from "@tsonic/json/reader";

export function main(): void {}
```

```errors
import { read } from "@tsonic/json/reader";
                     ^ LINK07 "@tsonic/json/reader" No installed library and no library of the target has this name. No installed package provides the name @tsonic/json/reader. A package does with the name @tsonic/json in its package.json, or in its tsonic.json if it is written in Tsonic.
```

Use the public `parse` function above. Names of the language, such as `int32`, need no import at all. The names `tsonic` and those starting with `tsonic/` or `tsonic:` are reserved.

## Read a JavaScript package

For a name outside the installed Tsonic libraries, the JavaScript target reads the package's TypeScript declarations. For example, a package describing a function from `number` to `number` gives Tsonic a function from `float64` to `float64`. Here a small installed package contains an implementation and its declaration.

```json {file="package.json" project="measure" target="js"}
{ "private": true, "type": "module", "dependencies": { "measures": "1.0.0" } }
```

```json {file="node_modules/measures/package.json" project="measure" target="js"}
{ "name": "measures", "version": "1.0.0", "type": "module", "types": "index.d.ts" }
```

```js {file="node_modules/measures/index.js" project="measure" target="js"}
export function metres(km) { return km * 1000; }
```

```js {file="node_modules/measures/index.d.ts" project="measure" target="js"}
export declare function metres(km: number): number;
```

```json {file="tsonic.json" project="measure" target="js"}
{ "targets": ["js"], "main": "src/main.ts" }
```

```ts {file="main.ts" project="measure" target="js"}
import { metres } from "measures";

export function main(): void {
    const distance: float64 = metres(1.5);
    if (distance !== 1500.0) throw new Error("Unexpected length");
}
```

```sh {project="measure" target="js"}
npx tsonic-js build
node out/js/start.mjs
```

In a real installation the package manager supplies the files under `node_modules`. A type the target cannot express gives `LINK10` when you use that declaration. Other declarations remain available. Use a [native file](native-files.md) for the operation you need.

On JavaScript a bare import of `fs` uses Node's own module and needs its type declarations. `node:fs` uses the installed Tsonic library on every target.

## Make names available in every file

The optional `ambient` list in [project settings](settings.md) gives library module names such as `js:globals`. Add this entry to an application with the globals package installed to use `console` in every file.

```json
{ "main": "src/main.ts", "targets": ["js", "mojo"], "ambient": ["js:globals"] }
```

Both targets use the same name `js:globals`.

Declarations and imports in the file come first, then names of the language, then ambient names. If two ambient modules supply different declarations for the name you use, import the one you want explicitly. An ambient module cannot introduce another meaning for a name of the language.

The list affects only this package. Installing a library cannot add names to your other files without this setting.

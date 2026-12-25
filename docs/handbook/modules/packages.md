---
title: "Using an installed package"
description: "Choose a library by its import name. Find out which package supplies a module and when the compiler reads TypeScript declarations."
spec: ["lld/13-modules.md", "lld/14-descriptions.md", "lld/16-our-libraries.md"]
---

## Install the source libraries

For JavaScript, add dependencies to the project with npm. The examples below use the three source packages at version 0.1.0.

```sh
npm install @tsonic/node-js@0.1.0 @tsonic/globals-js@0.1.0 @tsonic/json@0.1.0
```

The name to install is the npm package name. The name to import comes from the library's `tsonic.json`. For example, `@tsonic/node-js` supplies `node:` and `@tsonic/globals-js` supplies `js:`.

```ts {file="receipt.ts" prints="report.txt\n"}
import { basename } from "node:path";
import { console } from "js:globals";

export function main(): void {
    console.log(basename("orders/report.txt"));
}
```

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

The compiler first looks at the direct dependencies of the package containing the import. Two installed Tsonic libraries claiming the same import give `LINK02`. The compiler will not guess which one you meant. Different packages in the program may depend on different versions.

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

```json {file="package.json" project="measure"}
{ "private": true, "type": "module", "dependencies": { "measures": "1.0.0" } }
```

```json {file="node_modules/measures/package.json" project="measure"}
{ "name": "measures", "version": "1.0.0", "type": "module", "types": "index.d.ts" }
```

```js {file="node_modules/measures/index.js" project="measure"}
export function metres(km) { return km * 1000; }
```

```js {file="node_modules/measures/index.d.ts" project="measure"}
export declare function metres(km: number): number;
```

```json {file="tsonic.json" project="measure"}
{ "targets": ["js"], "main": "src/main.ts" }
```

```ts {file="main.ts" project="measure"}
import { metres } from "measures";

export function main(): void {
    const distance: float64 = metres(1.5);
    if (distance !== 1500.0) throw new Error("Unexpected length");
}
```

```sh {project="measure"}
npx tsonic-js build
node out/js/start.mjs
```

In a real installation the package manager supplies the files under `node_modules`. A type the target cannot express gives `LINK10` when you use that declaration. Other declarations remain available. Use a [native file](native-files.md) for the operation you need.

On JavaScript a bare import of `fs` uses Node's own module and needs its type declarations. `node:fs` uses the installed Tsonic library on every target.

## Make names available in every file

The optional `ambient` list in [project settings](settings.md) gives library module names such as `js:globals`. Add this entry to an application with the globals package installed to use `console` in every file.

```json
{ "main": "src/main.ts", "targets": ["js"], "ambient": ["js:globals"] }
```

Declarations and imports in the file come first, then names of the language, then ambient names. If two ambient modules supply different declarations for the name you use, import the one you want explicitly. An ambient module cannot introduce another meaning for a name of the language.

The list affects only this package. Installing a library cannot add names to your other files without this setting.

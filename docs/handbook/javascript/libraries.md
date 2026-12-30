---
title: "Libraries and native files"
description: "Use Tsonic libraries, read TypeScript declarations and supply an implementation in an ES module."
spec: ["LANGUAGE.md", "BOUNDARIES.md"]
---

## Install dependencies

| 1. Platform | 2. Tsonic |
| --- | --- |
| Prepare the [platform project](../start/install.md) and install its native dependencies with its own tools. | Install the backend and Tsonic libraries through npm. Use `npx tsonic new` only for the starter files. |

| 1. Tsonic writes the files | 2. The platform builds them |
| --- | --- |
| `npx tsonic build` writes the selected output and stops. | Run the emitted modules with Node. |

Add application dependencies to `package.json`. The following command installs the [Node modules](../libraries/modules.md), the globals package, and the [JSON library](../libraries/json.md).

```sh
npm install @tsonic/node-js @tsonic/globals-js @tsonic/json
```

The names starting with `js:` belong to `@tsonic/globals-js`. Install this package even for an application that only imports `js:console`. Choose an explicit import or configure [ambient names](../modules/packages.md#make-names-available-in-every-file).

## Show source lines in stack traces

A compiled library leaves source maps to its caller, so run [`order.mjs`](first-library.md#run-the-caller) with Node's source maps enabled to see the original `.ts` lines in stack traces.

```sh
node --enable-source-maps order.mjs
```

To enable maps in JavaScript instead, import `setSourceMapsSupport` from `node:module` and call `setSourceMapsSupport(true, { nodeModules: true })` before loading the library with `await import(...)`.

## Read a JavaScript package

For a name outside the installed Tsonic libraries, the JavaScript target reads the package's TypeScript declarations. For example, a package describing a function from `number` to `number` gives Tsonic a function from `float64` to `float64`. Here a small installed package contains an implementation and its declaration.

```json {file="package.json" project="measure" target="js"}
{
    "private": true,
    "type": "module",
    "dependencies": {
        "measures": "1.0.0"
    }
}
```

```json {file="node_modules/measures/package.json" project="measure" target="js"}
{
    "name": "measures",
    "version": "1.0.0",
    "type": "module",
    "types": "index.d.ts"
}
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
    if (distance !== 1500.0) {
        throw new Error("Unexpected length");
    }
}
```

```sh {project="measure" target="js"}
npx tsonic build
node out/js/start.mjs
```

In a real installation the package manager supplies the files under `node_modules`. A type the target cannot express gives `LINK10` when you use that declaration. Other declarations remain available. Use a [native file](../modules/native-files.md) for the operation you need.

On JavaScript a bare import of `fs` uses Node's own module and needs its type declarations. `node:fs` uses the installed Tsonic library on every target.

## Implement a native operation

Export the implementation from an ES module with the extension `.js`. Import it in the declaration module and name the import in `binds` of the [native attribute](../modules/external.md). For a function with a callback, check whether the callback can throw and whether the operation keeps it beyond the call. Use the [native value representations](limits.md#use-the-javascript-representation) when passing arguments. A mismatch in what the file exports can give `JS_PROVIDER`.

A file with TypeScript declarations beside it, such as `label.d.ts` for `label.js`, can also be imported directly. The compiler then reads the types from the declarations.

## Native values and owners

For a value with public fields, a copy needs only the fields. The native implementation cannot assume that the copy kept a JavaScript prototype. JavaScript calls a static function on the native class with the value as the first input. See the [point example](../modules/external-classes.md#copy-a-value-independently).

An owner needs a `release` rule. On JavaScript, `"platform"` leaves reclamation to the garbage collector. `"finish"` requires explicit completion. JavaScript cannot use this storage to hold a Tsonic value that needs automatic cleanup. It also cannot supply an implicit implementation of `Clone` for a native owner. Give the class an explicit operation if its implementation can make an independent copy.

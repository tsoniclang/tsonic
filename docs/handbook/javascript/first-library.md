---
title: "Export a function"
description: "Choose which Tsonic functions JavaScript can call. Build the library, look up a function in the generated manifest and call it from a Node script."
spec: ["../../cli/command/design/21-command.md", "LANGUAGE.md", "BOUNDARIES.md"]
---

## Write an exported function

| 1. Platform | 2. Tsonic |
| --- | --- |
| Prepare the [platform project](../start/install.md) and install its native dependencies with its own tools. | Install the backend and Tsonic libraries through npm. Use `npx tsonic new` only for the starter files. |

| 1. Tsonic writes the files | 2. The platform builds them |
| --- | --- |
| `npx tsonic build` writes the selected output and stops. | Run the emitted modules with Node. |

If you have a JavaScript program and want to write part of it in Tsonic, start with one function. Use a fresh folder with [Node and the compiler installed](../start/install.md). A library provides functions to another program. There is no starting function called `main`.

Save this file as `src/postage.ts`. It charges 75 cents per box and a single handling fee of 25 cents. The result is a [whole number](../basics/numbers.md).

```ts {file="postage.ts" project="postage" target="js"}
import { add, multiply } from "common:checked";

export function charge(boxes: uint32): uint32 {
    return add(multiply(boxes, 75), 25);
}
```

## Select the function for JavaScript

Create `tsonic.json` in the project folder. The `exports` table lists source files and the names each file makes available to JavaScript. An `export` declaration in the source lets other Tsonic files import the function, while this table also selects it for the host program.

```json {file="tsonic.json" project="postage" target="js"}
{
    "targets": {
        "js": {
            "exports": { "src/postage.ts": ["charge"] }
        }
    }
}
```

Build from the folder containing `tsonic.json`.

```sh {project="postage" target="js"}
npx tsonic check
npx tsonic build
```

## Find the generated module

The build writes `out/js/manifest.json`. A manifest is a list describing the output. Each exported function has an entry with its name and the path of its generated module. Read the path from that entry so the caller does not depend on the compiler's file names.

For this project, look for `project/postage.mjs` in the output. The compiler keeps names and folders relative to the source root. A JavaScript keyword can still appear in a file name or an exported property. If a local binding needs a different spelling, the compiler prefixes it with `_` and adds a number only if that name is taken.

Save this JavaScript module beside `tsonic.json` as `order.mjs`. The `.mjs` ending tells Node that the file is an ES module.

```js {file="order.mjs" project="postage" target="js"}
import { readFileSync } from "node:fs";

const file = new URL("./out/js/manifest.json", import.meta.url);
const manifest = JSON.parse(readFileSync(file, "utf8"));
const entry = manifest.exports.find(item => item.name === "charge");
if (!entry) { throw new Error("Missing charge"); }

const library = await import(new URL(entry.module, file));
const total = library[entry.name](4);
if (total !== 325) {
    throw new Error("Wrong charge");
}
console.log(total);
```

## Use the library from TypeScript

Each selected function has a `types` path beside its `module` path in the manifest.
Both paths are relative to the output folder. A direct import of the `.mjs` module
uses the adjacent `.d.mts` file, which forwards to the `.d.ts` declarations.

For an npm package, set the `types` condition before `import` in your own `package.json`.
The output keeps the package and source path. If the manifest lists `project/postage.mjs` and `project/postage.d.ts`, use
`"exports": { ".": { "types": "./out/js/project/postage.d.ts", "import": "./out/js/project/postage.mjs" } }`.
For tools that read the top-level `types` field, add `"types": "./out/js/project/postage.d.ts"`.
Use `"type": "module"` and include the whole output folder when packing the library.
For several public modules, give each its own export path and pair of conditions.
The build leaves your package file unchanged.

The declarations describe the JavaScript calls. A writable location takes a storage
object and a key. A map holds entries with `key` and `value`. Get handles and
interface values from library functions. A class method compiled as a separate
function cannot be called on the returned object. Select an exported function
that calls the method. For a type that cannot be expressed, a comment explains
the use of `unknown`. Failures throw or reject a promise.

## Run the caller

The script prints 325. Its check also stops the program if the result changes.

```sh {project="postage" target="js"}
node order.mjs
```

The caller is responsible for giving the function values of the declared types. A `uint32` is a JavaScript number in the range 0 through 4,294,967,295 with no fractional part. The [JavaScript calling rules](embedding.md) cover larger integers, changing inputs and tasks.

## Check what happens on overflow

A large order can exceed the range of a `uint32`. Using `multiply` and `add` from `common:checked` makes that a [failure](../errors/throwing.md) that a JavaScript caller can catch.

```ts {file="postage.ts" call="charge(100000000)" throws="The result does not fit the type"}
import { add, multiply } from "common:checked";

export function charge(boxes: uint32): uint32 {
    return add(multiply(boxes, 75), 25);
}
```

## Separate several calculations

A source file can export several functions. Put each selected name in the list for that source file in the `exports` table. Here the shipping cost and the full amount are separate operations. The call at the bottom of the example checks both.

```ts {file="delivery.ts" call="[shipping(4), total(4, 1200)]" gives="[325, 1525]"}
import { add, multiply } from "common:checked";

export function shipping(boxes: uint32): uint32 {
    return add(multiply(boxes, 75), 25);
}

export function total(boxes: uint32, goods: uint32): uint32 {
    return add(goods, shipping(boxes));
}
```

A [library for other Tsonic programs](../modules/writing-libraries.md) takes a different route. It ships the source so the compiler can check the library and its clients together.

## Select a different entry

The JavaScript settings can name the functions a JavaScript caller will use. The compiler starts with those modules. It writes a manifest that maps the names to generated files.

```json {file="tsonic.json" project="host" target="js"}
{
    "targets": {
        "js": { "exports": { "src/amounts.ts": ["total"] } }
    }
}
```

```ts {file="amounts.ts" project="host" target="js"}
export function total(price: int32, count: int32): int32 {
    return price * count;
}
```

```sh {project="host" target="js"}
npx tsonic build
```

See [calling Tsonic from JavaScript](embedding.md) to load this output. The [settings page](../modules/settings.md) explains the other fields in `tsonic.json`.

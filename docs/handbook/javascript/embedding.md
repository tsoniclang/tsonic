---
title: "Call from the host"
description: "Select functions for a JavaScript application, load their modules through the manifest and pass arguments with the expected types."
spec: ["LANGUAGE.md", "../../cli/command/design/21-command.md", "RESOURCES.md", "BOUNDARIES.md"]
---

## Choose the functions JavaScript will call

| 1. Tsonic writes the files | 2. The platform builds them |
| --- | --- |
| `npx tsonic build` writes the selected output and stops. | Run the emitted modules with Node. |

This page builds one library from three source files. Save the Tsonic files under `src` and the JavaScript files beside `tsonic.json`. Build the project after adding the last file.

A library for JavaScript has no `main`. List the functions to expose by source file in `targets.js.exports`. Each name must select a single function with all its types known. Use a separate function name for the version of an overload or a generic that JavaScript needs.

```ts {file="bill.ts" project="host" target="js"}
export function gross(cents: int32): int32 { return cents + 20; }
export function twice(n: int64): int64 { return n * 2; }
export function charge(cents: mut<int32>): void { cents += 20; }
export function share(cents: int32, people: int32): int32 {
    return cents / people;
}
```

```json {file="tsonic.json" project="host" target="js"}
{
    "targets": {
        "js": {
            "worker": true,
            "exports": {
                "src/bill.ts": ["gross", "twice", "charge", "share"],
                "src/items.ts": ["price", "ids", "names"],
                "src/counter.ts": ["create", "record", "read"]
            }
        }
    }
}
```

## Load the modules by name

The build writes `out/js/manifest.json`. Its `exports` give the module and name of each exported function and how to pass the inputs and result. The names of generated files can change. Make the caller read them from this manifest.

Put the loader the callers need in one file, `load.mjs`. This library uses distinct function names, so each name identifies one export. An async function returns a native promise.

```js {file="load.mjs" project="host" target="js"}
import { readFileSync } from "node:fs";

const output = new URL("./out/js/", import.meta.url);
const manifest = new URL("manifest.json", output);
const { exports } = JSON.parse(readFileSync(manifest, "utf8"));
export const library = {};

for (const { name, module } of exports) {
    const code = await import(new URL(module, output));
    library[name] = code[name];
}
```

## Call ordinary functions

```js {file="receipt.mjs" project="host" target="js"}
import assert from "node:assert/strict";
import { library as bill } from "./load.mjs";

assert.equal(bill.gross(100), 120);
assert.equal(bill.twice(21n), 42n);

const price = [100];
bill.charge(price, 0);
assert.equal(price[0], 120);

try {
    bill.share(120, 0);
    assert.fail("Expected a division error");
} catch (error) {
    assert.equal(error.category, "ZeroDivisor");
    assert.equal(error.source, "src/bill.ts");
}
```

The script checks the values and terminates without output. A failure reaches JavaScript as an exception. A language fault also gives `operation`, `source` and the offsets `start` and `end` of the expression in that source. The offsets count UTF-16 units, like a JavaScript string.

## Match the arguments

| Tsonic | JavaScript |
| --- | --- |
| Integers through 32 bits and floats | `number` in the range and precision of the type |
| 64-bit integers | `bigint` |
| A string, boolean or `null` | The same value |
| A function | A callable function |
| A class | An object. Export operations on it rather than relying on its representation. |
| A union | The value of its member, if JavaScript can distinguish the members |

For example, both `int32` and `float64` look like `number`. The target refuses a boundary that would make JavaScript distinguish them in one union. The output trusts the caller to supply valid arguments.

The manifest marks each argument as `Direct` or `Location`. For `Direct` pass the value itself. For `Location` pass its object and the property name or index. That is why `charge` receives `price` and `0`. A result marked `Location` needs an extra empty array. The call returns the storage object and writes the key into the array.

Keep the same [ownership rules](../ownership/ownership.md) in the caller. After giving away an owned value, stop using it. Respect read-only fields even when JavaScript allows a write.

## Wait for tasks and read sequences

Await the promise once to receive the result of a task or throw its error. An ordinary sequence already works with `for…of`. An async sequence works with `for await`.

```ts {file="items.ts" project="host" target="js"}
import { Sequence, AsyncSequence } from "lang:sequences";

export async function price(): Task<int32> { return 12; }

export function* ids(): Sequence<int32> {
    yield 1;
    yield 2;
}

export async function* names(): AsyncSequence<string> {
    yield "Tea";
    yield "Rice";
}
```

```js {file="shop.mjs" project="host" target="js"}
import assert from "node:assert/strict";
import { library as shop } from "./load.mjs";

const price = await shop.price();
assert.equal(price, 12);
assert.deepEqual([...shop.ids()], [1, 2]);

const names = [];
for await (const name of shop.names()) {
    names.push(name);
}
assert.deepEqual(names, ["Tea", "Rice"]);
```

JavaScript queues additional async requests. An early loop exit waits for the iterator's `return()`. A returned function that owns values needing cleanup has a `release` method. Call that method once after the last use.

## Use the same output in workers

For a Node worker, enable `"worker": true` under `targets.js`. Load the same output in every worker. This gives an [atomic cell](../concurrency/atomic.md) and a [mutex](../concurrency/locks.md) with fixed-size contents the shared storage needed for posting to a worker.

A fixed-size value can contain numbers, booleans and null, including combinations in classes, unions and fixed arrays. A mutex holding text or a list stays local. Posting that mutex raises `DataCloneError`. Keep the handle to a posted mutex or atomic cell until every worker has ended.

Keep `Rc` handles on their own thread. An `Arc` count alone cannot make a value portable through Node’s structured clone. Only post values supported by the worker binding. Objects with identity, views, functions, interface values, tasks and sequences must remain local even when JavaScript appears to copy them.

## Run one worker

This program loads one module in the main thread and in a worker. The worker records a sale. After it exits, the main thread checks the same counter without relying on its JavaScript layout.

```ts {file="counter.ts" project="host" target="js"}
import { Mutex } from "common:mutex";

export function create(): Mutex<int32> { return new Mutex<int32>(0); }

export function record(counter: Mutex<int32>): void {
    let guard = counter.lock();
    guard.value += 1;
}

export function read(counter: Mutex<int32>): int32 {
    let guard = counter.lock();
    return guard.value;
}
```

```js {file="sale.mjs" project="host" target="js"}
import { Worker, isMainThread, workerData } from "node:worker_threads";
import { once } from "node:events";
import assert from "node:assert/strict";
import { library as api } from "./load.mjs";

if (isMainThread) {
    const counter = api.create();
    const worker = new Worker(
        new URL(import.meta.url), { workerData: counter }
    );
    const [status] = await once(worker, "exit");
    assert.equal(status, 0);
    assert.equal(api.read(counter), 1);
} else {
    api.record(workerData);
}
```

```sh {project="host" target="js"}
npx tsonic build
node receipt.mjs
node shop.mjs
node sale.mjs
```

## Test a separate application

In a separate project, if the package is a source library, `build` returns status 2 and prints this message.

```text
This package is a library. It is installed with its sources, so there is
nothing to build. Use check.
```

To produce JavaScript for a host, name the functions the host needs. This example tests a price calculation from an ES module.

```json {file="tsonic.json" project="price" target="js"}
{ "targets": { "js": { "exports": { "src/price.ts": ["net"] } } } }
```

```ts {file="price.ts" project="price" target="js"}
export function net(price: int32, discount: int32): int32 {
    return price - discount;
}
```

```js {file="check.mjs" project="price" target="js"}
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const { exports } = JSON.parse(
    readFileSync("out/js/manifest.json", "utf8")
);
const { module, name } = exports[0];
const price = await import("./out/js/" + module);
assert.equal(price[name](300, 25), 275);
```

```sh {project="price" target="js"}
npx tsonic build
node check.mjs
```

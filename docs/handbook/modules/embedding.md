---
title: "Calling Tsonic from JavaScript"
description: "Select functions for a JavaScript application, load their modules through the manifest and pass arguments with the expected types."
spec: ["lld/13-modules.md", "lld/21-command.md", "lld/09-concurrency.md", "BOUNDARIES.md"]
---

## Choose the functions JavaScript will call

A library for JavaScript has no `main`. List the functions to expose by source file in `targets.js.exports`. Each name must select a single function with all its types known. Use a separate function name for the version of an overload or a generic that JavaScript needs.

```ts {file="bill.ts" project="bill"}
export function gross(cents: int32): int32 { return cents + 20; }
export function twice(n: int64): int64 { return n * 2; }
export function charge(cents: mut<int32>): void { cents += 20; }
export function share(cents: int32, people: int32): int32 {
    return cents / people;
}
```

```json {file="tsonic.json" project="bill"}
{
    "targets": {
        "js": {
            "exports": { "src/bill.ts": ["gross", "twice", "charge", "share"] }
        }
    }
}
```

## Load the modules by name

The build writes `out/js/manifest.json`. Its `entries` give the module and name of each exported function and how to pass the inputs and result. The names of generated files can change. Make the caller read them from this manifest.

```js {file="receipt.mjs" project="bill"}
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const output = new URL("./out/js/", import.meta.url);
const manifest = new URL("manifest.json", output);
const { entries } = JSON.parse(readFileSync(manifest, "utf8"));
const bill = {};

for (const { name, module } of entries) {
    const code = await import(new URL(module, output));
    bill[name] = code[name];
}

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

```sh {project="bill"}
npx tsonic-js build
node receipt.mjs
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

A Tsonic task at this boundary has a `take` method. Call it once. It passes the result or the error to the supplied callback. The JavaScript below turns the result into a promise. An ordinary sequence already works with `for…of`. An async sequence works with `for await`.

```ts {file="items.ts" project="items"}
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

```json {file="tsonic.json" project="items"}
{ "targets": { "js": { "exports": { "src/items.ts": ["price", "ids", "names"] } } } }
```

```js {file="shop.mjs" project="items"}
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const { entries } = JSON.parse(readFileSync("out/js/manifest.json", "utf8"));
const shop = {};
for (const { module, name } of entries) {
    shop[name] = (await import("./out/js/" + module))[name];
}

const task = shop.price();
const price = await new Promise((resolve, reject) => {
    task.take(({ ok, value }) => ok ? resolve(value) : reject(value));
});
assert.equal(price, 12);
assert.deepEqual([...shop.ids()], [1, 2]);

const names = [];
for await (const name of shop.names()) names.push(name);
assert.deepEqual(names, ["Tea", "Rice"]);
```

```sh {project="items"}
npx tsonic-js build
node shop.mjs
```

If a JavaScript consumer requests another async item before the previous request ends, it gets `SequenceBusy`. Closing the iterator releases the generator's work. A returned function that owns values needing cleanup has a `release` method. Call that method once after the last use.

## Use the same output in workers

For a Node worker, enable `"worker": true` under `targets.js`. Load the same output in every worker. This gives an [atomic cell](../concurrency/atomic.md) and a [mutex](../concurrency/locks.md) with fixed-size contents the shared storage needed for posting to a worker.

A fixed-size value can contain numbers, booleans and null, including combinations in classes, unions and fixed arrays. A mutex holding text or a list stays local. Posting that mutex raises `DataCloneError`. Keep the handle to a posted mutex or atomic cell until every worker has ended.

Posting a `Shared` handle transfers that owner if the post succeeds. Copy it first if the sender needs another owner. Each receiving worker must release its owner. Objects with identity, views, functions, interface values, tasks and sequences must remain local even when JavaScript appears to copy them.

## Run one worker

This program loads one module in the main thread and in a worker. The worker records a sale. After it exits, the main thread checks the same counter without relying on its JavaScript layout.

```ts {file="counter.ts" project="worker"}
export function create(): Mutex<int32> { return new Mutex<int32>(0); }

export function record(counter: Mutex<int32>): void {
    using guard = counter.lock();
    guard.value += 1;
}

export function read(counter: Mutex<int32>): int32 {
    using guard = counter.lock();
    return guard.value;
}
```

```json {file="tsonic.json" project="worker"}
{
    "targets": {
        "js": {
            "worker": true,
            "exports": { "src/counter.ts": ["create", "record", "read"] }
        }
    }
}
```

```js {file="sale.mjs" project="worker"}
import { Worker, isMainThread, workerData } from "node:worker_threads";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const { entries } = JSON.parse(readFileSync("out/js/manifest.json", "utf8"));
const api = await import("./out/js/" + entries[0].module);

if (isMainThread) {
    const counter = api.create();
    const worker = new Worker(new URL(import.meta.url), { workerData: counter });
    const [status] = await once(worker, "exit");
    assert.equal(status, 0);
    assert.equal(api.read(counter), 1);
} else {
    api.record(workerData);
}
```

```sh {project="worker"}
npx tsonic-js build
node sale.mjs
```

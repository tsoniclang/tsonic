---
title: "Platform behaviour and refusals"
description: "Pass values across a JavaScript call, account for promise and iterator behaviour and read a target diagnostic."
spec: ["BOUNDARIES.md", "RESOURCES.md"]
---

## Pass numbers to JavaScript

Integer types through 32 bits and floating-point types use a JavaScript `number`. The generated code keeps operations at the requested width. A `float32` rounds at each operation.

```ts {file="reading.ts" call="steps(16777216)" gives="16777216"}
export function steps(reading: float32): float32 {
    return reading + 1;
}
```

Both 64-bit integer types use a JavaScript `bigint`. In the call and result below, `n` belongs to the JavaScript literal. The Tsonic source has no such suffix.

```ts {file="serial.ts" call="next(9007199254740992n)" gives="9007199254740993n"}
export function next(number: uint64): uint64 {
    return number + 1;
}
```

For `81.0 ** 0.5`, JavaScript gives `9` and Mojo gives `9.000000000000002`. Use `Math.sqrt` for a square root.

A declaration using `unknown` or `any` gives a Tsonic [`Unknown`](../modules/unknown.md). Numeric tests handle both `number` and `bigint`.

## Reserve storage

JavaScript manages the storage for ordinary lists, maps and sets. Calling `reserve` evaluates the inputs but does not set the capacity of these collections. A byte list can reserve storage.

## Pass bytes and writable inputs

JavaScript supplies a `Uint8Array` for a byte array. For a writable number, pass the object and the key of the place to change. The [library manifest](embedding.md) lists the inputs and results for each selected function.

```json {file="tsonic.json" project="packet" target="js"}
{
    "targets": {
        "js": { "exports": { "src/packet.ts": ["first", "count"] } }
    }
}
```

```ts {file="packet.ts" project="packet" target="js"}
export function first(bytes: uint8[2]): uint8 {
    return bytes[0];
}

export function count(value: mut<int32>): void {
    value += 1;
}
```

```js {file="use.mjs" project="packet" target="js"}
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const { exports } = JSON.parse(
    readFileSync("out/js/manifest.json", "utf8")
);
const packet = await import("./out/js/" + exports[0].module);
assert.equal(packet.first(new Uint8Array([42, 17])), 42);

const cell = [10];
packet.count(cell, 0);
assert.equal(cell[0], 11);
```

```sh {project="packet" target="js"}
npx tsonic build
node use.mjs
```

A library build includes [TypeScript declarations](first-library.md#use-the-library-from-typescript) for selected exports.
TypeScript checks the shape of the arguments. The caller still has to respect numeric ranges and the lifetime of borrowed values.

## Use the JavaScript representation

This table describes calls into a native file. For a call in the other direction,
use the declarations of the exported module. For example, an exported function
that accepts a byte list takes an object with `data` and `count`. For a writable byte list, supply a `Uint8Array` of at most 4,294,967,295 bytes as `data` and an integer `count` from zero through `data.length`. The same capacity limit applies to a `Uint8Array` returned by a native provider.

| At the declaration | In the JavaScript implementation |
| --- | --- |
| Integers through 32 bits and floats | `number` |
| 64-bit integers | `bigint` |
| `string`, `boolean` and `null` | The same values |
| Byte array or list | `Uint8Array` |
| Byte slice | A `Uint8Array` view of those bytes |
| Other arrays and lists | Array |
| Other slices | An object with `data`, `start` and `count` |
| Record | An object with the named fields |
| Function | A callable function |
| Task | Promise |
| Sequence | Iterator |
| Async sequence | Async iterable |
| `Error` | JavaScript `Error` |

The file may use a borrowed slice only during the call. On JavaScript, an ordinary `mut` input other than a slice arrives as two arguments, the storage object and a key. See [calling from JavaScript](embedding.md) for this convention. Treat internal objects such as maps as opaque and only pass them on.

## Work with promises and async generators

An await of a settled promise continues in a later microtask. The target rejects ordinary paths that lose an owned task before a wait. On an error path the work can continue. The eventual value is released and a late failure is ignored. An explicit background call instead uses Node's unhandled rejection behaviour on failure.

Breaking out of an async loop waits for the iterator's return. If both the loop body and the return fail, the loop fails with the error of the return, as on every target. The native `for await` of JavaScript keeps the error of the body. Returning an async generator before it starts runs no cleanup in the body.

A promise adopts the outcome of another promise or a value with a callable `then`. This also happens when a foreign declaration hides that property. Check the actual values returned from a library.

A function field or interface entry called `then` becomes a property. The check also applies after generic substitution. A class method becomes a separate function.

A pending request can delay the return of an async iterator indefinitely. If an error prevents the first request, cleanup in the generator body can be lost. Consume sequences whose inputs need cleanup. Avoid yielding a task or an object with a callable `then`.

At the closing brace of `main`, the program still owns `pending`. The compiler refuses this exit.

```ts {file="backup.ts" target="js" entry="main" refused="JS_ASYNC01"}
import { setTimeout as wait } from "node:timers/promises";

export function main(): void {
    const pending = wait(100);
}
```

```errors
}
^ JS_ASYNC01 Await this task, hand it on, or call it as a statement to run it in the background.
```

A timer or open socket can keep Node running after `main` returns. A pending promise alone cannot. Node reports an uncaught error and a stack trace on standard error and exits with status 1.

The compiler checks [GPU kernels](../gpu/first.md). On JavaScript, `await Gpu.first()` returns `null` and `await Gpu.all()` returns an empty list. Choose a host calculation explicitly when no device is present.

## Read an error from the JavaScript target

A program can pass the language checks and still have an interface that JavaScript cannot use. For example, JavaScript receives both `int32` and `float64` as numbers. A union of the two gives a caller no way to say which variant it supplies.

| Code | What to check |
| --- | --- |
| `JS_ASYNC01` | Await the task, pass it on or start [background work](../concurrency/tasks.md#run-work-in-the-background). |
| `JS_ASYNC02` | Promise resolution would unwrap this value. Put it in a record before returning or yielding it. A separate class method called `then` is safe. |
| `JS_ATTR` | Keep `cname` and imported native attributes in a file for a target that supports them. |
| `JS_EXPORT` | Select an application entry or concrete library functions. Give each export a distinct name. Avoid `then` because a dynamic import uses promises. JavaScript must be able to distinguish the members of each union in the signature. |
| `JS_PROVIDER` | Check the [native file](../modules/native-files.md) and the operations it exports. |
| `JS_LIMIT` | Check the target's reported limit and the nesting of the selected types. |
| `JS_INTERNAL` | Report the compiler failure with the input and the command. |

For errors in the program itself, see [compiler errors](../reference/errors.md). For the settings file or the output folder, see [command errors](../reference/limits.md#check-the-project-settings).

`JS_EXPORT` can say "No selected export takes back an owned FileHandle". A package that offers JavaScript callers a function with an owned `FileHandle` as its result, such as `openSync`, must also offer a function that takes ownership. This excerpt assumes the package has already declared or imported `FileHandle`.

```ts sketch
export function close(file: owned<FileHandle>): void {}
```

Select both functions for the package. Passing the file to `close` runs its `@drop` method. A function that only borrows the file does not take ownership. A Tsonic program that calls `openSync` needs no extra export.

# Importing JavaScript

Import a name from a package, from a Node built-in such as `fs`, or
from a relative path ending in `.js`. Put a matching declaration beside
your own file. For a built-in such as `fs`, put the declarations in
`node-types/fs.d.ts` under the importing package. The name `node:fs`
selects Tsonic’s Node library.

For example, `measure.js` can contain

```js
export function length(text) { return text.length; }
```

In `measure.d.ts` write

```ts
export function length(text: string): number;
```

In Tsonic use

```ts
import { length } from "./measure.js";
export function size(text: string): float64 { return length(text); }
```

Use a single signature for each name. You can use strings, numbers,
booleans, typed arrays, lists written as `T[]`, classes, declared fields,
functions, callbacks and `Promise<T>`. A value can also allow null or
undefined. Both read back as null. A JavaScript number is a float64.
A Uint8Array crosses as bytes. Array inputs are copied.

If a package uses overloads, generic declarations, computed types or a
choice of value types, write a small JavaScript file that calls the
operation you need. Give each distinct operation its own exported name
and describe the actual inputs and result in a simple declaration.

## Threads and callback ownership

The language checks transfer and sharing for functions and interfaces.
These guarantees add no JavaScript properties. Calling an owned
`once` callback consumes it, including when an argument fails.
The JavaScript target reports `JS_PROVIDER` at a reached call to
`spawn`, `Thread.join` or `pooled`. Importing an unused declaration
does not request an operation.

A `scope` body runs once on the calling thread. You can create a
condition and signal it under the lock. A reached `group.spawn` or
`condition.wait` reports `JS_PROVIDER` on JavaScript.

```ts
import { condition, scope } from "common:threads";
import { Mutex } from "lang:threads";

export function notify(): void {
    const mutex = new Mutex<int32>(0);
    const changed = condition(mutex);
    scope(group => {
        using guard = mutex.lock();
        guard.value = 1;
        changed.signalAll();
    });
}
```

## Incremental hashes

For a complete message, `hash` from `node:crypto` uses Node directly.
Use `createHash` for split updates and independent copies. Its state
contains the chaining words and a partial block. A worker can continue
from that state. A live Node Hash loses its methods when posted to a
worker, and keeping the whole input to replay it would use memory
proportional to the message length.

For 64 updates of 1,000,000 bytes and one digest of a copy, the common
incremental engine on JavaScript took the times below. These are single
measurements in milliseconds on a Ryzen 9 5900X, Linux x64, Node 26.13.1,
V8 14.6.202.34-node.40 and OpenSSL 3.5.9. The Node column uses a local
Hash on one thread. Both measurements include conversion to hexadecimal.

| Algorithm | Tsonic | Node |
| --- | ---: | ---: |
| MD5 | 559.325 | 65.261 |
| SHA-1 | 717.496 | 27.665 |
| SHA-256 | 2107.391 | 28.859 |
| SHA-384 | 4042.171 | 59.721 |
| SHA-512 | 4106.533 | 61.007 |

## Declaring a native operation in Tsonic

A Tsonic declaration can state what its implementation promises.
For example, a native operation that reads a string without keeping it
can declare the input by name.

```ts
import { attr, native } from "lang:attributes";

attr(native({ fails: false, reenters: false, thread: "any", requires: "nothing" }),
    { text: native({ escapes: "no" }) });
export declare function length(text: string): uint32;
```

Only make these promises if the provider meets them. The declaration
still needs a provider when called. For an ordinary JavaScript import,
use the JavaScript file and its TypeScript declaration as shown above.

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

## Declaring a native operation in Tsonic

When the Tsonic declaration supplies the signature and effects, import
the JavaScript export under a local name and use it in `binds`. The
following declaration uses the same `measure.js`. An import used only
for this binding needs no `.d.ts`.

```ts
import { length as measureLength } from "./measure.js";
import { attr, native } from "lang:attributes";

attr(native({ binds: measureLength, fails: false, reenters: false, thread: "any", requires: "nothing" }),
    { text: native({ escapes: "no" }) });
export declare function length(text: string): uint32;
```

The declaration promises that the provider can run on any thread, needs
no executor, cannot fail or reenter Tsonic, and does not retain the text.
Use these facts only when the implementation meets them. The reader checks
the named export without executing the module. A second direct use of the
JavaScript function still needs its TypeScript declaration.

## Threads and callback ownership

A JavaScript provider that takes ownership of a callback must call
`callback.release?.()` once on the owning thread after the last use.
This includes detachment and cancellation. A borrowed callback stays
with its owner. See the [native interface](../../design/hld/06-libraries.md).
The shared compiler checks transfer and sharing.
A worker crossing requires a provider that preserves the representation
and ownership of every transferred value. See the [thread contract](../../design/hld/05-tasks-and-threads.md#10-threads).

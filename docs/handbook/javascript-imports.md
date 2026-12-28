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

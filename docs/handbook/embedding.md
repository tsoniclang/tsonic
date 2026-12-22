# Calling Tsonic from JavaScript

Compiled Tsonic is a set of ES modules. `manifest.json` names the functions that can be called, and how each parameter is passed.

```ts file lib.ts
export function add(a: int32, b: int32): int32 { return a + b; }

export function twice(n: int64): int64 { return n * 2; }

export function raise(n: mut<int32>): void { n += 1; }
```

```sh run
npx tsonic-js --out out/lib --library lib.ts --export add --export twice --export raise
```

```js file call.mjs
import { readFileSync } from "node:fs";

const folder = new URL("./out/lib/", import.meta.url);
const { entries } = JSON.parse(readFileSync(new URL("manifest.json", folder), "utf8"));
const library = {};
for (const { module, name } of entries) library[name] = (await import(new URL(module, folder)))[name];

console.log(library.add(40, 2));
console.log(library.twice(21n));
```

```sh run
node call.mjs
```

```text
42
42n
```

## Values

| Tsonic | JavaScript |
| --- | --- |
| `int8` to `int32`, `uint8` to `uint32`, floats | `number` |
| `int64`, `uint64` | `bigint` |
| `string`, `boolean` | the same |
| `null` | `null` |
| A function | A function |
| A class, a union | An object. Its form can change with any version of the compiler. |

The generated code trusts its caller. It does not check that an `int32` is a whole number in range. Check values from outside before you pass them.

To give JavaScript access to an object, export functions that read it instead of relying on its form.

## Changing arguments

A `mut` parameter needs a place. The manifest says how it is passed.

| `parameters` | The caller passes |
| --- | --- |
| `Direct` | The value. For a `mut` parameter this is an object that is changed. |
| `Cell` | An array with one element. The function changes the element. |
| `Location` | Two arguments: an object or array, and the name or index of the place in it |

A result with the convention `Location` works the same way. The function takes one more argument, an empty array. It returns the object and puts the name into the array.

## Ownership

JavaScript cannot see who owns a value, so the caller has to keep to the types.

- After passing a value for an `owned` parameter, do not use it again.
- A function that owns values with cleanup has a method `release`. Call it once, after the last call of the function.

## Tasks

A `Task` starts when the function is called. `take` registers one function for the result, and `close` stops the task.

```js
const task = library.load(3);
task.take(({ ok, value }) => {
    if (ok) console.log(value);
    else console.error(value);
});
```

A promise is easy to make from it:

```js
const promise = new Promise((done, fail) => task.take(({ ok, value }) => ok ? done(value) : fail(value)));
```

## Sequences

A `Sequence` is an iterator. `for...of` works, and closes it at the end or after a `break`.

## Workers

Output made with `--worker` runs in a Node worker. There a [`Mutex`](locks.md) can be locked. Post the `Mutex` to several workers, and they use the same value. Keep the handle that you posted until all workers have ended. Both sides need the same output of the compiler.

## Restrictions

- Only functions without open type parameters can be exported to JavaScript.
- Names inside the generated modules are not stable. Use the manifest.
- The generated code has no type declarations for TypeScript yet.

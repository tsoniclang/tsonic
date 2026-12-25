# Calling Tsonic from JavaScript

Compiled Tsonic is a set of ES modules. `manifest.json` names the functions that can be called, and how each parameter is passed.

```ts file src/lib.ts
export function add(a: int32, b: int32): int32 { return a + b; }

export function twice(n: int64): int64 { return n * 2; }

export function raise(n: mut<int32>): void { n += 1; }
```

The settings in `tsonic.json` name the functions.

```json file tsonic.json
{
    "targets": {
        "js": { "exports": { "src/lib.ts": ["add", "twice", "raise"] } }
    }
}
```

```sh run
npx tsonic-js build
```

```js file call.mjs
import { readFileSync } from "node:fs";

const folder = new URL("./out/js/", import.meta.url);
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
| A class | An object. Its form can change with any version of the compiler. |
| A union | The value of its member. The members have to be different in JavaScript: `int32 \| string` can be passed, and `int32 \| float64` is `JS_ENTRY`. |

The generated code trusts its caller. It does not check that an `int32` is a whole number in range, or that a `float32` has a value of that type, as `Math.fround(x)` gives it. Check values from outside before you pass them.

To give JavaScript access to an object, export functions that read it instead of relying on its form.

## Changing arguments

A `mut` parameter needs a place. The manifest says how it is passed.

| `parameters` | The caller passes |
| --- | --- |
| `Direct` | The value. For a `mut` parameter this is an object that is changed. |
| `Location` | Two arguments: an object or array, and the name or index of the place in it |

For a `mut` number of your own, pass an array with one element and the index `0`. The function changes the element.

A result with the convention `Location` works the same way. The function takes one more argument, an empty array. It returns the object and puts the name into the array.

## Ownership

JavaScript cannot see who owns a value, so the caller has to keep to the types.

- After passing a value for an `owned` parameter, do not use it again.
- Do not change an object after you passed it where the declared fields are `readonly`, also if your own type for it allows that. The program can keep the object itself instead of a copy. The same holds for an object that a function returned: change only fields that are not `readonly`.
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

## Errors

An error leaves the function as a JavaScript exception. `throw new Error("no such page")` gives an `Error` with this message. An operation of the language that fails, such as a division by zero, gives a `RangeError` with more information:

| Property | Example |
| --- | --- |
| `category` | `ZeroDivisor` |
| `operation` | `Divide` |
| `source` | `src/lib.ts`, seen from the package |
| `start`, `end` | The position of the expression in the source, counted as JavaScript counts in a text: `text.slice(start, end)` gives the expression |

## Workers

Output made with the setting [`"worker": true`](../start/install.md#settings) runs in a Node worker and can share values with other workers. An application starts its own worker. For a library, start the worker yourself and load the same output in every worker.

Handles are posted with `postMessage`.

- A posted `Atomic` is the same one in every worker, and so is a posted `Mutex` whose value has a fixed size: numbers, booleans, `null`, and classes, unions and fixed arrays made of these. Keep the handle that you posted until all workers have ended.
- A [`Mutex`](../concurrency/locks.md) with another value, such as a list or a text, stays in its worker. Posting it throws a `DataCloneError`.
- Posting a `Shared` gives this owner away. To keep one, make a copy first. If posting throws, the sender still owns it.
- A worker that ends without releasing its owner leaves the object alive forever.
- An object with an identity, a view, a function, an interface value, a task and a sequence cannot be posted. Node does not always refuse them: it may copy the fields and lose the methods.

## Restrictions

- Only functions without open type parameters can be exported to JavaScript.
- Names inside the generated modules are not stable. Use the manifest.
- The generated code has no type declarations for TypeScript yet.

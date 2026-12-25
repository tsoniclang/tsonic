# External functions and unsafe

A Tsonic program reaches files, the screen, text functions and everything else outside the language through external functions. A module that declares some consists of three files, side by side:

1. `native.ts` declares the functions, which gives their types.
2. `native.rules.json` says how they behave.
3. `native.mjs`, the native file, has the code that does the work.

This page makes one from start to end.

## The declaration

`native.ts` declares the function. It has no body.

```ts file src/native.ts
export declare function abs(value: int32): int32;
```

## The native file

`native.mjs` is an ordinary module of the platform, here Node. It exports each function under the name of its declaration.

```js file src/native.mjs
export const abs = value => Math.abs(value);
```

It is loaded when the output is loaded, and before the program starts. The output refers to the file where it is, so both have to keep their places to each other. If you publish the program, publish this file too. A native file of an installed library is found by the name of its package.

## The rules

`native.rules.json` has one field for each function without a body.

```json file src/native.rules.json
{
  "abs": {
    "fails": false,
    "reenters": false,
    "thread": "any",
    "requires": "nothing",
    "inputs": [{ "requires": "minimum" }]
  }
}
```

If a name has overloads, each of them has a field of its own, with the types of its inputs: `"size(string)"` and `"size(int32)"`. They share one export of the native file.

| Field | Meaning |
| --- | --- |
| `fails` | Whether it can throw |
| `ends` | `false` if it never returns. Its result is then `never`. |
| `reenters` | Whether it can call back into the program |
| `thread` | `"any"`, or `"program"` if it must stay on the thread of the program |
| `requires` | What the caller has to make sure of: `"nothing"`, or `{ "text": "…" }`. See [below](#unsafe). |
| `inputs` | A list with one object for each parameter |
| `result` | A list with one object for each parameter of a function that it returns. See below. |

`thread` and `requires` must always be there. `fails`, `ends` and `reenters` count as `true` if they are missing.

An object in `inputs` has only the fields that its parameter needs.

| Field | For | Meaning |
| --- | --- | --- |
| `requires` | a signed integer | `"minimum"`: the smallest value of the type is not allowed |
| `escapes` | a borrowed value | `"no"`, or `"result"` if the result refers to it. A result that is a function or a type parameter counts as one that does. It must be there for every parameter that borrows. |
| `writes` | `mut` | What happens to the argument if the function returns, and if it throws: a list of two of `"none"`, `"contents"` and `"replace"` |
| `keeps` | `owned` | Whether it keeps the argument after the call |
| `calls` | a function, also one inside of the argument | When it calls the function: a list with some of `"during"`, `"later"`, `"repeated"`, `"foreign"` and `"overlapping"` |
| `accepts` | a function, also one inside of the argument | What happens to an error of the function: `"native"` if the platform handles it, `"passes"` if it comes out of the external function, `"no"` if there must not be one |
| `values` | a text or a truth value | The only values that are allowed. The argument is then one of them, written in the program. |

If the external function returns a function, the parameters of that one are described in `result`. It is a list like `inputs`, and an object in it has only `calls` and `accepts`:

```json
{
  "cors": {
    "thread": "program", "requires": "nothing",
    "result": [{}, {}, { "calls": ["during", "later", "repeated", "overlapping"], "accepts": "native" }]
  }
}
```

This belongs to `cors(): (request: Request, response: Response, next: owned<() => void>) => void`. The parameters are counted in the order of the declaration, also if the result is a list or a union of functions, or if a function returns the next one. A type alias counts as if its type were written in its place. `later` needs an `owned` parameter. If the library can get a function where nothing is stated, `cors()` is `LINK10`.

A field that is missing has the value that promises least: the function can fail, it keeps what it owns, and it replaces what it can change. The compiler compares the rules with the types. A function that keeps its argument, for example, must own it.

A list of functions and an object with a function in a field need `calls` and `accepts` as a function does. A function that the argument contains cannot be called on another thread yet. If its calls can overlap, it may not have a `mut` parameter, and the argument may not be `mut`.

The native file has to keep to the types too. It may change only what the declaration lets it change. It does not change an object after it has returned it, unless the declared result is a loan. An object whose declared fields are `readonly` stays as it is, also after the native file has returned it, because the program can use the object itself in several places.

If the result of an external function is `mut<T>`, it returns an object and puts the name or the index of the place into an array, which is an additional last argument.

## Values in a native file

A native file in JavaScript knows nothing of the output and imports nothing from it. It gets and returns these values:

| Type | On the side of JavaScript |
| --- | --- |
| integers up to 32 bits, floats | `number` |
| `int64`, `uint64` | `bigint` |
| `string`, `boolean` | the same |
| `null` | `null`, never `undefined` |
| `void` as the result | whatever the function returns is ignored |
| `uint8[]`, a fixed array of `uint8` | `Uint8Array`. A `Buffer` is one too. |
| `Slice<uint8>`, `mut<Slice<uint8>>` | a `Uint8Array` on the bytes of the part |
| another list, another fixed array | an ordinary array |
| another slice | `{ data, start, count }`: the elements of the array `data` from `start` on |
| a record type | an object with these fields |
| a function | a function |
| `Task<T>` | a `Promise` |
| `Sequence<T>` | a generator |
| `AsyncSequence<T>` | what `for await` takes, such as an async generator or a readable stream of Node |
| a class without a body | the object that the file made |
| an error | an `Error` |
| `mut<T>` of any other type | two arguments: an object, and the name or the index of the place in it |
| everything else, such as a class of the program, a map or a `Shared` | the object of the program. The file only passes it on. |

The bytes are not copied. A file keeps an array only if the input is `owned`, and what it returns belongs to the program afterwards.

A method of a class that has the category `"value"` in the rules is `static` in the native file and gets the value first: `static sum(point) { return point.x + point.y; }` for `point.sum()`.

## Unsafe

There is no positive `int32` for the smallest `int32`, so `abs` has no correct result for it. The rules say so with `"minimum"`. This makes the function unsafe: the caller has to make sure of something that the compiler cannot check in every case.

```ts file src/magnitude.ts
import { abs } from "./native.ts";

export function magnitude(value: int32): int32 | null {
    if (value === -2147483648) return null;
    return unsafe(() => abs(value));
}
```

`unsafe(() => …)` is the acknowledgement. It covers this one call and changes nothing else: types, borrows and access are checked as always. It is not a block, and it cannot be put into a variable.

```json file tsonic.json
{
    "targets": {
        "js": { "exports": { "src/magnitude.ts": ["magnitude"] } }
    }
}
```

```sh run
npx tsonic-js build
```

```js file use.mjs
import { readFileSync } from "node:fs";

const folder = new URL("./out/js/", import.meta.url);
const [{ module }] = JSON.parse(readFileSync(new URL("manifest.json", folder), "utf8")).entries;
const { magnitude } = await import(new URL(module, folder));
console.log(magnitude(-5), magnitude(-2147483648));
```

```sh run
node use.mjs
```

```text
5 null
```

`magnitude` is a safe function. Those who call it need to know nothing about the condition. This is the way to use unsafe code: a small function that checks the condition, and everything else built on that.

A condition that the compiler has no name for is a text: `"requires": { "text": "The list is sorted." }`. It belongs to the whole function. An external function without conditions is called like any other function, without `unsafe`.

## External types

A module can also declare a class that only external functions can make and use.

```ts sketch
@reference
export class File { private constructor() {} }

export declare function open(path: string): File;
export declare function size(file: File): uint64;
```

The program can hold a `File`, move it and pass it on, but cannot look inside. [A wrapper for a package](packages.md#a-wrapper-for-a-package) is a complete example.

## Values without a known type

Some libraries give a value and do not say what it is. Its type is then `Unknown`. The program asks what is inside:

```ts sketch
export declare function setting(name: string): Unknown;
export declare function store(name: string, value: Unknown): void;

function width(): int32 {
    const value = setting("width");
    if (value.isAbsent()) return 80;
    return value.asNumber<int32>() ?? 80;
}
```

| Member | Result |
| --- | --- |
| `value.asString()`, `value.asBoolean()` | the value, or `null` if it is something else |
| `value.asNumber<int32>()` | the number, or `null` if it is no number or an `int32` cannot hold it exactly |
| `value.isAbsent()` | whether it is `null` or `undefined` |
| `Unknown.from(x)` | an `Unknown` from a text, a truth value, a number, `null` or a `Shareable` library handle |

`Unknown.from` takes [ownership](../ownership/ownership.md) of its argument. Its type must be known. For a union, [narrow](../types/unions.md) it first.

Nothing is converted: the text `"3"` is no number. An `Unknown` can be held, copied and passed on. It cannot be compared, used in a constant, or given to another thread. An `Unknown` with nothing inside is not `null`: `value === null` is false for it, and `value.isAbsent()` is true.

## Restrictions

- The compiler reads the native file to see what it exports, and never runs it.
- Every function without a body needs rules, also one that the program does not use.
- An external function cannot run [in the compiler](../compile-time/comptime.md).
- The compiler trusts the rules. A wrong rule, or an `unsafe` without the check it stands for, can break any promise of the language.

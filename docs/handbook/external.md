# External functions and unsafe

A Tsonic program reaches files, the screen, text functions and everything else outside the language through external functions. Three things belong to one:

1. A declaration in Tsonic, which gives its type.
2. A contract, which says how it behaves.
3. A provider, which is the code that does the work.

This page makes one from start to end.

## The declaration

`native.ts` declares the function. It has no body.

```ts file native.ts
export declare function abs(value: int32): int32;
```

## The provider

`provider.mjs` is an ordinary module of the platform, here Node.

```js file out/provider.mjs
export const abs = value => Math.abs(value);
```

Importing it must not do anything that can be noticed. It may prepare private data, and must not open a connection or print.

## The contract

`contracts.json` describes every declaration of the module.

```json file contracts.json
{
  "modules": [{
    "source": "native.ts",
    "revision": "1",
    "text": "export declare function abs(value: int32): int32;\n",
    "operations": [{
      "start": 0,
      "failure": "Never",
      "affinity": "Independent",
      "reentrant": false,
      "obligation": null,
      "parameters": [{
        "normalWrite": "None",
        "failureWrite": "None",
        "retained": false,
        "callback": "Never",
        "condition": "ExcludeSignedMinimum",
        "obligation": null
      }]
    }]
  }]
}
```

| Field | Meaning |
| --- | --- |
| `text` | The exact text of the source file, with its line ends |
| `start` | Where the declaration starts in the text, at `export`. The first character is 0. |
| `failure` | `Never`, or `MayFail` if it can throw |
| `affinity` | `Independent`, or `CallingThread` if it must stay on one thread |
| `reentrant` | Whether it can call back into the program |
| `normalWrite`, `failureWrite` | What happens to a `mut` argument if the function returns or throws: `None`, `Contents` or `Replace` |
| `retained` | Whether it keeps the argument after the call |
| `callback` | When it calls a function argument: `Never`, `DuringCall` or `Retained` |
| `condition` | What the caller has to make sure of, see [below](#unsafe) |

The compiler checks the contract against the type. A function that keeps its argument, for example, must own it.

The provider has to keep to the types too. It may change only what the declaration lets it change. It does not change an object after it has returned it, unless the declared result is a loan. An object whose declared fields are `readonly` stays as it is, also after the provider has returned it, because the program can use the object itself in several places.

## The binding

`providers.json` connects the declaration to the code.

```json file providers.json
{
  "bindings": [{
    "source": "native.ts",
    "start": 0,
    "revision": "1",
    "specifier": "../provider.mjs",
    "symbol": "abs",
    "convention": "Values",
    "evidence": {
      "artifact": "provider.mjs, first version",
      "dependencyClosure": "none",
      "importOnlyRun": "no output, 2026-12-22",
      "inert": true,
      "profile": "Node"
    }
  }]
}
```

`specifier` is seen from the generated module. `evidence` records who checked that importing the provider does nothing; `inert` is your statement that this is so. `profile` is `Node`, or `NodeWorker` for output made with `--worker`.

`convention` is `Values` for most functions. A function with a `mut` parameter needs `Locations`: the provider then gets two arguments for it, an object and the name or index of the place in it. If the result is `mut<T>`, the provider returns the object and puts the name into an array, which is an additional last argument.

## Unsafe

There is no positive `int32` for the smallest `int32`, so `abs` has no correct result for it. The contract says so with `ExcludeSignedMinimum`. This makes the function unsafe: the caller has to make sure of something that the compiler cannot check in every case.

```ts file magnitude.ts
import { abs } from "./native.js";

export function magnitude(value: int32): int32 | null {
    if (value === -2147483648) return null;
    return unsafe(() => abs(value));
}
```

`unsafe(() => …)` is the acknowledgement. It covers this one call and changes nothing else: types, borrows and access are checked as always. It is not a block, and it cannot be put into a variable.

```sh run
npx tsonic-js --contracts contracts.json --providers providers.json --out out/app --library magnitude.ts --export magnitude native.ts
```

`magnitude` is a safe function. Those who call it need to know nothing about the condition. This is the way to use unsafe code: a small function that checks the condition, and everything else built on that.

A condition that the compiler has no name for has the value `Residual` and a text in `obligation`. An external function without conditions is called like any other function, without `unsafe`.

## External types

A module can also declare a class that only external functions can make and use.

```ts sketch
@reference
export class File { private constructor() {} }

export declare function open(path: string): File;
export declare function size(file: File): uint64;
```

The program can hold a `File`, move it and pass it on, but cannot look inside.

## Restrictions

- The compiler never searches for a provider, and never runs one.
- Each overload of an external function needs its own entry in the contract.
- An external function cannot run [in the compiler](comptime.md).
- The compiler trusts the contract. A wrong contract, or an `unsafe` without the check it stands for, can break any promise of the language.

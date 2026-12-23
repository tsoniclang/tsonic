# Installing and running

The compiler is an npm package. It needs Node 22.18, 24.24 or 26.13, or a later release of one of these versions.

```sh
npm install --save-dev @tsonic/javascript
```

## A library

Save this as `lib.ts`.

```ts run add(40, 2) = 42
export function add(a: int32, b: int32): int32 {
    return a + b;
}
```

Compile it. `--export` names a function that code outside may call.

```sh
npx tsonic-js --out out/lib --library lib.ts --export add
```

The folder `out/lib` now has an ES module and a `manifest.json`, which says which module has which function.

```js
import { readFileSync } from "node:fs";

const { entries } = JSON.parse(readFileSync("out/lib/manifest.json", "utf8"));
const { module, name } = entries.find(entry => entry.name === "add");
const library = await import(`./out/lib/${module}`);
console.log(library[name](40, 2));   // 42
```

[Calling Tsonic from JavaScript](embedding.md) says how each kind of value is passed.

## A program

A program has one exported function called `main`, without parameters and without a result. A program that waits for something has [`async function main(): Task<void>`](async.md#a-program-that-waits).

```ts compiles
export function main(): void {}
```

```sh
npx tsonic-js --out out/app --app main.ts
node out/app/start.mjs
```

The language has no built-in way to print or to read a file. A program gets such operations from the platform through [external functions](external.md).

## Several files

List every other source file at the end of the command. The compiler does not search for files.

```sh
npx tsonic-js --out out/app --app main.ts shapes.ts drawing.ts
```

## Options

| Option | Meaning |
| --- | --- |
| `--out DIR` | The folder to write. It must not exist yet. |
| `--app FILE` | Compile a program that starts at `main` in this file |
| `--library FILE` | Compile functions that other code can call |
| `--export NAME` | One of these functions. Repeat it for more. |
| `--diagnostics COUNT` | Stop after this many errors. The default is 200. |
| `--worker` | Make output for a worker thread, where a `Mutex` can be used |

Options such as `--worker` and `--diagnostics` come before `--out`.

## Errors

An error has a position, a code and the text it is about.

```ts fails BODY03
export function total(count: uint32, extra: int32): uint32 {
    return count + extra;
}
```

```errors
return count + extra;
               ^ BODY03 expected UInt32 found Int32 An operand has an incompatible type for this operation.
```

[Compiler errors](errors.md) lists all codes. If there is an error anywhere in the given files, nothing is written.

## Editors

Tsonic files end in `.ts`, so an editor shows them as TypeScript. The TypeScript language service does not know the rules of Tsonic and will mark correct code as wrong. Turn off its error checking for these files. There is no Tsonic language server yet.

# Modules and programs

Every file is a module. A module can contain imports, exports, functions, classes, interfaces, type aliases and constants.

```ts sketch
import { Pixel } from "./pixel.ts";
import { brighten as lighten } from "./colour.ts";
import type { Palette } from "./palette.ts";

export { Pixel } from "./pixel.ts";
export function apply(pixel: mut<Pixel>, palette: Palette): void {
    lighten(pixel.red, palette.step);
}
```

A path starts with `./` or `../` and names the file, with its ending `.ts`. `./pixel.js` and `./pixel` mean the same file. This handbook always writes `.ts`. A path to a folder is an error. Any other name, such as `"node:fs"`, belongs to a [library](../libraries/packages.md). The library `acme` has all names that begin with `acme/` too, and `node:` all that begin with `node:`. If two libraries that the package uses cover the same name in this way, such as `acme` and `acme/db`, an import of it is `LINK02`. Remove one of them.

- `import type` brings in a name that can only be used as a type.
- `export { X } from` passes on a name from another module, and `export * from` [all its names](#all-names-of-a-module).
- Exports always have a name. There is no default export.

`import * as` gives a name to a whole module. It works for files and for libraries, and the name stands before values and types.

```ts sketch
import * as temperature from "./temperature.ts";
import * as fs from "node:fs";

export function load(file: string): temperature.Reading {
    return temperature.parse(fs.readFileSync(file, "utf8"));
}
```

The name of a module is no value. It cannot be passed on or put into a variable.

## All names of a module

`export * from` passes on everything that another file or a library in Tsonic exports. `export type * from` passes on only the types: a class is then a type, and `new` of it is `LINK06`.

```ts sketch
// index.ts
export * from "./shapes.ts";
export * from "./colours.ts";
export { Point } from "./point.ts";
```

- A name that the file exports itself wins. Here `Point` is the one of `point.ts`, also if `shapes.ts` has another one.
- If two of the modules have the same name for different declarations, the second `export *` is `BIND01`. Say with `export { X } from` which one is meant.
- The file itself gets no names. It imports what it uses.
- A module of the target, such as `"System.IO"`, is `LINK11`, because there is no list of all its names.

## Importing does nothing

A module has no statements at its top level.

```ts fails SYN06
let calls: int32 = 0;

export function count(): int32 {
    return 1;
}
```

```errors
let calls: int32 = 0;
^ SYN06 in Declaration found let This is not part of the language here. A module has only imports, functions, classes, interfaces, types and constants. Statements belong inside a function.
```

There are no variables of a module, only constants. Their values are worked out by the compiler, so nothing runs when a module is loaded, and it does not matter in which order modules are imported. Two modules can import each other.

```ts run circumference(2.0) = 12.566370614359172
const pi: float64 = 3.141592653589793;
const twoPi: float64 = 2.0 * pi;

export function circumference(radius: float64): float64 {
    return twoPi * radius;
}
```

A [pattern](variables.md#several-names-from-one-value) makes a constant for each of its names: `export const [low, high] = [1, 9];`. The value on the right is worked out once.

A constant can call ordinary functions. See [Running code in the compiler](../compile-time/comptime.md).

State that several functions use is an object. Make it in `main` and pass it to the functions that need it.

## The order of declarations

Functions, classes and types can be used before the line on which they are declared.

```ts run isEven(10) = true
export function isEven(n: uint32): boolean {
    return n === 0 ? true : isOdd(n - 1);
}

function isOdd(n: uint32): boolean {
    return n === 0 ? false : isEven(n - 1);
}
```

## Programs and libraries

A program starts at the exported function `main` of the file that `main` in [`tsonic.json`](../start/install.md#settings) names. It takes nothing and returns nothing, or a `Task<void>` if it is `async`.

```ts compiles
export function main(): void {}
```

A program that waits for something returns a `Task<void>`. It ends when the task has ended. [Async functions](../concurrency/async.md#a-program-that-waits) has an example.

A library has no start. Its exported functions are called from outside.

## Every file is checked

The compiler reports the errors in all files it is given, including functions that nobody calls.

```ts fails BODY02
export function used(): int32 { return 1; }

function unused(): int32 { return "one"; }
```

```errors
function unused(): int32 { return "one"; }
                                  ^ BODY02 expected int32 found string The value does not have the type that this place asks for.
```

## Names that are always there

The number types, words such as `mut`, `owned`, `move`, `copy`, `is` and `comptime`, and classes such as `Error`, `Task` and `Shared` belong to the language. They can be used without an import, and there is no module with them. [All these names](../reference/library.md) are on one page.

A name that the file declares or imports comes first. So a program can have its own class `Shared`, and the other files still mean the one of the language. To use a name of the language beside your own, pass it on under another name:

```ts sketch
// names.ts
export { Shared as Counted };

// main.ts
import { Counted } from "./names.ts";

class Shared { count: int32; constructor() { this.count = 0; } }

export function example(): Counted<Shared> { return new Counted<Shared>(new Shared()); }
```

## Names from a library in every file

A package can choose libraries whose names can be used in all its files without an import. They stand under `ambient` in its `tsonic.json`:

```json
{ "main": "src/main.ts", "targets": ["js"], "ambient": ["js:globals"] }
```

- What a file declares or imports comes first, then the names of the language, then these names.
- If two of the libraries have the same name, `LINK02` is reported where it is used. An import in the file decides.
- An entry with a name of the language, such as `Map`, is an error in `tsonic.json`.
- The list is for this package only. A library cannot add names to your program.

## Modules that only the package can import

Every module of a library can be imported from outside, except those under `internal` in its `tsonic.json`:

```json
{ "name": "acme", "targets": ["js"], "internal": ["files/table"] }
```

- An entry is the path in the folder of the sources without `.ts`. For this library `import { find } from "acme/files/table"` is `LINK07` in another package.
- Inside of the package nothing changes. `./files/table.ts` is imported by its path.
- Another module can pass on what a private one declares: `export { Table } from "./files/table.ts"`.
- If a public function has a type that is not passed on, a program can use the value but cannot name its type.

## Restrictions

- There is no `export default`, `import a from`, `export * as a from` or dynamic `import()`. An import has to name something: `import "./setup.ts"` is not possible, because importing does nothing.
- A name can be declared once in a module. Only functions can share a name, as [overloads](../types/overloads.md).
- `import type` cannot be used for a value that the program needs when it runs.

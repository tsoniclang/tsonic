# Modules and programs

Every file is a module. A module can contain imports, exports, functions, classes, interfaces, type aliases and constants.

```ts sketch
import { Pixel } from "./pixel.js";
import { brighten as lighten } from "./colour.js";
import type { Palette } from "./palette.js";

export { Pixel } from "./pixel.js";
export function apply(pixel: mut<Pixel>, palette: Palette): void {
    lighten(pixel.red, palette.step);
}
```

Paths are written as in Node: relative, with the ending `.js`. The compiler finds `pixel.ts` for `./pixel.js`.

- `import type` brings in a name that can only be used as a type.
- `export { X } from` passes on a name from another module.
- Exports always have a name. There is no default export.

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
^ SYN06 in Declaration found let This is not part of the language here. A module has only imports, functions, classes, interfaces, types and constants. Put this into a function.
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

A constant can call ordinary functions. See [Running code in the compiler](comptime.md).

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

A program starts at the exported function `main` of the file that `main` in [`tsonic.json`](install.md#settings) names. It takes nothing and returns nothing, or a `Task<void>` if it is `async`.

```ts compiles
export function main(): void {}
```

A program that waits for something returns a `Task<void>`. It ends when the task has ended. [Async functions](async.md#a-program-that-waits) has an example.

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

The number types, words such as `mut`, `owned`, `move`, `copy`, `is` and `comptime`, and classes such as `Error`, `Task` and `Shared` belong to the language. They can be used without an import, and there is no module with them. [All these names](library.md) are on one page.

A name that the file declares or imports comes first. So a program can have its own class `Shared`, and the other files still mean the one of the language. To use a name of the language beside your own, pass it on under another name:

```ts sketch
// names.ts
export { Shared as Counted };

// main.ts
import { Counted } from "./names.js";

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

## Restrictions

- There is no `export default`, `export *`, `import * as` or dynamic `import()`.
- A name can be declared once in a module. Only functions can share a name, as [overloads](overloads.md).
- `import type` cannot be used for a value that the program needs when it runs.

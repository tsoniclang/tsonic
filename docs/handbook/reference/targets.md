# Targets

The meaning of a program does not depend on the platform. The compiler checks the whole program first and then hands it to a target, which writes the output. A target cannot change a rule of the language.

| Target | State | Output |
| --- | --- | --- |
| JavaScript | The published package is `@tsonic/javascript` 0.2.0. The repository has 0.3.0. | ES modules for Node |
| .NET | Not available yet | |
| Mojo | The frontend supplies checked programs to the backend. No package is available yet. | |

## JavaScript

- Whole numbers up to 32 bits are JavaScript numbers. The generated code keeps them in range.
- `int64` and `uint64` are `BigInt`. They are exact and slower than the smaller types. Use them where the range is needed.
- `float32` is rounded after each operation, as on other platforms.
- An array of `uint8` is a `Uint8Array`. Other fixed arrays are ordinary JavaScript arrays.
- Memory of objects is freed by JavaScript. [Cleanup](../failure/cleanup.md) still runs at the exact place that the language says.
- The compiler checks moves and origins. A borrow can be a value or a place given by an object and a key. The [manifest](../libraries/embedding.md#changing-arguments) says which to pass.

## A file for one target

A module can have a file for one target beside the file for all targets: `sort.cil.ts` beside `sort.ts`. A build for .NET uses the first one, and every other build uses `sort.ts`. An import always names [`./sort.ts`](../basics/modules.md), and so do `main` and `exports` in `tsonic.json`.

```ts sketch
// sort.ts
export function sort(values: mut<int32[]>): void { /* for all targets */ }

// sort.cil.ts
export function sort(values: mut<int32[]>): void { /* for .NET */ }
```

Both files export the same names with the same types, and the same values of constants. Anything else is `LINK08`. Private functions and private members can differ. The bodies of `sort.ts` are not read in a build that uses `sort.cil.ts`.

A class of `sort.ts` is written in `sort.cil.ts` too, with the same name, and not passed on from another module. Its public fields stand in the same order, and the inputs of its public constructor have the same names. So the [structure of a type](../compile-time/ast.md) is the same for every target. Only `hidden` can differ, because it says whether there are private fields.

A library that is made for several targets cannot have such a file, and no [native file or rules](../libraries/external.md) either. That is `FILE02`, in the library itself and where it is installed. Make a library for each target, or put these files into the application.

## What a target may refuse

A target has limits of its own, and reports them with a code that starts with `JS_`. For example, two exported functions of one module cannot have the same name for JavaScript. Such an error is about the target. The program is still correct Tsonic.

| Code | Look at |
| --- | --- |
| `JS_ROOT`, `JS_NAME` | The names in `exports` in `tsonic.json` |
| `JS_PROVIDER` | The [native file](../libraries/external.md) of an external function: it is missing, or it does not export the function |
| `JS_ENTRY` | A type of an exported function: JavaScript cannot tell the members of a union apart |
| `JS_LIMIT` | Nesting that is too deep |
| `JS_INTERNAL` | A defect of the compiler. Please report it with the program. |

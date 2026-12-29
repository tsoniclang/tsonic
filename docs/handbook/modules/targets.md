---
title: "A file for one target"
description: "Keep the same public names while choosing an implementation for one target. Importers keep using the same path."
spec: ["LANGUAGE.md", "../../cli/command/design/21-command.md"]
---

## Select a file by its suffix

For a project with several targets, `npx tsonic check mojo` or `npx tsonic build js` selects one target for that command without changing `tsonic.json`.

Write `label.ts` in the import. Its public declarations describe the
interface for every caller. Add the file for each target that needs a
different implementation.

Check the library itself on every target it supports before distributing
it. That check compares each replacement with the public declarations of
its common file, including the values of public constants. The same
comparison applies to a pair in your own application.

When your application uses an installed library, the compiler loads
only the implementation selected for your target. For example, when it
selects `label.js.ts`, the private imports of the displaced `label.ts`
do not become JavaScript dependencies. The selected implementation
still has to pass all ordinary checks. A file available only on one
target is still restricted to imports from a file for that target.

| Target | Selected file for `label.ts` | Selected file for `page.ts` |
| --- | --- | --- |
| JavaScript | `label.js.ts` | `page.js.ts` |
| Mojo | `label.mojo.ts` | `page.mojo.ts` |
| C# | `label.csharp.ts` | `page.csharp.ts` |
| Rust | `label.rust.ts` | `page.rust.ts` |

For the first example on C# or Rust, put the implementation returning
`"Screen"` in the corresponding file from the table. Apply the same
suffix rule to `page.ts` and `grid.ts` in the examples below.

```ts {file="label.ts" project="printer"}
export function label(): string { return "Paper"; }
```

```ts {file="label.js.ts" target="js" project="printer"}
export function label(): string { return "Screen"; }
```

```ts {file="label.mojo.ts" target="mojo" project="printer"}
export function label(): string { return "Screen"; }
```

```ts {file="label.csharp.ts" target="csharp" project="printer"}
export function label(): string { return "Screen"; }
```

```ts {file="label.rust.ts" target="rust" project="printer"}
export function label(): string { return "Screen"; }
```

```ts {file="ticket.ts" project="printer" call="print()" gives='"Screen"'}
import { label } from "./label.ts";

export function print(): string { return label(); }
```

The name between the two dots has to be a target of the package. A file such as `label.test.ts` is an ordinary module unless `test` is itself listed as a target.

## Keep the public contract

The compiler compares the declarations the two files export. Here each target version asks for a number where the common version asks for text.

```ts {file="page.ts" project="signature"}
export function title(name: string): string { return name; }
```

```ts {file="page.js.ts" target="js" project="signature" refused="LINK08"}
export function title(page: int32): string { return `Page ${page}`; }
```

```errors
page.js.ts:1
export function title(page: int32): string { return `Page ${page}`; }
                ^ LINK08 "title" The file for this target has to offer what the file for all targets says, with the same types and values.
```

```ts {file="page.mojo.ts" target="mojo" project="signature" refused="LINK08"}
export function title(page: int32): string { return `Page ${page}`; }
```

```errors
page.mojo.ts:1
export function title(page: int32): string { return `Page ${page}`; }
                ^ LINK08 "title" The file for this target has to offer what the file for all targets says, with the same types and values.
```

```ts {file="page.csharp.ts" target="csharp" project="signature" refused="LINK08"}
export function title(page: int32): string { return `Page ${page}`; }
```

```errors
page.csharp.ts:1
export function title(page: int32): string { return `Page ${page}`; }
                ^ LINK08 "title" The file for this target has to offer what the file for all targets says, with the same types and values.
```

```ts {file="page.rust.ts" target="rust" project="signature" refused="LINK08"}
export function title(page: int32): string { return `Page ${page}`; }
```

```errors
page.rust.ts:1
export function title(page: int32): string { return `Page ${page}`; }
                ^ LINK08 "title" The file for this target has to offer what the file for all targets says, with the same types and values.
```

A function must keep its [overloads](../functions/overloads.md), parameter types, ownership rules and result type. Ordinary parameter names can differ. The implementation can use private helpers.

```ts {file="page.ts" project="title"}
export function title(name: string): string { return name; }
```

```ts {file="page.js.ts" target="js" project="title"}
function prefix(): string { return "Preview. "; }

export function title(text: string): string { return prefix() + text; }
```

```ts {file="page.mojo.ts" target="mojo" project="title"}
function prefix(): string { return "Preview. "; }

export function title(text: string): string { return prefix() + text; }
```

```ts {file="page.csharp.ts" target="csharp" project="title"}
function prefix(): string { return "Preview. "; }

export function title(text: string): string { return prefix() + text; }
```

```ts {file="page.rust.ts" target="rust" project="title"}
function prefix(): string { return "Preview. "; }

export function title(text: string): string { return prefix() + text; }
```

```ts {file="view.ts" project="title" call="heading()" gives='"Preview. June"'}
import { title } from "./page.ts";

export function heading(): string { return title("June"); }
```

## Keep constants and classes consistent

A public constant must have the same type and value in both files. A program may use it to decide the size of a [fixed array](../collections/arrays.md). Bodies in the common file are skipped when the target supplies an implementation. A common constant therefore cannot depend on running one of those skipped bodies.

```ts {file="grid.ts" project="grid"}
export const columns = 3;
```

```ts {file="grid.js.ts" target="js" project="grid" refused="LINK08"}
export const columns = 4;
```

```errors
grid.js.ts:1
export const columns = 4;
             ^ LINK08 "columns" The file for this target has to offer what the file for all targets says, with the same types and values.
```

```ts {file="grid.mojo.ts" target="mojo" project="grid" refused="LINK08"}
export const columns = 4;
```

```errors
grid.mojo.ts:1
export const columns = 4;
             ^ LINK08 "columns" The file for this target has to offer what the file for all targets says, with the same types and values.
```

```ts {file="grid.csharp.ts" target="csharp" project="grid" refused="LINK08"}
export const columns = 4;
```

```errors
grid.csharp.ts:1
export const columns = 4;
             ^ LINK08 "columns" The file for this target has to offer what the file for all targets says, with the same types and values.
```

```ts {file="grid.rust.ts" target="rust" project="grid" refused="LINK08"}
export const columns = 4;
```

```errors
grid.rust.ts:1
export const columns = 4;
             ^ LINK08 "columns" The file for this target has to offer what the file for all targets says, with the same types and values.
```

For an exported class keep the declared name, public fields in order, public constructor input names and methods. The program can inspect those names and fields [at compile time](../compile-time/fields.md). Private implementation details can differ as long as the class keeps its promises about copying, borrows, cleanup, completion and threads.

## Give a helper to just one target

A file can import a module available on every target the file needs. An application’s common file needs all its declared targets. A file for one target needs only that target. One implementation per required target also works.

For example, a library with Rust and JavaScript targets has a `screen.rust.ts` helper. A common library module that imports it is available only on Rust. Checking the library on JavaScript lists the module and shows the chain to the missing helper. Adding `screen.js.ts` makes the helper available on both. If a replacement exists, only the imports in the implementation selected on that target count towards availability.

The compiler follows imports and re-exports until the available targets stop changing. A cycle by itself rules out no targets. A misspelling, a private import from another package or a module left with no target is an error. An application that imports a library module outside its available targets gets `LINK09`. For example, `common:process/ports` needs `platform:io`, which JavaScript does not provide.

```ts {file="screen.js.ts" target="js" project="helper"}
export function screen(): string { return "Preview"; }
```

```ts {file="screen.mojo.ts" target="mojo" project="helper"}
export function screen(): string { return "Preview"; }
```

```ts {file="screen.csharp.ts" target="csharp" project="helper"}
export function screen(): string { return "Preview"; }
```

```ts {file="screen.rust.ts" target="rust" project="helper"}
export function screen(): string { return "Preview"; }
```

```ts {file="display.ts" project="helper"}
export function mode(): string { return "Print"; }
```

```ts {file="display.js.ts" target="js" project="helper"}
import { screen } from "./screen.ts";
export function mode(): string { return screen(); }
```

```ts {file="display.mojo.ts" target="mojo" project="helper"}
import { screen } from "./screen.ts";
export function mode(): string { return screen(); }
```

```ts {file="display.csharp.ts" target="csharp" project="helper"}
import { screen } from "./screen.ts";
export function mode(): string { return screen(); }
```

```ts {file="display.rust.ts" target="rust" project="helper"}
import { screen } from "./screen.ts";
export function mode(): string { return screen(); }
```

```ts {file="app.ts" project="helper" call="show()" gives='"Preview"'}
import { mode } from "./display.ts";

export function show(): string { return mode(); }
```

A [project setting](settings.md) can put target files in folders with `"files": "{target}/{path}"`. Relative paths still start at the file containing the import. Applications and libraries follow the same rules. For example, a library can ship `index.ts` and `index.rust.ts` together. The Rust file must provide the same exports. If only `index.rust.ts` exists, the importing file must require Rust alone.

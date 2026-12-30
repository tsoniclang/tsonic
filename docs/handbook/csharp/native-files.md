---
title: "Write native files"
description: "Use a local C# function, then ship a native operation in an npm package and test it from an application."
spec: ["BOUNDARIES.md", "LANGUAGE.md"]
---

## Give a program a native function

In the [application project](build.md), put the implementation in
`src/render.cs`. Use a public static method on a public static class.
Choose any class name and namespace.

```csharp
public static class Render
{
    public static int Half(int n) => n / 2;
}
```

Put the declaration in `src/render.csharp.ts`. Import the class from the
file and name the method in `binds`.

```ts sketch
import { Render } from "./render.cs";
import { attr, native } from "lang:attributes";
attr(native({
    binds: Render.Half, thread: "any",
    requires: "nothing", fails: false
}), {
    n: native({ keeps: false, escapes: "no" })
});
export declare function half(n: int32): int32;
```

The attribute on `half` states which threads may call the operation
and what it requires, retains and returns. This operation keeps
nothing, has no precondition and cannot fail.

Replace `src/main.ts` with this caller. The import leaves out the suffix
of the target.

```ts sketch
import { half } from "./render.ts";

export function main(): void {
    if (half(42) !== 21) {
        throw new Error("Bad half");
    }
}
```

```sh
npx tsonic check
npx tsonic build
```

Run the `dotnet build` line that Tsonic printed, then start the program.

```sh
dotnet run -c Release --no-build
```

The application exits silently. The [rules](../modules/external.md)
describe the contract with the caller. Keep the declaration, the
implementation and the rules together when you change it.

## Name the parts of a C# file

| C# source | Name to import |
| --- | --- |
| `public static class Render` | `Render`, in any namespace |
| `public struct Point` | `Point` |
| `class Printer` inside `class Shop` | `Shop_Printer` |
| `Box<T>` beside `Box` | `Box_1` |

Import a public class to call its methods directly, without a declaration.
The compiler reads the C# signatures. It cannot read promises about threads
and safety there, so such a call needs [`unsafe`](../modules/unsafe.md).

## Use unsafe C# in a native file

A native file may contain `unsafe` blocks. The build compiles such a file
apart from your project, so the project does not need `AllowUnsafeBlocks`.
The declaration has to state the condition of each such method in
`requires`. The author of the file is responsible for the code in the block.

## Pass a nested value

For a record with two to seven fields, use a C# tuple in declaration
order. Apply the same rule inside the tuple. For example, suppose a
`Point` has two `int32` fields, `x` and `y`, and a `Pair` has two
`Point` fields, `a` and `b`. Both declarations describe values with
`category: "value"` in the native attribute.

The C# type of the pair is `((int x, int y) a, (int x, int y) b)`.
Returning `((1, 2), (3, 4))` gives the caller `pair.a.y` equal to `2`
and `pair.b.x` equal to `3`. You can name the tuple elements in C#.
Their order determines where each value goes.

The same tuple shape works for a read input, an owned input and a
result. The Tsonic declaration still determines who owns the input.
A mutable receiver needs writable named fields.

## Supply a native function in an npm package

A shop packs twelve items in each box. The package returns the number
of completely filled boxes. Create a folder called `box-count` alongside
the application and work in that folder.

Use this `package.json`. Include the Tsonic source and the files
the platform needs after installation.

```json
{
    "name": "@parcel/box-count",
    "version": "1.0.0",
    "files": ["src", "tsonic.json"]
}
```

Create `tsonic.json` with the same package name.

```json
{
    "name": "@parcel/box-count",
    "targets": ["csharp"]
}
```

Put the implementation in `src/boxes.cs`. A package gives its classes a
namespace, so that two packages can use the same class name.

```csharp
namespace Parcel.BoxCount;

public static class Boxes
{
    public static uint Count(uint items) => items / 12;
}
```

The package entry is `src/index.ts`. This package has only the C# target,
so the file needs no suffix.

```ts sketch
import { Boxes } from "./boxes.cs";
import { attr, native } from "lang:attributes";
attr(native({
    binds: Boxes.Count, thread: "any",
    requires: "nothing", fails: false
}), {
    items: native({ escapes: "no", keeps: false })
});
export declare function count(items: uint32): uint32;
```

The divisor is always twelve. A nonnegative input in range always
produces a result in range. The application compiles the C# file together
with the generated code.

If the C# code needs packages from NuGet, add a `.csproj` at the package
root and list it in `files`. The application then adds a reference to that
project with `dotnet add reference`.

## Pack and test the installed files

From `box-count`, make a local npm archive.

```sh
npm pack
```

Back at the application root, install that archive.

```sh
npm install ../box-count/parcel-box-count-1.0.0.tgz
```

Replace `src/main.ts` in the application with this program.

```ts sketch
import { count } from "@parcel/box-count";

export function main(): void {
    if (count(38) !== 3 || count(11) !== 0) {
        throw new Error("Box count");
    }
}
```

```sh
npx tsonic check
npx tsonic build
```

Run the `dotnet build` line that Tsonic printed, then start the program.

```sh
dotnet run -c Release --no-build
```

The application exits without printing anything. After changing the package,
pack and install the new version and run the application again.
